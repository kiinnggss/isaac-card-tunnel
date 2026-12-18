import * as THREE from "three";
import type { TunnelProject } from "../data/portfolio";
import { createProjectCardTextures } from "./cardTextures";
import { FLOOR_WORLD_RADIUS, createArchitecturalFloorCanvas } from "./floorMapTexture";
import {
  VIDEO_AVATAR_ASPECT,
  VIDEO_FEET_V,
  VIDEO_VISIBLE_H_FRAC,
  createVideoIsaacRig,
} from "./videoIsaacAvatar";
import { gallerySound } from "./sound";
import {
  CARD_H,
  CARD_W,
  SPOT_H,
  SPOT_W,
  buildWallSlots,
  computeTunnelFrame,
  concaveCardPoint,
  createTunnelFrame,
  isDetachedSlot,
  type TunnelInput,
} from "./tunnelMath";

/**
 * Software 3D renderer for browsers where WebGL2 is unavailable or blocked.
 * Uses THREE's CPU-side camera and matrix math, then draws the same scene
 * (floor pool, 104-card concave wall, lifted card, Isaac figure) with Canvas 2D
 * perspective-subdivided textured triangles.
 */

export interface Canvas2DTunnelState extends TunnelInput {
  projects: TunnelProject[];
  steppingInto?: boolean;
  onSelectProject: (index: number) => void;
  onStepInside: (project: TunnelProject) => void;
}

const NEAR = 0.3;
const FLOOR_RADIUS = FLOOR_WORLD_RADIUS;

function createFloorCanvas(): HTMLCanvasElement {
  return createArchitecturalFloorCanvas(1024);
}

// --- Isaac figure as projected capsules / spheres (avatar-local, faces -Z, feet at y = 0) ---
interface BodyPart {
  a: [number, number, number];
  b?: [number, number, number];
  r: number;
  color: string;
  head?: boolean;
  upper?: boolean;
  /** Subtle directional sheen strength (kept low on dark suit panels so joints stay seamless) */
  sheen?: number;
}

const NAVY = "#1a2338";
const JACKET_TRIM = "#141b2d";
const SHIRT = "#f1efe9";
const SKIN = "#5c3624";
const HAIR = "#171514";
const SHOE = "#f2f0eb";
const DARK = "#121214";

const BODY_PARTS: BodyPart[] = [
  // Legs and white sneakers
  { a: [-0.115, 0.1, 0], b: [-0.115, 0.88, 0], r: 0.086, color: JACKET_TRIM, sheen: 0.04 },
  { a: [0.115, 0.1, 0], b: [0.115, 0.88, 0], r: 0.086, color: JACKET_TRIM, sheen: 0.04 },
  { a: [-0.115, 0.055, 0.04], b: [-0.115, 0.055, -0.2], r: 0.058, color: SHOE, sheen: 0.06 },
  { a: [0.115, 0.055, 0.04], b: [0.115, 0.055, -0.2], r: 0.058, color: SHOE, sheen: 0.06 },
  // Tailored suit jacket body (continuous silhouette without bright waist seam)
  { a: [-0.11, 0.9, 0], b: [-0.14, 1.5, 0], r: 0.125, color: NAVY, upper: true, sheen: 0.03 },
  { a: [0.11, 0.9, 0], b: [0.14, 1.5, 0], r: 0.125, color: NAVY, upper: true, sheen: 0.03 },
  { a: [0, 0.92, 0], b: [0, 1.5, 0], r: 0.175, color: NAVY, upper: true, sheen: 0.02 },
  { a: [-0.23, 1.52, 0], b: [0.23, 1.52, 0], r: 0.105, color: NAVY, upper: true, sheen: 0.05 },
  // Shirt V, lapels, and tie on the front (-Z)
  { a: [0, 1.5, -0.12], b: [0, 1.38, -0.15], r: 0.055, color: SHIRT, upper: true, sheen: 0.05 },
  { a: [-0.07, 1.5, -0.15], b: [-0.03, 1.32, -0.17], r: 0.025, color: JACKET_TRIM, upper: true, sheen: 0.02 },
  { a: [0.07, 1.5, -0.15], b: [0.03, 1.32, -0.17], r: 0.025, color: JACKET_TRIM, upper: true, sheen: 0.02 },
  { a: [0, 1.46, -0.18], b: [0, 1.25, -0.18], r: 0.022, color: DARK, upper: true, sheen: 0.02 },
  // Arms and hands
  { a: [-0.285, 1.49, 0], b: [-0.315, 1.03, -0.01], r: 0.064, color: NAVY, upper: true, sheen: 0.04 },
  { a: [0.285, 1.49, 0], b: [0.315, 1.03, -0.01], r: 0.064, color: NAVY, upper: true, sheen: 0.04 },
  { a: [-0.318, 0.96, -0.015], r: 0.052, color: SKIN, upper: true, sheen: 0.06 },
  { a: [0.318, 0.96, -0.015], r: 0.052, color: SKIN, upper: true, sheen: 0.06 },
  // Collar, neck, head, cropped hair, sunglasses
  { a: [0, 1.62, 0], r: 0.095, color: SHIRT, upper: true, sheen: 0.05 },
  { a: [0, 1.64, 0], b: [0, 1.74, 0], r: 0.068, color: SKIN, upper: true, head: true, sheen: 0.04 },
  { a: [0, 1.85, 0], r: 0.148, color: SKIN, upper: true, head: true, sheen: 0.07 },
  { a: [0, 1.885, 0.02], r: 0.14, color: HAIR, upper: true, head: true, sheen: 0.04 },
  { a: [-0.052, 1.86, -0.142], r: 0.028, color: DARK, upper: true, head: true, sheen: 0.08 },
  { a: [0.052, 1.86, -0.142], r: 0.028, color: DARK, upper: true, head: true, sheen: 0.08 },
];

interface HitPoly {
  kind: "wall" | "spotlight";
  projectIndex: number;
  poly: number[];
}

function pointInPolygon(x: number, y: number, poly: number[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i];
    const yi = poly[i + 1];
    const xj = poly[j];
    const yj = poly[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Draws one affine-mapped textured triangle, expanded ~0.7px to hide seams. */
function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  imgW: number,
  imgH: number,
  x0: number, y0: number, x1: number, y1: number, x2: number, y2: number,
  u0: number, v0: number, u1: number, v1: number, u2: number, v2: number
) {
  const du1 = u1 - u0;
  const dv1 = v1 - v0;
  const du2 = u2 - u0;
  const dv2 = v2 - v0;
  const det = du1 * dv2 - du2 * dv1;
  if (Math.abs(det) < 1e-6) return;

  const cx = (x0 + x1 + x2) / 3;
  const cy = (y0 + y1 + y2) / 3;
  const grow = (x: number, y: number): [number, number] => {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy) || 1;
    return [x + (dx / d) * 1.15, y + (dy / d) * 1.15];
  };
  const [ex0, ey0] = grow(x0, y0);
  const [ex1, ey1] = grow(x1, y1);
  const [ex2, ey2] = grow(x2, y2);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ex0, ey0);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.clip();

  const dx1 = x1 - x0;
  const dy1 = y1 - y0;
  const dx2 = x2 - x0;
  const dy2 = y2 - y0;
  const a = (dx1 * dv2 - dx2 * dv1) / det;
  const b = (dy1 * dv2 - dy2 * dv1) / det;
  const c = (dx2 * du1 - dx1 * du2) / det;
  const d = (dy2 * du1 - dy1 * du2) / det;
  const e = x0 - a * u0 - c * v0;
  const f = y0 - b * u0 - d * v0;
  ctx.transform(a, b, c, d, e, f);

  // Only sample the texture region this triangle covers
  const pad = 2;
  const sx = Math.max(0, Math.floor(Math.min(u0, u1, u2) - pad));
  const sy = Math.max(0, Math.floor(Math.min(v0, v1, v2) - pad));
  const ex = Math.min(imgW, Math.ceil(Math.max(u0, u1, u2) + pad));
  const ey = Math.min(imgH, Math.ceil(Math.max(v0, v1, v2) + pad));
  if (ex > sx && ey > sy) {
    ctx.drawImage(img, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
  }
  ctx.restore();
}

export function mountCanvas2DTunnel(
  container: HTMLDivElement,
  getState: () => Canvas2DTunnelState
): () => void {
  const canvas = document.createElement("canvas");
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.setAttribute("aria-hidden", "true");
  container.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    container.removeChild(canvas);
    return () => {};
  }

  const projects = getState().projects;
  const textures = createProjectCardTextures(projects, 1);
  const images = textures.map((t) => t.image as HTMLCanvasElement);
  const floorCanvas = createFloorCanvas();
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const videoRig = createVideoIsaacRig(prefersReducedMotion);

  const camera = new THREE.PerspectiveCamera(68, 1, NEAR, 120);
  const floorNode = new THREE.Object3D();
  floorNode.rotation.x = -Math.PI / 2;
  floorNode.updateMatrixWorld(true);
  const ring = new THREE.Object3D();
  const slots = buildWallSlots(projects.length);
  const cardNodes = slots.map((slot) => {
    const node = new THREE.Object3D();
    node.position.copy(slot.position);
    node.rotation.order = "YXZ";
    node.rotation.y = -slot.theta;
    node.rotation.x = slot.tiltX;
    ring.add(node);
    return node;
  });
  const spotNode = new THREE.Object3D();
  spotNode.rotation.order = "YXZ";
  const avatarNode = new THREE.Object3D();

  // Precompute local grid points per card resolution so the per-frame work is just matrix math
  const localGridCache = new Map<string, Float32Array>();
  const getLocalGrid = (nx: number, ny: number, radius: number, concave: boolean, w: number, h: number) => {
    const key = `${nx}x${ny}:${radius}:${concave ? 1 : 0}:${w}:${h}`;
    let grid = localGridCache.get(key);
    if (!grid) {
      grid = new Float32Array((nx + 1) * (ny + 1) * 3);
      const v = new THREE.Vector3();
      let k = 0;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const lx = -w / 2 + (w * i) / nx;
          const ly = h / 2 - (h * j) / ny;
          if (concave) concaveCardPoint(lx, ly, radius, v);
          else v.set(lx, ly, 0);
          grid[k++] = v.x;
          grid[k++] = v.y;
          grid[k++] = v.z;
        }
      }
      localGridCache.set(key, grid);
    }
    return grid;
  };

  const frame = createTunnelFrame();
  let width = 1;
  let height = 1;
  let dpr = 1;
  let focal = 1;
  let hitPolys: HitPoly[] = [];

  const handleResize = () => {
    width = Math.max(1, container.clientWidth || window.innerWidth);
    height = Math.max(1, container.clientHeight || window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2.0);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  };
  handleResize();
  window.addEventListener("resize", handleResize);
  const resizeObserver =
    typeof ResizeObserver !== "undefined" ? new ResizeObserver(handleResize) : null;
  resizeObserver?.observe(container);

  // Scratch buffers
  const camMat = new THREE.Matrix4();
  const tmp = new THREE.Vector3();
  let camPts = new Float32Array(9 * 6 * 3);
  let scrPts = new Float32Array(9 * 6 * 2);

  const projectX = (x: number, z: number) => width / 2 + (x / -z) * focal;
  const projectY = (y: number, z: number) => height / 2 - (y / -z) * focal;

  /** Clip a camera-space polygon against the near plane and fill it in screen space. */
  const fillCameraPolygon = (pts: number[][], style: string) => {
    const clipped: number[][] = [];
    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i];
      const prev = pts[(i + pts.length - 1) % pts.length];
      const curIn = cur[2] <= -NEAR;
      const prevIn = prev[2] <= -NEAR;
      if (curIn !== prevIn) {
        const t = (-NEAR - prev[2]) / (cur[2] - prev[2]);
        clipped.push([
          prev[0] + (cur[0] - prev[0]) * t,
          prev[1] + (cur[1] - prev[1]) * t,
          -NEAR,
        ]);
      }
      if (curIn) clipped.push(cur);
    }
    if (clipped.length < 3) return;
    ctx.beginPath();
    clipped.forEach((p, i) => {
      const sx = projectX(p[0], p[2]);
      const sy = projectY(p[1], p[2]);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.closePath();
    ctx.fillStyle = style;
    ctx.fill();
  };

  const floorRing = (cx: number, cz: number, rx: number, rz: number, angle: number, segments: number) => {
    const pts: number[][] = [];
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    for (let s = 0; s < segments; s++) {
      const t = (s / segments) * Math.PI * 2;
      const lx = Math.cos(t) * rx;
      const lz = Math.sin(t) * rz;
      tmp.set(cx + lx * ca - lz * sa, 0, cz + lx * sa + lz * ca);
      tmp.applyMatrix4(camera.matrixWorldInverse);
      pts.push([tmp.x, tmp.y, tmp.z]);
    }
    return pts;
  };

  const drawFloor = () => {
    // Draw the full-rotunda architectural floor map (with mapped directional walkway & rings) as a 14x14 3D plane
    drawCard(floorNode, floorCanvas, FLOOR_RADIUS * 2, FLOOR_RADIUS * 2, 1, false, 1, false, 14);

    // Subtle soft cast shadow moving with Isaac along his walkway path
    const ax = frame.avatarPos.x;
    const az = frame.avatarPos.z;
    const shadowAngle = Math.atan2(-0.55, -0.5);
    fillCameraPolygon(floorRing(ax - 0.2, az - 0.22, 0.72, 0.34, shadowAngle, 28), "rgba(0,0,0,0.08)");
    fillCameraPolygon(floorRing(ax - 0.14, az - 0.16, 0.52, 0.25, shadowAngle, 24), "rgba(0,0,0,0.11)");
    fillCameraPolygon(floorRing(ax - 0.08, az - 0.09, 0.34, 0.17, shadowAngle, 20), "rgba(0,0,0,0.15)");
  };

  /**
   * Transforms a card grid into camera and screen space, then draws it as
   * textured triangles. Returns the screen outline when fully in front of the camera.
   */
  const drawCard = (
    node: THREE.Object3D,
    img: HTMLCanvasElement,
    w: number,
    h: number,
    radius: number,
    concave: boolean,
    alpha: number,
    forceDense: boolean,
    fixedGrid?: number
  ): number[] | null => {
    camMat.multiplyMatrices(camera.matrixWorldInverse, node.matrixWorld);

    // Visibility and level-of-detail from the 4 corners
    let anyFront = false;
    let anyBehind = false;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let c = 0; c < 4; c++) {
      const lx = c % 2 === 0 ? -w / 2 : w / 2;
      const ly = c < 2 ? h / 2 : -h / 2;
      if (concave) concaveCardPoint(lx, ly, radius, tmp);
      else tmp.set(lx, ly, 0);
      tmp.applyMatrix4(camMat);
      if (tmp.z <= -NEAR) {
        anyFront = true;
        const sx = projectX(tmp.x, tmp.z);
        const sy = projectY(tmp.y, tmp.z);
        minX = Math.min(minX, sx);
        maxX = Math.max(maxX, sx);
        minY = Math.min(minY, sy);
        maxY = Math.max(maxY, sy);
      } else {
        anyBehind = true;
      }
    }
    if (!anyFront) return null;
    if (!anyBehind && (maxX < 0 || minX > width || maxY < 0 || minY > height)) return null;

    const size = anyBehind ? 9999 : Math.max(maxX - minX, maxY - minY);
    let nx = 1;
    let ny = 1;
    if (fixedGrid) {
      nx = fixedGrid;
      ny = fixedGrid;
    } else if (forceDense || size > 620) {
      nx = 8;
      ny = 5;
    } else if (size > 260) {
      nx = 5;
      ny = 3;
    } else if (size > 90) {
      nx = 3;
      ny = 2;
    }

    const grid = getLocalGrid(nx, ny, radius, concave, w, h);
    const count = (nx + 1) * (ny + 1);
    if (camPts.length < count * 3) {
      camPts = new Float32Array(count * 3);
      scrPts = new Float32Array(count * 2);
    }
    for (let p = 0; p < count; p++) {
      tmp.set(grid[p * 3], grid[p * 3 + 1], grid[p * 3 + 2]).applyMatrix4(camMat);
      camPts[p * 3] = tmp.x;
      camPts[p * 3 + 1] = tmp.y;
      camPts[p * 3 + 2] = tmp.z;
      if (tmp.z <= -NEAR) {
        scrPts[p * 2] = projectX(tmp.x, tmp.z);
        scrPts[p * 2 + 1] = projectY(tmp.y, tmp.z);
      }
    }

    const iw = img.width;
    const ih = img.height;
    const front = (p: number) => camPts[p * 3 + 2] <= -NEAR;
    ctx.globalAlpha = alpha;

    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const tl = j * (nx + 1) + i;
        const tr = tl + 1;
        const bl = tl + nx + 1;
        const br = bl + 1;
        const u0 = (i / nx) * iw;
        const u1 = ((i + 1) / nx) * iw;
        const v0 = (j / ny) * ih;
        const v1 = ((j + 1) / ny) * ih;

        if (front(tl) && front(tr) && front(bl)) {
          const ax = scrPts[tl * 2], ay = scrPts[tl * 2 + 1];
          const bx = scrPts[tr * 2], by = scrPts[tr * 2 + 1];
          const cx = scrPts[bl * 2], cy = scrPts[bl * 2 + 1];
          if ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay) > 0.5) {
            drawTexturedTriangle(ctx, img, iw, ih, ax, ay, bx, by, cx, cy, u0, v0, u1, v0, u0, v1);
          }
        }
        if (front(tr) && front(br) && front(bl)) {
          const ax = scrPts[tr * 2], ay = scrPts[tr * 2 + 1];
          const bx = scrPts[br * 2], by = scrPts[br * 2 + 1];
          const cx = scrPts[bl * 2], cy = scrPts[bl * 2 + 1];
          if ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay) > 0.5) {
            drawTexturedTriangle(ctx, img, iw, ih, ax, ay, bx, by, cx, cy, u1, v0, u1, v1, u0, v1);
          }
        }
      }
    }
    ctx.globalAlpha = 1;

    if (anyBehind) return null;
    // Outline (top edge, right edge, bottom edge reversed, left edge reversed)
    const outline: number[] = [];
    for (let i = 0; i <= nx; i++) outline.push(scrPts[i * 2], scrPts[i * 2 + 1]);
    for (let j = 1; j <= ny; j++) {
      const p = j * (nx + 1) + nx;
      outline.push(scrPts[p * 2], scrPts[p * 2 + 1]);
    }
    for (let i = nx - 1; i >= 0; i--) {
      const p = ny * (nx + 1) + i;
      outline.push(scrPts[p * 2], scrPts[p * 2 + 1]);
    }
    for (let j = ny - 1; j >= 1; j--) {
      const p = j * (nx + 1);
      outline.push(scrPts[p * 2], scrPts[p * 2 + 1]);
    }
    return outline;
  };

  const feetWorld = new THREE.Vector3(0, 0, 0);
  const headWorld = new THREE.Vector3(0, 1.92, 0);
  const feetCam = new THREE.Vector3();
  const headCam = new THREE.Vector3();
  let lastAvatarMs = 0;
  let stepInProgress = 0;
  let avatarHitRect: { x: number; y: number; w: number; h: number } | null = null;

  // Offscreen scratch canvases for stacked-alpha H.264 video compositing (cached by currentTime)
  let stackedOutCanvas: HTMLCanvasElement | null = null;
  let stackedOutCtx: CanvasRenderingContext2D | null = null;
  let stackedMatteCanvas: HTMLCanvasElement | null = null;
  let stackedMatteCtx: CanvasRenderingContext2D | null = null;
  let lastCompositedTime = -1;

  const getCompositedAvatarFrame = (v: HTMLVideoElement): HTMLCanvasElement | null => {
    const vw = v.videoWidth;
    const vh = v.videoHeight;
    if (vw <= 0 || vh <= 1) return null;
    const halfH = Math.floor(vh * 0.5);
    if (!stackedOutCanvas || stackedOutCanvas.width !== vw || stackedOutCanvas.height !== halfH) {
      stackedOutCanvas = document.createElement("canvas");
      stackedOutCanvas.width = vw;
      stackedOutCanvas.height = halfH;
      stackedOutCtx = stackedOutCanvas.getContext("2d", { willReadFrequently: true });
      stackedMatteCanvas = document.createElement("canvas");
      stackedMatteCanvas.width = vw;
      stackedMatteCanvas.height = halfH;
      stackedMatteCtx = stackedMatteCanvas.getContext("2d", { willReadFrequently: true });
      lastCompositedTime = -1;
    }
    if (!stackedOutCtx || !stackedMatteCtx) return null;
    const t = Math.round(v.currentTime * 60);
    if (t !== lastCompositedTime) {
      lastCompositedTime = t;
      stackedOutCtx.drawImage(v, 0, 0, vw, halfH, 0, 0, vw, halfH);
      stackedMatteCtx.drawImage(v, 0, halfH, vw, halfH, 0, 0, vw, halfH);
      const rgbImg = stackedOutCtx.getImageData(0, 0, vw, halfH);
      const matteImg = stackedMatteCtx.getImageData(0, 0, vw, halfH);
      const rgb = rgbImg.data;
      const matte = matteImg.data;
      for (let i = 0; i < rgb.length; i += 4) {
        const a = matte[i];
        rgb[i + 3] = a < 20 ? 0 : a > 235 ? 255 : Math.round(((a - 20) * 255) / 215);
      }
      stackedOutCtx.putImageData(rgbImg, 0, 0);
    }
    return stackedOutCanvas;
  };

  const drawAvatar = (nowMs: number, lookYaw: number) => {
    const drawable = videoRig.getDrawable();

    if (drawable) {
      feetWorld.copy(frame.avatarPos);
      headWorld.set(frame.avatarPos.x, 1.92, frame.avatarPos.z);
      feetCam.copy(feetWorld).applyMatrix4(camera.matrixWorldInverse);
      headCam.copy(headWorld).applyMatrix4(camera.matrixWorldInverse);
      if (feetCam.z < -NEAR && headCam.z < -NEAR) {
        const footX = projectX(feetCam.x, feetCam.z);
        const footY = projectY(feetCam.y, feetCam.z);
        const headY = projectY(headCam.y, headCam.z);
        const visH = Math.max(14, footY - headY);
        const drawH = visH / VIDEO_VISIBLE_H_FRAC;
        const isVideo = drawable instanceof HTMLVideoElement;
        const aspect = isVideo
          ? videoRig.getActiveAspect()
          : drawable.naturalWidth > 0 && drawable.naturalHeight > 0
            ? drawable.naturalWidth / drawable.naturalHeight
            : VIDEO_AVATAR_ASPECT;
        const drawW = drawH * aspect;
        const footShiftPx = (videoRig.getActiveFootOffsetX() / 1.92) * visH;
        const originX = footX - drawW * 0.5 + footShiftPx;
        const originY = footY - drawH * VIDEO_FEET_V;
        avatarHitRect = { x: originX + drawW * 0.12, y: originY + drawH * 0.03, w: drawW * 0.76, h: drawH * 0.94 };

        // Soft contact shadow directly under Isaac's planted white sneakers
        ctx.save();
        ctx.translate(footX, footY - visH * 0.008);
        ctx.scale(drawW * 0.34, Math.max(4, drawW * 0.085));
        const ao = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1.0);
        ao.addColorStop(0.0, "rgba(0,0,0,0.48)");
        ao.addColorStop(0.55, "rgba(0,0,0,0.22)");
        ao.addColorStop(1.0, "rgba(0,0,0,0.0)");
        ctx.fillStyle = ao;
        ctx.beginPath();
        ctx.arc(0, 0, 1.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const paintSource = isVideo ? getCompositedAvatarFrame(drawable) : drawable;
        if (paintSource) {
          ctx.globalAlpha = 1;
          ctx.drawImage(paintSource, originX, originY, drawW, drawH);
          return;
        }
      }
    }
    avatarHitRect = null;

    const time = nowMs / 1000;
    avatarNode.rotation.y = frame.isNarrow ? -2.65 + Math.PI : -2.08 + Math.PI;
    avatarNode.updateMatrixWorld(true);
    camMat.multiplyMatrices(camera.matrixWorldInverse, avatarNode.matrixWorld);

    const breath = Math.sin(time * 1.45) * 0.009;
    const headYaw = lookYaw * 0.6;
    const hc = Math.cos(headYaw);
    const hs = Math.sin(headYaw);

    const toCam = (p: [number, number, number], part: BodyPart, out: THREE.Vector3) => {
      let x = p[0];
      let z = p[2];
      if (part.head) {
        // Rotate head parts about the neck pivot toward the lifted card
        const rx = x * hc + z * hs;
        const rz = -x * hs + z * hc;
        x = rx;
        z = rz;
      }
      return out.set(x, p[1] + (part.upper ? breath : 0), z).applyMatrix4(camMat);
    };

    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const drawList: { depth: number; ax: number; ay: number; bx: number; by: number; sr: number; part: BodyPart }[] = [];
    for (const part of BODY_PARTS) {
      toCam(part.a, part, a);
      if (part.b) toCam(part.b, part, b);
      else b.copy(a);
      if (a.z > -NEAR || b.z > -NEAR) continue;
      const midZ = (a.z + b.z) / 2;
      drawList.push({
        depth: midZ,
        ax: projectX(a.x, a.z),
        ay: projectY(a.y, a.z),
        bx: projectX(b.x, b.z),
        by: projectY(b.y, b.z),
        sr: Math.max(0.6, (part.r * focal) / -midZ),
        part,
      });
    }
    drawList.sort((p, q) => p.depth - q.depth);

    ctx.lineCap = "round";
    for (const d of drawList) {
      const hl = d.sr * 0.24;
      const sheen = d.part.sheen ?? 0.06;
      if (d.part.b) {
        ctx.strokeStyle = d.part.color;
        ctx.lineWidth = d.sr * 2;
        ctx.beginPath();
        ctx.moveTo(d.ax, d.ay);
        ctx.lineTo(d.bx, d.by);
        ctx.stroke();
        if (sheen > 0) {
          ctx.strokeStyle = `rgba(255,246,232,${sheen})`;
          ctx.lineWidth = d.sr * 0.8;
          ctx.beginPath();
          ctx.moveTo(d.ax - hl, d.ay - hl);
          ctx.lineTo(d.bx - hl, d.by - hl);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = d.part.color;
        ctx.beginPath();
        ctx.arc(d.ax, d.ay, d.sr, 0, Math.PI * 2);
        ctx.fill();
        if (sheen > 0) {
          ctx.fillStyle = `rgba(255,246,232,${sheen})`;
          ctx.beginPath();
          ctx.arc(d.ax - hl, d.ay - hl, d.sr * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  };

  // --- Click hit testing (lifted card first, then wall cards front-to-back) ---
  let pointerDownPos: { x: number; y: number } | null = null;
  const onPointerDown = (e: PointerEvent) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: PointerEvent) => {
    if (!pointerDownPos) return;
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    pointerDownPos = null;
    if (dist > 7) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // Check spotlight card first, then Isaac click-to-turn-around, then wall cards
    for (let i = hitPolys.length - 1; i >= 0; i--) {
      const hit = hitPolys[i];
      if (hit.kind === "spotlight" && pointInPolygon(x, y, hit.poly)) {
        const state = getState();
        const active = state.projects[state.activeIndex];
        if (active) {
          videoRig.triggerTap();
          state.onStepInside(active);
        }
        return;
      }
    }
    if (
      avatarHitRect &&
      x >= avatarHitRect.x &&
      x <= avatarHitRect.x + avatarHitRect.w &&
      y >= avatarHitRect.y &&
      y <= avatarHitRect.y + avatarHitRect.h
    ) {
      gallerySound.playTick(520);
      videoRig.triggerTap();
      return;
    }
    for (let i = hitPolys.length - 1; i >= 0; i--) {
      const hit = hitPolys[i];
      if (!pointInPolygon(x, y, hit.poly)) continue;
      const state = getState();
      if (hit.kind === "wall") {
        videoRig.triggerTap();
        state.onSelectProject(hit.projectIndex);
      }
      return;
    }
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointerup", onPointerUp);

  // --- Render loop ---
  let rafId = 0;
  const order: { index: number; depth: number }[] = slots.map((_, index) => ({ index, depth: 0 }));

  const render = (nowMs: number) => {
    rafId = window.requestAnimationFrame(render);
    const dt = lastAvatarMs > 0 ? Math.min(0.05, Math.max(0.001, (nowMs - lastAvatarMs) / 1000)) : 0.016;
    lastAvatarMs = nowMs;
    const state = getState();
    if (state.steppingInto) {
      stepInProgress = Math.min(1, stepInProgress + dt / 0.68);
    } else {
      stepInProgress = Math.max(0, stepInProgress - dt / 0.35);
    }
    computeTunnelFrame({ ...state, stepInProgress }, width, height, frame);
    videoRig.update({
      descent: state.descent,
      avatarZ: frame.avatarPos.z,
      continuousIndex: state.continuousIndex,
      steppingInto: Boolean(state.steppingInto),
      dt,
    });

    camera.fov = frame.fov;
    camera.aspect = width / height;
    camera.position.copy(frame.camPos);
    camera.lookAt(frame.lookAt);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    focal = height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);

    ring.rotation.y = frame.ringRotationY;
    ring.updateMatrixWorld(true);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);

    drawFloor();

    // Wall cards back-to-front
    for (const entry of order) {
      tmp.set(0, 0, 0).applyMatrix4(cardNodes[entry.index].matrixWorld);
      tmp.applyMatrix4(camera.matrixWorldInverse);
      entry.depth = tmp.z;
    }
    order.sort((p, q) => p.depth - q.depth);

    const nextHits: HitPoly[] = [];
    for (const entry of order) {
      const slot = slots[entry.index];
      const alpha = isDetachedSlot(slot, state.activeIndex, frame.liftAlpha)
        ? 0.14 * frame.wallTint
        : frame.wallTint;
      const outline = drawCard(
        cardNodes[entry.index],
        images[slot.projectIndex],
        CARD_W,
        CARD_H,
        slot.radius,
        true,
        alpha,
        false
      );
      if (outline) nextHits.push({ kind: "wall", projectIndex: slot.projectIndex, poly: outline });
    }

    // Lifted foreground card
    if (frame.liftAlpha > 0.01) {
      spotNode.position.copy(frame.spotPos);
      spotNode.rotation.y = frame.spotRotY;
      spotNode.rotation.x = frame.spotRotX;
      spotNode.scale.setScalar(frame.spotScale);
      spotNode.updateMatrixWorld(true);
      const img = images[state.activeIndex] ?? images[0];

      // Drop shadow behind the card
      camMat.multiplyMatrices(camera.matrixWorldInverse, spotNode.matrixWorld);
      const corners: number[][] = [
        [-SPOT_W / 2, SPOT_H / 2],
        [SPOT_W / 2, SPOT_H / 2],
        [SPOT_W / 2, -SPOT_H / 2],
        [-SPOT_W / 2, -SPOT_H / 2],
      ].map(([x, y]) => {
        tmp.set(x * 0.97, y * 0.95, 0).applyMatrix4(camMat);
        return [tmp.x, tmp.y, tmp.z];
      });
      ctx.save();
      ctx.shadowColor = `rgba(0,0,0,${0.7 * frame.liftAlpha})`;
      ctx.shadowBlur = 48 * dpr;
      ctx.shadowOffsetY = 18 * dpr;
      ctx.globalAlpha = frame.liftAlpha;
      fillCameraPolygon(corners, "rgba(0,0,0,0.9)");
      ctx.restore();

      const outline = drawCard(spotNode, img, SPOT_W, SPOT_H, 1, false, frame.liftAlpha, true);
      if (outline && frame.liftAlpha > 0.5) {
        nextHits.push({ kind: "spotlight", projectIndex: state.activeIndex, poly: outline });
      }
    }

    drawAvatar(nowMs, frame.avatarLookYaw);
    hitPolys = nextHits;
  };
  rafId = window.requestAnimationFrame(render);

  return () => {
    window.cancelAnimationFrame(rafId);
    window.removeEventListener("resize", handleResize);
    resizeObserver?.disconnect();
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointerup", onPointerUp);
    textures.forEach((t) => t.dispose());
    videoRig.dispose();
    if (canvas.parentNode === container) container.removeChild(canvas);
  };
}
