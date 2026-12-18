import * as THREE from "three";

/**
 * Single universal stacked-alpha H.264 MP4 avatar atlas (`public/models/isaac-atlas.mp4`).
 * - Top half (480x858): RGB color of Isaac (head top at y=32/1072, sneaker soles at y=1044/1072)
 * - Bottom half (480x858): Grayscale alpha matte (decoded on GPU via ShaderMaterial / Canvas 2D)
 *
 * Packing all 4 phases into ONE H.264 main@4.0 (+faststart, -g 2) file fixes:
 * - iOS Safari & Chrome iOS black-box bug (WebKit ignores VP9 WebM alpha)
 * - Mid-range Android decoder limits (1 hardware H.264 decoder instead of 4 VP9+alpha decoders)
 * - Instant 1-to-1 mouse/touch scrubbing with zero clip-switch texture swaps.
 */
export const VIDEO_AVATAR_ASPECT = 480 / 858;
export const VIDEO_HEAD_TOP_V = 32 / 1072;
export const VIDEO_FEET_V = 1044 / 1072;
export const VIDEO_VISIBLE_H_FRAC = VIDEO_FEET_V - VIDEO_HEAD_TOP_V;

export const ATLAS_VIDEO_URL = "./models/isaac-atlas.mp4";

export type AvatarClipId = "walk-away" | "walk-to-side" | "side-scroll" | "side-tap";

/** Exact frame-aligned segment windows inside public/models/isaac-atlas.mp4 (24 fps, 172 frames). */
export const ATLAS_SEGMENTS: Record<AvatarClipId, { start: number; end: number }> = {
  "walk-away": { start: 0.0, end: 1.333 },
  "walk-to-side": { start: 1.375, end: 3.166 },
  "side-scroll": { start: 3.2083, end: 5.875 },
  "side-tap": { start: 5.9167, end: 7.125 },
};

/** Horizontal sneaker alignment offset (in world meters) so shoes stay glued to the floor contact shadow across phases. */
export const CLIP_FOOT_OFFSET_X: Record<AvatarClipId, number> = {
  "walk-away": 0,
  "walk-to-side": -0.02,
  "side-scroll": -0.07,
  "side-tap": -0.07,
};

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
  video: HTMLVideoElement;
  getActiveClipId: () => AvatarClipId;
  getActiveVideo: () => HTMLVideoElement | null;
  getActiveAspect: () => number;
  getActiveFootOffsetX: () => number;
  isVideoReady: () => boolean;
  isPosterReady: () => boolean;
  /** Advance deterministic 3-phase avatar state machine with 1-to-1 scroll scrubbing. */
  update: (input: AvatarMotionInput) => void;
  /** Trigger the crisp sideways tap gesture when a card is tapped/opened. */
  triggerTap: () => void;
  /** Returns the decoded stacked-alpha atlas video once ready, or transparent poster before decode. */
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
  let videoReady = false;
  let unlocked = false;

  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.loop = false;
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  video.setAttribute("muted", "");

  let activeId: AvatarClipId = "walk-away";
  let hasInitialized = false;
  let lastSteppingInto = false;
  let floorLocked = false;
  let playingTap = false;
  let lastScrubTime = -1;

  const markReady = () => {
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      videoReady = true;
    }
  };
  video.addEventListener("loadeddata", markReady);
  video.addEventListener("canplay", markReady);
  video.addEventListener("loadedmetadata", markReady);

  // Unlock single H.264 hardware decoder on iOS Safari & mobile Chrome with one silent play/pause
  const unlockVideo = () => {
    if (disposed || prefersReducedMotion || unlocked) return;
    unlocked = true;
    video
      .play()
      .then(() => {
        markReady();
        if (!playingTap && !video.paused) {
          video.pause();
        }
      })
      .catch(() => {
        // Retry on next real user gesture (touchstart / pointerdown)
        unlocked = false;
      });
  };

  if (!prefersReducedMotion) {
    video.src = ATLAS_VIDEO_URL;
    video.load();
    unlockVideo();
    window.addEventListener("touchstart", unlockVideo, { passive: true });
    window.addEventListener("pointerdown", unlockVideo, { passive: true });
    window.addEventListener("wheel", unlockVideo, { passive: true });
    window.addEventListener("keydown", unlockVideo, { passive: true });
  }

  const seekSegment = (id: AvatarClipId, normalizedPhase: number) => {
    activeId = id;
    if (!videoReady || !Number.isFinite(video.duration) || video.duration <= 0.1) return;
    if (!video.paused) video.pause();
    const seg = ATLAS_SEGMENTS[id];
    const clamped = Math.max(0, Math.min(1, normalizedPhase));
    const targetTime = seg.start + clamped * (seg.end - seg.start);
    if (Math.abs(targetTime - lastScrubTime) > 0.012) {
      lastScrubTime = targetTime;
      try {
        video.currentTime = targetTime;
      } catch {
        // Ignore seek before metadata ready
      }
    }
  };

  const triggerTap = () => {
    if (disposed || prefersReducedMotion || !videoReady) return;
    if (activeId !== "side-scroll" && activeId !== "side-tap") return;
    activeId = "side-tap";
    playingTap = true;
    lastScrubTime = -1;
    try {
      video.currentTime = ATLAS_SEGMENTS["side-tap"].start;
    } catch {
      // Ignore seek error
    }
    video.playbackRate = 1.05;
    video.play().catch(() => {
      playingTap = false;
    });
  };

  const update = (input: AvatarMotionInput) => {
    if (disposed || prefersReducedMotion) return;

    if (!hasInitialized) {
      hasInitialized = true;
      lastSteppingInto = input.steppingInto;
      if (input.descent >= 0.9) {
        floorLocked = true;
        activeId = "side-scroll";
      } else if (input.descent >= 0.8) {
        activeId = "walk-to-side";
      } else {
        activeId = "walk-away";
      }
    }

    if (input.steppingInto && !lastSteppingInto) {
      triggerTap();
    }
    lastSteppingInto = input.steppingInto;

    const u = input.descent;

    // Floor-lock hysteresis: once Isaac arrives on the project floor (u >= 0.90),
    // keep him locked in sideways floor stance so scrolling/flicking on the floor never turns him back to walking.
    if (u >= 0.9) {
      floorLocked = true;
    } else if (u < 0.15) {
      floorLocked = false;
      playingTap = false;
    }

    // PHASE 1 (u < 0.80 and not floor-locked): 1-to-1 floor-distance scrubbed walk down the walkway
    if (!floorLocked && u < 0.8) {
      playingTap = false;
      const walkedMeters = Math.max(0, 12.2 - input.avatarZ);
      const stridePhase = ((walkedMeters / 1.45) % 1 + 1) % 1;
      seekSegment("walk-away", stridePhase);
      return;
    }

    // PHASE 2 (0.80 <= u < 0.90 and not floor-locked): 1-to-1 scroll-scrubbed Arrival Turn on the Arrival Ring
    if (!floorLocked && u < 0.9) {
      playingTap = false;
      const turnPhase = Math.max(0, Math.min(1, (u - 0.8) / 0.1));
      seekSegment("walk-to-side", turnPhase);
      return;
    }

    // PHASE 3 (u >= 0.90 or floorLocked): 1-to-1 mouse/touch-scrubbed sideways hand scroll + crisp card tap
    if (playingTap) {
      const tapEnd = ATLAS_SEGMENTS["side-tap"].end;
      if (video.currentTime >= tapEnd - 0.03 || video.ended) {
        playingTap = false;
        if (!video.paused) video.pause();
        lastScrubTime = -1;
      } else {
        if (video.paused && videoReady) {
          video.play().catch(() => {
            playingTap = false;
          });
        }
        return;
      }
    }

    const swipePhase = ((input.continuousIndex * 0.65) % 1 + 1) % 1;
    seekSegment("side-scroll", swipePhase);
  };

  const isVideoReady = (): boolean => !prefersReducedMotion && videoReady && video.videoWidth > 0;
  const isPosterReady = (): boolean => posterReady && poster.naturalWidth > 0;

  const getActiveVideo = (): HTMLVideoElement | null => (isVideoReady() ? video : null);

  const getActiveAspect = (): number => {
    if (isVideoReady()) {
      // Stacked video has 2x height (top RGB + bottom Alpha), so visible half aspect is width / (height / 2)
      return video.videoWidth / (video.videoHeight * 0.5);
    }
    return VIDEO_AVATAR_ASPECT;
  };

  const getActiveFootOffsetX = (): number => CLIP_FOOT_OFFSET_X[activeId] ?? 0;

  const getDrawable = (): HTMLVideoElement | HTMLImageElement | null => {
    if (isVideoReady()) return video;
    if (isPosterReady()) return poster;
    return null;
  };

  const dispose = () => {
    disposed = true;
    window.removeEventListener("touchstart", unlockVideo);
    window.removeEventListener("pointerdown", unlockVideo);
    window.removeEventListener("wheel", unlockVideo);
    window.removeEventListener("keydown", unlockVideo);
    video.pause();
    video.removeAttribute("src");
    video.load();
  };

  return {
    poster,
    video,
    getActiveClipId: () => activeId,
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
