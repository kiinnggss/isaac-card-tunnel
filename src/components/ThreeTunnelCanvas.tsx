import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { TunnelProject } from "../data/portfolio";
import { createProjectCardTextures } from "../lib/cardTextures";
import { createRiggedIsaacAvatar } from "../lib/isaacRig";
import { EditorialCardFace } from "./EditorialCardFace";

interface ThreeTunnelCanvasProps {
  projects: TunnelProject[];
  /** 0..1 progress across the 4-beat intro flight into the gallery floor */
  descent: number;
  /** Continuous active index on the floor (0 .. projects.length - 1) */
  continuousIndex: number;
  activeIndex: number;
  pointer: { x: number; y: number };
  onSelectProject: (index: number) => void;
  onStepInside: (project: TunnelProject) => void;
}

const COLUMNS = 26;
const RING_RADIUS = 17.5;
const CARD_W = 3.92;
const CARD_H = 2.4;

// 4-row concave amphitheater profile (cyclorama cove curving from the lit floor up overhead)
const ROW_SPECS = [
  { y: 1.05, radius: RING_RADIUS - 1.15, tiltX: -0.34 },
  { y: 3.55, radius: RING_RADIUS, tiltX: -0.07 },
  { y: 6.12, radius: RING_RADIUS, tiltX: 0.08 },
  { y: 8.62, radius: RING_RADIUS - 0.95, tiltX: 0.28 },
] as const;

interface CameraKeyframe {
  u: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
}

const DESKTOP_KEYFRAMES: readonly CameraKeyframe[] = [
  // Beat 0: sweeping horizontal 4-row ribbon from left edge into the black void toward tiny Isaac on the right
  { u: 0.0, pos: [-13.2, 5.0, 9.2], look: [0.8, 3.4, -8.6], fov: 68 },
  // Beat 1 (01 / 03): gliding forward through the black space toward the widening ring and lit floor pool
  { u: 0.35, pos: [-8.2, 4.6, 8.8], look: [-0.2, 2.5, -5.8], fov: 62 },
  // Beat 2 (03 / 03): high crane angle over the center floor with cards arcing top-left & shadow upper-left
  { u: 0.78, pos: [2.8, 12.2, 5.4], look: [-1.6, 0.2, -2.2], fov: 56 },
  // Beat 3 (Floor gallery 01 / 09 .. 09 / 09): eye level behind & slightly right of 3D Isaac facing lifted card
  { u: 1.0, pos: [-0.25, 1.58, 3.55], look: [-1.05, 1.95, -5.0], fov: 50 },
];

const MOBILE_KEYFRAMES: readonly CameraKeyframe[] = [
  { u: 0.0, pos: [-12.6, 5.2, 9.6], look: [0.4, 3.4, -8.2], fov: 72 },
  { u: 0.35, pos: [-7.6, 4.8, 9.2], look: [0.0, 2.6, -5.6], fov: 68 },
  { u: 0.78, pos: [2.4, 12.6, 5.8], look: [-0.8, 0.3, -1.8], fov: 62 },
  { u: 1.0, pos: [0.0, 1.72, 4.35], look: [0.0, 2.18, -4.5], fov: 58 },
];

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function sampleCameraSpline(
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

function computeAdjustedFov(baseFov: number, width: number, height: number): number {
  const aspect = width / Math.max(1, height);
  if (aspect >= 1.15) return baseFov;
  const targetHorizRad = THREE.MathUtils.degToRad(Math.min(82, baseFov + 8));
  const vertRad = 2 * Math.atan(Math.tan(targetHorizRad / 2) / Math.max(0.45, aspect));
  return Math.min(94, Math.max(baseFov, THREE.MathUtils.radToDeg(vertRad)));
}

function createConcaveCardGeometry(width: number, height: number, radius: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 10, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const angle = x / radius;
    const curvedX = Math.sin(angle) * radius;
    const curvedZ = radius - Math.cos(angle) * radius + y * y * 0.018;
    pos.setX(i, curvedX);
    pos.setZ(i, curvedZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function createFloorSpotlightTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, "#EFEAE0");
    grad.addColorStop(0.18, "#D8D1C6");
    grad.addColorStop(0.36, "#9C968C");
    grad.addColorStop(0.56, "#3C3A36");
    grad.addColorStop(0.74, "#101012");
    grad.addColorStop(0.86, "#000000");
    grad.addColorStop(1.0, "#000000");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function ThreeTunnelCanvas({
  projects,
  descent,
  continuousIndex,
  activeIndex,
  pointer,
  onSelectProject,
  onStepInside,
}: ThreeTunnelCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const stateRef = useRef({
    descent,
    continuousIndex,
    activeIndex,
    pointer,
    projects,
    onSelectProject,
    onStepInside,
  });
  stateRef.current = {
    descent,
    continuousIndex,
    activeIndex,
    pointer,
    projects,
    onSelectProject,
    onStepInside,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container || webglUnavailable) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "default",
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const initW = Math.max(1, container.clientWidth || window.innerWidth);
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(initW, initH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    container.appendChild(renderer.domElement);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      setWebglUnavailable(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost, false);

    // --- Pure #000000 Architectural Void (no fog washing out far cards) ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    const camera = new THREE.PerspectiveCamera(
      computeAdjustedFov(68, initW, initH),
      initW / initH,
      0.1,
      120
    );

    // --- Architectural Gallery Lighting ---
    const ambient = new THREE.AmbientLight(0xf6f2ea, 0.72);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xfffaf0, 0x111114, 0.42);
    scene.add(hemi);

    // Overhead spotlight offset front-right so Isaac casts a soft directional shadow toward upper-left (-X, -Z)
    const overheadSpot = new THREE.SpotLight(0xfff6e8, 120, 44, Math.PI * 0.36, 0.72, 1.25);
    overheadSpot.position.set(4.2, 15.5, 4.6);
    overheadSpot.target.position.set(0, 0, 0);
    overheadSpot.castShadow = true;
    overheadSpot.shadow.mapSize.set(1024, 1024);
    overheadSpot.shadow.camera.near = 2;
    overheadSpot.shadow.camera.far = 32;
    overheadSpot.shadow.bias = -0.0005;
    overheadSpot.shadow.radius = 5;
    scene.add(overheadSpot);
    scene.add(overheadSpot.target);

    // Subtle warm bounce from the lifted spotlight card onto Isaac's front/shoulders
    const cardBounceLight = new THREE.PointLight(0xffe8c8, 4.2, 10, 1.5);
    cardBounceLight.position.set(-1.6, 2.5, -2.2);
    scene.add(cardBounceLight);

    // Soft back-rim light separating Isaac's tailored navy suit cleanly from the dark background
    const rimLight = new THREE.DirectionalLight(0xdce4f4, 0.78);
    rimLight.position.set(2.5, 4.2, 5.2);
    scene.add(rimLight);

    // --- Matte Circular Floor Plane Fading Smoothly to Pure #000000 ---
    const floorTex = createFloorSpotlightTexture();
    const floorGeo = new THREE.CircleGeometry(RING_RADIUS + 3.0, 96);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.92,
      metalness: 0.02,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // --- Bright Editorial Project Card Textures (with rounded transparent corners) ---
    const textures = createProjectCardTextures(
      stateRef.current.projects,
      renderer.capabilities.getMaxAnisotropy()
    );

    // --- Wide 4-Row Concave Amphitheater Wall (104 rounded panels) ---
    const ringGroup = new THREE.Group();
    scene.add(ringGroup);

    const rowGeometries = ROW_SPECS.map((spec) =>
      createConcaveCardGeometry(CARD_W, CARD_H, spec.radius)
    );
    const wallMeshes: THREE.Mesh[] = [];
    const stepAngle = (Math.PI * 2) / COLUMNS;
    const count = stateRef.current.projects.length;

    ROW_SPECS.forEach((spec, row) => {
      const rowPhase = row % 2 === 0 ? 0 : stepAngle * 0.48;
      const geo = rowGeometries[row];

      for (let col = 0; col < COLUMNS; col++) {
        const projectIndex = (col + row * 4) % count;
        const theta = col * stepAngle + rowPhase;

        const mat = new THREE.MeshBasicMaterial({
          map: textures[projectIndex],
          color: new THREE.Color(0xffffff),
          transparent: true,
          alphaTest: 0.02,
          opacity: 1,
        });

        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(
          Math.sin(theta) * spec.radius,
          spec.y,
          -Math.cos(theta) * spec.radius
        );
        mesh.rotation.order = "YXZ";
        mesh.rotation.y = -theta;
        mesh.rotation.x = spec.tiltX;
        mesh.userData = {
          kind: "wall",
          projectIndex,
          row,
          col,
        };
        ringGroup.add(mesh);
        wallMeshes.push(mesh);
      }
    });

    // --- Lifted Foreground 3D Spotlight Card ---
    const spotlightGroup = new THREE.Group();
    scene.add(spotlightGroup);

    const spotGeo = new THREE.PlaneGeometry(5.35, 3.34);
    const spotMat = new THREE.MeshBasicMaterial({
      map: textures[0],
      transparent: true,
      alphaTest: 0.02,
      opacity: 0,
    });
    const spotlightMesh = new THREE.Mesh(spotGeo, spotMat);
    spotlightMesh.userData = { kind: "spotlight" };
    spotlightGroup.add(spotlightMesh);

    // --- Rigged 3D Isaac Avatar Grounded at (0, 0, 0) ---
    const isaacAvatar = createRiggedIsaacAvatar();
    isaacAvatar.root.position.set(0, 0, 0);
    isaacAvatar.root.rotation.y = 0.24;
    scene.add(isaacAvatar.root);

    // --- Raycasting for Clicks (Lifted Card & Wall Cards) ---
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let pointerDownPos: { x: number; y: number } | null = null;

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist > 7) return;

      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(ndc, camera);

      if (spotMat.opacity > 0.5) {
        const spotHits = raycaster.intersectObject(spotlightMesh, false);
        if (spotHits.length > 0) {
          const active = stateRef.current.projects[stateRef.current.activeIndex];
          if (active) stateRef.current.onStepInside(active);
          return;
        }
      }

      const wallHits = raycaster.intersectObjects(wallMeshes, false);
      if (wallHits.length > 0) {
        const idx = wallHits[0].object.userData?.projectIndex;
        if (typeof idx === "number") {
          stateRef.current.onSelectProject(idx);
        }
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    // --- Resize Handling ---
    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);
    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    // --- Render Loop ---
    let rafId = 0;
    const clock = new THREE.Clock();
    const camPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    let lastActiveTexIndex = -1;
    let frameCount = 0;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      frameCount += 1;
      if (frameCount <= 2 || frameCount % 10 === 0) {
        renderer.shadowMap.needsUpdate = true;
      }

      const elapsed = clock.getElapsedTime();
      const { descent: rawDescent, continuousIndex: cIdx, activeIndex: aIdx, pointer: ptr } =
        stateRef.current;

      const u = Math.max(0, Math.min(1, rawDescent));
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      const isNarrow = w < 768;

      const keyframes = isNarrow ? MOBILE_KEYFRAMES : DESKTOP_KEYFRAMES;
      const baseFov = sampleCameraSpline(u, keyframes, camPos, lookTarget);
      const targetFov = computeAdjustedFov(baseFov, w, h);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }

      // Subtle mouse parallax kicks in smoothly once on the floor
      const floorWeight = smoothstep((u - 0.82) / 0.18);
      camera.position.set(
        camPos.x + ptr.x * 0.24 * floorWeight,
        camPos.y - ptr.y * 0.12 * floorWeight,
        camPos.z
      );
      camera.lookAt(
        lookTarget.x + ptr.x * 0.16 * floorWeight,
        lookTarget.y - ptr.y * 0.1 * floorWeight,
        lookTarget.z
      );

      // Gentle ambient drift across the amphitheater + smooth index rotation on the floor
      ringGroup.rotation.y = cIdx * stepAngle + (1 - u) * -0.18;

      // Lifted foreground 3D spotlight card detaches smoothly as camera drops onto the gallery floor
      const liftAlpha = smoothstep((u - 0.8) / 0.2);
      const fractional = cIdx - Math.round(cIdx);

      if (aIdx !== lastActiveTexIndex && textures[aIdx]) {
        spotMat.map = textures[aIdx];
        spotMat.needsUpdate = true;
        lastActiveTexIndex = aIdx;
      }

      spotMat.opacity = liftAlpha;
      spotlightGroup.visible = liftAlpha > 0.01;

      const cardScale = isNarrow ? 0.72 : 1.0;
      spotlightGroup.scale.setScalar(cardScale);

      const cardTargetX = isNarrow ? 0.0 : -1.98;
      const cardTargetY = isNarrow ? 2.52 : 2.52;
      const cardTargetZ = isNarrow ? -2.2 : -3.45;

      spotlightGroup.position.set(
        cardTargetX - fractional * 1.15,
        THREE.MathUtils.lerp(3.55, cardTargetY, liftAlpha),
        THREE.MathUtils.lerp(-RING_RADIUS + 2.5, cardTargetZ, liftAlpha)
      );
      spotlightGroup.rotation.y = (isNarrow ? 0 : 0.24) + ptr.x * 0.045 - fractional * 0.14;
      spotlightGroup.rotation.x = -ptr.y * 0.025;

      // Dim the surrounding 4-row wall slightly (~0.72) on the floor so the lifted foreground card pops cleanly
      const wallTint = THREE.MathUtils.lerp(1.0, 0.72, liftAlpha);
      for (let i = 0; i < wallMeshes.length; i++) {
        const mesh = wallMeshes[i];
        const mat = mesh.material as THREE.MeshBasicMaterial;
        const isCurrentSpot =
          mesh.userData.row === 1 && mesh.userData.projectIndex === aIdx && liftAlpha > 0.65;
        mat.opacity = isCurrentSpot ? 0.14 : 1.0;
        mat.color.setScalar(wallTint);
      }

      // Grounded 3D Isaac figure stays planted at (0, 0, 0) across all 4 camera beats,
      // gently pivoting head & shoulders toward the lifted card
      isaacAvatar.root.rotation.y = THREE.MathUtils.lerp(0.18, 0.28, floorWeight);
      const avatarLookYaw = 0.24 + ptr.x * 0.18 - fractional * 0.34;
      const avatarLookPitch = 0.14 - ptr.y * 0.08;
      isaacAvatar.update(elapsed, avatarLookYaw, avatarLookPitch);

      cardBounceLight.intensity = 0.8 + liftAlpha * 4.4;

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      resizeObserver?.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      textures.forEach((t) => t.dispose());
      floorTex.dispose();
      rowGeometries.forEach((g) => g.dispose());
      spotGeo.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      spotMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [webglUnavailable]);

  if (webglUnavailable) {
    const activeProject = projects[activeIndex] ?? projects[0];
    return (
      <div
        className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black px-4 sm:px-8 md:justify-start md:pl-[7vw]"
        style={{
          background:
            "radial-gradient(ellipse 60% 54% at 50% 62%, rgba(226,219,207,0.22) 0%, rgba(0,0,0,1) 74%)",
        }}
        aria-label="Portfolio spotlight gallery fallback"
      >
        <div
          onClick={() => onStepInside(activeProject)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onStepInside(activeProject);
            }
          }}
          className="relative aspect-[16/10] w-full max-w-[640px] cursor-pointer"
        >
          <EditorialCardFace
            project={activeProject}
            variant="spotlight"
            onStepInside={() => onStepInside(activeProject)}
          />
        </div>
        <img
          src="./images/isaac-3d-avatar.webp"
          alt="3D standing figure of Isaac Gbodimowo"
          className="pointer-events-none fixed bottom-4 left-[56%] hidden h-[340px] w-auto -translate-x-1/2 object-contain drop-shadow-[0_20px_28px_rgba(0,0,0,0.8)] md:block"
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-black select-none"
      aria-label="Interactive 3D WebGL portfolio card tunnel"
    />
  );
}
