import * as THREE from "three";
import { gallerySound } from "./sound";

/**
 * Pixel-aligned 416x1072 transparent VP9 WebM sprites of Isaac
 * (head top at y=32px, sneaker soles planted at y=1044px).
 * Both clips share the exact same front-facing neutral keyframe at t = 0:
 * - master: 12s seamless loop (calm stance + up-left card glance + cuff check)
 * - lookRight: 4s one-shot (turns head & shoulders up-right when scrolling the opposite way)
 */
export const VIDEO_AVATAR_ASPECT = 416 / 1072;
export const VIDEO_HEAD_TOP_V = 32 / 1072;
export const VIDEO_FEET_V = 1044 / 1072;
export const VIDEO_VISIBLE_H_FRAC = VIDEO_FEET_V - VIDEO_HEAD_TOP_V;

export type IsaacClipKey = "master" | "lookRight";

const CLIP_URLS: Record<IsaacClipKey, string> = {
  master: "./models/isaac-master.webm",
  lookRight: "./models/isaac-look-right.webm",
};

const CLIP_LOOPS: Record<IsaacClipKey, boolean> = {
  master: true,
  lookRight: false,
};

const CROSSFADE_SEC = 0.14;

export interface ActiveVideoRenderState {
  currentKey: IsaacClipKey;
  current: HTMLVideoElement | HTMLImageElement | null;
  previousKey: IsaacClipKey | null;
  previous: HTMLVideoElement | HTMLImageElement | null;
  blend: number;
  prevOpacity: number;
}

export interface VideoIsaacRig {
  poster: HTMLImageElement;
  videos: Record<IsaacClipKey, HTMLVideoElement>;
  isClipReady: (key: IsaacClipKey) => boolean;
  isPosterReady: () => boolean;
  /** Advance directional gaze: reverse scroll on the floor triggers lookRight, then returns cleanly to master. */
  update: (dt: number, scrollVel: number, onFloor: boolean) => ActiveVideoRenderState;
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
    master: false,
    lookRight: false,
  };

  let disposed = false;
  let currentKey: IsaacClipKey = "master";
  let previousKey: IsaacClipKey | null = null;
  let blendRaw = 1;
  let oneShotElapsed = 0;
  let reverseCooldown = 0;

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

  const videos: Record<IsaacClipKey, HTMLVideoElement> = {
    master: makeVideo("master"),
    lookRight: makeVideo("lookRight"),
  };

  const isClipReady = (key: IsaacClipKey): boolean => {
    const v = videos[key];
    return !prefersReducedMotion && readyMap[key] && v.readyState >= 2 && v.videoWidth > 0;
  };

  const isPosterReady = (): boolean => posterReady && poster.naturalWidth > 0;

  const startClip = (nextKey: IsaacClipKey, startAtZero = true) => {
    if (nextKey === currentKey && !startAtZero) return;
    if (nextKey !== "master" && !isClipReady(nextKey)) return;

    previousKey = currentKey === nextKey ? null : currentKey;
    currentKey = nextKey;
    blendRaw = previousKey ? 0 : 1;
    oneShotElapsed = 0;

    const v = videos[nextKey];
    if (startAtZero) {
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
    videos.master.play().catch(() => {});
  }

  const update = (dt: number, scrollVel: number, onFloor: boolean): ActiveVideoRenderState => {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    reverseCooldown = Math.max(0, reverseCooldown - clampedDt);

    if (!prefersReducedMotion) {
      if (currentKey === "master") {
        // Scrolling to the opposite side (reverse/left on the floor) triggers Isaac's look-right take
        if (onFloor && scrollVel < -0.25 && reverseCooldown <= 0 && isClipReady("lookRight")) {
          reverseCooldown = 0.6;
          gallerySound.playLookTurn();
          startClip("lookRight", true);
        }
      } else if (currentKey === "lookRight") {
        oneShotElapsed += clampedDt;
        const v = videos.lookRight;
        const dur = Number.isFinite(v.duration) && v.duration > 0.5 ? v.duration : 4.0;
        if (v.ended || oneShotElapsed >= dur - 0.12) {
          startClip("master", true);
        }
      }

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
      if (isPosterReady()) return poster;
      return null;
    };

    const currDraw = resolveDrawable(currentKey);
    const prevDraw = previousKey && blendRaw < 0.999 ? resolveDrawable(previousKey) : null;
    const blend = prevDraw ? easeSmoothstep(blendRaw) : 1;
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
    isPosterReady,
    update,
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
