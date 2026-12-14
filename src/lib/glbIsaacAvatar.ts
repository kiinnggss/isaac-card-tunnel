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
  /** CPU-skinned software renderer so Canvas 2D fallback displays the exact same rigged 3D .glb. */
  renderToCanvas2D: (
    ctx: CanvasRenderingContext2D,
    camera: THREE.PerspectiveCamera,
    projectX: (x: number, z: number) => number,
    projectY: (y: number, z: number) => number,
    near: number,
    bounceIntensity: number
  ) => void;
  dispose: () => void;
}

interface SoftwareSkinnedPart {
  mesh: THREE.SkinnedMesh;
  pos: Float32Array;
  vertCount: number;
  skinIndex: ArrayLike<number>;
  skinWeight: ArrayLike<number>;
  indices: ArrayLike<number>;
  triCount: number;
  /** Pre-sampled base RGB (0..255) per triangle from the GLB texture atlas or PBR material. */
  triRGB: Uint8Array;
  specStrength: number;
  camVerts: Float32Array;
  scrVerts: Float32Array;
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

    const pool = ctx.createRadialGradient(size * 0.5, size * 0.5, 8, size * 0.5, size * 0.5, size * 0.46);
    pool.addColorStop(0.0, "rgba(0,0,0,0.42)");
    pool.addColorStop(0.45, "rgba(0,0,0,0.22)");
    pool.addColorStop(0.78, "rgba(0,0,0,0.06)");
    pool.addColorStop(1.0, "rgba(0,0,0,0.0)");
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, size, size);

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

function readTexturePixels(
  image: unknown
): { data: Uint8ClampedArray; width: number; height: number } | null {
  if (!image) return null;
  const img = image as { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number };
  const w = img.width || img.naturalWidth || 0;
  const h = img.height || img.naturalHeight || 0;
  if (w <= 0 || h <= 0) return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) return null;
  try {
    g.drawImage(image as CanvasImageSource, 0, 0, w, h);
    const id = g.getImageData(0, 0, w, h);
    return { data: id.data, width: w, height: h };
  } catch {
    return null;
  }
}

export function createGlbIsaacAvatar(
  url = "./models/isaac-rigged.glb",
  prefersReducedMotion = false
): GlbIsaacAvatar {
  const root = new THREE.Group();
  root.name = "GlbIsaacAvatarRoot";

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

  let smoothYaw = 0;
  let smoothPitch = 0;
  let glanceImpulse = 0;

  // CPU software rendering cache (built once on GLB load; zero per-frame allocations)
  const softwareParts: SoftwareSkinnedPart[] = [];
  let totalTris = 0;
  let drawOrder = new Int32Array(0);
  let drawDepth = new Float32Array(0);
  let drawPartIdx = new Uint8Array(0);
  let drawTriIdx = new Int32Array(0);
  let drawR = new Uint8Array(0);
  let drawG = new Uint8Array(0);
  let drawB = new Uint8Array(0);

  const loader = new GLTFLoader();
  loader.load(
    url,
    (gltf) => {
      if (disposed) return;
      modelScene = gltf.scene;
      const pixelCache = new Map<unknown, { data: Uint8ClampedArray; width: number; height: number } | null>();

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
            const sm = mesh as THREE.SkinnedMesh;
            const posAttr = sm.geometry.attributes.position;
            const uvAttr = sm.geometry.attributes.uv;
            const siAttr = sm.geometry.attributes.skinIndex;
            const swAttr = sm.geometry.attributes.skinWeight;
            const idxAttr = sm.geometry.index;
            if (posAttr && siAttr && swAttr && idxAttr) {
              const vertCount = posAttr.count;
              const triCount = Math.floor(idxAttr.count / 3);
              const triRGB = new Uint8Array(triCount * 3);
              const mat = (Array.isArray(sm.material) ? sm.material[0] : sm.material) as THREE.MeshStandardMaterial;

              let px: { data: Uint8ClampedArray; width: number; height: number } | null = null;
              if (mat?.map?.image) {
                if (!pixelCache.has(mat.map.image)) {
                  pixelCache.set(mat.map.image, readTexturePixels(mat.map.image));
                }
                px = pixelCache.get(mat.map.image) ?? null;
              }

              const baseR = mat?.color ? Math.round(mat.color.r * 255) : 180;
              const baseG = mat?.color ? Math.round(mat.color.g * 255) : 180;
              const baseB = mat?.color ? Math.round(mat.color.b * 255) : 180;

              for (let t = 0; t < triCount; t++) {
                const i0 = idxAttr.array[t * 3];
                const i1 = idxAttr.array[t * 3 + 1];
                const i2 = idxAttr.array[t * 3 + 2];
                if (px && uvAttr) {
                  const u = (uvAttr.getX(i0) + uvAttr.getX(i1) + uvAttr.getX(i2)) / 3;
                  const v = (uvAttr.getY(i0) + uvAttr.getY(i1) + uvAttr.getY(i2)) / 3;
                  const ix = Math.min(px.width - 1, Math.max(0, Math.floor(u * (px.width - 1))));
                  const iy = Math.min(px.height - 1, Math.max(0, Math.floor(v * (px.height - 1))));
                  const pOff = (iy * px.width + ix) * 4;
                  triRGB[t * 3] = px.data[pOff];
                  triRGB[t * 3 + 1] = px.data[pOff + 1];
                  triRGB[t * 3 + 2] = px.data[pOff + 2];
                } else {
                  triRGB[t * 3] = baseR;
                  triRGB[t * 3 + 1] = baseG;
                  triRGB[t * 3 + 2] = baseB;
                }
              }

              const isGlossy =
                !!mat?.name &&
                (mat.name.includes("Sunglass") || mat.name.includes("Chrome") || mat.name.includes("WatchDial"));

              softwareParts.push({
                mesh: sm,
                pos: posAttr.array as Float32Array,
                vertCount,
                skinIndex: siAttr.array,
                skinWeight: swAttr.array,
                indices: idxAttr.array,
                triCount,
                triRGB,
                specStrength: isGlossy ? 0.55 : 0.08,
                camVerts: new Float32Array(vertCount * 3),
                scrVerts: new Float32Array(vertCount * 2),
              });
              totalTris += triCount;
            }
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

      drawOrder = new Int32Array(totalTris);
      drawDepth = new Float32Array(totalTris);
      drawPartIdx = new Uint8Array(totalTris);
      drawTriIdx = new Int32Array(totalTris);
      drawR = new Uint8Array(totalTris);
      drawG = new Uint8Array(totalTris);
      drawB = new Uint8Array(totalTris);

      root.add(modelScene);

      if (gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(modelScene);
        const idleClip =
          gltf.animations.find((c) => c.name === "GalleryIdle") ?? gltf.animations[0];
        const action = mixer.clipAction(idleClip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.timeScale = prefersReducedMotion ? 0.15 : 1.0;
        action.play();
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
  const boneWorldMat = new THREE.Matrix4();
  const boneCamMats: THREE.Matrix4[] = Array.from({ length: 32 }, () => new THREE.Matrix4());
  const keyLightCam = new THREE.Vector3();
  const bounceLightCam = new THREE.Vector3();
  const rimLightCam = new THREE.Vector3();
  const worldKeyDir = new THREE.Vector3(0.32, 0.84, 0.44).normalize();
  const worldBounceDir = new THREE.Vector3(-0.62, 0.35, -0.7).normalize();
  const worldRimDir = new THREE.Vector3(0.45, 0.55, 0.7).normalize();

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

    if (Math.abs(cardSwitchDelta) > 0.001) {
      glanceImpulse = THREE.MathUtils.clamp(glanceImpulse - cardSwitchDelta * 0.22, -0.22, 0.22);
    }
    glanceImpulse *= Math.exp(-5.5 * clampedDt);

    localDir.set(
      worldTarget.x - root.position.x,
      worldTarget.y - (root.position.y + 1.72),
      worldTarget.z - root.position.z
    );
    invRootQuat.copy(root.quaternion).invert();
    localDir.applyQuaternion(invRootQuat);

    const horiz = Math.max(0.05, Math.hypot(localDir.x, localDir.z));
    const rawCardYaw = Math.atan2(localDir.x, localDir.z);
    const rawCardPitch = -Math.atan2(localDir.y, horiz);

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

    const alpha = 1 - Math.exp(-6.5 * clampedDt);
    smoothYaw += (targetYaw - smoothYaw) * alpha;
    smoothPitch += (targetPitch - smoothPitch) * alpha;

    applyBoneDelta(spine1Bone, smoothYaw * 0.12, smoothPitch * 0.08, 0);
    applyBoneDelta(chestBone, smoothYaw * 0.20, smoothPitch * 0.15, 0);
    applyBoneDelta(neckBone, smoothYaw * 0.30, smoothPitch * 0.32, smoothYaw * 0.02);
    applyBoneDelta(headBone, smoothYaw * 0.38, smoothPitch * 0.45, smoothYaw * 0.03);
  };

  const renderToCanvas2D = (
    ctx: CanvasRenderingContext2D,
    camera: THREE.PerspectiveCamera,
    projectX: (x: number, z: number) => number,
    projectY: (y: number, z: number) => number,
    near: number,
    bounceIntensity: number
  ) => {
    if (!ready || softwareParts.length === 0) return;

    root.updateMatrixWorld(true);
    const viewMat = camera.matrixWorldInverse;

    // Transform gallery light directions into camera space once per frame
    keyLightCam.copy(worldKeyDir).transformDirection(viewMat).normalize();
    bounceLightCam.copy(worldBounceDir).transformDirection(viewMat).normalize();
    rimLightCam.copy(worldRimDir).transformDirection(viewMat).normalize();
    const bounceGain = Math.min(0.42, bounceIntensity * 0.065);

    let visCount = 0;

    for (let pIdx = 0; pIdx < softwareParts.length; pIdx++) {
      const part = softwareParts[pIdx];
      const skel = part.mesh.skeleton;
      if (!skel) continue;
      const nBones = Math.min(boneCamMats.length, skel.bones.length);
      for (let b = 0; b < nBones; b++) {
        boneWorldMat.multiplyMatrices(skel.bones[b].matrixWorld, skel.boneInverses[b]);
        boneCamMats[b].multiplyMatrices(viewMat, boneWorldMat);
      }

      const pos = part.pos;
      const si = part.skinIndex;
      const sw = part.skinWeight;
      const camV = part.camVerts;
      const scrV = part.scrVerts;

      // CPU linear blend skinning directly into camera & screen space
      for (let v = 0; v < part.vertCount; v++) {
        const v3 = v * 3;
        const v4 = v * 4;
        const bx = pos[v3];
        const by = pos[v3 + 1];
        const bz = pos[v3 + 2];

        let cx = 0;
        let cy = 0;
        let cz = 0;
        for (let k = 0; k < 4; k++) {
          const w = sw[v4 + k];
          if (w <= 0.0005) continue;
          const m = boneCamMats[si[v4 + k]].elements;
          cx += w * (m[0] * bx + m[4] * by + m[8] * bz + m[12]);
          cy += w * (m[1] * bx + m[5] * by + m[9] * bz + m[13]);
          cz += w * (m[2] * bx + m[6] * by + m[10] * bz + m[14]);
        }
        camV[v3] = cx;
        camV[v3 + 1] = cy;
        camV[v3 + 2] = cz;
        if (cz <= -near) {
          scrV[v * 2] = projectX(cx, cz);
          scrV[v * 2 + 1] = projectY(cy, cz);
        }
      }

      const idx = part.indices;
      const rgb = part.triRGB;
      const specK = part.specStrength;

      for (let t = 0; t < part.triCount; t++) {
        const i0 = idx[t * 3];
        const i1 = idx[t * 3 + 1];
        const i2 = idx[t * 3 + 2];
        const z0 = camV[i0 * 3 + 2];
        const z1 = camV[i1 * 3 + 2];
        const z2 = camV[i2 * 3 + 2];
        if (z0 > -near || z1 > -near || z2 > -near) continue;

        const x0 = camV[i0 * 3], y0 = camV[i0 * 3 + 1];
        const x1 = camV[i1 * 3], y1 = camV[i1 * 3 + 1];
        const x2 = camV[i2 * 3], y2 = camV[i2 * 3 + 1];

        const e1x = x1 - x0, e1y = y1 - y0, e1z = z1 - z0;
        const e2x = x2 - x0, e2y = y2 - y0, e2z = z2 - z0;
        let nx = e1y * e2z - e1z * e2y;
        let ny = e1z * e2x - e1x * e2z;
        let nz = e1x * e2y - e1y * e2x;

        // Perspective backface cull in camera space (camera at origin looking down -Z)
        if (-(nx * x0 + ny * y0 + nz * z0) <= 0) continue;

        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen;
        ny /= nLen;
        nz /= nLen;

        // Gallery lighting: warm overhead key + subtle card bounce + cool rim + glossy spec
        const keyN = Math.max(0, nx * keyLightCam.x + ny * keyLightCam.y + nz * keyLightCam.z);
        const bounceN = Math.max(0, nx * bounceLightCam.x + ny * bounceLightCam.y + nz * bounceLightCam.z);
        const rimN = Math.max(0, nx * rimLightCam.x + ny * rimLightCam.y + nz * rimLightCam.z);
        // Blinn-Phong half-vector specular toward camera (0, 0, 1)
        let hx = keyLightCam.x;
        let hy = keyLightCam.y;
        let hz = keyLightCam.z + 1;
        const hLen = Math.hypot(hx, hy, hz) || 1;
        hx /= hLen; hy /= hLen; hz /= hLen;
        const ndoth = Math.max(0, nx * hx + ny * hy + nz * hz);
        const spec = specK * Math.pow(ndoth, 18) * 210;

        const shadeR = 0.44 + 0.56 * keyN + bounceGain * bounceN * 1.15 + 0.14 * rimN;
        const shadeG = 0.43 + 0.55 * keyN + bounceGain * bounceN * 1.02 + 0.15 * rimN;
        const shadeB = 0.44 + 0.52 * keyN + bounceGain * bounceN * 0.82 + 0.19 * rimN;

        const br = rgb[t * 3];
        const bg = rgb[t * 3 + 1];
        const bb = rgb[t * 3 + 2];

        drawOrder[visCount] = visCount;
        drawDepth[visCount] = (z0 + z1 + z2) * 0.3333333;
        drawPartIdx[visCount] = pIdx;
        drawTriIdx[visCount] = t;
        drawR[visCount] = Math.min(255, Math.round(br * shadeR + spec));
        drawG[visCount] = Math.min(255, Math.round(bg * shadeG + spec));
        drawB[visCount] = Math.min(255, Math.round(bb * shadeB + spec));
        visCount += 1;
      }
    }

    if (visCount === 0) return;

    // Sort visible triangles back-to-front (more negative camera-space z first)
    const slice = drawOrder.subarray(0, visCount);
    slice.sort((a, b) => drawDepth[a] - drawDepth[b]);

    ctx.globalAlpha = 1;
    for (let k = 0; k < visCount; k++) {
      const slot = slice[k];
      const part = softwareParts[drawPartIdx[slot]];
      const t = drawTriIdx[slot];
      const i0 = part.indices[t * 3];
      const i1 = part.indices[t * 3 + 1];
      const i2 = part.indices[t * 3 + 2];
      const sv = part.scrVerts;

      const ax = sv[i0 * 2], ay = sv[i0 * 2 + 1];
      const bx = sv[i1 * 2], by = sv[i1 * 2 + 1];
      const cx = sv[i2 * 2], cy = sv[i2 * 2 + 1];

      // Subtle 0.4px outward expansion from centroid seals triangle cracks cleanly
      const mx = (ax + bx + cx) * 0.3333333;
      const my = (ay + by + cy) * 0.3333333;
      const da = Math.hypot(ax - mx, ay - my) || 1;
      const db = Math.hypot(bx - mx, by - my) || 1;
      const dc = Math.hypot(cx - mx, cy - my) || 1;

      ctx.fillStyle = `rgb(${drawR[slot]},${drawG[slot]},${drawB[slot]})`;
      ctx.beginPath();
      ctx.moveTo(ax + ((ax - mx) / da) * 0.4, ay + ((ay - my) / da) * 0.4);
      ctx.lineTo(bx + ((bx - mx) / db) * 0.4, by + ((by - my) / db) * 0.4);
      ctx.lineTo(cx + ((cx - mx) / dc) * 0.4, cy + ((cy - my) / dc) * 0.4);
      ctx.closePath();
      ctx.fill();
    }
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
    renderToCanvas2D,
    dispose,
  };
}
