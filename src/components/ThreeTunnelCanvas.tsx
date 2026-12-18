import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { TunnelProject } from "../data/portfolio";
import { mountCanvas2DTunnel } from "../lib/canvas2dTunnel";
import { createProjectCardTextures } from "../lib/cardTextures";
import {
  type AvatarClipId,
  AVATAR_CLIP_URLS,
  VIDEO_AVATAR_ASPECT,
  VIDEO_FEET_V,
  VIDEO_VISIBLE_H_FRAC,
  createContactShadowTexture,
  createVideoIsaacRig,
} from "../lib/videoIsaacAvatar";
import { gallerySound } from "../lib/sound";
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
  steppingInto?: boolean;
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

/** Architectural slate gallery walkway leading from the entrance (z=+13.5) to the center spotlight (z=0). */
function createWalkwayTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, w, h);

    // Subtle horizontal profile: matte dark basalt center fading cleanly to transparent at left/right edges
    const bodyGrad = ctx.createLinearGradient(0, 0, w, 0);
    bodyGrad.addColorStop(0.0, "rgba(0,0,0,0)");
    bodyGrad.addColorStop(0.12, "rgba(26,25,24,0.88)");
    bodyGrad.addColorStop(0.5, "rgba(56,53,49,0.94)");
    bodyGrad.addColorStop(0.88, "rgba(26,25,24,0.88)");
    bodyGrad.addColorStop(1.0, "rgba(0,0,0,0)");
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(0, 0, w, h);

    // Recessed architectural slab seams every ~1.35m so forward footstep motion is unmistakable
    const slabs = 10;
    for (let i = 1; i < slabs; i++) {
      const y = Math.round((i / slabs) * h);
      const seamGrad = ctx.createLinearGradient(w * 0.1, y, w * 0.9, y);
      seamGrad.addColorStop(0.0, "rgba(235,226,210,0)");
      seamGrad.addColorStop(0.18, "rgba(235,226,210,0.22)");
      seamGrad.addColorStop(0.5, "rgba(244,237,225,0.34)");
      seamGrad.addColorStop(0.82, "rgba(235,226,210,0.22)");
      seamGrad.addColorStop(1.0, "rgba(235,226,210,0)");
      ctx.fillStyle = seamGrad;
      ctx.fillRect(w * 0.1, y, w * 0.8, 3);

      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(w * 0.12, y + 3, w * 0.76, 2);
    }

    // Fine warm champagne architectural edge guide rails along both sides of the runway
    const drawRail = (x: number) => {
      const railGrad = ctx.createLinearGradient(0, 0, 0, h);
      railGrad.addColorStop(0.0, "rgba(232,218,195,0.0)");
      railGrad.addColorStop(0.12, "rgba(232,218,195,0.42)");
      railGrad.addColorStop(0.88, "rgba(232,218,195,0.34)");
      railGrad.addColorStop(1.0, "rgba(232,218,195,0.0)");
      ctx.fillStyle = railGrad;
      ctx.fillRect(x, 0, 4, h);
    };
    drawRail(Math.round(w * 0.13));
    drawRail(Math.round(w * 0.87) - 4);

    // Softly feather the front and back ends into the circular gallery floor and dark entrance
    ctx.globalCompositeOperation = "destination-in";
    const endFade = ctx.createLinearGradient(0, 0, 0, h);
    endFade.addColorStop(0.0, "rgba(255,255,255,0)");
    endFade.addColorStop(0.12, "rgba(255,255,255,1)");
    endFade.addColorStop(0.9, "rgba(255,255,255,1)");
    endFade.addColorStop(1.0, "rgba(255,255,255,0)");
    ctx.fillStyle = endFade;
    ctx.fillRect(0, 0, w, h);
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
  steppingInto = false,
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
    steppingInto,
    projects,
    onSelectProject,
    onStepInside,
  });
  stateRef.current = {
    descent,
    continuousIndex,
    activeIndex,
    pointer,
    steppingInto,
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, initW < 768 ? 2.25 : 2.0));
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
    scene.add(new THREE.AmbientLight(0xf6f2ea, 0.58));
    scene.add(new THREE.HemisphereLight(0xfffaf0, 0x111114, 0.48));

    // Overhead spotlight front-right so Isaac casts a soft shadow toward the upper-left
    const overheadSpot = new THREE.SpotLight(0xfff6e8, 125, 44, Math.PI * 0.36, 0.72, 1.25);
    overheadSpot.position.set(4.2, 15.5, 4.6);
    overheadSpot.target.position.set(0, 0, 0);
    overheadSpot.castShadow = true;
    overheadSpot.shadow.mapSize.set(1024, 1024);
    overheadSpot.shadow.camera.near = 2;
    overheadSpot.shadow.camera.far = 32;
    overheadSpot.shadow.bias = -0.0005;
    overheadSpot.shadow.radius = 4;
    scene.add(overheadSpot);
    scene.add(overheadSpot.target);

    // Warm fill bouncing off the lifted foreground card onto Isaac's face and navy suit
    const cardBounceLight = new THREE.PointLight(0xffe8c8, 4.5, 10, 1.4);
    cardBounceLight.position.set(-1.6, 2.4, -2.1);
    scene.add(cardBounceLight);

    // Cool gallery rim light separating Isaac's shoulders and hair from the dark amphitheater void
    const rimLight = new THREE.DirectionalLight(0xdce4f4, 0.92);
    rimLight.position.set(2.8, 4.2, 5.2);
    scene.add(rimLight);

    // --- Matte circular floor fading to #000000 ---
    const floorTex = createFloorSpotlightTexture();
    const floorGeo = new THREE.CircleGeometry(RING_RADIUS + 3.0, 96);
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.92, metalness: 0.02 });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // --- Architectural gallery walkway leading straight into the center spotlight ---
    const walkwayTex = createWalkwayTexture();
    walkwayTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const walkwayGeo = new THREE.PlaneGeometry(3.5, 13.8);
    const walkwayMat = new THREE.MeshBasicMaterial({
      map: walkwayTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.94,
    });
    const walkwayMesh = new THREE.Mesh(walkwayGeo, walkwayMat);
    walkwayMesh.rotation.x = -Math.PI / 2;
    walkwayMesh.position.set(0, 0.003, 6.7);
    walkwayMesh.renderOrder = 2;
    scene.add(walkwayMesh);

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

    // --- Multi-clip transparent VP9 avatar state machine (idle -> turn-away -> walk-away -> walk-to-side -> side-scroll -> side-tap -> side-to-front) ---
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const videoRig = createVideoIsaacRig(prefersReducedMotion);

    const videoH = 1.92 / VIDEO_VISIBLE_H_FRAC;
    const videoW = videoH * VIDEO_AVATAR_ASPECT;
    const videoOriginY = videoH * VIDEO_FEET_V;

    const avatarGroup = new THREE.Group();
    scene.add(avatarGroup);

    const posterTex = new THREE.Texture(videoRig.poster);
    posterTex.colorSpace = THREE.SRGBColorSpace;

    const clipIds = Object.keys(AVATAR_CLIP_URLS) as AvatarClipId[];
    const clipTextures = {} as Record<AvatarClipId, THREE.VideoTexture>;
    for (const id of clipIds) {
      const tex = new THREE.VideoTexture(videoRig.clips[id]);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      clipTextures[id] = tex;
    }

    const avatarGeo = new THREE.PlaneGeometry(videoW, videoH);
    const avatarMat = new THREE.MeshBasicMaterial({
      map: posterTex,
      transparent: true,
      alphaTest: 0.01,
      depthWrite: false,
      side: THREE.DoubleSide,
      opacity: 1,
    });

    const avatarPlane = new THREE.Mesh(avatarGeo, avatarMat);
    avatarPlane.position.set(0, videoOriginY - videoH * 0.5, 0);
    avatarPlane.renderOrder = 10;
    avatarPlane.visible = false;
    avatarGroup.add(avatarPlane);

    // Soft double-sneaker contact shadow on the floor
    const contactTex = createContactShadowTexture();
    const contactGeo = new THREE.PlaneGeometry(1.18, 1.18);
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
    });
    const contactMesh = new THREE.Mesh(contactGeo, contactMat);
    contactMesh.rotation.x = -Math.PI / 2;
    contactMesh.position.set(-0.04, 0.006, -0.02);
    contactMesh.renderOrder = 5;
    scene.add(contactMesh);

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
        if (active) {
          videoRig.triggerTap();
          stateRef.current.onStepInside(active);
        }
        return;
      }
      if (avatarPlane.visible && raycaster.intersectObject(avatarPlane, false).length > 0) {
        gallerySound.playTick(520);
        videoRig.triggerTap();
        return;
      }
      const wallHits = raycaster.intersectObjects(wallMeshes, false);
      const idx = wallHits[0]?.object.userData?.projectIndex;
      if (typeof idx === "number") {
        videoRig.triggerTap();
        stateRef.current.onSelectProject(idx);
      }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const handleResize = () => {
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 768 ? 2.25 : 2.0));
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
    let stepInProgress = 0;
    let posterUploaded = false;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, clock.getDelta()));

      const state = stateRef.current;
      if (state.steppingInto) {
        stepInProgress = Math.min(1, stepInProgress + dt / 0.68);
      } else {
        stepInProgress = Math.max(0, stepInProgress - dt / 0.35);
      }
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      computeTunnelFrame({ ...state, stepInProgress }, w, h, frame);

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

      videoRig.update({
        descent: state.descent,
        continuousIndex: state.continuousIndex,
        steppingInto: Boolean(state.steppingInto),
        dt,
      });

      const activeVideo = videoRig.getActiveVideo();
      if (activeVideo) {
        const activeClipId =
          activeVideo === videoRig.clips[videoRig.getActiveClipId()]
            ? videoRig.getActiveClipId()
            : "idle";
        const targetTex = clipTextures[activeClipId];
        if (avatarMat.map !== targetTex) {
          avatarMat.map = targetTex;
          avatarMat.needsUpdate = true;
        }
        avatarPlane.scale.x = videoRig.getActiveAspect() / VIDEO_AVATAR_ASPECT;
        avatarPlane.visible = true;
      } else if (videoRig.isPosterReady()) {
        if (!posterUploaded) {
          posterTex.needsUpdate = true;
          posterUploaded = true;
        }
        avatarPlane.scale.x = 1;
        avatarPlane.visible = true;
      }

      // Position Isaac and his grounded contact shadow along the walkway and spotlight
      avatarGroup.position.copy(frame.avatarPos);
      avatarGroup.rotation.y = Math.atan2(
        frame.camPos.x - frame.avatarPos.x,
        frame.camPos.z - frame.avatarPos.z
      );
      contactMesh.position.set(frame.avatarPos.x - 0.04, 0.008, frame.avatarPos.z - 0.02);
      overheadSpot.position.set(4.2, 15.5, frame.avatarPos.z + 4.6);
      overheadSpot.target.position.set(0, 0, frame.avatarPos.z);
      overheadSpot.target.updateMatrixWorld();
      const warmTint = frame.liftAlpha * 0.055;
      avatarMat.color.setRGB(1 + warmTint, 1 + warmTint * 0.55, 1 - warmTint * 0.25);
      contactMat.opacity = 0.92;

      cardBounceLight.position.set(
        frame.spotPos.x * 0.72,
        Math.max(1.8, frame.spotPos.y * 0.9),
        frame.spotPos.z * 0.62
      );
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
      videoRig.dispose();
      clipIds.forEach((id) => clipTextures[id].dispose());
      posterTex.dispose();
      avatarGeo.dispose();
      avatarMat.dispose();
      contactGeo.dispose();
      contactMat.dispose();
      contactTex.dispose();
      wallMeshes.forEach((m) => (m.material as THREE.Material).dispose());
      rowGeometries.forEach((g) => g.dispose());
      floorTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      walkwayTex.dispose();
      walkwayGeo.dispose();
      walkwayMat.dispose();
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
