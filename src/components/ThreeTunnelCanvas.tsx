import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { TunnelProject } from "../data/portfolio";
import { createProjectCardTextures } from "../lib/cardTextures";
import { createRiggedIsaacAvatar } from "../lib/isaacRig";
import { EditorialCardFace } from "./EditorialCardFace";

interface ThreeTunnelCanvasProps {
  projects: TunnelProject[];
  descent: number;
  continuousIndex: number;
  activeIndex: number;
  pointer: { x: number; y: number };
  onSelectProject: (index: number) => void;
  onStepInside: (project: TunnelProject) => void;
}

const COLUMNS = 14;
const ROWS = 6;
const CYLINDER_RADIUS = 9.4;
const CARD_W = 3.55;
const CARD_H = 2.15;
const ROW_STEP = 2.42;

function createCurvedCardGeometry(width: number, height: number, radius: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 12, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const angle = x / radius;
    const curvedX = Math.sin(angle) * radius;
    const curvedZ = radius - Math.cos(angle) * radius;
    pos.setX(i, curvedX);
    pos.setZ(i, curvedZ);
  }
  geo.computeVertexNormals();
  return geo;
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

  // Live reactive refs read inside the WebGL requestAnimationFrame loop without recreating the scene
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

    // --- Renderer (guarded so restricted WebGL never blanks the page) ---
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
    renderer.toneMappingExposure = 1.06;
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

    // --- Scene & Atmosphere ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x09090b);
    scene.fog = new THREE.FogExp2(0x09090b, 0.022);

    const camera = new THREE.PerspectiveCamera(
      46,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      90
    );

    // --- Architectural Gallery Lighting ---
    const ambient = new THREE.AmbientLight(0xf3eee6, 0.58);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xf7f2e8, 0x16161a, 0.45);
    scene.add(hemi);

    // Overhead gallery spotlight illuminating the circular floor and casting Isaac's real 3D shadow
    const overheadSpot = new THREE.SpotLight(0xfff5e4, 88, 36, Math.PI * 0.32, 0.62, 1.35);
    overheadSpot.position.set(2.4, 14.5, 3.2);
    overheadSpot.target.position.set(0, 0, 0.4);
    overheadSpot.castShadow = true;
    overheadSpot.shadow.mapSize.set(1024, 1024);
    overheadSpot.shadow.camera.near = 2;
    overheadSpot.shadow.camera.far = 26;
    overheadSpot.shadow.bias = -0.0004;
    overheadSpot.shadow.radius = 4;
    scene.add(overheadSpot);
    scene.add(overheadSpot.target);

    // Subtle warm bounce light from the lifted spotlight card onto Isaac's front/shoulders
    const cardBounceLight = new THREE.PointLight(0xffe7c2, 5.5, 9, 1.6);
    cardBounceLight.position.set(-1.3, 2.4, -1.6);
    scene.add(cardBounceLight);

    // Soft rim light behind Isaac so his navy suit shoulders separate cleanly from the dark floor
    const rimLight = new THREE.DirectionalLight(0xd9e3f5, 0.72);
    rimLight.position.set(2.5, 4.5, 5.5);
    scene.add(rimLight);

    // --- Illuminated Circular Gallery Floor ---
    const floorGeo = new THREE.CircleGeometry(CYLINDER_RADIUS + 2.2, 72);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xd2cbc0,
      roughness: 0.88,
      metalness: 0.04,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // --- Project Card Textures ---
    const textures = createProjectCardTextures(
      stateRef.current.projects,
      renderer.capabilities.getMaxAnisotropy()
    );

    // --- 6-Tier Cylindrical Card Wall (84 curved panels) ---
    const cylinderGroup = new THREE.Group();
    scene.add(cylinderGroup);

    const curvedGeo = createCurvedCardGeometry(CARD_W, CARD_H, CYLINDER_RADIUS);
    const wallMeshes: THREE.Mesh[] = [];
    const stepAngle = (Math.PI * 2) / COLUMNS;
    const count = stateRef.current.projects.length;

    for (let row = 0; row < ROWS; row++) {
      const y = 1.42 + row * ROW_STEP;
      const rowPhase = row % 2 === 0 ? 0 : stepAngle * 0.42;

      for (let col = 0; col < COLUMNS; col++) {
        const projectIndex = (col + row * 4) % count;
        const theta = col * stepAngle + rowPhase;

        const mat = new THREE.MeshBasicMaterial({
          map: textures[projectIndex],
          color: new THREE.Color(0xe6e1d8),
          transparent: true,
          opacity: 0.96,
        });

        const mesh = new THREE.Mesh(curvedGeo, mat);
        // Position along the inside circumference facing inward toward (0, y, 0)
        mesh.position.set(
          Math.sin(theta) * CYLINDER_RADIUS,
          y,
          -Math.cos(theta) * CYLINDER_RADIUS
        );
        mesh.rotation.y = -theta;
        mesh.userData = {
          kind: "wall",
          projectIndex,
          row,
          col,
        };
        cylinderGroup.add(mesh);
        wallMeshes.push(mesh);
      }
    }

    // --- Lifted Foreground 3D Spotlight Card ---
    const spotlightGroup = new THREE.Group();
    scene.add(spotlightGroup);

    const spotGeo = new THREE.PlaneGeometry(4.55, 2.84);
    const spotMat = new THREE.MeshBasicMaterial({
      map: textures[0],
      transparent: true,
      opacity: 0,
    });
    const spotlightMesh = new THREE.Mesh(spotGeo, spotMat);
    spotlightMesh.userData = { kind: "spotlight" };
    spotlightGroup.add(spotlightMesh);

    // Subtle dark architectural backing frame behind the lifted card
    const frameGeo = new THREE.BoxGeometry(4.61, 2.9, 0.05);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x16161a,
      roughness: 0.5,
      metalness: 0.25,
      transparent: true,
      opacity: 0,
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.z = -0.035;
    spotlightGroup.add(frameMesh);

    // --- Rigged 3D Isaac Avatar Standing in the Center of the Gallery ---
    const isaacAvatar = createRiggedIsaacAvatar();
    isaacAvatar.root.position.set(0.32, 0, 0.85);
    // Slight natural angle facing toward the lifted card on the left-front wall
    isaacAvatar.root.rotation.y = 0.22;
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
      if (dist > 7) return; // Ignore drags

      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(ndc, camera);

      // Check lifted spotlight card first when visible
      if (spotMat.opacity > 0.5) {
        const spotHits = raycaster.intersectObject(spotlightMesh, false);
        if (spotHits.length > 0) {
          const active = stateRef.current.projects[stateRef.current.activeIndex];
          if (active) stateRef.current.onStepInside(active);
          return;
        }
      }

      // Otherwise check curved wall cards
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
    const lookTarget = new THREE.Vector3();
    let lastActiveTexIndex = -1;
    let frameCount = 0;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      frameCount += 1;
      if (frameCount % 4 === 0) {
        renderer.shadowMap.needsUpdate = true;
      }

      const elapsed = clock.getElapsedTime();
      const { descent: rawDescent, continuousIndex: cIdx, activeIndex: aIdx, pointer: ptr } =
        stateRef.current;

      // Smooth cubic ease for the camera flight down the vertical tunnel shaft
      const d = Math.min(1, Math.max(0, rawDescent));
      const eased = 1 - Math.pow(1 - d, 3);

      // True 3D camera flight:
      // Top of tunnel (eased=0): high overhead at y=13.6 looking steeply down the shaft into the lit floor & Isaac's head
      // Gallery floor (eased=1): eye-level at y=1.68 behind & right of Isaac looking across his shoulder at the lifted card
      const isNarrow = container.clientWidth < 768;
      const camX = THREE.MathUtils.lerp(0.65, isNarrow ? 0.1 : 0.42, eased) + ptr.x * 0.36 * eased;
      const camY = THREE.MathUtils.lerp(13.8, isNarrow ? 1.9 : 1.72, eased) - ptr.y * 0.16 * eased;
      const camZ = THREE.MathUtils.lerp(4.4, isNarrow ? 5.2 : 4.25, eased);
      camera.position.set(camX, camY, camZ);

      const lookX = THREE.MathUtils.lerp(-0.15, isNarrow ? 0 : -0.62, eased) + ptr.x * 0.22 * eased;
      const lookY = THREE.MathUtils.lerp(0.85, isNarrow ? 2.15 : 2.02, eased) - ptr.y * 0.14 * eased;
      const lookZ = THREE.MathUtils.lerp(-1.1, -2.6, eased);
      lookTarget.set(lookX, lookY, lookZ);
      camera.lookAt(lookTarget);

      // Rotate the cylindrical wall smoothly as you browse works + gentle descent orbit
      const targetCylinderRot = cIdx * stepAngle + (1 - eased) * -0.45;
      cylinderGroup.rotation.y = targetCylinderRot;

      // Lifted foreground spotlight card glides forward off the wall on arrival at floor
      const liftAlpha = Math.max(0, Math.min(1, (eased - 0.62) / 0.38));
      const fractional = cIdx - Math.round(cIdx);

      if (aIdx !== lastActiveTexIndex && textures[aIdx]) {
        spotMat.map = textures[aIdx];
        spotMat.needsUpdate = true;
        lastActiveTexIndex = aIdx;
      }

      spotMat.opacity = liftAlpha;
      frameMat.opacity = liftAlpha * 0.95;
      spotlightGroup.visible = liftAlpha > 0.01;

      const cardTargetX = isNarrow ? 0 : -1.28;
      const cardTargetY = isNarrow ? 2.55 : 2.34;
      const cardTargetZ = isNarrow ? -1.85 : -2.15;

      spotlightGroup.position.set(
        cardTargetX - fractional * 1.15,
        THREE.MathUtils.lerp(1.4, cardTargetY, liftAlpha),
        THREE.MathUtils.lerp(-CYLINDER_RADIUS + 1.2, cardTargetZ, liftAlpha)
      );
      spotlightGroup.rotation.y = (isNarrow ? 0 : 0.25) + ptr.x * 0.06 - fractional * 0.16;
      spotlightGroup.rotation.x = -ptr.y * 0.035;

      // Slightly dim background wall panels once the spotlight card lifts forward
      const wallTint = THREE.MathUtils.lerp(0.98, 0.72, liftAlpha);
      for (let i = 0; i < wallMeshes.length; i++) {
        const mesh = wallMeshes[i];
        const mat = mesh.material as THREE.MeshBasicMaterial;
        const isCurrentSpot =
          mesh.userData.row === 0 && mesh.userData.projectIndex === aIdx && liftAlpha > 0.65;
        mat.opacity = isCurrentSpot ? 0.16 : 0.96;
        mat.color.setScalar(wallTint);
      }

      // Position & animate rigged 3D Isaac figure
      // Centered on the lit circular floor during overhead crane; stands right beside the lifted card at floor level
      isaacAvatar.root.position.x = THREE.MathUtils.lerp(0.05, isNarrow ? 0.82 : 0.44, eased);
      isaacAvatar.root.position.z = THREE.MathUtils.lerp(0.25, isNarrow ? 0.95 : 1.08, eased);
      isaacAvatar.root.rotation.y = THREE.MathUtils.lerp(0.18, 0.34, eased);

      const avatarLookYaw = 0.28 + ptr.x * 0.22 - fractional * 0.35;
      const avatarLookPitch = 0.14 - ptr.y * 0.1;
      isaacAvatar.update(elapsed, avatarLookYaw, avatarLookPitch);

      cardBounceLight.intensity = 1.5 + liftAlpha * 5.2;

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
      curvedGeo.dispose();
      spotGeo.dispose();
      frameGeo.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      spotMat.dispose();
      frameMat.dispose();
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
        className="relative flex h-full w-full items-center justify-center overflow-hidden px-4 sm:px-8 md:justify-start md:pl-[7vw]"
        style={{
          background:
            "radial-gradient(ellipse 65% 58% at 50% 62%, rgba(218,210,196,0.22) 0%, rgba(16,16,19,0.96) 72%)",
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
          className="pointer-events-none fixed bottom-4 left-[56%] hidden h-[340px] w-auto -translate-x-1/2 object-contain drop-shadow-[0_20px_28px_rgba(0,0,0,0.75)] md:block"
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden select-none"
      aria-label="Interactive 3D WebGL portfolio card tunnel"
    />
  );
}
