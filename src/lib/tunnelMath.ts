import * as THREE from "three";

// Shared scene layout and camera choreography used by BOTH the WebGL renderer
// and the Canvas 2D fallback renderer, so every beat frames identically.

export const COLUMNS = 26;
export const RING_RADIUS = 17.5;
export const CARD_W = 3.92;
export const CARD_H = 2.4;
export const SPOT_W = 5.35;
export const SPOT_H = 3.34;
export const STEP_ANGLE = (Math.PI * 2) / COLUMNS;

// 4-row concave amphitheater profile (cyclorama cove curving from the lit floor up overhead)
export const ROW_SPECS = [
  { y: 1.05, radius: RING_RADIUS - 1.15, tiltX: -0.34 },
  { y: 3.55, radius: RING_RADIUS, tiltX: -0.07 },
  { y: 6.12, radius: RING_RADIUS, tiltX: 0.08 },
  { y: 8.62, radius: RING_RADIUS - 0.95, tiltX: 0.28 },
] as const;

export interface CameraKeyframe {
  u: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
}

export const DESKTOP_KEYFRAMES: readonly CameraKeyframe[] = [
  // Beat 0: camera hugs the left inner wall; near cards sweep past the top-left and
  // bottom-left corners and the 4-row band narrows into a ribbon toward tiny Isaac on the right
  { u: 0.0, pos: [-15.5, 4.8, 7.6], look: [-3.8, 4.4, -16.5], fov: 72 },
  // Beat 1 (01 / 03): gliding forward toward the center as the band widens and the floor pool grows
  { u: 0.35, pos: [-12.0, 4.5, 8.8], look: [1.8, 3.6, -13.0], fov: 66 },
  // Beat 2 (03 / 03): sweeping mid-high gallery crane, ring arcing overhead, Isaac centered cleanly below
  { u: 0.78, pos: [2.8, 5.2, 8.8], look: [-1.4, 1.4, -3.2], fov: 58 },
  // Beat 3 (floor 01 / 09 .. 09 / 09): eye level behind and right of Isaac facing the lifted card (full figure + sneakers in frame)
  { u: 1.0, pos: [-0.25, 1.54, 4.15], look: [-1.02, 1.62, -5.0], fov: 52 },
];

export const MOBILE_KEYFRAMES: readonly CameraKeyframe[] = [
  { u: 0.0, pos: [-14.8, 5.0, 8.0], look: [-3.6, 4.4, -16.0], fov: 76 },
  { u: 0.35, pos: [-11.5, 4.6, 9.0], look: [1.5, 3.6, -12.8], fov: 70 },
  { u: 0.78, pos: [2.4, 5.5, 9.2], look: [-1.0, 1.4, -2.8], fov: 64 },
  { u: 1.0, pos: [0.0, 1.66, 4.85], look: [0.0, 1.85, -4.5], fov: 58 },
];

export function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function sampleCameraSpline(
  u: number,
  frames: readonly CameraKeyframe[],
  outPos: THREE.Vector3,
  outLook: THREE.Vector3
): number {
  const clamped = Math.max(0, Math.min(1, u));
  let i = 0;
  while (i < frames.length - 2 && clamped > frames[i + 1].u) {
    i += 1;
  }
  const a = frames[i];
  const b = frames[i + 1];
  const span = Math.max(0.0001, b.u - a.u);
  const s = smoothstep((clamped - a.u) / span);

  outPos.set(
    THREE.MathUtils.lerp(a.pos[0], b.pos[0], s),
    THREE.MathUtils.lerp(a.pos[1], b.pos[1], s),
    THREE.MathUtils.lerp(a.pos[2], b.pos[2], s)
  );
  outLook.set(
    THREE.MathUtils.lerp(a.look[0], b.look[0], s),
    THREE.MathUtils.lerp(a.look[1], b.look[1], s),
    THREE.MathUtils.lerp(a.look[2], b.look[2], s)
  );
  return THREE.MathUtils.lerp(a.fov, b.fov, s);
}

export function computeAdjustedFov(baseFov: number, width: number, height: number): number {
  const aspect = width / Math.max(1, height);
  if (aspect >= 1.15) return baseFov;
  const targetHorizRad = THREE.MathUtils.degToRad(Math.min(82, baseFov + 8));
  const vertRad = 2 * Math.atan(Math.tan(targetHorizRad / 2) / Math.max(0.45, aspect));
  return Math.min(94, Math.max(baseFov, THREE.MathUtils.radToDeg(vertRad)));
}

/** Local-space point on a concave card (bends toward +Z, the ring center). */
export function concaveCardPoint(
  x: number,
  y: number,
  radius: number,
  out: THREE.Vector3
): THREE.Vector3 {
  const angle = x / radius;
  return out.set(Math.sin(angle) * radius, y, radius - Math.cos(angle) * radius + y * y * 0.018);
}

export function createConcaveCardGeometry(
  width: number,
  height: number,
  radius: number
): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 10, 4);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    concaveCardPoint(pos.getX(i), pos.getY(i), radius, v);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface WallSlot {
  row: number;
  col: number;
  projectIndex: number;
  theta: number;
  radius: number;
  tiltX: number;
  position: THREE.Vector3;
}

/** 4 rows x 26 columns of cards around the full 360-degree ring. */
export function buildWallSlots(projectCount: number): WallSlot[] {
  const slots: WallSlot[] = [];
  ROW_SPECS.forEach((spec, row) => {
    const rowPhase = row % 2 === 0 ? 0 : STEP_ANGLE * 0.48;
    for (let col = 0; col < COLUMNS; col++) {
      const theta = col * STEP_ANGLE + rowPhase;
      slots.push({
        row,
        col,
        projectIndex: (col + row * 4) % projectCount,
        theta,
        radius: spec.radius,
        tiltX: spec.tiltX,
        position: new THREE.Vector3(
          Math.sin(theta) * spec.radius,
          spec.y,
          -Math.cos(theta) * spec.radius
        ),
      });
    }
  });
  return slots;
}

export interface TunnelInput {
  descent: number;
  continuousIndex: number;
  activeIndex: number;
  pointer: { x: number; y: number };
  /** 0..1 progress of Isaac turning and walking into the lifted project card */
  stepInProgress?: number;
}

export interface TunnelFrame {
  isNarrow: boolean;
  camPos: THREE.Vector3;
  lookAt: THREE.Vector3;
  fov: number;
  floorWeight: number;
  ringRotationY: number;
  liftAlpha: number;
  spotPos: THREE.Vector3;
  spotRotY: number;
  spotRotX: number;
  spotScale: number;
  wallTint: number;
  avatarPos: THREE.Vector3;
  avatarRotY: number;
  avatarLookYaw: number;
  avatarLookPitch: number;
  bounceIntensity: number;
}

export function createTunnelFrame(): TunnelFrame {
  return {
    isNarrow: false,
    camPos: new THREE.Vector3(),
    lookAt: new THREE.Vector3(),
    fov: 68,
    floorWeight: 0,
    ringRotationY: 0,
    liftAlpha: 0,
    spotPos: new THREE.Vector3(),
    spotRotY: 0,
    spotRotX: 0,
    spotScale: 1,
    wallTint: 1,
    avatarPos: new THREE.Vector3(),
    avatarRotY: 0.18,
    avatarLookYaw: 0,
    avatarLookPitch: 0,
    bounceIntensity: 0.8,
  };
}

/** Pure per-frame scene state for a given scroll position, pointer, and viewport. */
export function computeTunnelFrame(
  input: TunnelInput,
  width: number,
  height: number,
  out: TunnelFrame
): TunnelFrame {
  const u = Math.max(0, Math.min(1, input.descent));
  const isNarrow = width < 768;
  const ptr = input.pointer;
  out.isNarrow = isNarrow;

  const baseFov = sampleCameraSpline(
    u,
    isNarrow ? MOBILE_KEYFRAMES : DESKTOP_KEYFRAMES,
    out.camPos,
    out.lookAt
  );
  out.fov = computeAdjustedFov(baseFov, width, height);

  // Subtle mouse parallax kicks in smoothly once on the floor
  const floorWeight = smoothstep((u - 0.82) / 0.18);
  out.floorWeight = floorWeight;
  out.camPos.x += ptr.x * 0.24 * floorWeight;
  out.camPos.y -= ptr.y * 0.12 * floorWeight;
  out.lookAt.x += ptr.x * 0.16 * floorWeight;
  out.lookAt.y -= ptr.y * 0.1 * floorWeight;

  // Gentle drift across the amphitheater plus smooth index rotation on the floor
  out.ringRotationY = input.continuousIndex * STEP_ANGLE + (1 - u) * -0.18;

  // Lifted foreground card detaches as the camera drops onto the gallery floor
  const liftAlpha = smoothstep((u - 0.8) / 0.2);
  const fractional = input.continuousIndex - Math.round(input.continuousIndex);
  out.liftAlpha = liftAlpha;
  out.spotScale = isNarrow ? 0.72 : 1.0;
  const cardTargetX = isNarrow ? 0.0 : -1.98;
  const cardTargetY = 2.52;
  const cardTargetZ = isNarrow ? -2.2 : -3.45;
  out.spotPos.set(
    cardTargetX - fractional * 1.15,
    THREE.MathUtils.lerp(3.55, cardTargetY, liftAlpha),
    THREE.MathUtils.lerp(-RING_RADIUS + 2.5, cardTargetZ, liftAlpha)
  );
  out.spotRotY = (isNarrow ? 0 : 0.24) + ptr.x * 0.045 - fractional * 0.14;
  out.spotRotX = -ptr.y * 0.025;

  // Dim the surrounding wall slightly on the floor so the lifted card pops
  out.wallTint = THREE.MathUtils.lerp(1.0, 0.72, liftAlpha);

  // Walk Isaac straight down the center aisle (0.35, 0, -5.6) -> (0, 0, 0) once the camera swings around front (u: 0.32 -> 0.92)
  // so his front-facing walk and back-facing reverse walk stay aligned with the camera sightline (no sideways crab-sliding).
  const walkInProgress = smoothstep((u - 0.32) / 0.6);
  let avatarX = THREE.MathUtils.lerp(0.35, 0.0, walkInProgress);
  let avatarZ = THREE.MathUtils.lerp(-5.6, 0.0, walkInProgress);

  // When stepping into a project, Isaac turns (0..0.42) then walks forward toward the lifted card (0.42..1.0)
  const stepP = Math.max(0, Math.min(1, input.stepInProgress ?? 0));
  if (stepP > 0.001) {
    const strideAdvance = smoothstep((stepP - 0.42) / 0.58);
    const targetWalkX = isNarrow ? 0.0 : -0.68;
    const targetWalkZ = isNarrow ? -1.55 : -2.35;
    avatarX = THREE.MathUtils.lerp(avatarX, targetWalkX, strideAdvance);
    avatarZ = THREE.MathUtils.lerp(avatarZ, targetWalkZ, strideAdvance);

    // Subtle cinematic camera push-in and card presentation as Isaac steps into the work
    const dolly = smoothstep(stepP);
    out.spotPos.x = THREE.MathUtils.lerp(out.spotPos.x, isNarrow ? 0.0 : -0.95, dolly);
    out.spotPos.y = THREE.MathUtils.lerp(out.spotPos.y, 2.28, dolly);
    out.spotPos.z = THREE.MathUtils.lerp(out.spotPos.z, isNarrow ? -2.0 : -3.1, dolly);
    out.spotRotY = THREE.MathUtils.lerp(out.spotRotY, isNarrow ? 0 : 0.1, dolly);
    out.spotScale = THREE.MathUtils.lerp(out.spotScale, isNarrow ? 0.78 : 1.08, dolly);

    out.camPos.x = THREE.MathUtils.lerp(out.camPos.x, isNarrow ? 0.0 : -0.45, dolly);
    out.camPos.z = THREE.MathUtils.lerp(out.camPos.z, out.camPos.z - 0.85, dolly);
    out.lookAt.x = THREE.MathUtils.lerp(out.lookAt.x, isNarrow ? 0.0 : -0.82, dolly);
    out.lookAt.y = THREE.MathUtils.lerp(out.lookAt.y, 1.98, dolly);
  }
  out.avatarPos.set(avatarX, 0, avatarZ);

  out.avatarRotY = THREE.MathUtils.lerp(0.18, 0.28, floorWeight);
  out.avatarLookYaw = 0.24 + ptr.x * 0.18 - fractional * 0.34;
  out.avatarLookPitch = 0.14 - ptr.y * 0.08;
  out.bounceIntensity = 0.8 + liftAlpha * 4.4;
  return out;
}

/** True when this wall slot is the one the lifted card was "pulled" from. */
export function isDetachedSlot(slot: WallSlot, activeIndex: number, liftAlpha: number): boolean {
  return slot.row === 1 && slot.projectIndex === activeIndex && liftAlpha > 0.65;
}
