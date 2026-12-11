import * as THREE from "three";

export interface RiggedIsaacAvatar {
  root: THREE.Group;
  update: (time: number, lookYaw: number, lookPitch: number) => void;
}

/**
 * Builds an articulated 3D gallery figure modeled after Isaac's navy-suit portrait
 * and clay avatar: navy two-piece suit, white dress shirt, dark striped tie,
 * rimless sunglasses, short cropped hair, wristwatch, and white sneakers.
 * Faces -Z (toward the lifted card on the gallery wall) so the camera sees
 * the top of his head from the overhead crane and orbits behind his shoulders on the floor.
 */
export function createRiggedIsaacAvatar(): RiggedIsaacAvatar {
  const root = new THREE.Group();
  root.name = "RiggedIsaacAvatar";

  // Shared PBR materials
  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x1c2740,
    roughness: 0.62,
    metalness: 0.08,
  });
  const lapelMat = new THREE.MeshStandardMaterial({
    color: 0x151e33,
    roughness: 0.52,
    metalness: 0.12,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0xf1efe9,
    roughness: 0.55,
    metalness: 0.02,
  });
  const tieMat = new THREE.MeshStandardMaterial({
    color: 0x1a202c,
    roughness: 0.45,
    metalness: 0.14,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x5c3624,
    roughness: 0.58,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x171514,
    roughness: 0.88,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0xf2f0eb,
    roughness: 0.42,
    metalness: 0.04,
  });
  const glassesMat = new THREE.MeshStandardMaterial({
    color: 0x121214,
    roughness: 0.15,
    metalness: 0.72,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xc8ccd4,
    roughness: 0.25,
    metalness: 0.85,
  });

  const enableShadow = (mesh: THREE.Object3D) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // --- Legs & Sneakers (ground at y = 0) ---
  const hipY = 0.88;
  [-0.125, 0.125].forEach((xPos) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(xPos, hipY, 0);

    const trouser = enableShadow(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.62, 10, 18), suitMat)
    );
    trouser.position.y = -0.37;
    legGroup.add(trouser);

    // White sneaker
    const shoe = enableShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.27), shoeMat)
    );
    shoe.position.set(0, -0.82, -0.045);
    legGroup.add(shoe);

    const toeCap = enableShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), shoeMat)
    );
    toeCap.scale.set(1, 0.68, 1.1);
    toeCap.position.set(0, -0.825, -0.175);
    legGroup.add(toeCap);

    root.add(legGroup);
  });

  // --- Articulated Upper Body (breathes & pivots subtly) ---
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, hipY, 0);
  root.add(torsoPivot);

  // Pelvis / jacket skirt
  const pelvis = enableShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.225, 0.24, 20), suitMat)
  );
  pelvis.scale.set(1.08, 1, 0.74);
  pelvis.position.y = 0.08;
  torsoPivot.add(pelvis);

  // Main jacket torso
  const chest = enableShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.195, 0.54, 22), suitMat)
  );
  chest.scale.set(1.12, 1, 0.72);
  chest.position.y = 0.43;
  torsoPivot.add(chest);

  // Broad rounded shoulders
  const shoulders = enableShadow(
    new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.38, 10, 18), suitMat)
  );
  shoulders.rotation.z = Math.PI / 2;
  shoulders.scale.set(1, 1, 0.85);
  shoulders.position.set(0, 0.65, 0);
  torsoPivot.add(shoulders);

  // Shirt V-neck & tie on front (-Z side, facing the lifted card)
  const shirtFront = enableShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.04, 0.24, 14), shirtMat)
  );
  shirtFront.position.set(0, 0.6, -0.13);
  torsoPivot.add(shirtFront);

  const tie = enableShadow(
    new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.28, 0.02), tieMat)
  );
  tie.position.set(0, 0.5, -0.175);
  torsoPivot.add(tie);

  // Suit lapels
  [-0.085, 0.085].forEach((lx) => {
    const lapel = enableShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.025), lapelMat)
    );
    lapel.position.set(lx, 0.56, -0.16);
    lapel.rotation.z = lx < 0 ? -0.22 : 0.22;
    torsoPivot.add(lapel);
  });

  // --- Articulated Arms ---
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.3, 0.63, 0);
  torsoPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.3, 0.63, 0);
  torsoPivot.add(rightArmPivot);

  [
    { pivot: leftArmPivot, side: -1, hasWatch: true },
    { pivot: rightArmPivot, side: 1, hasWatch: false },
  ].forEach(({ pivot, side, hasWatch }) => {
    const sleeve = enableShadow(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.44, 10, 16), suitMat)
    );
    sleeve.position.set(side * 0.02, -0.25, 0);
    sleeve.rotation.z = side * 0.07;
    pivot.add(sleeve);

    // Shirt cuff
    const cuff = enableShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.054, 0.04, 14), shirtMat)
    );
    cuff.position.set(side * 0.04, -0.5, -0.01);
    pivot.add(cuff);

    // Wristwatch on left arm
    if (hasWatch) {
      const band = enableShadow(
        new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 8, 18), lapelMat)
      );
      band.rotation.x = Math.PI / 2;
      band.position.set(side * 0.042, -0.525, -0.01);
      pivot.add(band);

      const dial = enableShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.014, 16), metalMat)
      );
      dial.rotation.z = Math.PI / 2;
      dial.position.set(side * 0.095, -0.525, -0.01);
      pivot.add(dial);
    }

    // Hand
    const hand = enableShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), skinMat)
    );
    hand.scale.set(0.86, 1.15, 0.78);
    hand.position.set(side * 0.046, -0.575, -0.015);
    pivot.add(hand);
  });

  // --- Articulated Neck & Head (rotates to look at the active lifted card) ---
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.76, 0);
  torsoPivot.add(headPivot);

  const neck = enableShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.11, 16), skinMat)
  );
  neck.position.y = 0.04;
  headPivot.add(neck);

  // Shirt collar around neck
  const collar = enableShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.105, 0.065, 18), shirtMat)
  );
  collar.position.y = 0.01;
  headPivot.add(collar);

  // Head
  const head = enableShadow(
    new THREE.Mesh(new THREE.SphereGeometry(0.145, 24, 20), skinMat)
  );
  head.scale.set(0.94, 1.08, 0.98);
  head.position.y = 0.21;
  headPivot.add(head);

  // Short cropped hair cap
  const hairCap = enableShadow(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.149, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    )
  );
  hairCap.scale.set(0.95, 1.07, 1.0);
  hairCap.position.set(0, 0.222, 0.012);
  headPivot.add(hairCap);

  // Ears
  [-0.135, 0.135].forEach((ex) => {
    const ear = enableShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), skinMat)
    );
    ear.scale.set(0.55, 1.1, 0.8);
    ear.position.set(ex, 0.205, 0.005);
    headPivot.add(ear);
  });

  // Rimless dark sunglasses on front (-Z face)
  [-0.052, 0.052].forEach((gx) => {
    const lens = enableShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.042, 0.014), glassesMat)
    );
    lens.position.set(gx, 0.22, -0.142);
    headPivot.add(lens);
  });
  const bridge = enableShadow(
    new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.009, 0.012), metalMat)
  );
  bridge.position.set(0, 0.225, -0.144);
  headPivot.add(bridge);

  // Subtle idle breathing + head/torso look tracking
  const update = (time: number, lookYaw: number, lookPitch: number) => {
    const breath = Math.sin(time * 1.45);
    torsoPivot.position.y = hipY + breath * 0.009;
    torsoPivot.rotation.y = THREE.MathUtils.lerp(torsoPivot.rotation.y, lookYaw * 0.35, 0.08);

    headPivot.rotation.y = THREE.MathUtils.lerp(headPivot.rotation.y, lookYaw * 0.85, 0.1);
    headPivot.rotation.x = THREE.MathUtils.lerp(headPivot.rotation.x, lookPitch * 0.55, 0.1);

    leftArmPivot.rotation.x = Math.sin(time * 1.1) * 0.035;
    rightArmPivot.rotation.x = -Math.sin(time * 1.1) * 0.035;
    leftArmPivot.rotation.z = 0.05 + breath * 0.012;
    rightArmPivot.rotation.z = -0.05 - breath * 0.012;
  };

  return { root, update };
}
