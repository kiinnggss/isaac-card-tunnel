import { RING_RADIUS, STEP_ANGLE, COLUMNS } from "./tunnelMath";

/** World radius of the full-rotunda architectural floor plane (extends cleanly under the 17.5m wall cove). */
export const FLOOR_WORLD_RADIUS = RING_RADIUS + 2.5; // 20.0m

/**
 * Generates a high-resolution full-floor architectural rotunda texture with a mapped
 * directional walking trail in exact world coordinates:
 *
 *   world (x, z) -> canvas (u, v) where:
 *     cx = (x / (2 * R) + 0.5) * size
 *     cy = (z / (2 * R) + 0.5) * size
 *
 * Notice: Three.js PlaneGeometry(2R, 2R) rotated -PI/2 around X maps:
 *   local +X -> world +X (canvas right)
 *   local -Y -> world +Z (canvas bottom, v = 1 -> z = +R)
 *   local +Y -> world -Z (canvas top,    v = 0 -> z = -R)
 *
 * So top of canvas = -Z (amphitheater front wall), bottom of canvas = +Z (Entry Pad).
 */
export function createArchitecturalFloorCanvas(size = 2048): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const R = FLOOR_WORLD_RADIUS;
  const half = size * 0.5;
  const toX = (wx: number) => half + (wx / R) * half;
  const toY = (wz: number) => half + (wz / R) * half;
  const toPx = (meters: number) => (meters / R) * half;

  ctx.clearRect(0, 0, size, size);

  // 1. Full-rotunda matte architectural slate floor (no dead black void around the walkway)
  const baseGrad = ctx.createRadialGradient(half, half, toPx(0.8), half, half, toPx(R));
  baseGrad.addColorStop(0.0, "#5E584E");
  baseGrad.addColorStop(0.16, "#46423B");
  baseGrad.addColorStop(0.38, "#2C2925");
  baseGrad.addColorStop(0.65, "#1C1B19");
  baseGrad.addColorStop(0.84, "#111112");
  baseGrad.addColorStop(0.93, "#060607");
  baseGrad.addColorStop(1.0, "#000000");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural gallery floor tile grid across the entire rotunda (every 2.0m)
  ctx.save();
  ctx.beginPath();
  ctx.arc(half, half, toPx(RING_RADIUS + 0.4), 0, Math.PI * 2);
  ctx.clip();

  ctx.strokeStyle = "rgba(235, 224, 206, 0.055)";
  ctx.lineWidth = Math.max(1, size / 1024);
  for (let m = -18; m <= 18; m += 2.0) {
    const px = toX(m);
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, size);
    ctx.stroke();

    const py = toY(m);
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(size, py);
    ctx.stroke();
  }

  // 2. 26 radial architectural seams aligned 1:1 with the 26 card columns overhead
  ctx.strokeStyle = "rgba(232, 218, 195, 0.09)";
  ctx.lineWidth = Math.max(1, size / 1024);
  for (let col = 0; col < COLUMNS; col++) {
    const theta = col * STEP_ANGLE;
    const dx = Math.sin(theta);
    const dz = -Math.cos(theta);
    ctx.beginPath();
    ctx.moveTo(toX(dx * 3.2), toY(dz * 3.2));
    ctx.lineTo(toX(dx * 17.2), toY(dz * 17.2));
    ctx.stroke();
  }

  // 3. Concentric architectural floor rings spanning the full rotunda
  const ringSpecs = [
    { r: 16.4, color: "rgba(232, 218, 195, 0.22)", width: 2.2 },
    { r: 12.2, color: "rgba(232, 218, 195, 0.16)", width: 1.6 },
    { r: 7.5, color: "rgba(232, 218, 195, 0.14)", width: 1.4 },
    { r: 3.2, color: "rgba(240, 228, 206, 0.42)", width: 2.6 },
    { r: 2.85, color: "rgba(232, 218, 195, 0.18)", width: 1.2 },
  ];
  for (const spec of ringSpecs) {
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = (spec.width * size) / 2048;
    ctx.beginPath();
    ctx.arc(half, half, toPx(spec.r), 0, Math.PI * 2);
    ctx.stroke();
  }

  // 4. Primary Mapped Walking Corridor (x in [-1.75, +1.75], z = +13.4 -> +3.2)
  const corrLeft = toX(-1.75);
  const corrRight = toX(1.75);
  const corrTop = toY(3.15);
  const corrBot = toY(13.6);
  const corrW = corrRight - corrLeft;
  const corrH = corrBot - corrTop;

  const runnerGrad = ctx.createLinearGradient(corrLeft, 0, corrRight, 0);
  runnerGrad.addColorStop(0.0, "rgba(20, 19, 18, 0.0)");
  runnerGrad.addColorStop(0.1, "rgba(48, 45, 40, 0.92)");
  runnerGrad.addColorStop(0.5, "rgba(74, 69, 62, 0.96)");
  runnerGrad.addColorStop(0.9, "rgba(48, 45, 40, 0.92)");
  runnerGrad.addColorStop(1.0, "rgba(20, 19, 18, 0.0)");
  ctx.fillStyle = runnerGrad;
  ctx.fillRect(corrLeft, corrTop, corrW, corrH);

  // Double warm-champagne side guide rails along the walkway
  const railX = [-1.58, -1.44, 1.44, 1.58];
  railX.forEach((rx, idx) => {
    const isOuter = idx === 0 || idx === 3;
    ctx.strokeStyle = isOuter ? "rgba(238, 224, 198, 0.56)" : "rgba(238, 224, 198, 0.22)";
    ctx.lineWidth = ((isOuter ? 2.6 : 1.3) * size) / 2048;
    ctx.beginPath();
    ctx.moveTo(toX(rx), toY(13.3));
    ctx.lineTo(toX(rx), toY(3.2));
    ctx.stroke();
  });

  // Recessed transverse slab seams every 1.45m (1:1 synced to Isaac's stride length)
  for (let z = 3.5; z <= 12.6; z += 1.45) {
    const y = toY(z);
    ctx.strokeStyle = "rgba(244, 236, 222, 0.32)";
    ctx.lineWidth = (2.0 * size) / 2048;
    ctx.beginPath();
    ctx.moveTo(toX(-1.42), y);
    ctx.lineTo(toX(1.42), y);
    ctx.stroke();

    ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
    ctx.lineWidth = (1.6 * size) / 2048;
    ctx.beginPath();
    ctx.moveTo(toX(-1.42), y + (2.4 * size) / 2048);
    ctx.lineTo(toX(1.42), y + (2.4 * size) / 2048);
    ctx.stroke();
  }

  // Subtle dashed centerline guide along the walkway
  ctx.save();
  ctx.strokeStyle = "rgba(242, 232, 212, 0.22)";
  ctx.lineWidth = (1.8 * size) / 2048;
  ctx.setLineDash([(14 * size) / 2048, (14 * size) / 2048]);
  ctx.beginPath();
  ctx.moveTo(toX(0), toY(12.2));
  ctx.lineTo(toX(0), toY(0.8));
  ctx.stroke();
  ctx.restore();

  // 5 crisp directional wayfinding chevrons (pointing toward -Z / center arrival ring)
  const drawChevron = (wz: number, alpha: number, scale = 1.0) => {
    const cx = toX(0);
    const cy = toY(wz);
    const halfSpan = toPx(0.46 * scale);
    const depth = toPx(0.32 * scale);
    ctx.strokeStyle = `rgba(245, 235, 214, ${alpha})`;
    ctx.lineWidth = (3.4 * size) / 2048;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(cx - halfSpan, cy + depth);
    ctx.lineTo(cx, cy - depth * 0.65);
    ctx.lineTo(cx + halfSpan, cy + depth);
    ctx.stroke();
  };
  [11.0, 9.2, 7.4, 5.6, 3.8].forEach((z, idx) => {
    drawChevron(z, 0.34 + idx * 0.08, 1.0);
  });

  // 5. Entry Departure Pad at z = +12.2m (corner brackets + threshold bar)
  const padTop = toY(11.45);
  const padBot = toY(12.95);
  const padL = toX(-1.58);
  const padR = toX(1.58);
  const bLen = toPx(0.42);
  ctx.strokeStyle = "rgba(245, 236, 218, 0.68)";
  ctx.lineWidth = (3.2 * size) / 2048;
  const drawCorner = (x: number, y: number, sx: number, sy: number) => {
    ctx.beginPath();
    ctx.moveTo(x + sx * bLen, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + sy * bLen);
    ctx.stroke();
  };
  drawCorner(padL, padTop, 1, 1);
  drawCorner(padR, padTop, -1, 1);
  drawCorner(padL, padBot, 1, -1);
  drawCorner(padR, padBot, -1, -1);

  // 6. Central Arrival & Pivot Ring (r = 3.2m) + Curved Directional Pivot Arc toward Lifted Card (-1.98, -3.45)
  // Soft warm spotlight pool inside the Arrival Ring
  const spotPool = ctx.createRadialGradient(half, half, toPx(0.2), half, half, toPx(3.15));
  spotPool.addColorStop(0.0, "rgba(239, 234, 224, 0.32)");
  spotPool.addColorStop(0.55, "rgba(214, 207, 195, 0.14)");
  spotPool.addColorStop(1.0, "rgba(214, 207, 195, 0.0)");
  ctx.fillStyle = spotPool;
  ctx.beginPath();
  ctx.arc(half, half, toPx(3.15), 0, Math.PI * 2);
  ctx.fill();

  // Cardinal architectural ticks on Arrival Ring
  ctx.strokeStyle = "rgba(242, 232, 212, 0.5)";
  ctx.lineWidth = (2.2 * size) / 2048;
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(toX(Math.cos(a) * 2.85), toY(Math.sin(a) * 2.85));
    ctx.lineTo(toX(Math.cos(a) * 3.35), toY(Math.sin(a) * 3.35));
    ctx.stroke();
  }

  // Curved pivot arc inside Arrival Ring showing Isaac's turn from -Z toward the lifted project card (-1.98, -3.45)
  const cardAngle = Math.atan2(-3.45, -1.98); // ~ -2.09 rad (upper-left in canvas)
  const northAngle = -Math.PI / 2; // straight -Z (top in canvas)
  ctx.strokeStyle = "rgba(245, 235, 214, 0.55)";
  ctx.lineWidth = (3.0 * size) / 2048;
  ctx.beginPath();
  ctx.arc(half, half, toPx(1.85), cardAngle, northAngle, false);
  ctx.stroke();

  // 7. Project Deck Sightline Corridor from center (0, 0) to lifted card (-1.98, -3.45) and wall bay
  ctx.save();
  ctx.strokeStyle = "rgba(242, 232, 212, 0.34)";
  ctx.lineWidth = (2.2 * size) / 2048;
  ctx.setLineDash([(10 * size) / 2048, (10 * size) / 2048]);
  ctx.beginPath();
  ctx.moveTo(toX(-0.5), toY(-0.85));
  ctx.lineTo(toX(-1.98), toY(-3.45));
  ctx.lineTo(toX(-6.5), toY(-11.3));
  ctx.stroke();
  ctx.restore();

  // Subtle illuminated wedge from center toward the front project bay
  const wedgeGrad = ctx.createRadialGradient(half, half, toPx(2.4), half, half, toPx(16.4));
  wedgeGrad.addColorStop(0.0, "rgba(240, 230, 212, 0.12)");
  wedgeGrad.addColorStop(0.55, "rgba(240, 230, 212, 0.05)");
  wedgeGrad.addColorStop(1.0, "rgba(240, 230, 212, 0.0)");
  ctx.fillStyle = wedgeGrad;
  ctx.beginPath();
  ctx.moveTo(half, half);
  ctx.arc(half, half, toPx(16.4), cardAngle - 0.28, northAngle + 0.22, false);
  ctx.closePath();
  ctx.fill();

  // Soft target ring under the lifted foreground card position (-1.98, -3.45)
  ctx.strokeStyle = "rgba(245, 235, 214, 0.38)";
  ctx.lineWidth = (2.0 * size) / 2048;
  ctx.beginPath();
  ctx.arc(toX(-1.98), toY(-3.45), toPx(0.85), 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
  return canvas;
}
