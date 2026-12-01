import * as THREE from 'three';
import { getTerrainHeight } from './terrainMath';
import { ProceduralTexturePack } from './proceduralTextures';

export type GirlPoseMode = 'peacefulOpen' | 'walking' | 'gazingPause';

export interface GirlCharacterController {
  group: THREE.Group;
  setWorldZ: (z: number) => void;
  setPoseMode: (mode: GirlPoseMode) => void;
  setWalkIntensity: (v: number) => void;
  update: (elapsed: number, delta: number) => void;
  dispose: () => void;
}

/**
 * Articulated, graceful, anatomically proportioned 3D human figure (~1.66m)
 * facing -Z (back toward camera, facing the divine mountains and sunrise).
 * Features golden-hour backlit Fresnel rim lighting and speed-locked
 * biomechanical walking kinematics so footsteps never skate or feel artificial.
 */
export function createGirlCharacter(
  textures: ProceduralTexturePack,
  startZ: number
): GirlCharacterController {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const dressUniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 1.0 },
  };

  const skinMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e2b698'),
    roughness: 0.62,
    metalness: 0.02,
  });

  const dressMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f7efe3'), // Warm luminous cream linen sundress
    roughness: 0.84,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  dressMat.customProgramCacheKey = () => 'girl-dress-backlit-v3';

  dressMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = dressUniforms.uTime;
    shader.uniforms.uWindStrength = dressUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        uniform float uTime;
        uniform float uWindStrength;
        varying vec3 vDressViewDir;
        varying vec3 vDressNormalW;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float hemWeight = clamp(-position.y / 0.68, 0.0, 1.0);
        hemWeight = hemWeight * hemWeight;
        float ripple = sin(uTime * 2.4 + position.x * 8.5 + position.z * 5.5) * 0.032;
        float trail = sin(uTime * 1.5 + position.x * 4.2) * 0.02 + 0.026;
        transformed.x += ripple * hemWeight * uWindStrength;
        transformed.z += trail * hemWeight * uWindStrength;
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vDressViewDir = normalize(cameraPosition - wp.xyz);
        vDressNormalW = normalize(mat3(modelMatrix) * normal);
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
        #include <common>
        varying vec3 vDressViewDir;
        varying vec3 vDressNormalW;
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        float rim = pow(1.0 - max(dot(normalize(vDressNormalW), normalize(vDressViewDir)), 0.0), 3.0);
        totalEmissiveRadiance += vec3(1.0, 0.74, 0.44) * rim * 0.46;
        `
      );
  };

  const sashMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cf8c7e'), // Soft rose-terracotta waist ribbon
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2c1e18'),
    roughness: 0.4,
    metalness: 0.1,
  });
  hairMat.customProgramCacheKey = () => 'girl-hair-rim-v3';
  hairMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        varying vec3 vHairViewDir;
        varying vec3 vHairNormalW;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vHairViewDir = normalize(cameraPosition - wp.xyz);
        vHairNormalW = normalize(mat3(modelMatrix) * normal);
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
        #include <common>
        varying vec3 vHairViewDir;
        varying vec3 vHairNormalW;
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        float rim = pow(1.0 - max(dot(normalize(vHairNormalW), normalize(vHairViewDir)), 0.0), 3.1);
        totalEmissiveRadiance += vec3(1.0, 0.66, 0.36) * rim * 0.52;
        `
      );
  };

  const shoeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7a5b47'),
    roughness: 0.75,
    metalness: 0.04,
  });

  disposables.push(skinMat, dressMat, sashMat, hairMat, shoeMat);

  // Soft grounded radial contact shadow
  const shadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);
  disposables.push(shadowGeo, shadowMat);

  // Pelvis / Body Pivot (natural vertical bob, hip sway & counter-rotation)
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.88;
  root.add(bodyPivot);

  // -------------------------------------------------------------------------
  // TORSO, SCULPTED SHOULDERS, FLUTTER SLEEVES, FLOWING SUNDRESS & BOW SASH
  // -------------------------------------------------------------------------
  const torsoGroup = new THREE.Group();
  bodyPivot.add(torsoGroup);

  // Natural contoured hourglass bodice with graceful collarbone neckline
  const bodicePoints = [
    new THREE.Vector2(0.118, -0.01),
    new THREE.Vector2(0.104, 0.06),
    new THREE.Vector2(0.11, 0.14),
    new THREE.Vector2(0.136, 0.25),
    new THREE.Vector2(0.146, 0.34),
    new THREE.Vector2(0.134, 0.405),
    new THREE.Vector2(0.088, 0.435),
    new THREE.Vector2(0.052, 0.445),
  ];
  const bodiceGeo = new THREE.LatheGeometry(bodicePoints, 28);
  bodiceGeo.scale(1.08, 1.0, 0.72);
  const bodice = new THREE.Mesh(bodiceGeo, dressMat);
  bodice.castShadow = true;
  torsoGroup.add(bodice);
  disposables.push(bodiceGeo);

  // Smooth sculpted bare upper back / shoulder yoke & collarbones
  const yokeGeo = new THREE.SphereGeometry(0.142, 20, 14);
  yokeGeo.scale(1.16, 0.34, 0.62);
  const yoke = new THREE.Mesh(yokeGeo, skinMat);
  yoke.position.set(0, 0.415, 0.0);
  torsoGroup.add(yoke);
  disposables.push(yokeGeo);

  // Soft rose-terracotta waist ribbon + tied bow & two fluttering back tails
  const sashGeo = new THREE.TorusGeometry(0.108, 0.014, 12, 28);
  sashGeo.rotateX(Math.PI / 2);
  sashGeo.scale(1.08, 1.0, 0.74);
  const sash = new THREE.Mesh(sashGeo, sashMat);
  sash.position.y = 0.062;
  torsoGroup.add(sash);
  disposables.push(sashGeo);

  const bowKnotGeo = new THREE.SphereGeometry(0.022, 10, 10);
  const bowKnot = new THREE.Mesh(bowKnotGeo, sashMat);
  bowKnot.position.set(0, 0.06, 0.09);
  torsoGroup.add(bowKnot);
  disposables.push(bowKnotGeo);

  const bowLoopGeo = new THREE.TorusGeometry(0.028, 0.0085, 8, 14);
  bowLoopGeo.scale(1.3, 0.78, 0.6);
  const leftBow = new THREE.Mesh(bowLoopGeo, sashMat);
  leftBow.position.set(-0.032, 0.062, 0.095);
  leftBow.rotation.z = 0.25;
  const rightBow = new THREE.Mesh(bowLoopGeo, sashMat);
  rightBow.position.set(0.032, 0.062, 0.095);
  rightBow.rotation.z = -0.25;
  torsoGroup.add(leftBow, rightBow);
  disposables.push(bowLoopGeo);

  // Delicate fluttering sash ribbon tails draping over the back of her dress
  const tailGeo = new THREE.PlaneGeometry(0.028, 0.28, 2, 10);
  tailGeo.translate(0, -0.14, 0);
  const tailL = new THREE.Mesh(tailGeo, sashMat);
  tailL.position.set(-0.02, 0.055, 0.096);
  tailL.rotation.set(0.16, 0, -0.14);
  const tailR = new THREE.Mesh(tailGeo, sashMat);
  tailR.position.set(0.02, 0.055, 0.096);
  tailR.rotation.set(0.2, 0, 0.16);
  torsoGroup.add(tailL, tailR);
  disposables.push(tailGeo);

  // Flowing multi-pleat midi linen skirt (40-segment smooth silk-linen folds)
  const skirtPoints = [
    new THREE.Vector2(0.108, 0.02),
    new THREE.Vector2(0.152, -0.1),
    new THREE.Vector2(0.205, -0.24),
    new THREE.Vector2(0.268, -0.42),
    new THREE.Vector2(0.335, -0.58),
    new THREE.Vector2(0.39, -0.71),
  ];
  const skirtGeo = new THREE.LatheGeometry(skirtPoints, 40);
  const sPos = skirtGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPos.count; i++) {
    const sx = sPos.getX(i);
    const sy = sPos.getY(i);
    const sz = sPos.getZ(i);
    const ang = Math.atan2(sz, sx);
    const hemF = THREE.MathUtils.clamp(-sy / 0.71, 0, 1);
    const pleat =
      1.0 +
      Math.sin(ang * 11.0) * 0.045 * hemF +
      Math.cos(ang * 5.0 + 0.8) * 0.032 * hemF;
    sPos.setX(i, sx * pleat);
    sPos.setZ(i, sz * pleat * 0.88);
  }
  skirtGeo.computeVertexNormals();
  const skirt = new THREE.Mesh(skirtGeo, dressMat);
  skirt.position.y = 0.045;
  skirt.castShadow = true;
  torsoGroup.add(skirt);
  disposables.push(skirtGeo);

  // -------------------------------------------------------------------------
  // SCULPTED NECK, HEAD, EARS & 11-STRAND LAYERED FLOWING CHESTNUT HAIR
  // -------------------------------------------------------------------------
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.445, 0);
  torsoGroup.add(headPivot);

  const neckPts = [
    new THREE.Vector2(0.054, 0.0),
    new THREE.Vector2(0.04, 0.035),
    new THREE.Vector2(0.036, 0.085),
    new THREE.Vector2(0.042, 0.115),
  ];
  const neckGeo = new THREE.LatheGeometry(neckPts, 16);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  headPivot.add(neck);
  disposables.push(neckGeo);

  const headGeo = new THREE.SphereGeometry(0.094, 24, 20);
  headGeo.scale(0.89, 1.09, 0.96);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.set(0, 0.175, -0.006);
  head.castShadow = true;
  headPivot.add(head);
  disposables.push(headGeo);

  // Subtle sculpted ears on head sides
  const earGeo = new THREE.SphereGeometry(0.018, 10, 10);
  earGeo.scale(0.45, 1.15, 0.75);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.082, 0.172, 0.005);
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.position.set(0.082, 0.172, 0.005);
  headPivot.add(earL, earR);
  disposables.push(earGeo);

  // Natural voluminous hair crown & soft rounded back chignon/wave volume
  const crownGeo = new THREE.SphereGeometry(
    0.104,
    24,
    20,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.76
  );
  crownGeo.scale(0.95, 1.07, 1.04);
  const crown = new THREE.Mesh(crownGeo, hairMat);
  crown.position.set(0, 0.184, 0.012);
  crown.rotation.x = -0.24;
  headPivot.add(crown);
  disposables.push(crownGeo);

  // 11 layered curving chestnut hair waves cascading naturally down her back & shoulders
  const hairStrands: { pivot: THREE.Group; offset: number; swayAmp: number }[] = [];
  const strandConfigs = [
    { x: 0.0, y: 0.172, z: 0.088, len: 0.45, rad: 0.036, offset: 0.0, amp: 0.95 },
    { x: -0.032, y: 0.17, z: 0.084, len: 0.43, rad: 0.033, offset: 0.7, amp: 1.05 },
    { x: 0.032, y: 0.17, z: 0.084, len: 0.43, rad: 0.033, offset: 1.4, amp: 1.05 },
    { x: -0.06, y: 0.162, z: 0.072, len: 0.4, rad: 0.029, offset: 2.1, amp: 1.18 },
    { x: 0.06, y: 0.162, z: 0.072, len: 0.4, rad: 0.029, offset: 2.8, amp: 1.18 },
    { x: -0.082, y: 0.15, z: 0.048, len: 0.35, rad: 0.025, offset: 3.5, amp: 1.32 },
    { x: 0.082, y: 0.15, z: 0.048, len: 0.35, rad: 0.025, offset: 4.2, amp: 1.32 },
    // Outer lighter wind-wisps catching the golden backlight
    { x: -0.045, y: 0.165, z: 0.095, len: 0.46, rad: 0.02, offset: 4.9, amp: 1.45 },
    { x: 0.045, y: 0.165, z: 0.095, len: 0.46, rad: 0.02, offset: 5.5, amp: 1.45 },
    { x: -0.092, y: 0.145, z: 0.022, len: 0.28, rad: 0.019, offset: 6.1, amp: 1.5 },
    { x: 0.092, y: 0.145, z: 0.022, len: 0.28, rad: 0.019, offset: 6.7, amp: 1.5 },
  ];

  for (const sc of strandConfigs) {
    const strandPivot = new THREE.Group();
    strandPivot.position.set(sc.x, sc.y, sc.z);
    const waveDir = sc.x >= 0 ? 1 : -1;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(sc.x * 0.22 + waveDir * 0.012, -sc.len * 0.32, 0.048),
      new THREE.Vector3(sc.x * 0.42 - waveDir * 0.01, -sc.len * 0.68, 0.032),
      new THREE.Vector3(sc.x * 0.52 + waveDir * 0.018, -sc.len, 0.072),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 14, sc.rad, 8, false);
    const tPos = tubeGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const py = tPos.getY(i);
      const t = THREE.MathUtils.clamp(-py / sc.len, 0, 1);
      const taper = Math.pow(1.0 - t * 0.72, 0.85);
      tPos.setX(i, tPos.getX(i) * taper);
      tPos.setZ(i, tPos.getZ(i) * (0.72 + 0.28 * taper));
    }
    tubeGeo.computeVertexNormals();
    const strandMesh = new THREE.Mesh(tubeGeo, hairMat);
    strandMesh.castShadow = true;
    strandPivot.add(strandMesh);
    headPivot.add(strandPivot);
    hairStrands.push({ pivot: strandPivot, offset: sc.offset, swayAmp: sc.amp });
    disposables.push(tubeGeo);
  }

  // -------------------------------------------------------------------------
  // ANATOMICALLY TAPERED ARMS, DELICATE FLUTTER SLEEVES & SCULPTED HANDS
  // -------------------------------------------------------------------------
  const upperArmPts = [
    new THREE.Vector2(0.0, 0.025),
    new THREE.Vector2(0.04, 0.01),
    new THREE.Vector2(0.038, -0.06),
    new THREE.Vector2(0.033, -0.17),
    new THREE.Vector2(0.029, -0.27),
    new THREE.Vector2(0.0, -0.285),
  ];
  const upperArmGeo = new THREE.LatheGeometry(upperArmPts, 14);

  const foreArmPts = [
    new THREE.Vector2(0.0, 0.015),
    new THREE.Vector2(0.029, 0.0),
    new THREE.Vector2(0.031, -0.055),
    new THREE.Vector2(0.024, -0.16),
    new THREE.Vector2(0.019, -0.245),
    new THREE.Vector2(0.0, -0.26),
  ];
  const foreArmGeo = new THREE.LatheGeometry(foreArmPts, 14);

  // Soft linen flutter cap-sleeve draping gently over each shoulder
  const sleevePts = [
    new THREE.Vector2(0.044, 0.022),
    new THREE.Vector2(0.056, -0.02),
    new THREE.Vector2(0.064, -0.075),
    new THREE.Vector2(0.058, -0.105),
  ];
  const sleeveGeo = new THREE.LatheGeometry(sleevePts, 16);

  const palmGeo = new THREE.SphereGeometry(0.026, 10, 10);
  palmGeo.scale(0.82, 1.32, 0.44);
  const fingerGeo = new THREE.CapsuleGeometry(0.0052, 0.034, 4, 6);
  const thumbGeo = new THREE.CapsuleGeometry(0.0058, 0.022, 4, 6);
  disposables.push(upperArmGeo, foreArmGeo, sleeveGeo, palmGeo, fingerGeo, thumbGeo);

  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.156, 0.408, 0);
    torsoGroup.add(shoulder);

    const sleeve = new THREE.Mesh(sleeveGeo, dressMat);
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const upper = new THREE.Mesh(upperArmGeo, skinMat);
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.268, 0);
    shoulder.add(elbow);

    const fore = new THREE.Mesh(foreArmGeo, skinMat);
    fore.castShadow = true;
    elbow.add(fore);

    // Sculpted delicate hand with thumb & gracefully relaxed fingers
    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.258, 0);
    elbow.add(handGroup);

    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.position.y = -0.02;
    handGroup.add(palm);

    for (let f = 0; f < 4; f++) {
      const fx = (f - 1.5) * 0.011;
      const flen = f === 1 || f === 2 ? 1.06 : 0.88;
      const finger = new THREE.Mesh(fingerGeo, skinMat);
      finger.position.set(fx, -0.062, -0.003);
      finger.scale.set(1, flen, 1);
      finger.rotation.x = 0.14;
      handGroup.add(finger);
    }
    const thumb = new THREE.Mesh(thumbGeo, skinMat);
    thumb.position.set(-side * 0.023, -0.032, -0.006);
    thumb.rotation.set(0.1, 0, -side * 0.55);
    handGroup.add(thumb);

    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // -------------------------------------------------------------------------
  // ANATOMICALLY TAPERED LEGS, CALVES & DELICATE SANDALS
  // -------------------------------------------------------------------------
  const thighPts = [
    new THREE.Vector2(0.0, 0.03),
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.062, -0.14),
    new THREE.Vector2(0.05, -0.32),
    new THREE.Vector2(0.044, -0.4),
    new THREE.Vector2(0.0, -0.42),
  ];
  const thighGeo = new THREE.LatheGeometry(thighPts, 14);

  const calfPts = [
    new THREE.Vector2(0.0, 0.015),
    new THREE.Vector2(0.043, 0.0),
    new THREE.Vector2(0.049, -0.11),
    new THREE.Vector2(0.036, -0.28),
    new THREE.Vector2(0.027, -0.39),
    new THREE.Vector2(0.0, -0.41),
  ];
  const calfGeo = new THREE.LatheGeometry(calfPts, 14);

  const footGeo = new THREE.CapsuleGeometry(0.028, 0.095, 6, 10);
  footGeo.rotateX(Math.PI / 2);
  footGeo.scale(0.95, 0.72, 1.0);
  footGeo.translate(0, -0.018, -0.038);
  disposables.push(thighGeo, calfGeo, footGeo);

  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.086, -0.02, 0);
    bodyPivot.add(hip);

    const thigh = new THREE.Mesh(thighGeo, skinMat);
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.405, 0);
    hip.add(knee);

    const calf = new THREE.Mesh(calfGeo, skinMat);
    calf.castShadow = true;
    knee.add(calf);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.405, 0);
    knee.add(ankle);

    const foot = new THREE.Mesh(footGeo, shoeMat);
    ankle.add(foot);

    return { hip, knee, ankle };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Grounding & Velocity-Locked Walking State
  let currentZ = startZ;
  let prevZ = startZ;
  let smoothSpeed = 0;

  const setWorldZ = (z: number) => {
    currentZ = z;
    const groundY = getTerrainHeight(0, z);
    root.position.set(0, groundY, z);
  };
  setWorldZ(startZ);

  let poseMode: GirlPoseMode = 'peacefulOpen';
  let walkBlend = 0;
  let targetWalkIntensity = 0;
  let walkPhase = 0;

  // Initial wide-open peaceful sunrise embrace pose
  leftArm.shoulder.rotation.set(0.14, 0.0, -1.72);
  rightArm.shoulder.rotation.set(0.14, 0.0, 1.72);
  leftArm.elbow.rotation.set(-0.22, 0, -0.14);
  rightArm.elbow.rotation.set(-0.22, 0, 0.14);

  function update(elapsed: number, delta: number) {
    const dt = Math.min(Math.max(delta, 0.001), 0.05);
    dressUniforms.uTime.value = elapsed;

    // Measure actual ground velocity (m/s) so walk steps are physically locked to terrain!
    const instSpeed = Math.abs(currentZ - prevZ) / dt;
    prevZ = currentZ;
    smoothSpeed = THREE.MathUtils.damp(smoothSpeed, instSpeed, 6.0, dt);

    const goalWalk =
      poseMode === 'walking'
        ? Math.min(1.0, Math.max(targetWalkIntensity * 0.25, smoothSpeed / 1.45))
        : 0;
    walkBlend = THREE.MathUtils.damp(walkBlend, goalWalk, 2.4, dt);

    // Advance stride phase proportionally to actual walking speed (1 full 2-step cycle ≈ 1.45m)
    const strideFreq = (smoothSpeed / 1.48) * Math.PI * 2;
    walkPhase += Math.max(0, strideFreq) * dt;

    const breath = Math.sin(elapsed * 1.38);
    const windGust = Math.sin(elapsed * 1.15) * 0.5 + 0.5;
    dressUniforms.uWindStrength.value = 0.95 + walkBlend * 0.55 + windGust * 0.35;

    const openWeight = poseMode === 'peacefulOpen' ? 1.0 - walkBlend : 0.0;
    const gazeWeight = poseMode === 'gazingPause' ? 1.0 - walkBlend : 0.0;

    // -----------------------------------------------------------------------
    // 1. ARMS: Graceful Wide-Open Sunrise Embrace -> Natural Relaxed Walk Swing
    // -----------------------------------------------------------------------
    const openShoulderZ = 1.72 + breath * 0.05;
    const openShoulderX = 0.16 + Math.sin(elapsed * 0.8) * 0.035;
    const openElbowX = -0.22 - breath * 0.035;

    const gazeShoulderZ = 0.24 + breath * 0.02;
    const gazeShoulderX = 0.05;
    const gazeElbowX = -0.2;

    // Natural gentle walking arm swing (opposite phase to legs, relaxed slight elbow curve)
    const armSwing = Math.sin(walkPhase);
    const leftWalkSX = -armSwing * 0.28 + 0.02;
    const rightWalkSX = armSwing * 0.28 + 0.02;
    // Subtle graceful outward lift (~0.18 rad) as if lightly skimming the flower tops
    const walkShoulderZ = 0.19 + Math.sin(elapsed * 0.7) * 0.04;
    const leftWalkElbowX = -0.22 - Math.max(0, -armSwing) * 0.16;
    const rightWalkElbowX = -0.22 - Math.max(0, armSwing) * 0.16;

    const targetLeftSX =
      openShoulderX * openWeight + gazeShoulderX * gazeWeight + leftWalkSX * walkBlend;
    const targetRightSX =
      openShoulderX * openWeight + gazeShoulderX * gazeWeight + rightWalkSX * walkBlend;
    const targetLeftSZ =
      -openShoulderZ * openWeight - gazeShoulderZ * gazeWeight - walkShoulderZ * walkBlend;
    const targetRightSZ =
      openShoulderZ * openWeight + gazeShoulderZ * gazeWeight + walkShoulderZ * walkBlend;
    const targetLeftElbow =
      openElbowX * openWeight + gazeElbowX * gazeWeight + leftWalkElbowX * walkBlend;
    const targetRightElbow =
      openElbowX * openWeight + gazeElbowX * gazeWeight + rightWalkElbowX * walkBlend;

    leftArm.shoulder.rotation.x = THREE.MathUtils.damp(
      leftArm.shoulder.rotation.x,
      targetLeftSX,
      4.5,
      dt
    );
    rightArm.shoulder.rotation.x = THREE.MathUtils.damp(
      rightArm.shoulder.rotation.x,
      targetRightSX,
      4.5,
      dt
    );
    leftArm.shoulder.rotation.z = THREE.MathUtils.damp(
      leftArm.shoulder.rotation.z,
      targetLeftSZ,
      2.6,
      dt
    );
    rightArm.shoulder.rotation.z = THREE.MathUtils.damp(
      rightArm.shoulder.rotation.z,
      targetRightSZ,
      2.6,
      dt
    );
    leftArm.elbow.rotation.x = THREE.MathUtils.damp(
      leftArm.elbow.rotation.x,
      targetLeftElbow,
      5.5,
      dt
    );
    rightArm.elbow.rotation.x = THREE.MathUtils.damp(
      rightArm.elbow.rotation.x,
      targetRightElbow,
      5.5,
      dt
    );

    // -----------------------------------------------------------------------
    // 2. LEGS: Authentic Human Walking Gait (Stance Straight + Gentle Swing Bend)
    // -----------------------------------------------------------------------
    const stride = Math.sin(walkPhase);
    // Natural hip flexion/extension (±0.34 rad)
    const leftHipTarget = stride * 0.34 * walkBlend;
    const rightHipTarget = -stride * 0.34 * walkBlend;

    // Knee bends smoothly ONLY during the forward swing phase; stays nearly straight in stance!
    const leftSwing = Math.max(0, -Math.cos(walkPhase));
    const rightSwing = Math.max(0, Math.cos(walkPhase));
    const leftKneeTarget = (0.05 + leftSwing * 0.46) * walkBlend;
    const rightKneeTarget = (0.05 + rightSwing * 0.46) * walkBlend;

    // Subtle natural ankle heel-strike / toe-off roll
    const leftAnkleTarget = -Math.cos(walkPhase) * 0.16 * walkBlend;
    const rightAnkleTarget = Math.cos(walkPhase) * 0.16 * walkBlend;

    leftLeg.hip.rotation.x = THREE.MathUtils.damp(leftLeg.hip.rotation.x, leftHipTarget, 9, dt);
    rightLeg.hip.rotation.x = THREE.MathUtils.damp(rightLeg.hip.rotation.x, rightHipTarget, 9, dt);
    leftLeg.knee.rotation.x = THREE.MathUtils.damp(leftLeg.knee.rotation.x, leftKneeTarget, 9, dt);
    rightLeg.knee.rotation.x = THREE.MathUtils.damp(rightLeg.knee.rotation.x, rightKneeTarget, 9, dt);
    leftLeg.ankle.rotation.x = THREE.MathUtils.damp(leftLeg.ankle.rotation.x, leftAnkleTarget, 9, dt);
    rightLeg.ankle.rotation.x = THREE.MathUtils.damp(rightLeg.ankle.rotation.x, rightAnkleTarget, 9, dt);

    // -----------------------------------------------------------------------
    // 3. PELVIS, TORSO COUNTER-ROTATION & SERENE UPWARD GAZE
    // -----------------------------------------------------------------------
    // Natural double-frequency mid-stance rise (~2.2cm) & gentle lateral weight shift (~2.2cm)
    const walkBob = -Math.cos(walkPhase * 2.0) * 0.022 * walkBlend;
    const weightShiftX = Math.sin(walkPhase) * 0.024 * walkBlend;
    bodyPivot.position.y = 0.88 + walkBob + breath * 0.007 * (1 - walkBlend);
    bodyPivot.position.x = THREE.MathUtils.damp(bodyPivot.position.x, weightShiftX, 7, dt);

    // Natural pelvis twist & shoulder counter-rotation
    bodyPivot.rotation.y = Math.sin(walkPhase) * 0.065 * walkBlend;
    bodyPivot.rotation.z = -Math.sin(walkPhase) * 0.022 * walkBlend;

    const torsoLeanTarget = -0.05 * openWeight - 0.015 * gazeWeight - 0.055 * walkBlend;
    torsoGroup.rotation.x = THREE.MathUtils.damp(torsoGroup.rotation.x, torsoLeanTarget, 5, dt);
    torsoGroup.rotation.y =
      -Math.sin(walkPhase) * 0.085 * walkBlend +
      Math.sin(elapsed * 0.5) * 0.025 * (1 - walkBlend);

    // Serene upward gaze taking in the colossal indigo peaks and golden sunrise
    const headPitchTarget =
      (poseMode === 'gazingPause' ? 0.24 : 0.14) * (1 - walkBlend) +
      0.11 * walkBlend +
      breath * 0.022;
    headPivot.rotation.x = THREE.MathUtils.damp(headPivot.rotation.x, headPitchTarget, 4.5, dt);
    headPivot.rotation.y = Math.sin(elapsed * 0.36) * 0.065;

    // Flowing wind-swept chestnut hair gently trails with walk & mountain breeze
    for (const hs of hairStrands) {
      const waveX =
        Math.sin(elapsed * 1.9 + hs.offset) * 0.075 * hs.swayAmp +
        0.09 +
        walkBlend * 0.14;
      const waveZ =
        Math.cos(elapsed * 1.45 + hs.offset * 1.4) * 0.065 * hs.swayAmp +
        Math.sin(walkPhase) * 0.03 * walkBlend;
      hs.pivot.rotation.x = waveX;
      hs.pivot.rotation.z = waveZ;
    }

    // Gentle breeze flutter on the waist ribbon bow tails
    tailL.rotation.x = 0.18 + Math.sin(elapsed * 2.3) * 0.1 + walkBlend * 0.16;
    tailL.rotation.z = -0.14 + Math.cos(elapsed * 1.9) * 0.06;
    tailR.rotation.x = 0.21 + Math.sin(elapsed * 2.5 + 1.1) * 0.11 + walkBlend * 0.16;
    tailR.rotation.z = 0.16 + Math.cos(elapsed * 2.1 + 0.8) * 0.06;

    const groundY = getTerrainHeight(0, currentZ);
    root.position.y = groundY;
  }

  return {
    group: root,
    setWorldZ,
    setPoseMode: (mode: GirlPoseMode) => {
      poseMode = mode;
      if (mode === 'walking' && targetWalkIntensity < 0.1) {
        targetWalkIntensity = 1.0;
      }
    },
    setWalkIntensity: (v: number) => {
      targetWalkIntensity = THREE.MathUtils.clamp(v, 0, 1);
    },
    update,
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
