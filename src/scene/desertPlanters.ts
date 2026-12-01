import * as THREE from 'three';
import { getTerrainHeight } from './terrainMath';
import { ProceduralTexturePack } from './proceduralTextures';

export interface DesertPlantersSystem {
  group: THREE.Group;
  update: (elapsed: number) => void;
  dispose: () => void;
}

type PlanterRole =
  | 'kneelingPlant'
  | 'watering'
  | 'crouchingTend'
  | 'standingBasket'
  | 'kneelingTrowel';

interface PlanterAnimParts {
  role: PlanterRole;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  phase: number;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Scene Four: Five articulated human figures working harmoniously together
 * in the vast barren desert to plant, water, and nurture new flowers —
 * plus grounded desert rocks, damp soil beds, watering droplets, and wooden props.
 */
export function createDesertPlanters(
  textures: ProceduralTexturePack
): DesertPlantersSystem {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const animatedPlanters: PlanterAnimParts[] = [];

  // Shared sculpted anatomical geometries for human figures
  const torsoGeo = new THREE.CapsuleGeometry(0.145, 0.34, 8, 14);
  torsoGeo.scale(1.08, 1.0, 0.72);
  torsoGeo.translate(0, 0.24, 0);

  const headGeo = new THREE.SphereGeometry(0.102, 16, 14);
  headGeo.scale(0.92, 1.06, 0.96);

  const upperArmGeo = new THREE.CapsuleGeometry(0.038, 0.24, 6, 10);
  upperArmGeo.translate(0, -0.14, 0);

  const foreArmGeo = new THREE.CapsuleGeometry(0.031, 0.22, 6, 10);
  foreArmGeo.translate(0, -0.12, 0);

  const legGeo = new THREE.CapsuleGeometry(0.056, 0.36, 6, 10);
  legGeo.translate(0, -0.2, 0);

  const calfGeo = new THREE.CapsuleGeometry(0.044, 0.34, 6, 10);
  calfGeo.translate(0, -0.18, 0);

  const shadowGeo = new THREE.PlaneGeometry(1.45, 1.45);
  shadowGeo.rotateX(-Math.PI / 2);

  disposables.push(
    torsoGeo,
    headGeo,
    upperArmGeo,
    foreArmGeo,
    legGeo,
    calfGeo,
    shadowGeo
  );

  // Positioned right where the flowers end (z = -483.4..-486.8), only 14–17.5m from
  // the Scene 4 camera so all 5 people planting flowers are 100% crisp, prominent & unmistakable!
  const configs: {
    role: PlanterRole;
    x: number;
    z: number;
    yaw: number;
    scale: number;
    skinHex: string;
    tunicHex: string;
    pantsHex: string;
    hairHex: string;
    hasHat?: boolean;
    hasScarf?: boolean;
    phase: number;
  }[] = [
    {
      role: 'kneelingPlant',
      x: -2.9,
      z: -483.6,
      yaw: 0.85,
      scale: 1.09,
      skinHex: '#c99776',
      tunicHex: '#254878', // Deep rich indigo linen — pops clearly against golden sand
      pantsHex: '#2c2725',
      hairHex: '#1f1612',
      hasScarf: true,
      phase: 0.0,
    },
    {
      role: 'watering',
      x: 3.1,
      z: -483.8,
      yaw: -1.15,
      scale: 1.13,
      skinHex: '#b47f5d',
      tunicHex: '#f5f0e6', // Sunlit crisp ivory-white tunic — high luminance contrast
      pantsHex: '#3c322c',
      hairHex: '#1d1714',
      hasHat: true,
      phase: 1.4,
    },
    {
      role: 'crouchingTend',
      x: 0.2,
      z: -486.0,
      yaw: 0.15,
      scale: 1.08,
      skinHex: '#d8a888',
      tunicHex: '#942e3d', // Rich burgundy-crimson tunic
      pantsHex: '#322b28',
      hairHex: '#2e1e16',
      phase: 2.6,
    },
    {
      role: 'standingBasket',
      x: 6.1,
      z: -486.4,
      yaw: -0.95,
      scale: 1.14,
      skinHex: '#9d6c4d',
      tunicHex: '#255c42', // Deep forest-emerald tunic carrying flower basket
      pantsHex: '#332d28',
      hairHex: '#1a1513',
      hasHat: true,
      phase: 3.9,
    },
    {
      role: 'kneelingTrowel',
      x: -5.9,
      z: -486.2,
      yaw: 1.12,
      scale: 1.1,
      skinHex: '#cf9e7d',
      tunicHex: '#433863', // Deep plum-slate tunic with bright ochre scarf
      pantsHex: '#2f2926',
      hairHex: '#281c16',
      hasScarf: true,
      phase: 5.1,
    },
  ];

  // Water droplet particles emitted by the watering caretaker
  const dropletCount = 26;
  const dropletMeshes: { mesh: THREE.Mesh; offset: number }[] = [];
  const dropletOrigin = new THREE.Vector3();
  const dropletGeo = new THREE.SphereGeometry(0.017, 6, 6);
  const dropletMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d9f0ff'),
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
  });
  disposables.push(dropletGeo, dropletMat);

  for (const cfg of configs) {
    const person = new THREE.Group();
    const groundY = getTerrainHeight(cfg.x, cfg.z);
    person.position.set(cfg.x, groundY, cfg.z);
    person.rotation.y = cfg.yaw;
    person.scale.setScalar(cfg.scale);

    const skinMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.skinHex),
      roughness: 0.65,
      metalness: 0.02,
    });
    const tunicMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.tunicHex),
      roughness: 0.88,
      metalness: 0.01,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.pantsHex),
      roughness: 0.85,
      metalness: 0.02,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(cfg.hairHex),
      roughness: 0.52,
      metalness: 0.05,
    });
    const shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    disposables.push(skinMat, tunicMat, pantsMat, hairMat, shadowMat);

    // Grounded radial contact shadow
    const contact = new THREE.Mesh(shadowGeo, shadowMat);
    contact.position.y = 0.025;
    person.add(contact);

    // Determine pelvis height based on posture
    const isKneeling =
      cfg.role === 'kneelingPlant' || cfg.role === 'kneelingTrowel';
    const isCrouching = cfg.role === 'crouchingTend';
    const pelvisY = isKneeling ? 0.52 : isCrouching ? 0.58 : 0.88;

    const pelvis = new THREE.Group();
    pelvis.position.y = pelvisY;
    person.add(pelvis);

    // Legs posed anatomically for standing, crouching, or kneeling
    const leftHip = new THREE.Group();
    leftHip.position.set(-0.095, 0, 0);
    const rightHip = new THREE.Group();
    rightHip.position.set(0.095, 0, 0);
    pelvis.add(leftHip, rightHip);

    const lThigh = new THREE.Mesh(legGeo, pantsMat);
    lThigh.castShadow = true;
    const rThigh = new THREE.Mesh(legGeo, pantsMat);
    rThigh.castShadow = true;
    leftHip.add(lThigh);
    rightHip.add(rThigh);

    const lKnee = new THREE.Group();
    lKnee.position.y = -0.4;
    const rKnee = new THREE.Group();
    rKnee.position.y = -0.4;
    leftHip.add(lKnee);
    rightHip.add(rKnee);

    const lCalf = new THREE.Mesh(calfGeo, pantsMat);
    lCalf.castShadow = true;
    const rCalf = new THREE.Mesh(calfGeo, pantsMat);
    rCalf.castShadow = true;
    lKnee.add(lCalf);
    rKnee.add(rCalf);

    if (isKneeling) {
      // One knee planted on desert earth, front leg bent for support
      leftHip.rotation.x = -1.35;
      lKnee.rotation.x = 1.48;
      rightHip.rotation.x = -0.18;
      rKnee.rotation.x = 1.65;
    } else if (isCrouching) {
      leftHip.rotation.x = -1.42;
      lKnee.rotation.x = 1.92;
      rightHip.rotation.x = -1.32;
      rKnee.rotation.x = 1.85;
    } else if (cfg.role === 'watering') {
      leftHip.rotation.x = -0.22;
      lKnee.rotation.x = 0.24;
      rightHip.rotation.x = 0.16;
      rKnee.rotation.x = 0.12;
    }

    // Torso
    const torso = new THREE.Group();
    pelvis.add(torso);

    const torsoMesh = new THREE.Mesh(torsoGeo, tunicMat);
    torsoMesh.castShadow = true;
    torso.add(torsoMesh);

    // Tunic hem skirt drape for natural clothing silhouette
    const tunicHemGeo = new THREE.CylinderGeometry(0.14, 0.19, 0.22, 14);
    tunicHemGeo.scale(1.06, 1, 0.78);
    const tunicHem = new THREE.Mesh(tunicHemGeo, tunicMat);
    tunicHem.position.y = 0.02;
    tunicHem.castShadow = true;
    torso.add(tunicHem);
    disposables.push(tunicHemGeo);

    // Head + hair / sun hat / scarf
    const head = new THREE.Group();
    head.position.set(0, 0.56, 0);
    torso.add(head);

    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.castShadow = true;
    head.add(headMesh);

    const hairCapGeo = new THREE.SphereGeometry(
      0.107,
      14,
      12,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.62
    );
    const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
    hairCap.position.y = 0.012;
    head.add(hairCap);
    disposables.push(hairCapGeo);

    if (cfg.hasHat) {
      // Woven wide-brim desert sun hat
      const hatMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#c8a777'),
        roughness: 0.9,
      });
      const brimGeo = new THREE.CylinderGeometry(0.24, 0.26, 0.02, 20);
      const hatCrownGeo = new THREE.CylinderGeometry(0.095, 0.12, 0.095, 16);
      const brim = new THREE.Mesh(brimGeo, hatMat);
      brim.position.y = 0.075;
      brim.rotation.x = -0.08;
      brim.castShadow = true;
      const hatCrown = new THREE.Mesh(hatCrownGeo, hatMat);
      hatCrown.position.y = 0.12;
      head.add(brim, hatCrown);
      disposables.push(hatMat, brimGeo, hatCrownGeo);
    } else if (cfg.hasScarf) {
      // Soft draped desert linen neck/head wrap
      const scarfMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#d8b994'),
        roughness: 0.88,
      });
      const scarfGeo = new THREE.TorusGeometry(0.095, 0.032, 8, 16);
      scarfGeo.rotateX(Math.PI / 2);
      const scarf = new THREE.Mesh(scarfGeo, scarfMat);
      scarf.position.y = -0.075;
      head.add(scarf);
      disposables.push(scarfMat, scarfGeo);
    }

    // Arms
    const buildArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.185, 0.44, 0);
      torso.add(shoulder);

      const upper = new THREE.Mesh(upperArmGeo, tunicMat);
      upper.castShadow = true;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.y = -0.27;
      shoulder.add(elbow);

      const fore = new THREE.Mesh(foreArmGeo, skinMat);
      fore.castShadow = true;
      elbow.add(fore);

      return { shoulder, elbow };
    };

    const lArm = buildArm(-1);
    const rArm = buildArm(1);

    // Role-specific posture and handheld props
    if (cfg.role === 'kneelingPlant') {
      torso.rotation.x = 0.52;
      head.rotation.x = 0.34;
      lArm.shoulder.rotation.set(-0.95, 0, -0.15);
      lArm.elbow.rotation.x = -0.45;
      rArm.shoulder.rotation.set(-1.12, 0, 0.12);
      rArm.elbow.rotation.x = -0.32;

      // Fresh blooming pink-crimson flower held in right hand ready to press into the desert soil
      const fStemMat = new THREE.MeshStandardMaterial({ color: '#2f7a2a', roughness: 0.75 });
      const fBloomMat = new THREE.MeshStandardMaterial({ color: '#ff3b84', roughness: 0.55 });
      const fStemGeo = new THREE.CylinderGeometry(0.01, 0.014, 0.3, 6);
      const fBloomGeo = new THREE.DodecahedronGeometry(0.068, 1);
      const heldFlower = new THREE.Group();
      heldFlower.position.set(0, -0.22, -0.04);
      heldFlower.rotation.x = 0.55;
      const st = new THREE.Mesh(fStemGeo, fStemMat);
      const bl = new THREE.Mesh(fBloomGeo, fBloomMat);
      bl.position.y = 0.16;
      heldFlower.add(st, bl);
      rArm.elbow.add(heldFlower);
      disposables.push(fStemMat, fBloomMat, fStemGeo, fBloomGeo);
    } else if (cfg.role === 'watering') {
      torso.rotation.x = 0.38;
      head.rotation.x = 0.28;
      lArm.shoulder.rotation.set(-0.45, 0, -0.16);
      lArm.elbow.rotation.x = -0.5;
      rArm.shoulder.rotation.set(-1.05, 0, 0.08);
      rArm.elbow.rotation.x = -0.42;

      // Sculpted copper/terracotta watering can attached to right hand
      const canMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#a86342'),
        roughness: 0.42,
        metalness: 0.35,
      });
      const canGroup = new THREE.Group();
      canGroup.position.set(0, -0.24, 0.06);
      canGroup.rotation.x = 1.15;

      const bodyGeo = new THREE.CylinderGeometry(0.085, 0.11, 0.22, 14);
      const spoutGeo = new THREE.CylinderGeometry(0.014, 0.028, 0.24, 10);
      spoutGeo.rotateX(1.05);
      spoutGeo.translate(0, 0.04, 0.17);
      const roseGeo = new THREE.ConeGeometry(0.036, 0.04, 10);
      roseGeo.rotateX(Math.PI / 2 + 0.5);
      roseGeo.translate(0, 0.1, 0.27);
      const handleGeo = new THREE.TorusGeometry(0.075, 0.012, 8, 16, Math.PI * 1.2);
      handleGeo.rotateY(Math.PI / 2);
      handleGeo.translate(0, 0.04, -0.08);

      canGroup.add(
        new THREE.Mesh(bodyGeo, canMat),
        new THREE.Mesh(spoutGeo, canMat),
        new THREE.Mesh(roseGeo, canMat),
        new THREE.Mesh(handleGeo, canMat)
      );
      rArm.elbow.add(canGroup);
      disposables.push(canMat, bodyGeo, spoutGeo, roseGeo, handleGeo);

      // Compute world spout origin along character +Z front direction for falling water droplets
      const spoutLocal = new THREE.Vector3(0.22, 0.96, 0.68).multiplyScalar(cfg.scale);
      spoutLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), cfg.yaw);
      dropletOrigin.set(
        cfg.x + spoutLocal.x,
        groundY + spoutLocal.y,
        cfg.z + spoutLocal.z
      );

      for (let d = 0; d < dropletCount; d++) {
        const drop = new THREE.Mesh(dropletGeo, dropletMat);
        group.add(drop);
        dropletMeshes.push({ mesh: drop, offset: d / dropletCount });
      }
    } else if (cfg.role === 'crouchingTend') {
      torso.rotation.x = 0.48;
      head.rotation.x = 0.34;
      lArm.shoulder.rotation.set(-0.98, 0, -0.18);
      lArm.elbow.rotation.x = -0.38;
      rArm.shoulder.rotation.set(-1.02, 0, 0.18);
      rArm.elbow.rotation.x = -0.45;
    } else if (cfg.role === 'standingBasket') {
      torso.rotation.x = 0.06;
      head.rotation.x = 0.1;
      lArm.shoulder.rotation.set(-0.55, 0, -0.18);
      lArm.elbow.rotation.x = -1.1;
      rArm.shoulder.rotation.set(-0.55, 0, 0.18);
      rArm.elbow.rotation.x = -1.1;

      // Woven wooden garden basket overflowing with vivid pink, gold, and scarlet flowers ready to plant!
      const basketMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#9c7040'),
        roughness: 0.9,
      });
      const leafMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#2f782b'),
        roughness: 0.72,
      });
      const basketGeo = new THREE.CylinderGeometry(0.24, 0.17, 0.24, 14);
      const rimGeo = new THREE.TorusGeometry(0.24, 0.02, 8, 16);
      rimGeo.rotateX(Math.PI / 2);
      const leafBedGeo = new THREE.SphereGeometry(0.22, 12, 8);
      leafBedGeo.scale(1.0, 0.45, 1.0);
      const bloomGeo = new THREE.DodecahedronGeometry(0.068, 1);

      const carriedBasket = new THREE.Group();
      carriedBasket.position.set(0, 0.12, 0.32);
      const bBody = new THREE.Mesh(basketGeo, basketMat);
      const bRim = new THREE.Mesh(rimGeo, basketMat);
      bRim.position.y = 0.12;
      const bLeaf = new THREE.Mesh(leafBedGeo, leafMat);
      bLeaf.position.y = 0.13;
      carriedBasket.add(bBody, bRim, bLeaf);

      const bFlowerColors = ['#ff4c94', '#ffca1c', '#e62438', '#ff80c2', '#fff7e8', '#b86bff'];
      const bFlowerMats = bFlowerColors.map(
        (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.52 })
      );
      for (let f = 0; f < 10; f++) {
        const ang = (f / 10) * Math.PI * 2;
        const rad = f < 2 ? 0.05 : 0.13 + (f % 2) * 0.05;
        const fl = new THREE.Mesh(bloomGeo, bFlowerMats[f % bFlowerMats.length]);
        fl.position.set(Math.cos(ang) * rad, 0.18 + (f % 3) * 0.035, Math.sin(ang) * rad);
        carriedBasket.add(fl);
      }
      torso.add(carriedBasket);
      disposables.push(basketMat, leafMat, basketGeo, rimGeo, leafBedGeo, bloomGeo, ...bFlowerMats);
    } else if (cfg.role === 'kneelingTrowel') {
      torso.rotation.x = 0.54;
      head.rotation.x = 0.32;
      lArm.shoulder.rotation.set(-0.88, 0, -0.14);
      lArm.elbow.rotation.x = -0.35;
      rArm.shoulder.rotation.set(-1.12, 0, 0.14);
      rArm.elbow.rotation.x = -0.28;

      // Wooden-handled steel tree-planting spade / shovel
      const woodMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#704d33'),
        roughness: 0.85,
      });
      const metalMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#7f8388'),
        roughness: 0.38,
        metalness: 0.72,
      });
      const handleGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.78, 8);
      const bladeGeo = new THREE.ConeGeometry(0.09, 0.24, 5);
      bladeGeo.scale(1.0, 1.0, 0.24);
      const spade = new THREE.Group();
      spade.position.set(0, -0.22, -0.04);
      spade.rotation.x = -Math.PI * 0.32;
      const h = new THREE.Mesh(handleGeo, woodMat);
      h.position.y = 0.18;
      const b = new THREE.Mesh(bladeGeo, metalMat);
      b.position.y = -0.28;
      b.rotation.x = Math.PI;
      spade.add(h, b);
      rArm.elbow.add(spade);
      disposables.push(woodMat, metalMat, handleGeo, bladeGeo);
    }

    group.add(person);
    animatedPlanters.push({
      role: cfg.role,
      torso,
      head,
      leftArm: lArm.shoulder,
      rightArm: rArm.shoulder,
      phase: cfg.phase,
    });
  }

  // =========================================================================
  // FRESHLY PLANTED CURVED YOUNG TREES & SAPLINGS + SOIL MOUNDS + PROPS
  // Placed right beside and around the 5 planters behind the flower garden!
  // =========================================================================
  const soilMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4f3a28'), // Freshly turned dark damp earth
    roughness: 0.96,
  });
  const moundGeo = new THREE.SphereGeometry(1.0, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  moundGeo.scale(1.0, 0.14, 1.0);
  disposables.push(soilMat, moundGeo);

  // Freshly turned dark damp soil planting mounds right beside each of the 5 flower planters
  const planterMounds: [number, number, number][] = [
    [-2.4, -483.2, 1.35],
    [2.3, -483.5, 1.45],
    [0.2, -485.4, 1.4],
    [5.1, -486.0, 1.2],
    [-5.2, -485.9, 1.3],
  ];
  for (const [mx, mz, mr] of planterMounds) {
    const mound = new THREE.Mesh(moundGeo, soilMat);
    mound.position.set(mx, getTerrainHeight(mx, mz) - 0.02, mz);
    mound.scale.set(mr, 1.0, mr * 0.9);
    mound.receiveShadow = true;
    group.add(mound);
  }

  const barkMatShared = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5a402c'),
    roughness: 0.92,
    metalness: 0.01,
  });
  const canopyDeepMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2c6122'),
    roughness: 0.78,
  });
  const canopySunMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#4a8d32'),
    roughness: 0.74,
  });
  const canopyBlobGeo = new THREE.DodecahedronGeometry(0.42, 1);
  disposables.push(barkMatShared, canopyDeepMat, canopySunMat, canopyBlobGeo);

  const plantedTrees: { group: THREE.Group; phase: number; swayAmp: number }[] = [];

  const createCurvedSaplingTree = (
    tx: number,
    tz: number,
    height: number,
    leanX: number,
    leanZ: number,
    phase: number
  ) => {
    const treeGroup = new THREE.Group();
    const gy = getTerrainHeight(tx, tz);
    treeGroup.position.set(tx, gy - 0.02, tz);

    // Fresh damp soil ring around tree base
    const ring = new THREE.Mesh(moundGeo, soilMat);
    ring.scale.set(0.95 + height * 0.22, 1.0, 0.9 + height * 0.22);
    ring.receiveShadow = true;
    treeGroup.add(ring);

    // Gracefully S-curved organic trunk using CatmullRomCurve3
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(leanX * 0.35, height * 0.34, leanZ * 0.35),
      new THREE.Vector3(-leanX * 0.15, height * 0.7, -leanZ * 0.1),
      new THREE.Vector3(leanX * 0.22, height, leanZ * 0.22),
    ]);
    const trunkRad = 0.028 + height * 0.018;
    const trunkGeo = new THREE.TubeGeometry(trunkCurve, 12, trunkRad, 7, false);
    const tPos = trunkGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const py = tPos.getY(i);
      const frac = THREE.MathUtils.clamp(py / height, 0, 1);
      const taper = 1.0 - frac * 0.56;
      const cx = trunkCurve.getPoint(frac).x;
      const cz = trunkCurve.getPoint(frac).z;
      tPos.setX(i, cx + (tPos.getX(i) - cx) * taper);
      tPos.setZ(i, cz + (tPos.getZ(i) - cz) * taper);
    }
    trunkGeo.computeVertexNormals();
    const trunkMesh = new THREE.Mesh(trunkGeo, barkMatShared);
    trunkMesh.castShadow = true;
    treeGroup.add(trunkMesh);
    disposables.push(trunkGeo);

    // 3 gracefully curving outward branches + organic leafy sunlit canopy clusters
    const branchCount = height > 2.0 ? 4 : 3;
    const topPt = trunkCurve.getPoint(1.0);
    const crownScale = 0.52 + height * 0.32;

    for (let b = 0; b < branchCount; b++) {
      const ang = (b / branchCount) * Math.PI * 2 + phase;
      const startFrac = 0.52 + (b / branchCount) * 0.34;
      const p0 = trunkCurve.getPoint(startFrac);
      const bLen = height * (0.28 + (b % 2) * 0.08);
      const bx = Math.cos(ang) * bLen;
      const bz = Math.sin(ang) * bLen;
      const bCurve = new THREE.CatmullRomCurve3([
        p0,
        new THREE.Vector3(p0.x + bx * 0.55, p0.y + bLen * 0.45, p0.z + bz * 0.55),
        new THREE.Vector3(p0.x + bx, p0.y + bLen * 0.72, p0.z + bz),
      ]);
      const bGeo = new THREE.TubeGeometry(bCurve, 6, trunkRad * 0.42, 6, false);
      const bMesh = new THREE.Mesh(bGeo, barkMatShared);
      treeGroup.add(bMesh);
      disposables.push(bGeo);

      const tip = bCurve.getPoint(1.0);
      const leafPuff = new THREE.Mesh(
        canopyBlobGeo,
        b % 2 === 0 ? canopySunMat : canopyDeepMat
      );
      leafPuff.position.copy(tip);
      leafPuff.scale.set(
        crownScale * 0.95,
        crownScale * 0.72,
        crownScale * 0.92
      );
      leafPuff.rotation.set(b * 0.7, ang, 0.3);
      leafPuff.castShadow = true;
      treeGroup.add(leafPuff);
    }

    // Lush sunlit crown dome capping the sapling/tree
    const topCrown = new THREE.Mesh(canopyBlobGeo, canopySunMat);
    topCrown.position.set(topPt.x, topPt.y + crownScale * 0.16, topPt.z);
    topCrown.scale.set(crownScale * 1.08, crownScale * 0.85, crownScale * 1.04);
    topCrown.castShadow = true;
    treeGroup.add(topCrown);

    group.add(treeGroup);
    plantedTrees.push({ group: treeGroup, phase, swayAmp: 0.018 + (1.0 / height) * 0.012 });
  };

  // Only 3 graceful curved saplings placed wide on the outer flanks so the central 5 people
  // planting flowers at the edge of the vast barren desert have 100% clear, unobstructed visibility!
  const treeSpecs: [number, number, number, number, number, number][] = [
    [-12.6, -479.5, 2.75, 0.24, 0.1, 0.6],    // Outer left edge where meadow meets desert
    [12.8, -480.2, 2.95, -0.25, -0.12, 2.1],  // Outer right edge where meadow meets desert
    [-15.2, -472.0, 3.25, 0.22, -0.1, 3.8],   // Far left meadow-side tree
  ];
  for (const [tx, tz, th, lx, lz, ph] of treeSpecs) {
    createCurvedSaplingTree(tx, tz, th, lx, lz, ph);
  }

  // Terracotta water amphora resting cleanly beside the watering caretaker
  const clayMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b66a48'),
    roughness: 0.78,
  });
  const jugPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.11, 0.0),
    new THREE.Vector2(0.19, 0.16),
    new THREE.Vector2(0.16, 0.34),
    new THREE.Vector2(0.08, 0.44),
    new THREE.Vector2(0.105, 0.5),
  ];
  const jugGeo = new THREE.LatheGeometry(jugPts, 16);
  const jug = new THREE.Mesh(jugGeo, clayMat);
  jug.position.set(1.5, getTerrainHeight(1.5, -484.2), -484.2);
  jug.castShadow = true;
  group.add(jug);
  disposables.push(clayMat, jugGeo);

  // Scattered wind-worn desert rocks & dry stones across the vast barren floor (InstancedMesh)
  const rockCount = 240;
  const rockGeo = new THREE.DodecahedronGeometry(0.45, 1);
  const rPos = rockGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const n = 0.8 + 0.35 * Math.sin(vx * 7.1 + vy * 5.3 + vz * 6.7);
    rPos.setXYZ(i, vx * n, vy * n * 0.62, vz * n);
  }
  rockGeo.computeVertexNormals();

  const rockMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a98360'),
    roughness: 0.93,
    metalness: 0.03,
  });
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockMesh.frustumCulled = false;
  rockMesh.receiveShadow = true;

  const rand = seededRand(6142);
  const dummy = new THREE.Object3D();
  const rockCol = new THREE.Color();

  for (let i = 0; i < rockCount; i++) {
    let x = (rand() - 0.5) * 160;
    let z = -458 - rand() * 145;
    // Keep the tapering flower field & 5 flower planters completely clear of boulders
    if (z > -494 && Math.abs(x) < 20) {
      x += x >= 0 ? 22 : -22;
    }
    const y = getTerrainHeight(x, z) - 0.06;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    const sc = 0.22 + Math.pow(rand(), 2.2) * 2.4;
    dummy.scale.set(sc * (0.8 + rand() * 0.6), sc * 0.65, sc * (0.8 + rand() * 0.5));
    dummy.updateMatrix();
    rockMesh.setMatrixAt(i, dummy.matrix);
    rockCol
      .set('#9f7a58')
      .offsetHSL((rand() - 0.5) * 0.03, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.14);
    rockMesh.setColorAt(i, rockCol);
  }
  rockMesh.instanceMatrix.needsUpdate = true;
  if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
  group.add(rockMesh);
  disposables.push(rockGeo, rockMat);

  // =========================================================================
  // SUBTLE LIFE-LIKE ANIMATION LOOP FOR ALL 5 TREE PLANTERS, SAPLINGS & WATER
  // =========================================================================
  function update(elapsed: number) {
    for (const p of animatedPlanters) {
      const t = elapsed + p.phase;
      if (p.role === 'kneelingPlant') {
        p.torso.rotation.x = 0.54 + Math.sin(t * 1.15) * 0.07;
        p.rightArm.rotation.x = -1.1 + Math.sin(t * 2.3) * 0.16;
        p.leftArm.rotation.x = -0.94 + Math.cos(t * 1.6) * 0.08;
        p.head.rotation.y = Math.sin(t * 0.55) * 0.08;
      } else if (p.role === 'watering') {
        const pourWave = Math.sin(t * 0.95);
        p.torso.rotation.x = 0.36 + pourWave * 0.05;
        p.rightArm.rotation.x = -1.04 + pourWave * 0.09;
        p.rightArm.rotation.z = 0.08 + Math.sin(t * 0.7) * 0.09;
        p.head.rotation.y = Math.sin(t * 0.7) * 0.1;
      } else if (p.role === 'crouchingTend') {
        p.torso.rotation.x = 0.48 + Math.sin(t * 1.05) * 0.06;
        p.leftArm.rotation.x = -0.98 + Math.sin(t * 1.9) * 0.12;
        p.rightArm.rotation.x = -1.02 + Math.cos(t * 1.8) * 0.12;
      } else if (p.role === 'standingBasket') {
        p.torso.rotation.y = Math.sin(t * 0.42) * 0.09;
        p.head.rotation.y = Math.sin(t * 0.52 + 0.6) * 0.18;
      } else if (p.role === 'kneelingTrowel') {
        const dig = Math.sin(t * 1.8);
        p.torso.rotation.x = 0.54 + dig * 0.07;
        p.rightArm.rotation.x = -1.1 + dig * 0.22;
      }
    }

    // Gentle desert breeze swaying the freshly planted curved saplings
    for (const tr of plantedTrees) {
      tr.group.rotation.z = Math.sin(elapsed * 1.1 + tr.phase) * tr.swayAmp;
      tr.group.rotation.x = Math.cos(elapsed * 0.85 + tr.phase * 1.3) * tr.swayAmp * 0.6;
    }

    // Animate shimmering arcing water droplets falling onto the freshly planted flowers
    for (let i = 0; i < dropletMeshes.length; i++) {
      const item = dropletMeshes[i];
      const cycle = (elapsed * 1.35 + item.offset) % 1.0;
      const spreadX = Math.sin(i * 4.7) * 0.08 * cycle;
      const spreadZ = Math.cos(i * 3.1) * 0.08 * cycle;
      item.mesh.position.set(
        dropletOrigin.x - cycle * 0.36 + spreadX,
        dropletOrigin.y - cycle * cycle * 0.96,
        dropletOrigin.z + cycle * 0.14 + spreadZ
      );
      const s = Math.sin(cycle * Math.PI) * 1.15;
      item.mesh.scale.setScalar(Math.max(0.01, s));
    }
  }

  return {
    group,
    update,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
