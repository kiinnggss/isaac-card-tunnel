import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { TunnelProject } from "../data/portfolio";
import { mountCanvas2DTunnel } from "../lib/canvas2dTunnel";
import { createProjectCardTextures } from "../lib/cardTextures";
import { FLOOR_WORLD_RADIUS, createArchitecturalFloorCanvas } from "../lib/floorMapTexture";
import {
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

/** Soft glowing floor chevron marker that glides ahead of Isaac down the mapped walkway. */
function createTrailBeaconTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const glow = ctx.createRadialGradient(size * 0.5, size * 0.5, 8, size * 0.5, size * 0.5, size * 0.46);
    glow.addColorStop(0.0, "rgba(246, 236, 214, 0.36)");
    glow.addColorStop(0.55, "rgba(246, 236, 214, 0.1)");
    glow.addColorStop(1.0, "rgba(246, 236, 214, 0.0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = "rgba(255, 248, 232, 0.92)";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(size * 0.24, size * 0.64);
    ctx.lineTo(size * 0.5, size * 0.34);
    ctx.lineTo(size * 0.76, size * 0.64);
    ctx.stroke();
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

    // Overhead spotlight tracking Isaac along the walkway
    const overheadSpot = new THREE.SpotLight(0xfff6e8, 125, 44, Math.PI * 0.36, 0.72, 1.25);
    overheadSpot.position.set(4.2, 15.5, 4.6);
    overheadSpot.target.position.set(0, 0, 0);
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

    // --- Full-rotunda architectural floor map (spans entire 17.5m amphitheater with mapped directional trail) ---
    const floorCanvas = createArchitecturalFloorCanvas(2048);
    const floorTex = new THREE.CanvasTexture(floorCanvas);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    floorTex.needsUpdate = true;
    const floorGeo = new THREE.PlaneGeometry(FLOOR_WORLD_RADIUS * 2, FLOOR_WORLD_RADIUS * 2);
    const floorMat = new THREE.MeshBasicMaterial({ map: floorTex });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    scene.add(floorMesh);

    // Live glowing wayfinding chevron gliding ahead of Isaac down the mapped trail
    const beaconTex = createTrailBeaconTexture();
    const beaconGeo = new THREE.PlaneGeometry(1.35, 1.35);
    const beaconMat = new THREE.MeshBasicMaterial({
      map: beaconTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
    });
    const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    beaconMesh.rotation.x = -Math.PI / 2;
    beaconMesh.position.set(0, 0.012, 10.8);
    beaconMesh.renderOrder = 3;
    scene.add(beaconMesh);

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

    // --- Single stacked-alpha H.264 MP4 avatar atlas (universal iOS Safari, Android Chrome & Desktop transparency) ---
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
    posterTex.colorSpace = THREE.NoColorSpace;

    const atlasTex = new THREE.VideoTexture(videoRig.video);
    atlasTex.colorSpace = THREE.NoColorSpace;
    atlasTex.minFilter = THREE.LinearFilter;
    atlasTex.magFilter = THREE.LinearFilter;
    atlasTex.generateMipmaps = false;

    const avatarGeo = new THREE.PlaneGeometry(videoW, videoH);
    const avatarUniforms = {
      uMap: { value: posterTex as THREE.Texture },
      uTint: { value: new THREE.Color(1, 1, 1) },
      uStacked: { value: 0.0 },
    };
    const avatarMat = new THREE.ShaderMaterial({
      uniforms: avatarUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uTint;
        uniform float uStacked;
        varying vec2 vUv;
        void main() {
          if (uStacked > 0.5) {
            float safeV = clamp(vUv.y, 0.003, 0.997);
            vec2 rgbUv = vec2(vUv.x, 0.5 + safeV * 0.5);
            vec2 alphaUv = vec2(vUv.x, safeV * 0.5);
            vec3 rgb = texture2D(uMap, rgbUv).rgb;
            float rawA = texture2D(uMap, alphaUv).r;
            float alpha = smoothstep(0.08, 0.92, rawA);
            if (alpha < 0.02) discard;
            gl_FragColor = vec4(rgb * uTint, alpha);
          } else {
            vec4 tex = texture2D(uMap, vUv);
            if (tex.a < 0.02) discard;
            gl_FragColor = vec4(tex.rgb * uTint, tex.a);
          }
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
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
        avatarZ: frame.avatarPos.z,
        continuousIndex: state.continuousIndex,
        steppingInto: Boolean(state.steppingInto),
        dt,
      });

      const activeVideo = videoRig.getActiveVideo();
      if (activeVideo) {
        if (avatarUniforms.uMap.value !== atlasTex) {
          avatarUniforms.uMap.value = atlasTex;
          avatarUniforms.uStacked.value = 1.0;
        }
        atlasTex.needsUpdate = true;
        avatarPlane.scale.x = videoRig.getActiveAspect() / VIDEO_AVATAR_ASPECT;
        avatarPlane.position.x = videoRig.getActiveFootOffsetX();
        avatarPlane.visible = true;
      } else if (state.descent < 0.9 && avatarUniforms.uMap.value === posterTex && videoRig.isPosterReady()) {
        if (!posterUploaded) {
          posterTex.needsUpdate = true;
          posterUploaded = true;
        }
        const posterAspect = videoRig.poster.naturalWidth / Math.max(1, videoRig.poster.naturalHeight);
        avatarPlane.scale.x = posterAspect / VIDEO_AVATAR_ASPECT;
        avatarPlane.position.x = 0;
        avatarPlane.visible = true;
      }

      // Live wayfinding chevron glides strictly ahead of Isaac and dissolves before entering the Arrival Ring
      const beaconAlpha = Math.max(0, Math.min(1, (frame.avatarPos.z - 2.6) / 1.8));
      beaconMesh.visible = beaconAlpha > 0.01;
      beaconMat.opacity = beaconAlpha * (0.68 + 0.18 * Math.sin(performance.now() * 0.004));
      beaconMesh.position.set(0, 0.012, frame.avatarPos.z - 1.55);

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
      avatarUniforms.uTint.value.setRGB(1 + warmTint, 1 + warmTint * 0.55, 1 - warmTint * 0.25);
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
      atlasTex.dispose();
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
      beaconTex.dispose();
      beaconGeo.dispose();
      beaconMat.dispose();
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
