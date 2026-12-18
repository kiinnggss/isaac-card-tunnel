import * as THREE from "three";

/**
 * Pixel-aligned transparent VP9 WebM avatar clips of Isaac.
 * Every clip shares the exact same vertical framing:
 * head top at y=32px, sneaker soles planted at y=1044px inside 1072px height.
 *
 * Clip set:
 * - idle:          isaac-master.webm       (416x1072, front-facing hero loop)
 * - turn-away:     isaac-turn-away.webm    (560x1072, front -> back 180deg pivot)
 * - walk-away:     isaac-walk-away.webm    (560x1072, back-view walk-in-place loop)
 * - walk-to-side:  isaac-walk-to-side.webm (560x1072, back -> 3/4 left stance + hand raise)
 * - side-scroll:   isaac-side-scroll.webm  (560x1072, sideways hand swipe loop)
 * - side-tap:      isaac-side-tap.webm     (560x1072, sideways index-finger tap)
 * - side-to-front: isaac-side-to-front.webm(560x1072, sideways -> front standing)
 */
export const VIDEO_AVATAR_ASPECT = 416 / 1072;
export const VIDEO_HEAD_TOP_V = 32 / 1072;
export const VIDEO_FEET_V = 1044 / 1072;
export const VIDEO_VISIBLE_H_FRAC = VIDEO_FEET_V - VIDEO_HEAD_TOP_V;

export type AvatarClipId =
  | "idle"
  | "turn-away"
  | "walk-away"
  | "walk-to-side"
  | "side-scroll"
  | "side-tap"
  | "side-to-front";

export const AVATAR_CLIP_URLS: Record<AvatarClipId, string> = {
  idle: "./models/isaac-master.webm",
  "turn-away": "./models/isaac-turn-away.webm",
  "walk-away": "./models/isaac-walk-away.webm",
  "walk-to-side": "./models/isaac-walk-to-side.webm",
  "side-scroll": "./models/isaac-side-scroll.webm",
  "side-tap": "./models/isaac-side-tap.webm",
  "side-to-front": "./models/isaac-side-to-front.webm",
};

const LOOPING_CLIPS = new Set<AvatarClipId>(["idle", "walk-away", "side-scroll"]);

export interface AvatarMotionInput {
  /** 0..1 intro crane/tunnel descent */
  descent: number;
  /** Continuous floor project index (0 .. projects.length - 1) */
  continuousIndex: number;
  /** True while stepping into a selected project dossier */
  steppingInto: boolean;
  /** Frame delta in seconds */
  dt: number;
}

export interface VideoIsaacRig {
  poster: HTMLImageElement;
  clips: Record<AvatarClipId, HTMLVideoElement>;
  getActiveClipId: () => AvatarClipId;
  getActiveVideo: () => HTMLVideoElement | null;
  getActiveAspect: () => number;
  isVideoReady: () => boolean;
  isPosterReady: () => boolean;
  /** Advance state machine based on current scroll descent, floor velocity, and tap triggers. */
  update: (input: AvatarMotionInput) => void;
  /** Trigger the crisp sideways tap gesture when a card is tapped/opened. */
  triggerTap: () => void;
  /** Returns the active decoded video, falling back to idle or poster so a frame never blanks. */
  getDrawable: () => HTMLVideoElement | HTMLImageElement | null;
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

  let disposed = false;
  const readyMap: Record<AvatarClipId, boolean> = {
    idle: false,
    "turn-away": false,
    "walk-away": false,
    "walk-to-side": false,
    "side-scroll": false,
    "side-tap": false,
    "side-to-front": false,
  };

  const clips = {} as Record<AvatarClipId, HTMLVideoElement>;
  const clipIds = Object.keys(AVATAR_CLIP_URLS) as AvatarClipId[];

  for (const id of clipIds) {
    const v = document.createElement("video");
    v.crossOrigin = "anonymous";
    v.loop = LOOPING_CLIPS.has(id);
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.setAttribute("playsinline", "");
    v.setAttribute("muted", "");

    const markReady = () => {
      if (v.videoWidth > 0 && v.videoHeight > 0) {
        readyMap[id] = true;
        if (id === activeId && !prefersReducedMotion && !shouldHoldPaused) {
          v.play().catch(() => {});
        }
      }
    };
    v.addEventListener("loadeddata", markReady);
    v.addEventListener("canplay", markReady);

    if (!prefersReducedMotion) {
      v.src = AVATAR_CLIP_URLS[id];
      v.load();
    }
    clips[id] = v;
  }

  let activeId: AvatarClipId = "idle";
  let hasInitialized = false;
  let lastDescent = 0;
  let lastIndex = 0;
  let lastSteppingInto = false;
  let scrollHoldTimer = 0;
  let walkHoldTimer = 0;
  let shouldHoldPaused = false;
  let pendingTap = false;

  const isClipDecoded = (id: AvatarClipId): boolean => {
    const v = clips[id];
    return !prefersReducedMotion && readyMap[id] && v.readyState >= 2 && v.videoWidth > 0;
  };

  const switchTo = (nextId: AvatarClipId, restart = true, playImmediately = true) => {
    if (activeId === nextId && !restart) return;
    const prev = clips[activeId];
    if (prev && activeId !== nextId) {
      prev.pause();
    }
    activeId = nextId;
    shouldHoldPaused = !playImmediately;

    const next = clips[nextId];
    if (!next || prefersReducedMotion) return;
    if (restart) {
      try {
        next.currentTime = 0;
      } catch {
        // Ignore seek before metadata ready
      }
    }
    next.playbackRate = 1.0;
    if (playImmediately) {
      next.play().catch(() => {});
    } else {
      next.pause();
    }
  };

  // Wire deterministic one-shot clip completions (zero crossfade, exact anchor cuts)
  clips["turn-away"].addEventListener("ended", () => {
    if (disposed || activeId !== "turn-away") return;
    if (lastDescent >= 0.84) {
      switchTo("walk-to-side", true, true);
    } else if (lastDescent <= 0.06) {
      switchTo("idle", true, true);
    } else {
      switchTo("walk-away", true, true);
    }
  });

  clips["walk-to-side"].addEventListener("ended", () => {
    if (disposed || activeId !== "walk-to-side") return;
    if (pendingTap) {
      pendingTap = false;
      switchTo("side-tap", true, true);
    } else {
      switchTo("side-scroll", true, scrollHoldTimer > 0);
    }
  });

  clips["side-tap"].addEventListener("ended", () => {
    if (disposed || activeId !== "side-tap") return;
    if (lastDescent < 0.08) {
      switchTo("side-to-front", true, true);
    } else {
      switchTo("side-scroll", true, scrollHoldTimer > 0);
    }
  });

  clips["side-to-front"].addEventListener("ended", () => {
    if (disposed || activeId !== "side-to-front") return;
    switchTo("idle", true, true);
  });

  const onGesture = () => {
    if (disposed || prefersReducedMotion) return;
    const v = clips[activeId];
    if (v && v.paused && !shouldHoldPaused && readyMap[activeId]) {
      v.play().catch(() => {});
    }
  };

  if (!prefersReducedMotion) {
    window.addEventListener("pointerdown", onGesture, { passive: true });
    window.addEventListener("wheel", onGesture, { passive: true });
    window.addEventListener("keydown", onGesture, { passive: true });
    clips.idle.play().catch(() => {});
  }

  const triggerTap = () => {
    if (disposed || prefersReducedMotion) return;
    if (activeId === "side-scroll" || activeId === "side-tap") {
      if (isClipDecoded("side-tap")) {
        switchTo("side-tap", true, true);
      }
    } else if (activeId === "walk-to-side" || lastDescent >= 0.8) {
      pendingTap = true;
    }
  };

  const update = (input: AvatarMotionInput) => {
    if (disposed || prefersReducedMotion) return;

    const dt = Math.max(0.001, Math.min(0.1, input.dt));
    if (!hasInitialized) {
      hasInitialized = true;
      lastDescent = input.descent;
      lastIndex = input.continuousIndex;
      lastSteppingInto = input.steppingInto;
      // If page opened directly on the gallery floor (?progress=2.6+), start ready in sideways stance
      if (input.descent >= 0.85) {
        switchTo("side-scroll", true, false);
      }
      return;
    }

    const dDescent = input.descent - lastDescent;
    const descentVel = Math.abs(dDescent) / dt;
    const dIndex = input.continuousIndex - lastIndex;
    const indexVel = Math.abs(dIndex) / dt;

    if (input.steppingInto && !lastSteppingInto) {
      triggerTap();
    }

    lastDescent = input.descent;
    lastIndex = input.continuousIndex;
    lastSteppingInto = input.steppingInto;

    // Keep short momentum timers so brief pauses between wheel ticks stay fluid
    if (descentVel > 0.03) {
      walkHoldTimer = 0.28;
    } else {
      walkHoldTimer = Math.max(0, walkHoldTimer - dt);
    }

    if (indexVel > 0.05) {
      scrollHoldTimer = 0.32;
    } else {
      scrollHoldTimer = Math.max(0, scrollHoldTimer - dt);
    }

    // Hysteresis thresholds so Isaac never flips back around during normal floor browsing
    const onFloor = input.descent >= 0.84;
    const leftFloorBackIntoWalkway = input.descent < 0.62;
    const atHero = input.descent <= 0.05;
    const leftHeroForward = input.descent > 0.06;

    if (activeId === "idle") {
      if (onFloor) {
        if (isClipDecoded("walk-to-side")) {
          switchTo("walk-to-side", true, true);
        } else if (isClipDecoded("side-scroll")) {
          switchTo("side-scroll", true, scrollHoldTimer > 0);
        }
      } else if (leftHeroForward) {
        if (isClipDecoded("turn-away")) {
          switchTo("turn-away", true, true);
        } else if (isClipDecoded("walk-away")) {
          switchTo("walk-away", true, true);
        }
      }
      return;
    }

    if (activeId === "turn-away") {
      // Let the 180-degree pivot finish smoothly, speeding up slightly if user scrolls fast
      const v = clips["turn-away"];
      v.playbackRate = onFloor ? 1.65 : Math.min(1.55, Math.max(1.0, 1.05 + descentVel * 0.5));
      if (v.paused && isClipDecoded("turn-away")) v.play().catch(() => {});
      return;
    }

    if (activeId === "walk-away") {
      if (onFloor) {
        if (isClipDecoded("walk-to-side")) {
          switchTo("walk-to-side", true, true);
        } else if (isClipDecoded("side-scroll")) {
          switchTo("side-scroll", true, scrollHoldTimer > 0);
        }
        return;
      }
      if (atHero) {
        switchTo("idle", true, true);
        return;
      }
      const v = clips["walk-away"];
      if (walkHoldTimer > 0) {
        shouldHoldPaused = false;
        v.playbackRate = Math.min(1.85, Math.max(0.8, 0.9 + descentVel * 1.1));
        if (v.paused && isClipDecoded("walk-away")) v.play().catch(() => {});
      } else {
        // Stay facing down the walkway when paused mid-path (never spin back around mid-walkway)
        shouldHoldPaused = true;
        if (!v.paused) v.pause();
      }
      return;
    }

    if (activeId === "walk-to-side") {
      const v = clips["walk-to-side"];
      v.playbackRate = pendingTap || scrollHoldTimer > 0 ? 1.4 : 1.1;
      if (v.paused && isClipDecoded("walk-to-side")) v.play().catch(() => {});
      return;
    }

    if (activeId === "side-scroll") {
      if (atHero) {
        if (isClipDecoded("side-to-front")) {
          switchTo("side-to-front", true, true);
        } else {
          switchTo("idle", true, true);
        }
        return;
      }
      // Only leave sideways stance if user deliberately scrolls well back up the walkway
      if (leftFloorBackIntoWalkway) {
        if (isClipDecoded("walk-away")) {
          switchTo("walk-away", true, true);
        }
        return;
      }
      const v = clips["side-scroll"];
      if (scrollHoldTimer > 0) {
        shouldHoldPaused = false;
        v.playbackRate = Math.min(1.7, Math.max(0.85, 0.9 + indexVel * 0.55));
        if (v.paused && isClipDecoded("side-scroll")) v.play().catch(() => {});
      } else {
        // Hold sideways ready pose cleanly while user reads the active card
        shouldHoldPaused = true;
        if (!v.paused) v.pause();
      }
      return;
    }

    if (activeId === "side-tap") {
      const v = clips["side-tap"];
      if (v.paused && isClipDecoded("side-tap")) v.play().catch(() => {});
      return;
    }

    if (activeId === "side-to-front") {
      const v = clips["side-to-front"];
      if (v.paused && isClipDecoded("side-to-front")) v.play().catch(() => {});
    }
  };

  const getActiveVideo = (): HTMLVideoElement | null => {
    if (isClipDecoded(activeId)) return clips[activeId];
    if (isClipDecoded("idle")) return clips.idle;
    return null;
  };

  const getActiveAspect = (): number => {
    const v = getActiveVideo();
    if (v && v.videoWidth > 0 && v.videoHeight > 0) {
      return v.videoWidth / v.videoHeight;
    }
    return VIDEO_AVATAR_ASPECT;
  };

  const isVideoReady = (): boolean => getActiveVideo() !== null;
  const isPosterReady = (): boolean => posterReady && poster.naturalWidth > 0;

  const getDrawable = (): HTMLVideoElement | HTMLImageElement | null => {
    const v = getActiveVideo();
    if (v) return v;
    if (isPosterReady()) return poster;
    return null;
  };

  const dispose = () => {
    disposed = true;
    window.removeEventListener("pointerdown", onGesture);
    window.removeEventListener("wheel", onGesture);
    window.removeEventListener("keydown", onGesture);
    for (const id of clipIds) {
      const v = clips[id];
      v.pause();
      v.removeAttribute("src");
      v.load();
    }
  };

  return {
    poster,
    clips,
    getActiveClipId: () => activeId,
    getActiveVideo,
    getActiveAspect,
    isVideoReady,
    isPosterReady,
    update,
    triggerTap,
    getDrawable,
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
