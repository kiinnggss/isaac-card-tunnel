import * as THREE from "three";

/**
 * Pixel-aligned 416x1072 transparent VP9 WebM video sprites of Isaac
 * (head top at y=32px, sneaker soles planted at y=1044px).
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
  walk: true,
  turn: false,
  stepIn: false,
};

const CROSSFADE_SEC = 0.28;

export interface ActiveVideoRenderState {
  currentKey: IsaacClipKey;
  current: HTMLVideoElement | HTMLImageElement | null;
  previousKey: IsaacClipKey | null;
  previous: HTMLVideoElement | HTMLImageElement | null;
  /** 0..1 blend toward current (1 = fully current) */
  blend: number;
}

export interface VideoIsaacRig {
  poster: HTMLImageElement;
  videos: Record<IsaacClipKey, HTMLVideoElement>;
  isClipReady: (key: IsaacClipKey) => boolean;
  isPosterReady: () => boolean;
  /** Call every animation frame to advance the directional state machine and crossfade blend. */
  update: (
    dt: number,
    descentVel: number,
    floorScrollSpeed: number,
    descent: number,
    steppingInto: boolean
  ) => ActiveVideoRenderState;
  /** Trigger the 360-degree turn-around clip (e.g. when clicking Isaac). */
  triggerTurnAround: () => void;
  dispose: () => void;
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
  let blend = 1;

  const videos: Record<IsaacClipKey, HTMLVideoElement> = {
    idle: makeVideo("idle"),
    look: makeVideo("look"),
    walk: makeVideo("walk"),
    turn: makeVideo("turn"),
    stepIn: makeVideo("stepIn"),
  };

  let walkHoldTimer = 0;
  let walkBackHoldTimer = 0;
  let walkingBackMode = false;
  let ambientTimer = 0;
  let ambientCycleCount = 0;
  let wasSteppingInto = false;
  let oneShotElapsed = 0;

  const isClipReady = (key: IsaacClipKey): boolean => {
    const v = videos[key];
    return !prefersReducedMotion && readyMap[key] && v.readyState >= 2 && v.videoWidth > 0;
  };

  const startClip = (nextKey: IsaacClipKey, restart = false) => {
    if (nextKey === currentKey && !restart) return;
    if (nextKey !== "idle" && !isClipReady(nextKey)) return;

    previousKey = currentKey;
    currentKey = nextKey;
    blend = 0;
    oneShotElapsed = 0;

    const v = videos[nextKey];
    if (restart || !CLIP_LOOPS[nextKey]) {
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
      startClip("turn", true);
    }
  };

  const update = (
    dt: number,
    descentVel: number,
    floorScrollSpeed: number,
    descent: number,
    steppingInto: boolean
  ): ActiveVideoRenderState => {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const onFloor = descent >= 0.92;

    if (!prefersReducedMotion) {
      // 1. Highest priority: Walk into the project when "Step inside" is triggered
      if (steppingInto && !wasSteppingInto) {
        wasSteppingInto = true;
        walkingBackMode = false;
        walkHoldTimer = 0;
        walkBackHoldTimer = 0;
        if (isClipReady("stepIn")) {
          startClip("stepIn", true);
        }
      } else if (!steppingInto && wasSteppingInto) {
        wasSteppingInto = false;
        ambientTimer = 0;
        startClip("idle", true);
      }

      if (!steppingInto) {
        // 2. Directional entrance walk-in vs turn-around & walk-back
        const scrollingBackOut = descent < 0.96 && descentVel < -0.02;
        const scrollingForwardIn = descent < 0.94 && descentVel > 0.02;
        const scrollingFloorCards = onFloor && floorScrollSpeed > 0.32;

        if (scrollingBackOut) {
          walkBackHoldTimer = 0.48;
          walkHoldTimer = 0;
        } else {
          walkBackHoldTimer = Math.max(0, walkBackHoldTimer - clampedDt);
        }

        if (!scrollingBackOut && (scrollingForwardIn || scrollingFloorCards)) {
          walkHoldTimer = 0.42;
          walkBackHoldTimer = 0;
        } else {
          walkHoldTimer = Math.max(0, walkHoldTimer - clampedDt);
        }

        const wantsWalkBack = walkBackHoldTimer > 0 && isClipReady("stepIn");
        const wantsWalkForward = !wantsWalkBack && walkHoldTimer > 0 && isClipReady("walk");

        if (wantsWalkBack) {
          ambientTimer = 0;
          if (!walkingBackMode || currentKey !== "stepIn") {
            walkingBackMode = true;
            startClip("stepIn", true);
          }
          // After the initial 0 -> 0.9s turn-around, smoothly loop the back-view walking stride (0.9s..3.05s)
          const v = videos.stepIn;
          v.playbackRate = THREE.MathUtils.clamp(1.0 + Math.abs(descentVel) * 0.45, 1.0, 1.45);
          if (v.currentTime >= 3.05) {
            v.currentTime = 0.92;
          }
        } else if (wantsWalkForward) {
          ambientTimer = 0;
          walkingBackMode = false;
          if (currentKey !== "walk") {
            startClip("walk", false);
          }
          const energy = onFloor ? floorScrollSpeed : Math.abs(descentVel) * 2.2;
          videos.walk.playbackRate = THREE.MathUtils.clamp(0.95 + energy * 0.14, 0.95, 1.38);
        } else if (currentKey === "walk" || (currentKey === "stepIn" && walkingBackMode)) {
          walkingBackMode = false;
          videos.walk.playbackRate = 1.0;
          videos.stepIn.playbackRate = 1.0;
          startClip("idle", false);
        } else if (currentKey === "look" || currentKey === "turn") {
          // One-shot ambient clip: return cleanly to idle when it finishes
          oneShotElapsed += clampedDt;
          const v = videos[currentKey];
          const dur = Number.isFinite(v.duration) && v.duration > 0.5 ? v.duration : 4.0;
          if (v.ended || oneShotElapsed >= dur - 0.18) {
            ambientTimer = 0;
            startClip("idle", false);
          }
        } else if (currentKey === "idle" && onFloor) {
          // 3. Standing in the middle showing the project: alternate card-glance -> gallery scan -> occasional 360 turn
          ambientTimer += clampedDt;
          if (ambientTimer >= 8.2) {
            ambientTimer = 0;
            ambientCycleCount += 1;
            if (ambientCycleCount % 3 === 0 && isClipReady("turn")) {
              startClip("turn", true);
            } else if (isClipReady("look")) {
              startClip("look", true);
            }
          }
        }
      }

      // Advance crossfade blend
      if (blend < 1) {
        blend = Math.min(1, blend + clampedDt / CROSSFADE_SEC);
        if (blend >= 1) {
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
    const prevDraw = previousKey && blend < 0.999 ? resolveDrawable(previousKey) : null;

    return {
      currentKey,
      current: currDraw,
      previousKey: prevDraw ? previousKey : null,
      previous: prevDraw,
      blend: prevDraw ? blend : 1,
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
