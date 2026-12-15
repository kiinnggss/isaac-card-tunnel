import * as THREE from "three";

/**
 * Pixel-aligned 416x1072 transparent VP9 WebM video sprites of Isaac
 * (head top at y=32px, sneaker soles planted at y=1044px).
 * All five clips share the same front-facing neutral keyframe at t = 0.
 */
export const VIDEO_AVATAR_ASPECT = 416 / 1072;
export const VIDEO_HEAD_TOP_V = 32 / 1072;
export const VIDEO_FEET_V = 1044 / 1072;
export const VIDEO_VISIBLE_H_FRAC = VIDEO_FEET_V - VIDEO_HEAD_TOP_V;

export type IsaacClipKey = "idle" | "look" | "walk" | "turn" | "stepIn";

const CLIP_URLS: Record<IsaacClipKey, string> = {
  idle: "./models/isaac-hero.webm",
  look: "./models/isaac-look-around.webm",
  walk: "./models/isaac-walk.webm",
  turn: "./models/isaac-turn-around.webm",
  stepIn: "./models/isaac-step-inside.webm",
};

const CLIP_LOOPS: Record<IsaacClipKey, boolean> = {
  idle: true,
  look: false,
  walk: false,
  turn: false,
  stepIn: false,
};

// Frame-matched stride loop seams measured from 5fps contact sheets:
// - isaac-walk.webm: 0.0..1.78s start walking, 1.78..3.38s matched 2-step cycle, 3.38..3.95s deceleration to neutral
const WALK_LOOP_START = 1.78;
const WALK_LOOP_END = 3.38;
const WALK_STOP_END = 3.92;

// - isaac-step-inside.webm: 0.0..1.55s 180-deg turn, 2.18..3.58s matched full-back 2-step stride
const BACK_WALK_LOOP_START = 2.18;
const BACK_WALK_LOOP_END = 3.58;

// - isaac-turn-around.webm: 2.60..3.92s is a full rear-view -> front-view 180-deg turn back to t=0 neutral
const TURN_BACK_START = 2.6;
const TURN_BACK_END = 3.92;

// Center-aisle walk active range (matches tunnelMath.ts walkInProgress)
const WALK_DESCENT_MIN = 0.32;
const WALK_DESCENT_MAX = 0.92;

// Crisp smoothstep crossfade (short enough to avoid double-exposure ghosting)
const CROSSFADE_SEC = 0.16;

export interface ActiveVideoRenderState {
  currentKey: IsaacClipKey;
  current: HTMLVideoElement | HTMLImageElement | null;
  previousKey: IsaacClipKey | null;
  previous: HTMLVideoElement | HTMLImageElement | null;
  /** 0..1 eased blend toward current (1 = fully current) */
  blend: number;
  /** Opacity for the outgoing plane (stays high early in blend to prevent see-through flash) */
  prevOpacity: number;
}

export interface VideoIsaacRig {
  poster: HTMLImageElement;
  videos: Record<IsaacClipKey, HTMLVideoElement>;
  isClipReady: (key: IsaacClipKey) => boolean;
  isPosterReady: () => boolean;
  /** Call every animation frame to advance the directed state machine and crossfade blend. */
  update: (
    dt: number,
    descentVel: number,
    descent: number,
    activeIndex: number,
    steppingInto: boolean
  ) => ActiveVideoRenderState;
  /** Trigger the 360-degree turn-around clip (when clicking Isaac directly). */
  triggerTurnAround: () => void;
  dispose: () => void;
}

function easeSmoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function createVideoIsaacRig(
  prefersReducedMotion = false,
  posterUrl = "./images/isaac-video-poster.webp"
): VideoIsaacRig {
  const poster = new Image();
  poster.crossOrigin = "anonymous";
  poster.decoding = "async";
  let posterReady = false;
  poster.onload = () => {
    posterReady = true;
  };
  poster.src = posterUrl;

  const readyMap: Record<IsaacClipKey, boolean> = {
    idle: false,
    look: false,
    walk: false,
    turn: false,
    stepIn: false,
  };

  let disposed = false;

  const makeVideo = (key: IsaacClipKey): HTMLVideoElement => {
    const v = document.createElement("video");
    v.crossOrigin = "anonymous";
    v.loop = CLIP_LOOPS[key];
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.setAttribute("playsinline", "");
    v.setAttribute("muted", "");
    const onReady = () => {
      if (v.videoWidth > 0 && v.videoHeight > 0) {
        readyMap[key] = true;
        if (key === currentKey && !prefersReducedMotion) {
          v.play().catch(() => {});
        }
      }
    };
    v.addEventListener("loadeddata", onReady);
    v.addEventListener("canplay", onReady);
    if (!prefersReducedMotion) {
      v.src = CLIP_URLS[key];
      v.load();
    }
    return v;
  };

  let currentKey: IsaacClipKey = "idle";
  let previousKey: IsaacClipKey | null = null;
  let blendRaw = 1;

  const videos: Record<IsaacClipKey, HTMLVideoElement> = {
    idle: makeVideo("idle"),
    look: makeVideo("look"),
    walk: makeVideo("walk"),
    turn: makeVideo("turn"),
    stepIn: makeVideo("stepIn"),
  };

  // Motion smoothing & choreography state
  let smoothDescentVel = 0;
  let walkHoldTimer = 0;
  let walkBackHoldTimer = 0;
  let walkingBackMode = false;
  let turningBackToFront = false;
  let walkDecelerating = false;
  let ambientTimer = 0;
  let pendingLook = false;
  let projectSettleTimer = -1;
  let lastSeenActiveIndex = -1;
  let wasSteppingInto = false;
  let oneShotElapsed = 0;

  const isClipReady = (key: IsaacClipKey): boolean => {
    const v = videos[key];
    return !prefersReducedMotion && readyMap[key] && v.readyState >= 2 && v.videoWidth > 0;
  };

  const startClip = (nextKey: IsaacClipKey, startAtZero = true, startTimeSec?: number) => {
    if (nextKey === currentKey && !startAtZero && startTimeSec === undefined) return;
    if (nextKey !== "idle" && !isClipReady(nextKey)) return;

    previousKey = currentKey === nextKey ? null : currentKey;
    currentKey = nextKey;
    blendRaw = previousKey ? 0 : 1;
    oneShotElapsed = 0;

    const v = videos[nextKey];
    v.playbackRate = 1.0;
    if (startTimeSec !== undefined) {
      try {
        v.currentTime = startTimeSec;
      } catch {
        // Ignore seek error before metadata
      }
    } else if (startAtZero) {
      try {
        v.currentTime = 0;
      } catch {
        // Ignore seek error before metadata
      }
    }
    if (!prefersReducedMotion) {
      v.play().catch(() => {});
    }
  };

  // Pause non-active videos after crossfade completes to keep CPU/GPU decode minimal
  const settleInactiveVideos = () => {
    (Object.keys(videos) as IsaacClipKey[]).forEach((k) => {
      if (k !== currentKey && k !== previousKey && !videos[k].paused) {
        videos[k].pause();
      }
    });
  };

  const onGesture = () => {
    if (disposed || prefersReducedMotion) return;
    const v = videos[currentKey];
    if (v.paused && readyMap[currentKey]) {
      v.play().catch(() => {});
    }
  };

  if (!prefersReducedMotion) {
    window.addEventListener("pointerdown", onGesture, { passive: true });
    window.addEventListener("wheel", onGesture, { passive: true });
    window.addEventListener("keydown", onGesture, { passive: true });
    videos.idle.play().catch(() => {});
  }

  const triggerTurnAround = () => {
    if (prefersReducedMotion || currentKey === "stepIn") return;
    if (isClipReady("turn")) {
      ambientTimer = 0;
      pendingLook = false;
      projectSettleTimer = -1;
      walkDecelerating = false;
      turningBackToFront = false;
      startClip("turn", true);
    }
  };

  const isIdleAtNeutralSeam = (): boolean => {
    const t = videos.idle.currentTime;
    return t <= 1.05 || t >= 6.65;
  };

  const update = (
    dt: number,
    descentVel: number,
    descent: number,
    activeIndex: number,
    steppingInto: boolean
  ): ActiveVideoRenderState => {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const onFloor = descent >= 0.92;

    // Smooth descent velocity to avoid spring-tail micro-stutters
    const alpha = 1 - Math.exp(-clampedDt * 12);
    smoothDescentVel += (descentVel - smoothDescentVel) * alpha;

    if (!prefersReducedMotion) {
      // Track project switches on the floor so Isaac reacts by inspecting the newly lifted card
      if (lastSeenActiveIndex === -1) {
        lastSeenActiveIndex = activeIndex;
      } else if (activeIndex !== lastSeenActiveIndex) {
        lastSeenActiveIndex = activeIndex;
        if (onFloor && !steppingInto) {
          // Wait briefly for rapid wheel scrolling to settle on a project before triggering the inspection glance
          projectSettleTimer = 0.34;
          ambientTimer = 0;
        }
      }

      if (projectSettleTimer >= 0) {
        projectSettleTimer -= clampedDt;
        if (projectSettleTimer < 0) {
          projectSettleTimer = -1;
          if (onFloor && !steppingInto && currentKey === "idle") {
            pendingLook = true;
          }
        }
      }

      // 1. Highest priority: "Step inside" turns Isaac 180 deg and walks him toward the lifted project card
      if (steppingInto && !wasSteppingInto) {
        wasSteppingInto = true;
        walkingBackMode = false;
        turningBackToFront = false;
        walkDecelerating = false;
        walkHoldTimer = 0;
        walkBackHoldTimer = 0;
        pendingLook = false;
        projectSettleTimer = -1;
        if (isClipReady("stepIn")) {
          startClip("stepIn", true);
        }
      } else if (!steppingInto && wasSteppingInto) {
        wasSteppingInto = false;
        ambientTimer = 0;
        pendingLook = false;
        startClip("idle", true);
      }

      if (steppingInto) {
        // Keep the back-walk stride cycling cleanly if the user lingers before modal opens
        const v = videos.stepIn;
        v.playbackRate = 1.08;
        if (v.currentTime >= BACK_WALK_LOOP_END) {
          v.currentTime = BACK_WALK_LOOP_START;
        }
      } else {
        // 2. Center-aisle walk-in vs reverse-scroll walk-back (ONLY while Isaac is actually moving along the aisle)
        const inAisle = descent >= WALK_DESCENT_MIN && descent <= WALK_DESCENT_MAX + 0.03;
        const scrollingBackOut = inAisle && smoothDescentVel < -0.025;
        const scrollingForwardIn = inAisle && descent < WALK_DESCENT_MAX && smoothDescentVel > 0.025;

        if (scrollingBackOut) {
          walkBackHoldTimer = 0.34;
          walkHoldTimer = 0;
        } else {
          walkBackHoldTimer = Math.max(0, walkBackHoldTimer - clampedDt);
        }

        if (!scrollingBackOut && scrollingForwardIn) {
          walkHoldTimer = 0.3;
          walkBackHoldTimer = 0;
        } else {
          walkHoldTimer = Math.max(0, walkHoldTimer - clampedDt);
        }

        const wantsWalkBack = walkBackHoldTimer > 0 && isClipReady("stepIn");
        const wantsWalkForward = !wantsWalkBack && walkHoldTimer > 0 && isClipReady("walk");

        if (wantsWalkBack) {
          ambientTimer = 0;
          pendingLook = false;
          walkDecelerating = false;
          turningBackToFront = false;
          if (!walkingBackMode || currentKey !== "stepIn") {
            walkingBackMode = true;
            startClip("stepIn", true);
          }
          const v = videos.stepIn;
          v.playbackRate = THREE.MathUtils.clamp(1.0 + Math.abs(smoothDescentVel) * 0.42, 1.0, 1.42);
          if (v.currentTime >= BACK_WALK_LOOP_END) {
            v.currentTime = BACK_WALK_LOOP_START;
          }
        } else if (wantsWalkForward) {
          ambientTimer = 0;
          pendingLook = false;
          walkingBackMode = false;
          turningBackToFront = false;
          walkDecelerating = false;
          if (currentKey !== "walk") {
            startClip("walk", true);
          }
          const v = videos.walk;
          v.playbackRate = THREE.MathUtils.clamp(1.0 + Math.abs(smoothDescentVel) * 0.45, 1.0, 1.42);
          if (v.currentTime >= WALK_LOOP_END) {
            v.currentTime = WALK_LOOP_START;
          }
        } else if (currentKey === "walk") {
          // Finish the walk clip's natural deceleration tail (3.38s..3.92s) so Isaac plants his feet before idling
          const v = videos.walk;
          v.playbackRate = 1.15;
          if (!walkDecelerating) {
            walkDecelerating = true;
            if (v.currentTime < WALK_LOOP_END - 0.15) {
              try {
                v.currentTime = WALK_LOOP_END;
              } catch {
                // Ignore seek error
              }
            }
          }
          if (v.ended || v.currentTime >= WALK_STOP_END) {
            walkDecelerating = false;
            startClip("idle", true);
          }
        } else if (currentKey === "stepIn" && walkingBackMode) {
          // Physically turn 180 deg back to front using isaac-turn-around.webm (2.60s -> 3.92s) instead of snapping back-to-front
          walkingBackMode = false;
          const backTime = videos.stepIn.currentTime;
          if (backTime >= 1.1 && isClipReady("turn")) {
            turningBackToFront = true;
            startClip("turn", false, TURN_BACK_START);
            videos.turn.playbackRate = 1.12;
          } else {
            startClip("idle", true);
          }
        } else if (currentKey === "look" || currentKey === "turn") {
          // One-shot clip (or rear-to-front turn recovery): return cleanly to neutral idle (t = 0)
          oneShotElapsed += clampedDt;
          const v = videos[currentKey];
          if (currentKey === "turn" && turningBackToFront) {
            if (v.ended || v.currentTime >= TURN_BACK_END || oneShotElapsed >= 1.45) {
              turningBackToFront = false;
              ambientTimer = 0;
              startClip("idle", true);
            }
          } else {
            const dur = Number.isFinite(v.duration) && v.duration > 0.5 ? v.duration : 4.0;
            if (v.ended || oneShotElapsed >= dur - 0.12) {
              ambientTimer = 0;
              startClip("idle", true);
            }
          }
        } else if (currentKey === "idle" && onFloor) {
          // 3. Composed presence on the spotlight: react promptly to new projects, or take a calm glance at neutral seams
          ambientTimer += clampedDt;
          if (pendingLook && isClipReady("look")) {
            pendingLook = false;
            ambientTimer = 0;
            startClip("look", true);
          } else if (ambientTimer >= 15.5 && isClipReady("look") && isIdleAtNeutralSeam()) {
            ambientTimer = 0;
            startClip("look", true);
          }
        }
      }

      // Advance crossfade blend
      if (blendRaw < 1) {
        blendRaw = Math.min(1, blendRaw + clampedDt / CROSSFADE_SEC);
        if (blendRaw >= 1) {
          previousKey = null;
          settleInactiveVideos();
        }
      }
    }

    const resolveDrawable = (k: IsaacClipKey | null): HTMLVideoElement | HTMLImageElement | null => {
      if (!k) return null;
      if (isClipReady(k)) return videos[k];
      if (posterReady && poster.naturalWidth > 0) return poster;
      return null;
    };

    const currDraw = resolveDrawable(currentKey);
    const prevDraw = previousKey && blendRaw < 0.999 ? resolveDrawable(previousKey) : null;
    const blend = prevDraw ? easeSmoothstep(blendRaw) : 1;
    // Keep outgoing clip opaque while incoming fades in, then fade outgoing in the second half (zero see-through ghosting)
    const prevOpacity = prevDraw ? 1 - easeSmoothstep((blendRaw - 0.42) / 0.58) : 0;

    return {
      currentKey,
      current: currDraw,
      previousKey: prevDraw ? previousKey : null,
      previous: prevDraw,
      blend,
      prevOpacity,
    };
  };

  const dispose = () => {
    disposed = true;
    window.removeEventListener("pointerdown", onGesture);
    window.removeEventListener("wheel", onGesture);
    window.removeEventListener("keydown", onGesture);
    (Object.keys(videos) as IsaacClipKey[]).forEach((k) => {
      const v = videos[k];
      v.pause();
      v.removeAttribute("src");
      v.load();
    });
  };

  return {
    poster,
    videos,
    isClipReady,
    isPosterReady: () => posterReady && poster.naturalWidth > 0,
    update,
    triggerTurnAround,
    dispose,
  };
}

/** Soft double-sneaker contact ambient occlusion shadow on the gallery floor. */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    const pool = ctx.createRadialGradient(size * 0.5, size * 0.5, 8, size * 0.5, size * 0.5, size * 0.46);
    pool.addColorStop(0.0, "rgba(0,0,0,0.44)");
    pool.addColorStop(0.45, "rgba(0,0,0,0.22)");
    pool.addColorStop(0.78, "rgba(0,0,0,0.06)");
    pool.addColorStop(1.0, "rgba(0,0,0,0.0)");
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, size, size);

    const drawFootAO = (cx: number, cy: number, rx: number, ry: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1.0);
      g.addColorStop(0.0, "rgba(0,0,0,0.72)");
      g.addColorStop(0.55, "rgba(0,0,0,0.34)");
      g.addColorStop(1.0, "rgba(0,0,0,0.0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawFootAO(size * 0.41, size * 0.53, 24, 38);
    drawFootAO(size * 0.59, size * 0.53, 24, 38);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
