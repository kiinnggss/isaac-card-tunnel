import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export interface GlbIsaacAvatar {
  root: THREE.Group;
  isReady: () => boolean;
  update: (
    dt: number,
    worldTarget: THREE.Vector3,
    pointerX: number,
    pointerY: number,
    floorWeight: number,
    cardSwitchDelta: number
  ) => void;
  dispose: () => void;
}

/** Soft double-sneaker contact ambient occlusion shadow on the gallery floor. */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // Broad soft ambient grounding pool
    const pool = ctx.createRadialGradient(size * 0.5, size * 0.5, 8, size * 0.5, size * 0.5, size * 0.46);
    pool.addColorStop(0.0, "rgba(0,0,0,0.42)");
    pool.addColorStop(0.45, "rgba(0,0,0,0.22)");
    pool.addColorStop(0.78, "rgba(0,0,0,0.06)");
    pool.addColorStop(1.0, "rgba(0,0,0,0.0)");
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, size, size);

    // Tight dark contact AO directly under left & right sneaker soles
    const drawFootAO = (cx: number, cy: number, rx: number, ry: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1.0);
      g.addColorStop(0.0, "rgba(0,0,0,0.68)");
      g.addColorStop(0.55, "rgba(0,0,0,0.34)");
      g.addColorStop(1.0, "rgba(0,0,0,0.0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawFootAO(size * 0.41, size * 0.53, 22, 38);
    drawFootAO(size * 0.59, size * 0.53, 22, 38);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createGlbIsaacAvatar(
  url = "./models/isaac-rigged.glb",
  prefersReducedMotion = false
): GlbIsaacAvatar {
  const root = new THREE.Group();
  root.name = "GlbIsaacAvatarRoot";

  // Soft contact shadow locked strictly on the floor under the sneakers (rotates with Isaac's stance)
  const contactTex = createContactShadowTexture();
  const contactGeo = new THREE.PlaneGeometry(1.15, 1.15);
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.92,
  });
  const contactMesh = new THREE.Mesh(contactGeo, contactMat);
  contactMesh.rotation.x = -Math.PI / 2;
  contactMesh.position.set(0, 0.004, 0.03);
  root.add(contactMesh);

  let ready = false;
  let disposed = false;
  let modelScene: THREE.Object3D | null = null;
  let mixer: THREE.AnimationMixer | null = null;

  let spine1Bone: THREE.Bone | null = null;
  let chestBone: THREE.Bone | null = null;
  let neckBone: THREE.Bone | null = null;
  let headBone: THREE.Bone | null = null;

  // Critically damped look state (rad)
  let smoothYaw = 0;
  let smoothPitch = 0;
  let glanceImpulse = 0;

  const loader = new GLTFLoader();
  loader.load(
    url,
    (gltf) => {
      if (disposed) return;
      modelScene = gltf.scene;
      modelScene.traverse((obj) => {
        if ((obj as THREE.Bone).isBone) {
          if (obj.name === "Spine1") spine1Bone = obj as THREE.Bone;
          else if (obj.name === "Chest") chestBone = obj as THREE.Bone;
          else if (obj.name === "Neck") neckBone = obj as THREE.Bone;
          else if (obj.name === "Head") headBone = obj as THREE.Bone;
        }
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
            mesh.frustumCulled = false;
          }
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial) {
              const isAccessory =
                m.name.includes("Sunglass") || m.name.includes("Chrome") || m.name.includes("WatchDial");
              m.envMapIntensity = isAccessory ? 1.15 : 0.42;
              m.needsUpdate = true;
            }
          }
        }
      });

      root.add(modelScene);

      if (gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(modelScene);
        const idleClip =
          gltf.animations.find((c) => c.name === "GalleryIdle") ?? gltf.animations[0];
        const action = mixer.clipAction(idleClip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.timeScale = prefersReducedMotion ? 0.15 : 1.0;
        action.play();
        // Evaluate frame 0 immediately so arms drop out of bind A-pose on first render
        mixer.update(0.016);
      }
      ready = true;
    },
    undefined,
    (err) => {
      console.warn("Failed to load rigged Isaac GLB:", err);
    }
  );

  // Reusable math scratch objects (zero per-frame allocations)
  const localDir = new THREE.Vector3();
  const invRootQuat = new THREE.Quaternion();
  const deltaQuat = new THREE.Quaternion();
  const eulerScratch = new THREE.Euler(0, 0, 0, "YXZ");

  const applyBoneDelta = (bone: THREE.Bone | null, yaw: number, pitch: number, roll: number) => {
    if (!bone) return;
    eulerScratch.set(pitch, yaw, roll, "YXZ");
    deltaQuat.setFromEuler(eulerScratch);
    bone.quaternion.multiply(deltaQuat);
  };

  const update = (
    dt: number,
    worldTarget: THREE.Vector3,
    pointerX: number,
    pointerY: number,
    floorWeight: number,
    cardSwitchDelta: number
  ) => {
    if (!ready || !mixer) return;

    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    mixer.update(clampedDt);

    // Subtle glance impulse when stepping between project cards
    if (Math.abs(cardSwitchDelta) > 0.001) {
      glanceImpulse = THREE.MathUtils.clamp(glanceImpulse - cardSwitchDelta * 0.22, -0.22, 0.22);
    }
    glanceImpulse *= Math.exp(-5.5 * clampedDt);

    // Compute real 3D vector from Isaac's eye line (0, 1.72, 0) to the lifted card's world position
    localDir.set(
      worldTarget.x - root.position.x,
      worldTarget.y - (root.position.y + 1.72),
      worldTarget.z - root.position.z
    );
    invRootQuat.copy(root.quaternion).invert();
    localDir.applyQuaternion(invRootQuat);

    // In local glTF coordinates (+Z forward, +Y up, +X character left):
    // Positive Y-rotation turns +Z toward +X (character looks left).
    // Negative X-rotation pitches +Z upward toward +Y (character looks UP at lifted card!).
    const horiz = Math.max(0.05, Math.hypot(localDir.x, localDir.z));
    const rawCardYaw = Math.atan2(localDir.x, localDir.z);
    const rawCardPitch = -Math.atan2(localDir.y, horiz);

    // Blend between calm neutral gaze on Beats 0-2 and focused card-observing gaze on Beat 3 floor
    const targetYaw = THREE.MathUtils.clamp(
      rawCardYaw * floorWeight + pointerX * 0.14 * floorWeight + glanceImpulse,
      -0.82,
      0.82
    );
    const targetPitch = THREE.MathUtils.clamp(
      rawCardPitch * floorWeight + pointerY * 0.07 * floorWeight,
      -0.30,
      0.22
    );

    // Framerate-independent exponential damping (organic weight & settle)
    const alpha = 1 - Math.exp(-6.5 * clampedDt);
    smoothYaw += (targetYaw - smoothYaw) * alpha;
    smoothPitch += (targetPitch - smoothPitch) * alpha;

    // Distribute anatomically along the spine/neck/head chain (real 3D yaw + pitch, tiny organic roll)
    applyBoneDelta(spine1Bone, smoothYaw * 0.12, smoothPitch * 0.08, 0);
    applyBoneDelta(chestBone, smoothYaw * 0.20, smoothPitch * 0.15, 0);
    applyBoneDelta(neckBone, smoothYaw * 0.30, smoothPitch * 0.32, smoothYaw * 0.02);
    applyBoneDelta(headBone, smoothYaw * 0.38, smoothPitch * 0.45, smoothYaw * 0.03);
  };

  const dispose = () => {
    disposed = true;
    mixer?.stopAllAction();
    contactGeo.dispose();
    contactMat.dispose();
    contactTex.dispose();
    if (modelScene) {
      modelScene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) {
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.map?.dispose();
              mat.normalMap?.dispose();
              mat.roughnessMap?.dispose();
              mat.metalnessMap?.dispose();
            }
            mat.dispose();
          }
        }
      });
    }
  };

  return {
    root,
    isReady: () => ready,
    update,
    dispose,
  };
}
