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

const COLUMNS = 12;
const ROWS = 7;
const CYLINDER_RADIUS = 6.2;
const CARD_W = 2.75;
const CARD_H = 1.68;
const ROW_STEP = 1.84;

function computeResponsiveFov(width: number, height: number): number {
  const aspect = width / Math.max(1, height);
  if (aspect >= 1.15) return 58;
  // Keep horizontal field of view wide (~66deg) on portrait phones so tunnel walls always frame the screen
  const targetHorizRad = THREE.MathUtils.degToRad(66);
  const vertRad = 2 * Math.atan(Math.tan(targetHorizRad / 2) / Math.max(0.42, aspect));
  return Math.min(92, Math.max(58, THREE.MathUtils.radToDeg(vertRad)));
}

function createCurvedCardGeometry(width: number, height: number, radius: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 10, 1);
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

function createFloorSpotlightTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "#EDE6DA");
    grad.addColorStop(0.28, "#C6BEB0");
    grad.addColorStop(0.55, "#5A554E");
    grad.addColorStop(0.82, "#19181A");
    grad.addColorStop(1, "#09090B");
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

    // --- Scene & Atmosphere ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x09090b);
    scene.fog = new THREE.FogExp2(0x09090b, 0.028);

    const camera = new THREE.PerspectiveCamera(
      computeResponsiveFov(initW, initH),
      initW / initH,
      0.1,
      80
    );

    // --- Architectural Gallery Lighting ---
    const ambient = new THREE.AmbientLight(0xf3eee6, 0.65);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xf7f2e8, 0x16161a, 0.45);
    scene.add(hemi);

    const overheadSpot = new THREE.SpotLight(0xfff5e4, 72, 32, Math.PI * 0.34, 0.65, 1.3);
    overheadSpot.position.set(1.8, 12.0, 2.4);
    overheadSpot.target.position.set(0, 0, 0.2);
    overheadSpot.castShadow = true;
    overheadSpot.shadow.mapSize.set(1024, 1024);
    overheadSpot.shadow.camera.near = 2;
    overheadSpot.shadow.camera.far = 22;
    overheadSpot.shadow.bias = -0.0005;
    overheadSpot.shadow.radius = 4;
    scene.add(overheadSpot);
    scene.add(overheadSpot.target);

    const cardBounceLight = new THREE.PointLight(0xffe7c2, 4.8, 8, 1.5);
    cardBounceLight.position.set(-0.9, 2.2, -0.8);
    scene.add(cardBounceLight);

    const rimLight = new THREE.DirectionalLight(0xd9e3f5, 0.78);
    rimLight.position.set(2.2, 4.2, 4.8);
    scene.add(rimLight);

    // --- Illuminated Circular Gallery Floor with Radial Spotlight Falloff ---
    const floorTex = createFloorSpotlightTexture();
    const floorGeo = new THREE.CircleGeometry(CYLINDER_RADIUS + 1.4, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.9,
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

    // --- 7-Tier Tight Cylindrical Card Shaft (84 curved panels) ---
    const cylinderGroup = new THREE.Group();
    scene.add(cylinderGroup);

    const curvedGeo = createCurvedCardGeometry(CARD_W, CARD_H, CYLINDER_RADIUS);
    const wallMeshes: THREE.Mesh[] = [];
    const stepAngle = (Math.PI * 2) / COLUMNS;
    const count = stateRef.current.projects.length;

    for (let row = 0; row < ROWS; row++) {
      const y = 1.1 + row * ROW_STEP;
      const rowPhase = row % 2 === 0 ? 0 : stepAngle * 0.45;

      for (let col = 0; col < COLUMNS; col++) {
        const projectIndex = (col + row * 4) % count;
        const theta = col * stepAngle + rowPhase;

        const mat = new THREE.MeshBasicMaterial({
          map: textures[projectIndex],
          color: new THREE.Color(0xeeebe3),
          transparent: true,
          opacity: 0.98,
        });

        const mesh = new THREE.Mesh(curvedGeo, mat);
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

    const spotGeo = new THREE.PlaneGeometry(3.45, 2.15);
    const spotMat = new THREE.MeshBasicMaterial({
      map: textures[0],
      transparent: true,
      opacity: 0,
    });
    const spotlightMesh = new THREE.Mesh(spotGeo, spotMat);
    spotlightMesh.userData = { kind: "spotlight" };
    spotlightGroup.add(spotlightMesh);

    const frameGeo = new THREE.BoxGeometry(3.5, 2.2, 0.045);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x16161a,
      roughness: 0.5,
      metalness: 0.25,
      transparent: true,
      opacity: 0,
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.z = -0.03;
    spotlightGroup.add(frameMesh);

    // --- Rigged 3D Isaac Avatar Standing in the Center of the Gallery ---
    const isaacAvatar = createRiggedIsaacAvatar();
    isaacAvatar.root.position.set(0.15, 0, 0.55);
    isaacAvatar.root.rotation.y = 0.22;
    scene.add(isaacAvatar.root);

    // --- Raycasting for Clicks ---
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
      camera.fov = computeResponsiveFov(w, h);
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

      const d = Math.min(1, Math.max(0, rawDescent));
      const eased = 1 - Math.pow(1 - d, 3);

      const w = container.clientWidth || window.innerWidth;
      const isNarrow = w < 768;

      // Overhead crane (eased=0): looking down inside the tight 7-tier card shaft so rows wrap all around
      // Floor gallery (eased=1): eye level behind & right of 3D Isaac looking at the lifted spotlight card
      const camX = THREE.MathUtils.lerp(0.35, isNarrow ? 0.05 : 0.34, eased) + ptr.x * 0.28 * eased;
      const camY = THREE.MathUtils.lerp(11.4, isNarrow ? 1.82 : 1.62, eased) - ptr.y * 0.14 * eased;
      const camZ = THREE.MathUtils.lerp(3.8, isNarrow ? 3.85 : 3.45, eased);
      camera.position.set(camX, camY, camZ);

      const lookX = THREE.MathUtils.lerp(-0.1, isNarrow ? 0 : -0.45, eased) + ptr.x * 0.18 * eased;
      const lookY = THREE.MathUtils.lerp(1.5, isNarrow ? 2.05 : 1.88, eased) - ptr.y * 0.12 * eased;
      const lookZ = THREE.MathUtils.lerp(-1.9, -2.0, eased);
      lookTarget.set(lookX, lookY, lookZ);
      camera.lookAt(lookTarget);

      cylinderGroup.rotation.y = cIdx * stepAngle + (1 - eased) * -0.4;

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

      const cardTargetX = isNarrow ? 0 : -0.92;
      const cardTargetY = isNarrow ? 2.48 : 2.15;
      const cardTargetZ = isNarrow ? -1.1 : -1.25;

      spotlightGroup.position.set(
        cardTargetX - fractional * 0.95,
        THREE.MathUtils.lerp(1.2, cardTargetY, liftAlpha),
        THREE.MathUtils.lerp(-CYLINDER_RADIUS + 1.0, cardTargetZ, liftAlpha)
      );
      spotlightGroup.rotation.y = (isNarrow ? 0 : 0.22) + ptr.x * 0.05 - fractional * 0.14;
      spotlightGroup.rotation.x = -ptr.y * 0.03;

      const wallTint = THREE.MathUtils.lerp(1.0, 0.76, liftAlpha);
      for (let i = 0; i < wallMeshes.length; i++) {
        const mesh = wallMeshes[i];
        const mat = mesh.material as THREE.MeshBasicMaterial;
        const isCurrentSpot =
          mesh.userData.row === 0 && mesh.userData.projectIndex === aIdx && liftAlpha > 0.65;
        mat.opacity = isCurrentSpot ? 0.14 : 0.98;
        mat.color.setScalar(wallTint);
      }

      isaacAvatar.root.position.x = THREE.MathUtils.lerp(0.0, isNarrow ? 0.52 : 0.34, eased);
      isaacAvatar.root.position.z = THREE.MathUtils.lerp(-0.15, isNarrow ? 0.68 : 0.88, eased);
      isaacAvatar.root.rotation.y = THREE.MathUtils.lerp(0.18, 0.32, eased);

      const avatarLookYaw = 0.26 + ptr.x * 0.2 - fractional * 0.32;
      const avatarLookPitch = 0.14 - ptr.y * 0.08;
      isaacAvatar.update(elapsed, avatarLookYaw, avatarLookPitch);

      cardBounceLight.intensity = 1.4 + liftAlpha * 4.5;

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
