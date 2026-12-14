import * as THREE from "three";

/**
 * Cropped 416x1072 transparent VP9 WebM video sprite of Isaac in his relaxed
 * 3/4 gallery stance (head top at y=32px, sneaker soles planted at y=1044px).
 */
export const VIDEO_AVATAR_ASPECT = 416 / 1072;
export const VIDEO_HEAD_TOP_V = 32 / 1072;
export const VIDEO_FEET_V = 1044 / 1072;
export const VIDEO_VISIBLE_H_FRAC = VIDEO_FEET_V - VIDEO_HEAD_TOP_V;

export interface VideoIsaacSource {
  video: HTMLVideoElement;
  poster: HTMLImageElement;
  isVideoReady: () => boolean;
  isPosterReady: () => boolean;
  getDrawable: () => HTMLVideoElement | HTMLImageElement | null;
  dispose: () => void;
}

export function createVideoIsaacSource(
  prefersReducedMotion = false,
  videoUrl = "./models/isaac-hero.webm",
  posterUrl = "./images/isaac-video-poster.webp"
): VideoIsaacSource {
  const poster = new Image();
  poster.crossOrigin = "anonymous";
  poster.decoding = "async";
  let posterReady = false;
  poster.onload = () => {
    posterReady = true;
  };
  poster.src = posterUrl;

  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.loop = true;
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.setAttribute("playsinline", "");
  video.setAttribute("muted", "");

  let videoReady = false;
  let disposed = false;

  const tryPlay = () => {
    if (disposed || prefersReducedMotion) return;
    if (video.paused) {
      video.play().catch(() => {
        // Browser may require a user gesture before playback starts
      });
    }
  };

  const onCanPlay = () => {
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      videoReady = true;
      tryPlay();
    }
  };

  const onGesture = () => {
    tryPlay();
  };

  video.addEventListener("loadeddata", onCanPlay);
  video.addEventListener("canplay", onCanPlay);
  if (!prefersReducedMotion) {
    window.addEventListener("pointerdown", onGesture, { passive: true });
    window.addEventListener("wheel", onGesture, { passive: true });
    window.addEventListener("keydown", onGesture, { passive: true });
    video.src = videoUrl;
    video.load();
    tryPlay();
  }

  return {
    video,
    poster,
    isVideoReady: () => !prefersReducedMotion && videoReady && video.readyState >= 2 && video.videoWidth > 0,
    isPosterReady: () => posterReady && poster.naturalWidth > 0,
    getDrawable: () => {
      if (!prefersReducedMotion && videoReady && video.readyState >= 2 && video.videoWidth > 0) {
        return video;
      }
      if (posterReady && poster.naturalWidth > 0) {
        return poster;
      }
      return null;
    },
    dispose: () => {
      disposed = true;
      video.removeEventListener("loadeddata", onCanPlay);
      video.removeEventListener("canplay", onCanPlay);
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("wheel", onGesture);
      window.removeEventListener("keydown", onGesture);
      video.pause();
      video.removeAttribute("src");
      video.load();
    },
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
