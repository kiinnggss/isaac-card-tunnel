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

const LOOPING_CLIPS = new Set<AvatarClipId>(["walk-away", "side-scroll"]);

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
  let lastAvatarZ = 12.2;
  let lastIndex = 0;
  let lastSteppingInto = false;
  let walkHoldTimer = 0;
  let scrollHoldTimer = 0;
  let lastScrubbedTurnTime = -1;
  let floorLocked = false;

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
    switchTo("side-scroll", false, scrollHoldTimer > 0);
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

    const dt = Math.max(0.001, Math.min(0.1, input.dt));
    if (!hasInitialized) {
      hasInitialized = true;
      lastAvatarZ = input.avatarZ;
      lastIndex = input.continuousIndex;
      lastSteppingInto = input.steppingInto;
      if (input.descent >= 0.9) {
        floorLocked = true;
        switchTo("side-scroll", true, false);
      } else if (input.descent >= 0.8) {
        switchTo("walk-to-side", false, false);
      } else {
        switchTo("walk-away", true, false);
      }
      return;
    }

    const dZ = input.avatarZ - lastAvatarZ; // negative when walking forward into gallery
    const walkSpeed = Math.abs(dZ) / dt; // meters per second
    const dIndex = input.continuousIndex - lastIndex;
    const indexVel = Math.abs(dIndex) / dt;

    if (input.steppingInto && !lastSteppingInto) {
      triggerTap();
    }

    lastAvatarZ = input.avatarZ;
    lastIndex = input.continuousIndex;
    lastSteppingInto = input.steppingInto;

    if (walkSpeed > 0.08) {
      walkHoldTimer = 0.18;
    } else {
      walkHoldTimer = Math.max(0, walkHoldTimer - dt);
    }

    if (indexVel > 0.05) {
      scrollHoldTimer = 0.3;
    } else {
      scrollHoldTimer = Math.max(0, scrollHoldTimer - dt);
    }

    const u = input.descent;

    // Floor-lock hysteresis: once Isaac arrives on the project floor (u >= 0.90),
    // keep him locked in sideways floor stance so scrolling/flicking on the floor never turns him back to walking.
    // Only unlock if the user deliberately returns all the way to the entrance (u < 0.15).
    if (u >= 0.9) {
      floorLocked = true;
    } else if (u < 0.15) {
      floorLocked = false;
    }

    // PHASE 1 (u < 0.80 and not floor-locked): Stride-locked back-view walk along the mapped walkway
    if (!floorLocked && u < 0.8) {
      if (activeId !== "walk-away") {
        switchTo("walk-away", false, walkHoldTimer > 0);
      }
      const v = clips["walk-away"];
      if (walkHoldTimer > 0 && isClipDecoded("walk-away")) {
        if (dZ < -0.0005) {
          // Walking forward down the trail: lock stride rate to floor speed (~1.45m per step cycle)
          shouldHoldPaused = false;
          v.playbackRate = Math.min(2.2, Math.max(0.55, walkSpeed / 1.45));
          if (v.paused) v.play().catch(() => {});
        } else if (dZ > 0.0005 && Number.isFinite(v.duration) && v.duration > 0.1) {
          // Walking backward up the trail: gently scrub stride in reverse instead of forward moonwalking
          shouldHoldPaused = true;
          if (!v.paused) v.pause();
          const stepBack = (walkSpeed / 1.45) * dt;
          let nextT = v.currentTime - stepBack;
          if (nextT < 0) nextT += v.duration;
          try {
            v.currentTime = nextT;
          } catch {
            // Ignore seek failure
          }
        }
      } else {
        shouldHoldPaused = true;
        if (!v.paused) v.pause();
      }
      return;
    }

    // PHASE 2 (0.80 <= u < 0.90 and not floor-locked): Zero-translation Arrival Turn scrubbed 1:1 to scroll progress
    if (!floorLocked && u < 0.9) {
      if (activeId !== "walk-to-side") {
        switchTo("walk-to-side", false, false);
        lastScrubbedTurnTime = -1;
      }
      const v = clips["walk-to-side"];
      shouldHoldPaused = true;
      if (!v.paused) v.pause();
      if (isClipDecoded("walk-to-side") && Number.isFinite(v.duration) && v.duration > 0.1) {
        const turnT = Math.max(0, Math.min(1, (u - 0.8) / 0.1));
        const targetTime = turnT * (v.duration - 0.04);
        if (Math.abs(targetTime - lastScrubbedTurnTime) > 0.015) {
          lastScrubbedTurnTime = targetTime;
          try {
            v.currentTime = targetTime;
          } catch {
            // Ignore seek failure
          }
        }
      }
      return;
    }

    // PHASE 3 (u >= 0.90): Sideways floor deck browsing + crisp card tap
    if (activeId === "side-tap") {
      const v = clips["side-tap"];
      if (v.paused && isClipDecoded("side-tap")) {
        v.play().catch(() => {});
      }
      return;
    }

    if (activeId !== "side-scroll") {
      switchTo("side-scroll", false, scrollHoldTimer > 0);
    }
    const v = clips["side-scroll"];
    if (scrollHoldTimer > 0 && isClipDecoded("side-scroll")) {
      shouldHoldPaused = false;
      v.playbackRate = Math.min(1.75, Math.max(0.85, 0.9 + indexVel * 0.55));
      if (v.paused) v.play().catch(() => {});
    } else {
      shouldHoldPaused = true;
      if (!v.paused) v.pause();
    }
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
