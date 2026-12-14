import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { TunnelProject } from "../data/portfolio";
import { mountCanvas2DTunnel } from "../lib/canvas2dTunnel";
import { createProjectCardTextures } from "../lib/cardTextures";
import {
  FLOW_AVATAR_ASPECT,
  FLOW_FEET_V,
  FLOW_PIVOTS,
  FLOW_VISIBLE_H_FRAC,
  RELAXED_ARM_RAD,
} from "../lib/flowAvatar";
import { createRiggedIsaacAvatar } from "../lib/isaacRig";
import {
  CARD_H,
  CARD_W,
  RING_RADIUS,
  SPOT_H,
  SPOT_W,
  ROW_SPECS,
  buildWallSlots,
  computeTunnelFrame,
  createConcaveCardGeometry,
  createTunnelFrame,
  isDetachedSlot,
} from "../lib/tunnelMath";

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

type RendererMode = "webgl" | "2d";

/**
 * three r174 needs WebGL2. When the browser blocks it (hardware acceleration off,
 * blocklisted GPU, remote desktop), use the Canvas 2D 3D renderer instead of a flat card.
 * `?renderer=2d` or `?renderer=webgl` forces a mode for testing.
 */
function detectRendererMode(): RendererMode {
  if (typeof window === "undefined") return "webgl";
  const forced = new URLSearchParams(window.location.search).get("renderer");
  if (forced === "2d") return "2d";
  if (forced === "webgl") return "webgl";
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2");
    if (!gl) return "2d";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return "webgl";
  } catch {
    return "2d";
  }
}

function createFloorSpotlightTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
    grad.addColorStop(0.0, "#EFEAE0");
    grad.addColorStop(0.14, "#D6CFC3");
    grad.addColorStop(0.28, "#8E887E");
    grad.addColorStop(0.45, "#2D2B28");
    grad.addColorStop(0.62, "#0A0A0B");
    grad.addColorStop(0.75, "#000000");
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
  const [mode, setMode] = useState<RendererMode>(detectRendererMode);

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

  // --- Canvas 2D software 3D renderer ---
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mode !== "2d") return;
    return mountCanvas2DTunnel(container, () => stateRef.current);
  }, [mode]);

  // --- WebGL renderer ---
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mode !== "webgl") return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "default",
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      setMode("2d");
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
      setMode("2d");
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost, false);

    // --- Pure #000000 void ---
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    const camera = new THREE.PerspectiveCamera(68, initW / initH, 0.1, 120);

    // --- Gallery lighting ---
    scene.add(new THREE.AmbientLight(0xf6f2ea, 0.72));
    scene.add(new THREE.HemisphereLight(0xfffaf0, 0x111114, 0.42));

    // Overhead spotlight front-right so Isaac casts a soft shadow toward the upper-left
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

    const cardBounceLight = new THREE.PointLight(0xffe8c8, 4.2, 10, 1.5);
    cardBounceLight.position.set(-1.6, 2.5, -2.2);
    scene.add(cardBounceLight);

    const rimLight = new THREE.DirectionalLight(0xdce4f4, 0.78);
    rimLight.position.set(2.5, 4.2, 5.2);
    scene.add(rimLight);

    // --- Matte circular floor fading to #000000 ---
    const floorTex = createFloorSpotlightTexture();
    const floorGeo = new THREE.CircleGeometry(RING_RADIUS + 3.0, 96);
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.92, metalness: 0.02 });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const textures = createProjectCardTextures(
      stateRef.current.projects,
      renderer.capabilities.getMaxAnisotropy()
    );

    // --- Wide 4-row concave amphitheater wall (104 panels) ---
    const ringGroup = new THREE.Group();
    scene.add(ringGroup);
    const rowGeometries = ROW_SPECS.map((spec) => createConcaveCardGeometry(CARD_W, CARD_H, spec.radius));
    const slots = buildWallSlots(stateRef.current.projects.length);
    const wallMeshes = slots.map((slot) => {
      const mat = new THREE.MeshBasicMaterial({
        map: textures[slot.projectIndex],
        color: new THREE.Color(0xffffff),
        transparent: true,
        alphaTest: 0.02,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(rowGeometries[slot.row], mat);
      mesh.position.copy(slot.position);
      mesh.rotation.order = "YXZ";
      mesh.rotation.y = -slot.theta;
      mesh.rotation.x = slot.tiltX;
      mesh.userData = { kind: "wall", projectIndex: slot.projectIndex };
      ringGroup.add(mesh);
      return mesh;
    });

    // --- Lifted foreground card ---
    const spotlightGroup = new THREE.Group();
    spotlightGroup.rotation.order = "YXZ";
    scene.add(spotlightGroup);
    const spotGeo = new THREE.PlaneGeometry(SPOT_W, SPOT_H);
    const spotMat = new THREE.MeshBasicMaterial({ map: textures[0], transparent: true, alphaTest: 0.02, opacity: 0 });
    const spotlightMesh = new THREE.Mesh(spotGeo, spotMat);
    spotlightGroup.add(spotlightMesh);

    // --- Rigged 3D Isaac grounded at the center (used for overhead Beat 2 + fallback while Flow loads) ---
    const isaacAvatar = createRiggedIsaacAvatar();
    scene.add(isaacAvatar.root);

    // --- Articulated 4-layer Google Flow Avatar Rig (Beats 0, 1, and 3) ---
    const flowH = 1.92 / FLOW_VISIBLE_H_FRAC;
    const flowW = flowH * FLOW_AVATAR_ASPECT;
    const flowOriginY = flowH * FLOW_FEET_V;
    const flowRigRoot = new THREE.Group();
    flowRigRoot.visible = false;
    scene.add(flowRigRoot);

    const flowLoader = new THREE.TextureLoader();
    let flowLoadedCount = 0;
    const flowTextures: THREE.Texture[] = [];
    const flowMaterials: THREE.MeshBasicMaterial[] = [];
    const flowGeometries: THREE.PlaneGeometry[] = [];

    const makeFlowLayer = (
      url: string,
      pivotU: number,
      pivotV: number,
      zOffset: number
    ) => {
      const pivot = new THREE.Group();
      const px = (pivotU - 0.5) * flowW;
      const py = flowOriginY - pivotV * flowH;
      pivot.position.set(px, py, zOffset);

      const tex = flowLoader.load(url, () => {
        flowLoadedCount += 1;
      });
      tex.colorSpace = THREE.SRGBColorSpace;
      flowTextures.push(tex);

      const geo = new THREE.PlaneGeometry(flowW, flowH);
      // Shift geometry so the joint pivot sits at local (0, 0, 0)
      geo.translate(-px, flowOriginY - flowH * 0.5 - py, 0);
      flowGeometries.push(geo);

      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.05,
        depthWrite: true,
      });
      flowMaterials.push(mat);

      const mesh = new THREE.Mesh(geo, mat);
      pivot.add(mesh);
      flowRigRoot.add(pivot);
      return pivot;
    };

    const flowArmLPivot = makeFlowLayer(
      "./images/isaac-flow-arm-l.webp",
      FLOW_PIVOTS.leftShoulder.u,
      FLOW_PIVOTS.leftShoulder.v,
      -0.012
    );
    const flowArmRPivot = makeFlowLayer(
      "./images/isaac-flow-arm-r.webp",
      FLOW_PIVOTS.rightShoulder.u,
      FLOW_PIVOTS.rightShoulder.v,
      -0.012
    );
    const flowBodyPivot = makeFlowLayer("./images/isaac-flow-body.webp", 0.5, 0.5, 0);
    const flowHeadPivot = makeFlowLayer(
      "./images/isaac-flow-head.webp",
      FLOW_PIVOTS.neck.u,
      FLOW_PIVOTS.neck.v,
      0.012
    );

    // Subtle soft ground shadow under the Flow rig
    const shadowDiscGeo = new THREE.CircleGeometry(0.68, 32);
    const shadowDiscMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const flowShadowDisc = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
    flowShadowDisc.rotation.x = -Math.PI / 2;
    flowShadowDisc.position.set(-0.18, 0.012, -0.2);
    flowShadowDisc.scale.set(1.25, 0.65, 1);
    flowShadowDisc.visible = false;
    scene.add(flowShadowDisc);

    // --- Raycast clicks ---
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
      if (spotMat.opacity > 0.5 && raycaster.intersectObject(spotlightMesh, false).length > 0) {
        const active = stateRef.current.projects[stateRef.current.activeIndex];
        if (active) stateRef.current.onStepInside(active);
        return;
      }
      const wallHits = raycaster.intersectObjects(wallMeshes, false);
      const idx = wallHits[0]?.object.userData?.projectIndex;
      if (typeof idx === "number") stateRef.current.onSelectProject(idx);
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const handleResize = () => {
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    // --- Render loop ---
    let rafId = 0;
    const clock = new THREE.Clock();
    const frame = createTunnelFrame();
    let lastActiveTexIndex = -1;
    let frameCount = 0;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      frameCount += 1;
      if (frameCount <= 2 || frameCount % 10 === 0) renderer.shadowMap.needsUpdate = true;

      const state = stateRef.current;
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      computeTunnelFrame(state, w, h, frame);

      if (Math.abs(camera.fov - frame.fov) > 0.05) {
        camera.fov = frame.fov;
        camera.updateProjectionMatrix();
      }
      camera.position.copy(frame.camPos);
      camera.lookAt(frame.lookAt);

      ringGroup.rotation.y = frame.ringRotationY;

      if (state.activeIndex !== lastActiveTexIndex && textures[state.activeIndex]) {
        spotMat.map = textures[state.activeIndex];
        spotMat.needsUpdate = true;
        lastActiveTexIndex = state.activeIndex;
      }
      spotMat.opacity = frame.liftAlpha;
      spotlightGroup.visible = frame.liftAlpha > 0.01;
      spotlightGroup.scale.setScalar(frame.spotScale);
      spotlightGroup.position.copy(frame.spotPos);
      spotlightGroup.rotation.y = frame.spotRotY;
      spotlightGroup.rotation.x = frame.spotRotX;

      for (let i = 0; i < wallMeshes.length; i++) {
        const mat = wallMeshes[i].material as THREE.MeshBasicMaterial;
        mat.opacity = isDetachedSlot(slots[i], state.activeIndex, frame.liftAlpha) ? 0.14 : 1.0;
        mat.color.setScalar(frame.wallTint);
      }

      const elapsed = clock.getElapsedTime();
      const horizDist = Math.hypot(frame.camPos.x, frame.camPos.z);
      const elevAngle = Math.atan2(frame.camPos.y - 1.0, Math.max(0.01, horizDist));
      const useFlowRig = flowLoadedCount >= 4 && elevAngle < 0.72;

      flowRigRoot.visible = useFlowRig;
      flowShadowDisc.visible = useFlowRig;
      isaacAvatar.root.visible = !useFlowRig;

      if (useFlowRig) {
        // Face camera horizontally so the back-view rig stays crisp across Beats 0, 1, and 3
        flowRigRoot.rotation.y = Math.atan2(frame.camPos.x, frame.camPos.z);
        const breath = Math.sin(elapsed * 1.45);
        const breathY = breath * 0.008;
        const armSway = Math.sin(elapsed * 1.1) * 0.022 + breath * 0.008;
        const observeScan = Math.sin(elapsed * 0.65) * 0.045 * frame.floorWeight;
        const cardGlance = 0.055 * frame.liftAlpha;
        // Three.js Z rotation is CCW positive (+Y up): left arm rotates +RELAXED_ARM_RAD (inward)
        flowArmLPivot.rotation.z = RELAXED_ARM_RAD - armSway;
        flowArmRPivot.rotation.z = -RELAXED_ARM_RAD + armSway;
        flowArmLPivot.position.y = flowOriginY - FLOW_PIVOTS.leftShoulder.v * flowH + breathY;
        flowArmRPivot.position.y = flowOriginY - FLOW_PIVOTS.rightShoulder.v * flowH + breathY;
        flowBodyPivot.position.y = flowOriginY - 0.5 * flowH + breathY * 0.65;
        flowHeadPivot.position.y = flowOriginY - FLOW_PIVOTS.neck.v * flowH + breathY;
        flowHeadPivot.rotation.z = Math.max(-0.14, Math.min(0.14, cardGlance + observeScan + frame.avatarLookYaw * 0.14));
      } else {
        isaacAvatar.root.rotation.y = frame.avatarRotY;
        isaacAvatar.update(elapsed, frame.avatarLookYaw, frame.avatarLookPitch);
      }
      cardBounceLight.intensity = frame.bounceIntensity;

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
      flowTextures.forEach((t) => t.dispose());
      flowMaterials.forEach((m) => m.dispose());
      flowGeometries.forEach((g) => g.dispose());
      shadowDiscGeo.dispose();
      shadowDiscMat.dispose();
      wallMeshes.forEach((m) => (m.material as THREE.Material).dispose());
      rowGeometries.forEach((g) => g.dispose());
      floorTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      spotGeo.dispose();
      spotMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, [mode]);

  return (
    <div
      ref={containerRef}
      data-renderer={mode}
      className="relative h-full w-full overflow-hidden bg-black select-none"
      aria-label="Interactive 3D portfolio card tunnel"
    />
  );
}
