import * as THREE from "three";

/**
 * Pixel-aligned transparent VP9 WebM avatar clips of Isaac.
 * Every clip shares the exact same vertical framing:
 * head top at y=32px, sneaker soles planted at y=1044px inside 1072px height.
 *
 * Deterministic 3-phase choreography (zero "looking back", zero ice-skating):
 * - Phase 1 (u: 0.00 -> 0.80): walk-away     (560x1072, back-view stride synced to avatarZ speed)
 * - Phase 2 (u: 0.80 -> 0.90): walk-to-side  (560x1072, scrubbed 1:1 by scroll progress on Arrival Ring)
 * - Phase 3 (u >= 0.90):       side-scroll   (560x1072, sideways hand swipe synced to card scrolling)
 *                              side-tap      (560x1072, crisp sideways index-finger tap on card select/open)
 */
export const VIDEO_AVATAR_ASPECT = 600 / 1072;
export const VIDEO_HEAD_TOP_V = 32 / 1072;
export const VIDEO_FEET_V = 1044 / 1072;
export const VIDEO_VISIBLE_H_FRAC = VIDEO_FEET_V - VIDEO_HEAD_TOP_V;

export type AvatarClipId = "walk-away" | "walk-to-side" | "side-scroll" | "side-tap";

export const AVATAR_CLIP_URLS: Record<AvatarClipId, string> = {
  "walk-away": "./models/isaac-walk-away.webm",
  "walk-to-side": "./models/isaac-walk-to-side.webm",
  "side-scroll": "./models/isaac-side-scroll.webm",
  "side-tap": "./models/isaac-side-tap.webm",
};

/** Horizontal sneaker alignment offset (in world meters) so shoes stay glued to the floor contact shadow across clips. */
export const CLIP_FOOT_OFFSET_X: Record<AvatarClipId, number> = {
  "walk-away": 0,
  "walk-to-side": -0.02,
  "side-scroll": -0.07,
  "side-tap": -0.07,
};

const LOOPING_CLIPS = new Set<AvatarClipId>();

export interface AvatarMotionInput {
  /** 0..1 progress along the mapped walkway into the gallery floor */
  descent: number;
  /** Current world Z position of Isaac on the walkway (for exact stride-to-floor lock) */
  avatarZ: number;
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
  getActiveFootOffsetX: () => number;
  isVideoReady: () => boolean;
  isPosterReady: () => boolean;
  /** Advance deterministic 3-phase avatar state machine. */
  update: (input: AvatarMotionInput) => void;
  /** Trigger the crisp sideways tap gesture when a card is tapped/opened. */
  triggerTap: () => void;
  /** Returns the active decoded video (holding last valid decoded clip during 1-frame seeks). */
  getDrawable: () => HTMLVideoElement | HTMLImageElement | null;
  dispose: () => void;
}

export function createVideoIsaacRig(
  prefersReducedMotion = false,
  posterUrl = "./images/isaac-walk-poster.webp"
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
  let warmedUp = false;
  const readyMap: Record<AvatarClipId, boolean> = {
    "walk-away": false,
    "walk-to-side": false,
    "side-scroll": false,
    "side-tap": false,
  };

  const clips = {} as Record<AvatarClipId, HTMLVideoElement>;
  const clipIds = Object.keys(AVATAR_CLIP_URLS) as AvatarClipId[];

  let activeId: AvatarClipId = "walk-away";
  let lastDecodedId: AvatarClipId = "walk-away";
  let shouldHoldPaused = true;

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
        if (id === activeId) {
          lastDecodedId = id;
          if (!prefersReducedMotion && !shouldHoldPaused) {
            v.play().catch(() => {});
          }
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

  let hasInitialized = false;
  let lastSteppingInto = false;
  let lastScrubbedTime: Record<AvatarClipId, number> = {
    "walk-away": -1,
    "walk-to-side": -1,
    "side-scroll": -1,
    "side-tap": -1,
  };
  let floorLocked = false;

  const seekScrubbed = (id: AvatarClipId, normalizedPhase: number) => {
    const v = clips[id];
    if (!v || !readyMap[id] || !Number.isFinite(v.duration) || v.duration <= 0.1) return;
    shouldHoldPaused = true;
    if (!v.paused) v.pause();
    const clamped = Math.max(0, Math.min(1, normalizedPhase));
    const targetTime = clamped * Math.max(0.02, v.duration - 0.045);
    if (Math.abs(targetTime - lastScrubbedTime[id]) > 0.012) {
      lastScrubbedTime[id] = targetTime;
      try {
        v.currentTime = targetTime;
      } catch {
        // Ignore seek failure
      }
    }
  };

  const isClipDecoded = (id: AvatarClipId): boolean => {
    const v = clips[id];
    return !prefersReducedMotion && readyMap[id] && v.readyState >= 2 && v.videoWidth > 0;
  };

  const switchTo = (nextId: AvatarClipId, restart = false, playImmediately = false) => {
    if (activeId !== nextId) {
      const prev = clips[activeId];
      if (prev && !prev.paused) prev.pause();
      activeId = nextId;
    }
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
    if (playImmediately) {
      next.play().catch(() => {});
    } else if (!next.paused) {
      next.pause();
    }
  };

  clips["side-tap"].addEventListener("ended", () => {
    if (disposed || activeId !== "side-tap") return;
    switchTo("side-scroll", false, false);
  });

  // Warm up all 4 decoders on first user gesture so clip switches never drop readyState
  const warmUpDecoders = () => {
    if (disposed || prefersReducedMotion || warmedUp) return;
    warmedUp = true;
    for (const id of clipIds) {
      if (id === activeId) continue;
      const v = clips[id];
      v.play()
        .then(() => {
          if (id !== activeId || shouldHoldPaused) {
            v.pause();
          }
        })
        .catch(() => {});
    }
  };

  const onGesture = () => {
    if (disposed || prefersReducedMotion) return;
    warmUpDecoders();
    const v = clips[activeId];
    if (v && v.paused && !shouldHoldPaused && readyMap[activeId]) {
      v.play().catch(() => {});
    }
  };

  if (!prefersReducedMotion) {
    window.addEventListener("pointerdown", onGesture, { passive: true });
    window.addEventListener("wheel", onGesture, { passive: true });
    window.addEventListener("keydown", onGesture, { passive: true });
  }

  const triggerTap = () => {
    if (disposed || prefersReducedMotion) return;
    if ((activeId === "side-scroll" || activeId === "side-tap") && isClipDecoded("side-tap")) {
      clips["side-tap"].playbackRate = 1.05;
      switchTo("side-tap", true, true);
    }
  };

  const update = (input: AvatarMotionInput) => {
    if (disposed || prefersReducedMotion) return;

    if (!hasInitialized) {
      hasInitialized = true;
      lastSteppingInto = input.steppingInto;
      if (input.descent >= 0.9) {
        floorLocked = true;
        switchTo("side-scroll", false, false);
      } else if (input.descent >= 0.8) {
        switchTo("walk-to-side", false, false);
      } else {
        switchTo("walk-away", true, false);
      }
    }

    if (input.steppingInto && !lastSteppingInto) {
      triggerTap();
    }
    lastSteppingInto = input.steppingInto;

    const u = input.descent;

    // Floor-lock hysteresis: once Isaac arrives on the project floor (u >= 0.90),
    // keep him locked in sideways floor stance so scrolling/flicking on the floor never turns him back to walking.
    // Only unlock if the user deliberately returns all the way to the entrance (u < 0.15).
    if (u >= 0.9) {
      floorLocked = true;
    } else if (u < 0.15) {
      floorLocked = false;
    }

    // PHASE 1 (u < 0.80 and not floor-locked): 1-to-1 floor-distance scrubbed walk down the walkway
    if (!floorLocked && u < 0.8) {
      if (activeId !== "walk-away") {
        switchTo("walk-away", false, false);
        lastScrubbedTime["walk-away"] = -1;
      }
      const walkedMeters = Math.max(0, 12.2 - input.avatarZ);
      const stridePhase = ((walkedMeters / 1.45) % 1 + 1) % 1;
      seekScrubbed("walk-away", stridePhase);
      return;
    }

    // PHASE 2 (0.80 <= u < 0.90 and not floor-locked): 1-to-1 scroll-scrubbed Arrival Turn on the Arrival Ring
    if (!floorLocked && u < 0.9) {
      if (activeId !== "walk-to-side") {
        switchTo("walk-to-side", false, false);
        lastScrubbedTime["walk-to-side"] = -1;
      }
      const turnPhase = Math.max(0, Math.min(1, (u - 0.8) / 0.1));
      seekScrubbed("walk-to-side", turnPhase);
      return;
    }

    // PHASE 3 (u >= 0.90 or floorLocked): 1-to-1 mouse-scrubbed sideways hand scroll + crisp card tap
    if (activeId === "side-tap") {
      const v = clips["side-tap"];
      if (v.paused && isClipDecoded("side-tap")) {
        v.play().catch(() => {});
      }
      return;
    }

    if (activeId !== "side-scroll") {
      switchTo("side-scroll", false, false);
      lastScrubbedTime["side-scroll"] = -1;
    }
    // 1-to-1 lock: Isaac's hand moves forward/backward in exact lockstep with continuousIndex (your mouse scroll)
    // and stops instantly the millisecond your scroll stops.
    const swipePhase = ((input.continuousIndex * 0.65) % 1 + 1) % 1;
    seekScrubbed("side-scroll", swipePhase);
  };

  // Once a clip has ever decoded a frame (readyMap[id]), keep returning it even if
  // readyState momentarily dips to 1 during a loop wrap or seek — GPU VideoTexture holds
  // its last decoded frame seamlessly instead of flashing back to walk-away.
  const hasEverDecoded = (id: AvatarClipId): boolean =>
    !prefersReducedMotion && readyMap[id] && clips[id].videoWidth > 0;

  const getActiveVideo = (): HTMLVideoElement | null => {
    if (hasEverDecoded(activeId)) {
      lastDecodedId = activeId;
      return clips[activeId];
    }
    if (floorLocked) {
      if (hasEverDecoded("side-scroll")) return clips["side-scroll"];
      if (hasEverDecoded("side-tap")) return clips["side-tap"];
      return null;
    }
    if (hasEverDecoded(lastDecodedId)) {
      return clips[lastDecodedId];
    }
    if (hasEverDecoded("walk-away")) {
      return clips["walk-away"];
    }
    return null;
  };

  const getActiveClipId = (): AvatarClipId => {
    if (hasEverDecoded(activeId)) return activeId;
    if (floorLocked) {
      if (hasEverDecoded("side-scroll")) return "side-scroll";
      if (hasEverDecoded("side-tap")) return "side-tap";
      return activeId;
    }
    if (hasEverDecoded(lastDecodedId)) return lastDecodedId;
    return "walk-away";
  };

  const getActiveAspect = (): number => {
    const v = getActiveVideo();
    if (v && v.videoWidth > 0 && v.videoHeight > 0) {
      return v.videoWidth / v.videoHeight;
    }
    return VIDEO_AVATAR_ASPECT;
  };

  const getActiveFootOffsetX = (): number => CLIP_FOOT_OFFSET_X[getActiveClipId()] ?? 0;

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
    getActiveClipId,
    getActiveVideo,
    getActiveAspect,
    getActiveFootOffsetX,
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
