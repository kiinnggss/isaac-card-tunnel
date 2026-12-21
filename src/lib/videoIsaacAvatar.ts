import * as THREE from "three";
import { WALKWAY_START_Z } from "./tunnelMath";
import { gallerySound } from "./sound";

/**
 * Pure transparent WebP sprite-sheet avatar rig (ZERO <video> elements).
 * Works natively on iPhone Safari, Chrome iOS, Android Chrome, and Desktop:
 * - Zero iOS WebM black-box bug
 * - Zero mobile hardware video decoder limits or blank-white-screen WebKit crashes
 * - Zero autoplay/gesture blocks and 0.00ms GPU UV frame switching (zero sliding/lag)
 *
 * Layout: 2 transparent WebP sheets (1792x1600 each, 8 cols x 4 rows = 32 cells of 224x400):
 * - Sheet 0: frames 0..15  = walk-away (16f), frames 16..31 = walk-to-side (16f)
 * - Sheet 1: frames 32..51 = side-scroll (20f), frames 52..63 = side-tap (12f)
 */
export const SPRITE_COLS = 8;
export const SPRITE_ROWS = 4;
export const SPRITE_CELL_W = 224;
export const SPRITE_CELL_H = 400;
export const SPRITE_FRAMES_PER_SHEET = SPRITE_COLS * SPRITE_ROWS;

export const VIDEO_AVATAR_ASPECT = SPRITE_CELL_W / SPRITE_CELL_H;
export const VIDEO_HEAD_TOP_V = 32 / 1072;
export const VIDEO_FEET_V = 1044 / 1072;
export const VIDEO_VISIBLE_H_FRAC = VIDEO_FEET_V - VIDEO_HEAD_TOP_V;

export const SPRITE_SHEET_URLS = [
  "./models/isaac-sheet-0.webp",
  "./models/isaac-sheet-1.webp",
] as const;

export type AvatarClipId = "walk-away" | "walk-to-side" | "side-scroll" | "side-tap";

const CLIP_RANGES: Record<AvatarClipId, { start: number; count: number }> = {
  "walk-away": { start: 0, count: 16 },
  "walk-to-side": { start: 16, count: 16 },
  "side-scroll": { start: 32, count: 20 },
  "side-tap": { start: 52, count: 12 },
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

export interface SpriteFrameInfo {
  sheetIndex: 0 | 1;
  col: number;
  row: number;
  image: HTMLImageElement;
  footOffsetX: number;
  clipId: AvatarClipId;
}

export interface VideoIsaacRig {
  poster: HTMLImageElement;
  sheets: [HTMLImageElement, HTMLImageElement];
  isSheetReady: (idx: 0 | 1) => boolean;
  isPosterReady: () => boolean;
  /** Advance deterministic 3-phase avatar state machine. */
  update: (input: AvatarMotionInput) => void;
  /** Trigger the crisp sideways tap gesture when a card is tapped/opened. */
  triggerTap: () => void;
  /** Returns active sprite sheet + cell coordinates if loaded, else null (caller falls back to poster). */
  getFrameInfo: () => SpriteFrameInfo | null;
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

  const sheetReady: [boolean, boolean] = [false, false];
  const makeSheet = (idx: 0 | 1) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        sheetReady[idx] = true;
      }
    };
    img.src = SPRITE_SHEET_URLS[idx];
    return img;
  };
  const sheets: [HTMLImageElement, HTMLImageElement] = [makeSheet(0), makeSheet(1)];

  let activeId: AvatarClipId = "walk-away";
  let activeFrame = 0;
  let hasInitialized = false;
  let lastSteppingInto = false;
  let floorLocked = false;
  let tapElapsed = -1;
  let lastFootHalfStep = -1;
  let arrivalStepPlayed = false;
  let lastScrollSoundIndex = 0;
  const TAP_DURATION = 0.85; // 12 frames at ~14 fps

  const setClipPhase = (id: AvatarClipId, normalizedPhase: number) => {
    activeId = id;
    const range = CLIP_RANGES[id];
    const clamped = Math.max(0, Math.min(0.9999, normalizedPhase));
    activeFrame = range.start + Math.floor(clamped * range.count);
  };

  const triggerTap = () => {
    if (prefersReducedMotion) return;
    if (activeId === "side-scroll" || activeId === "side-tap" || floorLocked) {
      tapElapsed = 0;
      activeId = "side-tap";
      activeFrame = CLIP_RANGES["side-tap"].start;
    }
  };

  const update = (input: AvatarMotionInput) => {
    const dt = Math.max(0.001, Math.min(0.1, input.dt));

    if (!hasInitialized) {
      hasInitialized = true;
      lastSteppingInto = input.steppingInto;
      if (input.descent >= 0.9) {
        floorLocked = true;
        setClipPhase("side-scroll", 0);
      } else if (input.descent >= 0.8) {
        setClipPhase("walk-to-side", (input.descent - 0.8) / 0.1);
      } else {
        setClipPhase("walk-away", 0);
      }
    }

    if (input.steppingInto && !lastSteppingInto) {
      triggerTap();
    }
    lastSteppingInto = input.steppingInto;

    if (prefersReducedMotion) {
      if (input.descent >= 0.9) {
        setClipPhase("side-scroll", 0);
      } else {
        setClipPhase("walk-away", 0);
      }
      return;
    }

    const u = input.descent;

    // Floor-lock hysteresis: once Isaac arrives on the project floor (u >= 0.90),
    // keep him locked in sideways stance so browsing never flips him back to walking.
    if (u >= 0.9) {
      floorLocked = true;
    } else if (u < 0.15) {
      floorLocked = false;
      tapElapsed = -1;
    }

    // PHASE 1 (u < 0.80): 1-to-1 floor-distance locked walk down the walkway (1.65m per 2-step stride cycle)
    if (!floorLocked && u < 0.8) {
      tapElapsed = -1;
      arrivalStepPlayed = false;
      const walkedMeters = Math.max(0, WALKWAY_START_Z - input.avatarZ);
      const halfStepIndex = Math.floor((walkedMeters + 0.35) / 0.825);
      if (walkedMeters > 0.15 && halfStepIndex !== lastFootHalfStep) {
        if (lastFootHalfStep >= 0) {
          const depth = Math.min(1, Math.max(0, u / 0.8));
          gallerySound.playFootstep(halfStepIndex % 2 === 0 ? "left" : "right", depth);
        }
        lastFootHalfStep = halfStepIndex;
      }
      const stridePhase = ((walkedMeters / 1.65) % 1 + 1) % 1;
      setClipPhase("walk-away", stridePhase);
      return;
    }

    // PHASE 2 (0.80 <= u < 0.90): smooth Arrival Turn on the Arrival Ring
    if (!floorLocked && u < 0.9) {
      tapElapsed = -1;
      if (!arrivalStepPlayed && lastFootHalfStep >= 0) {
        arrivalStepPlayed = true;
        gallerySound.playFootstep(lastFootHalfStep % 2 === 0 ? "right" : "left", 1, true);
      }
      const turnPhase = Math.max(0, Math.min(1, (u - 0.8) / 0.1));
      setClipPhase("walk-to-side", turnPhase);
      return;
    }

    // PHASE 3 (u >= 0.90 or floorLocked): crisp tap or 1-to-1 mouse/touch scrubbed hand scroll
    if (tapElapsed >= 0) {
      tapElapsed += dt;
      if (tapElapsed >= TAP_DURATION) {
        tapElapsed = -1;
      } else {
        setClipPhase("side-tap", tapElapsed / TAP_DURATION);
        return;
      }
    }

    const scrollDelta = input.continuousIndex - lastScrollSoundIndex;
    if (Math.abs(scrollDelta) >= 0.32) {
      gallerySound.playCardScroll(scrollDelta > 0 ? 1 : -1, Math.min(1, Math.abs(scrollDelta) * 1.4));
      lastScrollSoundIndex = input.continuousIndex;
    }

    const swipePhase = ((input.continuousIndex * 0.45) % 1 + 1) % 1;
    setClipPhase("side-scroll", swipePhase);
  };

  const isSheetReady = (idx: 0 | 1): boolean => sheetReady[idx];
  const isPosterReady = (): boolean => posterReady && poster.naturalWidth > 0;

  const getFrameInfo = (): SpriteFrameInfo | null => {
    const sheetIndex: 0 | 1 = activeFrame < SPRITE_FRAMES_PER_SHEET ? 0 : 1;
    if (!sheetReady[sheetIndex]) {
      // If sheet 1 is still loading right when arriving on floor, hold sheet 0's final sideways pose (frame 31)
      if (sheetIndex === 1 && sheetReady[0]) {
        const local = 31;
        return {
          sheetIndex: 0,
          col: local % SPRITE_COLS,
          row: Math.floor(local / SPRITE_COLS),
          image: sheets[0],
          footOffsetX: CLIP_FOOT_OFFSET_X["walk-to-side"],
          clipId: "walk-to-side",
        };
      }
      return null;
    }
    const localIdx = activeFrame - sheetIndex * SPRITE_FRAMES_PER_SHEET;
    return {
      sheetIndex,
      col: localIdx % SPRITE_COLS,
      row: Math.floor(localIdx / SPRITE_COLS),
      image: sheets[sheetIndex],
      footOffsetX: CLIP_FOOT_OFFSET_X[activeId] ?? 0,
      clipId: activeId,
    };
  };

  const dispose = () => {
    sheets[0].src = "";
    sheets[1].src = "";
    poster.src = "";
  };

  return {
    poster,
    sheets,
    isSheetReady,
    isPosterReady,
    update,
    triggerTap,
    getFrameInfo,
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
