import * as THREE from "three";

/**
 * Pixel-aligned 416x1072 transparent VP9 WebM master loop of Isaac
 * (head top at y=32px, sneaker soles planted at y=1044px).
 * Single unbroken 16-second take: calm spotlight presence -> look left -> cuff check -> look right -> center.
 */
export const VIDEO_AVATAR_ASPECT = 416 / 1072;
export const VIDEO_HEAD_TOP_V = 32 / 1072;
export const VIDEO_FEET_V = 1044 / 1072;
export const VIDEO_VISIBLE_H_FRAC = VIDEO_FEET_V - VIDEO_HEAD_TOP_V;

export const MASTER_VIDEO_URL = "./models/isaac-master.webm";

export interface VideoIsaacRig {
  poster: HTMLImageElement;
  video: HTMLVideoElement;
  isVideoReady: () => boolean;
  isPosterReady: () => boolean;
  /** Returns the live master video once decoded, falling back to the poster image. */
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

  let videoReady = false;
  let disposed = false;

  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.loop = true;
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.setAttribute("playsinline", "");
  video.setAttribute("muted", "");

  const onReady = () => {
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      videoReady = true;
      if (!prefersReducedMotion) {
        video.play().catch(() => {});
      }
    }
  };
  video.addEventListener("loadeddata", onReady);
  video.addEventListener("canplay", onReady);

  if (!prefersReducedMotion) {
    video.src = MASTER_VIDEO_URL;
    video.load();
  }

  const onGesture = () => {
    if (disposed || prefersReducedMotion) return;
    if (video.paused && videoReady) {
      video.play().catch(() => {});
    }
  };

  if (!prefersReducedMotion) {
    window.addEventListener("pointerdown", onGesture, { passive: true });
    window.addEventListener("wheel", onGesture, { passive: true });
    window.addEventListener("keydown", onGesture, { passive: true });
    video.play().catch(() => {});
  }

  const isVideoReady = (): boolean =>
    !prefersReducedMotion && videoReady && video.readyState >= 2 && video.videoWidth > 0;

  const isPosterReady = (): boolean => posterReady && poster.naturalWidth > 0;

  const getDrawable = (): HTMLVideoElement | HTMLImageElement | null => {
    if (isVideoReady()) return video;
    if (isPosterReady()) return poster;
    return null;
  };

  const dispose = () => {
    disposed = true;
    window.removeEventListener("pointerdown", onGesture);
    window.removeEventListener("wheel", onGesture);
    window.removeEventListener("keydown", onGesture);
    video.pause();
    video.removeAttribute("src");
    video.load();
  };

  return {
    poster,
    video,
    isVideoReady,
    isPosterReady,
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
