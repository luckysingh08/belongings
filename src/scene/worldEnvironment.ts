import * as THREE from 'three';
import { getBiomeWeights, getTerrainHeight, fbm2D } from './terrainMath';
import { ProceduralTexturePack } from './proceduralTextures';
import { AtmospherePreset } from '../config/experienceConfig';

export interface WorldEnvironmentSystem {
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  skyUniforms: {
    uTime: { value: number };
    uZenithColor: { value: THREE.Color };
    uMidSkyColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uCloudLitColor: { value: THREE.Color };
    uCloudShadowColor: { value: THREE.Color };
    uCloudCover: { value: number };
    uSunDir: { value: THREE.Vector3 };
  };
  godRayUniforms: {
    uTime: { value: number };
    uOpacity: { value: number };
    uColor: { value: THREE.Color };
  };
  mistPlanes: { mesh: THREE.Mesh; baseX: number; speed: number; baseOpacity: number }[];
  passClouds: { mesh: THREE.Mesh; baseX: number; speed: number }[];
  update: (elapsed: number, cameraPos: THREE.Vector3, mistScale: number) => void;
  applyAtmosphere: (atmo: AtmospherePreset) => void;
  dispose: () => void;
}

export function createWorldEnvironment(
  textures: ProceduralTexturePack,
  initialAtmo: AtmospherePreset
): WorldEnvironmentSystem {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // =========================================================================
  // 0. SHARED SKY & ATMOSPHERE UNIFORMS (used by both sky dome & terrain shader)
  // =========================================================================
  const skyUniforms = {
    uTime: { value: 0 },
    uZenithColor: { value: new THREE.Color(initialAtmo.zenithColor) },
    uMidSkyColor: { value: new THREE.Color(initialAtmo.midSkyColor) },
    uHorizonColor: { value: new THREE.Color(initialAtmo.horizonColor) },
    uSunColor: { value: new THREE.Color(initialAtmo.sunColor) },
    uCloudLitColor: { value: new THREE.Color(initialAtmo.cloudLitColor) },
    uCloudShadowColor: { value: new THREE.Color(initialAtmo.cloudShadowColor) },
    uCloudCover: { value: initialAtmo.cloudCover },
    uSunDir: {
      value: new THREE.Vector3(...initialAtmo.sunDirection).normalize(),
    },
  };

  // =========================================================================
  // 1. CONTINUOUS HIGH-DETAIL ALPINE TERRAIN MESH (960m wide panoramic sweep)
  // =========================================================================
  const width = 960;
  const depth = 950;
  const segX = 320;
  const segZ = 340;
  const terrainCenterZ = -375;

  const terrainGeo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const vertCount = posAttr.count;
  const colors = new Float32Array(vertCount * 3);

  const cMeadowDark = new THREE.Color('#254d1e');
  const cMeadowLush = new THREE.Color('#427c2a');
  const cMeadowWarm = new THREE.Color('#5a8f34');
  const cValleyPink = new THREE.Color('#d65c96');
  const cValleyGold = new THREE.Color('#e8b23a');
  const cAlpineMoss = new THREE.Color('#3b6226');
  const cAlpineMagenta = new THREE.Color('#c92888');
  const cGraniteDark = new THREE.Color('#2c3a4e');   // Steep alpine cliff granite shadow
  const cGraniteMid = new THREE.Color('#4f5e74');    // Weathered slate-blue mountain granite
  const cGraniteWarm = new THREE.Color('#78787a');   // Sunlit alpine rock face & scree
  const cSnowSun = new THREE.Color('#f7fbff');       // Crisp sunlit alpine snow & glacier
  const cSnowShade = new THREE.Color('#c8ddf2');     // Cool sky-lit shadowed snow
  const cDesertBase = new THREE.Color('#b7895c');
  const cDesertBright = new THREE.Color('#d2a576');
  const cDesertDry = new THREE.Color('#926742');
  const cOasisEarth = new THREE.Color('#543f2d');

  for (let i = 0; i < vertCount; i++) {
    const x = posAttr.getX(i);
    const localZ = posAttr.getZ(i);
    const worldZ = localZ + terrainCenterZ;
    const y = getTerrainHeight(x, worldZ);
    posAttr.setY(i, y);
  }

  terrainGeo.computeVertexNormals();
  const normAttr = terrainGeo.attributes.normal as THREE.BufferAttribute;

  for (let i = 0; i < vertCount; i++) {
    const x = posAttr.getX(i);
    const worldZ = posAttr.getZ(i) + terrainCenterZ;
    const y = posAttr.getY(i);
    const ny = normAttr.getY(i);

    const weights = getBiomeWeights(x, worldZ, y);
    const variation = fbm2D(x * 0.032, worldZ * 0.032, 2) * 0.5 + 0.5;
    const fineVar = fbm2D(x * 0.11 + 5.2, worldZ * 0.11 - 3.1, 2) * 0.5 + 0.5;

    // Lush sunlit emerald alpine valley floor & rolling green lower mountain skirts
    const meadowCol = cMeadowDark
      .clone()
      .lerp(cMeadowLush, variation * 0.82)
      .lerp(cMeadowWarm, fineVar * 0.34);

    // Subtle colorful wildflower blush across far valley basin floor (only on low flat ground!)
    const lowBasin = (1.0 - THREE.MathUtils.smoothstep(y, 4.5, 16.0)) *
      (1.0 - THREE.MathUtils.smoothstep(-worldZ, 128, 170));
    const colorDrift = THREE.MathUtils.smoothstep(0.38, 0.78, variation);
    const floralBlush = cValleyPink.clone().lerp(cValleyGold, fineVar * 0.45);
    meadowCol.lerp(floralBlush, lowBasin * colorDrift * 0.36);

    if (weights.alpineSlope > 0.01) {
      meadowCol.lerp(cAlpineMoss, weights.alpineSlope * 0.55);
      const rhodoPatch = THREE.MathUtils.smoothstep(0.45, 0.8, fineVar);
      meadowCol.lerp(cAlpineMagenta, weights.alpineSlope * rhodoPatch * 0.36);
    }

    // Photorealistic Layered Alpine Granite & Scree (dark crags on steep slopes, warm stone on sunny faces)
    const ridgeDepth = THREE.MathUtils.clamp((-worldZ - 140) / 180, 0, 1);
    const sunFacing = THREE.MathUtils.clamp(normAttr.getX(i) * 0.5 + 0.5, 0, 1);
    const cliffSteepness = THREE.MathUtils.clamp((0.88 - ny) / 0.48, 0, 1);
    const rockCol = cGraniteMid
      .clone()
      .lerp(cGraniteDark, cliffSteepness * 0.72 + (1.0 - sunFacing) * 0.28)
      .lerp(cGraniteWarm, sunFacing * 0.46 * (1.0 - ridgeDepth * 0.35));

    // Slope-aware Alpine Snowfields (snow clings to ridges, saddles & gentler couloirs, sheds off vertical cliffs!)
    const slopeSnowKeep = THREE.MathUtils.smoothstep(0.56, 0.84, ny);
    const effectiveSnow = THREE.MathUtils.clamp(
      weights.snow * (0.28 + 0.72 * slopeSnowKeep) +
        THREE.MathUtils.smoothstep(68, 96, y) * 0.45 * slopeSnowKeep,
      0,
      1
    );
    const snowCol = cSnowShade.clone().lerp(cSnowSun, 0.45 + 0.55 * sunFacing);

    // Sun-baked desert ochre
    const desertCol = cDesertDry
      .clone()
      .lerp(cDesertBase, variation)
      .lerp(cDesertBright, fineVar * 0.48);
    if (weights.oasisSoil > 0.01) {
      desertCol.lerp(cOasisEarth, weights.oasisSoil * 0.74);
    }

    const adjRock = weights.rock * (1.0 - effectiveSnow * 0.86);
    const totalW =
      weights.meadow + adjRock + effectiveSnow + weights.desert + 0.0001;
    const r =
      (meadowCol.r * weights.meadow +
        rockCol.r * adjRock +
        snowCol.r * effectiveSnow +
        desertCol.r * weights.desert) /
      totalW;
    const g =
      (meadowCol.g * weights.meadow +
        rockCol.g * adjRock +
        snowCol.g * effectiveSnow +
        desertCol.g * weights.desert) /
      totalW;
    const b =
      (meadowCol.b * weights.meadow +
        rockCol.b * adjRock +
        snowCol.b * effectiveSnow +
        desertCol.b * weights.desert) /
      totalW;

    colors[i * 3] = Math.min(1, r);
    colors[i * 3 + 1] = Math.min(1, g);
    colors[i * 3 + 2] = Math.min(1, b);
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: textures.terrainDetailColor,
    bumpMap: textures.terrainBump,
    bumpScale: 0.72,
    roughness: 0.9,
    metalness: 0.02,
  });
  terrainMat.customProgramCacheKey = () => 'world-terrain-alpine-v4';

  // Procedural colorful valley wildflower carpet + geological alpine rock strata,
  // snow couloirs/chutes, & sky-harmonized crisp Rayleigh mountain aerial perspective!
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = skyUniforms.uSunDir;
    shader.uniforms.uMidSkyColor = skyUniforms.uMidSkyColor;
    shader.uniforms.uHorizonColor = skyUniforms.uHorizonColor;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainNormalW;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        `
        #include <worldpos_vertex>
        vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTerrainNormalW = normalize(mat3(modelMatrix) * normal);
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
        #include <common>
        uniform vec3 uSunDir;
        uniform vec3 uMidSkyColor;
        uniform vec3 uHorizonColor;
        varying vec3 vTerrainWorldPos;
        varying vec3 vTerrainNormalW;

        float tHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float tNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(tHash(i), tHash(i + vec2(1.0, 0.0)), f.x),
            mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float tRidge(vec2 p) {
          float n1 = 1.0 - abs(tNoise(p) * 2.0 - 1.0);
          float n2 = 1.0 - abs(tNoise(p * 2.13 + vec2(3.7, 1.9)) * 2.0 - 1.0);
          return n1 * n1 * 0.65 + n2 * n2 * 0.35;
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        float distCam = distance(cameraPosition.xz, vTerrainWorldPos.xz);
        vec3 wn = normalize(vTerrainNormalW);

        // 1. Vibrant Colorful Distant Alpine Wildflower Carpet across the sweeping valley floor
        // AND right beyond the mountains (z = -375..-468) tapering smoothly into the desert!
        float meadowMask = 1.0 - smoothstep(-128.0, -168.0, vTerrainWorldPos.z);
        float beyondEdgeWave = sin(vTerrainWorldPos.x * 0.14) * 2.5;
        float beyondFlowerMask =
          smoothstep(-370.0, -402.0, vTerrainWorldPos.z) *
          (1.0 - smoothstep(-462.0 + beyondEdgeWave, -481.0 + beyondEdgeWave, vTerrainWorldPos.z)) *
          (1.0 - smoothstep(26.0, 52.0, abs(vTerrainWorldPos.x)));
        float lowAltMask = 1.0 - smoothstep(6.5, 19.0, vTerrainWorldPos.y);
        float farDistMask = smoothstep(14.0, 42.0, distCam);

        float speckA = tNoise(vTerrainWorldPos.xz * 1.55);
        float speckB = tNoise(vTerrainWorldPos.xz * 0.24 + vec2(4.2, 7.1));
        float speckC = tNoise(vTerrainWorldPos.xz * 0.62 - vec2(2.8, 5.4));
        // Multi-hue wildflower tapestry: rose-pink cosmos, golden daisies, scarlet poppies, lavender
        vec3 pinkGold = mix(vec3(0.92, 0.34, 0.64), vec3(0.96, 0.72, 0.14), smoothstep(0.45, 0.78, speckB));
        vec3 redWhite = mix(vec3(0.86, 0.16, 0.22), vec3(0.96, 0.94, 0.92), smoothstep(0.48, 0.80, speckC));
        vec3 valleyFlowers = mix(pinkGold, redWhite, smoothstep(0.54, 0.82, speckC) * 0.45);
        float carpetMix = (meadowMask * farDistMask + beyondFlowerMask * 0.85) * lowAltMask * smoothstep(0.28, 0.74, speckA) * 0.82;
        diffuseColor.rgb = mix(diffuseColor.rgb, valleyFlowers, clamp(carpetMix, 0.0, 0.88));

        // 2. Photorealistic Geological Mountain Rock Strata & Glacial Snow Couloirs
        float mtnMask = smoothstep(-115.0, -175.0, vTerrainWorldPos.z) * (1.0 - smoothstep(-338.0, -396.0, vTerrainWorldPos.z));
        float rockAlt = smoothstep(18.0, 40.0, vTerrainWorldPos.y);
        float strata = tNoise(vec2(vTerrainWorldPos.x * 0.08 + vTerrainWorldPos.y * 0.22, vTerrainWorldPos.z * 0.08 - vTerrainWorldPos.y * 0.18));
        float gullyRidge = tRidge(vTerrainWorldPos.xz * 0.055 + vec2(1.4, 2.7));
        // Chiseled dark granite fractures & rocky striations on mountain faces
        float rockCrevice = mix(0.68, 1.18, strata * 0.6 + gullyRidge * 0.4);
        diffuseColor.rgb *= mix(1.0, rockCrevice, mtnMask * rockAlt * 0.72);

        // Realistic snow streaks & snow-filled chutes clinging to ridges and couloirs above 36m
        float snowLine = smoothstep(34.0, 62.0, vTerrainWorldPos.y + (gullyRidge - 0.5) * 24.0 + (strata - 0.5) * 12.0);
        float slopeHold = smoothstep(0.52, 0.80, wn.y + gullyRidge * 0.18);
        float snowOverlay = mtnMask * snowLine * slopeHold;
        vec3 snowTint = mix(vec3(0.76, 0.86, 0.97), vec3(1.0, 0.99, 0.98), clamp(dot(wn, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, snowTint, snowOverlay * 0.88);

        // 3. Sky-Harmonized Atmospheric Aerial Perspective on Distant Mountain Peaks
        float ridgeMist = clamp((distCam - 82.0) / 245.0, 0.0, 1.0);
        vec3 aerialTint = mix(uMidSkyColor * 0.68, uHorizonColor * 0.86, 0.45 + 0.35 * ridgeMist);
        vec3 viewDir = normalize(vTerrainWorldPos - cameraPosition);
        float sunScatter = pow(max(dot(viewDir, normalize(uSunDir)), 0.0), 4.0);
        aerialTint += uHorizonColor * sunScatter * 0.32;
        float mtnHeightMask = smoothstep(6.0, 48.0, vTerrainWorldPos.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, aerialTint, mtnMask * (0.14 + 0.46 * ridgeMist) * (0.4 + 0.6 * mtnHeightMask));

        // 4. Desert wind-sculpted sand ripples (strongest beyond the flower edge)
        float desertMask = smoothstep(-462.0, -485.0, vTerrainWorldPos.z);
        float ripple = sin(vTerrainWorldPos.x * 1.6 + vTerrainWorldPos.z * 2.1 + tNoise(vTerrainWorldPos.xz * 0.25) * 4.0) * 0.5 + 0.5;
        diffuseColor.rgb *= mix(1.0, 0.91 + ripple * 0.16, desertMask * 0.75);
        `
      );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.position.z = terrainCenterZ;
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  group.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat);

  // =========================================================================
  // 2. REALISTIC MULTI-TIERED ALPINE SPRUCE / PINE EVERGREEN FOREST BELTS
  // Sculpted 4-tier conifer geometry framing the rolling foothills & flanks
  // (like Image 2) while leaving the central valley & mountain pass open!
  // =========================================================================
  const createConiferGeometry = (): THREE.BufferGeometry => {
    const positions: number[] = [];
    const normals: number[] = [];
    const colorsArr: number[] = [];
    const indices: number[] = [];

    // Helper for naturally curved multi-ring bough skirt (drooping concave conifer curve!)
    const appendCurvedTier = (
      baseY: number,
      height: number,
      radiusBottom: number,
      radiusTop: number,
      radialSegs: number,
      verticalRings: number,
      colBottom: THREE.Color,
      colTop: THREE.Color,
      jagged: number,
      curveBow: number,
      trunkSway: number
    ) => {
      const startIdx = positions.length / 3;
      const tmpC = new THREE.Color();

      for (let v = 0; v <= verticalRings; v++) {
        const vt = v / verticalRings;
        // Concave drooping alpine spruce branch curve: sweeps out gracefully at bottom skirt
        const curvedProfile = Math.pow(1.0 - vt, 1.45) + Math.sin(vt * Math.PI) * curveBow;
        const rBase = THREE.MathUtils.lerp(radiusTop, radiusBottom, curvedProfile);
        // Gentle upturned branch tips at the very bottom lip
        const tipLift = (1.0 - vt) * (1.0 - vt) * 0.18 * (jagged > 0 ? 1 : 0);
        const yRing = baseY + vt * height + tipLift;
        const swayX = Math.sin((baseY + vt * height) * 0.42) * trunkSway;

        tmpC.copy(colBottom).lerp(colTop, Math.pow(vt, 0.85));

        for (let i = 0; i <= radialSegs; i++) {
          const a = (i / radialSegs) * Math.PI * 2;
          const boughWave =
            1.0 +
            Math.sin(i * 3.0 + baseY * 2.5) * jagged * (1.0 - vt * 0.65) +
            Math.cos(i * 5.0 - baseY) * jagged * 0.45 * (1.0 - vt);
          const r = Math.max(0.015, rBase * boughWave);
          const px = swayX + Math.cos(a) * r;
          const pz = Math.sin(a) * r;
          const droopY =
            jagged > 0 ? -Math.sin(i * 3.0 + baseY * 2.5) * 0.14 * (1.0 - vt) : 0;

          const nx = Math.cos(a);
          const nz = Math.sin(a);
          const ny = 0.42 + vt * 0.45;
          const nLen = Math.hypot(nx, ny, nz);

          positions.push(px, yRing + droopY, pz);
          normals.push(nx / nLen, ny / nLen, nz / nLen);
          colorsArr.push(tmpC.r, tmpC.g, tmpC.b);
        }
      }

      const row = radialSegs + 1;
      for (let v = 0; v < verticalRings; v++) {
        for (let i = 0; i < radialSegs; i++) {
          const a = startIdx + v * row + i;
          const b = a + row;
          const c = a + 1;
          const d = b + 1;
          indices.push(a, b, c, b, d, c);
        }
      }
    };

    const trunkDark = new THREE.Color('#3b2c20');
    const trunkTop = new THREE.Color('#503b2b');
    const spruceDeep = new THREE.Color('#132d18');
    const spruceMid = new THREE.Color('#1f4725');
    const spruceSun = new THREE.Color('#346830');

    // Subtly curved organic woody trunk
    appendCurvedTier(0.0, 2.3, 0.25, 0.13, 6, 3, trunkDark, trunkTop, 0.0, 0.0, 0.09);
    // 5 lush curved drooping evergreen bough tiers sweeping softly upward at the tips
    appendCurvedTier(1.0, 2.7, 2.25, 0.42, 10, 4, spruceDeep, spruceMid, 0.18, -0.14, 0.09);
    appendCurvedTier(2.4, 2.5, 1.88, 0.34, 10, 4, spruceDeep, spruceMid, 0.18, -0.14, 0.09);
    appendCurvedTier(3.75, 2.3, 1.48, 0.25, 9, 4, spruceMid, spruceSun, 0.17, -0.13, 0.09);
    appendCurvedTier(5.05, 2.0, 1.05, 0.15, 8, 3, spruceMid, spruceSun, 0.15, -0.11, 0.09);
    appendCurvedTier(6.15, 1.85, 0.62, 0.02, 7, 3, spruceMid, spruceSun, 0.12, -0.09, 0.09);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colorsArr, 3));
    geo.setIndex(indices);
    return geo;
  };

  const treeCount = 380;
  const treeGeo = createConiferGeometry();
  const treeMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });
  const treeMesh = new THREE.InstancedMesh(treeGeo, treeMat, treeCount);
  treeMesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const treeColorTmp = new THREE.Color();
  let placedTrees = 0;

  for (let attempt = 0; attempt < 900 && placedTrees < treeCount; attempt++) {
    // Deterministic pseudo-random scatter across flanking foothills & forest groves
    const h1 = Math.sin(attempt * 127.1 + 311.7) * 43758.5453;
    const r1 = h1 - Math.floor(h1);
    const h2 = Math.sin(attempt * 269.5 + 183.3) * 43758.5453;
    const r2 = h2 - Math.floor(h2);
    const h3 = Math.sin(attempt * 419.2 + 57.1) * 43758.5453;
    const r3 = h3 - Math.floor(h3);

    const isLeft = attempt % 2 === 0;
    // Left flank (-270..-24) and Right flank (+24..+270), denser along rolling foothills
    const sideDist = 24 + Math.pow(r1, 0.85) * 246;
    const tx = isLeft ? -sideDist : sideDist;
    // Step trees organically from side valley skirts (-65) up onto lower foothills (-168)
    const tz = -74 - r2 * 96 + Math.sin(tx * 0.04) * 10;
    const ty = getTerrainHeight(tx, tz);

    // Stay strictly below realistic alpine treeline (~34m)
    if (ty > 34.0) continue;

    const hScale = 0.72 + r3 * 1.15;
    const wScale = (0.78 + r1 * 0.45) * hScale;
    dummy.position.set(tx, ty - 0.35, tz);
    dummy.rotation.set(
      (r1 - 0.5) * 0.05,
      r2 * Math.PI * 2,
      (r3 - 0.5) * 0.05
    );
    dummy.scale.set(wScale, hScale, wScale);
    dummy.updateMatrix();
    treeMesh.setMatrixAt(placedTrees, dummy.matrix);

    treeColorTmp.set('#ffffff').offsetHSL((r1 - 0.5) * 0.04, (r2 - 0.5) * 0.08, (r3 - 0.5) * 0.14);
    treeMesh.setColorAt(placedTrees, treeColorTmp);
    placedTrees++;
  }
  treeMesh.count = placedTrees;
  treeMesh.instanceMatrix.needsUpdate = true;
  if (treeMesh.instanceColor) treeMesh.instanceColor.needsUpdate = true;
  group.add(treeMesh);
  disposables.push(treeGeo, treeMat);

  // =========================================================================
  // 3. PHOTOREALISTIC ALPINE SKY DOME WITH BILLOWING CUMULUS CLOUDS & SUN
  // =========================================================================

  const skyGeo = new THREE.SphereGeometry(1280, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uCloudLitColor;
      uniform vec3 uCloudShadowColor;
      uniform float uCloudCover;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbmClouds(vec2 p) {
        float val = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 5; i++) {
          val += amp * noise2D(p);
          p = rot * p * 2.06 + vec2(1.7, 9.2);
          amp *= 0.48;
        }
        return val;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 sunDir = normalize(uSunDir);
        float elev = clamp(dir.y, -0.15, 1.0);

        // Heavenly 3-stop photographic sky: Royal Violet Zenith -> Crimson-Rose Mid -> Blazing Gold Horizon
        float midFactor = smoothstep(0.0, 0.26, max(elev, 0.0));
        float zenFactor = smoothstep(0.15, 0.66, max(elev, 0.0));
        vec3 col = mix(uHorizonColor, uMidSkyColor, midFactor);
        col = mix(col, uZenithColor, zenFactor);

        // Warm golden horizon radiance
        float warmHorizonBand = exp(-abs(elev - 0.04) * 9.5);
        col = mix(col, uSunColor * 0.98, warmHorizonBand * 0.38);

        // Radiant Solar Corona + Subtle Heavenly Starburst Rays in the Sky
        float sunDot = max(dot(dir, sunDir), 0.0);
        float wideScatter = pow(sunDot, 3.8) * 0.55;
        float midCorona   = pow(sunDot, 22.0) * 0.85;
        float solarCore   = smoothstep(0.9982, 0.99945, sunDot) * 2.1;

        // Subtle radial crepuscular sky streaks emanating from the sun
        vec3 rightAxis = normalize(cross(vec3(0.0, 1.0, 0.0), sunDir));
        vec3 upAxis = normalize(cross(sunDir, rightAxis));
        float ang = atan(dot(dir, upAxis), dot(dir, rightAxis));
        float rayPattern = pow(sin(ang * 7.0 + 0.4) * 0.5 + 0.5, 2.5) * 0.6 +
                           pow(sin(ang * 13.0 - 1.1) * 0.5 + 0.5, 3.0) * 0.4;
        float skyStarburst = pow(sunDot, 7.5) * rayPattern * 0.42;

        col += uSunColor * (wideScatter + midCorona + skyStarburst);

        // Volumetric Billowing Alpine Cumulus Clouds + Horizon Cumulus Towers
        if (dir.y > 0.012 && uCloudCover > 0.01) {
          vec2 cloudUV = dir.xz / (dir.y + 0.185);
          vec2 drift = vec2(uTime * 0.0075, uTime * 0.0032);

          float baseN = fbmClouds(cloudUV * 0.56 + drift);
          float puffN = fbmClouds(cloudUV * 1.42 - drift * 0.6 + vec2(3.1, 2.4));
          float wispN = fbmClouds(cloudUV * 2.85 + drift * 0.4 + vec2(7.4, 1.8));
          float shape = baseN * 0.64 + puffN * 0.26 + wispN * 0.10;

          // Extra billowy cumulus towers gathering gracefully above the mountain skyline (0.04..0.28 elev)
          float skylineBand = exp(-pow((dir.y - 0.13) / 0.11, 2.0));
          float skylineBoost = skylineBand * (fbmClouds(vec2(atan(dir.x, -dir.z) * 3.8 + uTime * 0.005, dir.y * 5.2)) - 0.36) * 0.32;
          shape += skylineBoost;

          float threshold = mix(0.75, 0.44, uCloudCover);
          float density = smoothstep(threshold, threshold + 0.21, shape);

          vec2 toSunUV = normalize(sunDir.xz + vec2(0.0001)) * 0.11;
          float towardSun = fbmClouds((cloudUV + toSunUV) * 0.56 + drift);
          float topLit = clamp((shape - towardSun) * 2.8 + 0.44 + dir.y * 0.45, 0.0, 1.0);
          float sunForward = pow(sunDot, 3.0) * 0.45 + pow(sunDot, 14.0) * 0.65;

          float lightMix = clamp(topLit * 0.72 + sunForward * (1.12 - density * 0.48), 0.0, 1.0);
          vec3 cloudCol = mix(uCloudShadowColor, uCloudLitColor, lightMix);
          cloudCol += uSunColor * pow(sunDot, 7.0) * (1.0 - density * 0.5) * 0.55;

          float horizonFade = smoothstep(0.014, 0.11, dir.y);
          col = mix(col, cloudCol, density * horizonFade * 0.92);
        }

        // Blazing white-gold sun core
        col += vec3(1.0, 0.99, 0.94) * solarCore;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  group.add(skyDome);
  disposables.push(skyGeo, skyMat);

  // =========================================================================
  // 4. DIVINE STARBURST VOLUMETRIC GOD RAYS FANNING OVER THE MOUNTAIN PASS
  // Radiates both downward across the indigo valleys and upward into the heavens!
  // =========================================================================
  const godRayUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: initialAtmo.godRayOpacity },
    uColor: { value: new THREE.Color('#ffdf91') },
  };

  const rayGroup = new THREE.Group();
  const rayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: godRayUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        float across = sin(vUv.x * 3.14159265);
        across = pow(max(across, 0.0), 2.5);
        float along = smoothstep(0.0, 0.12, vUv.y) * pow(1.0 - vUv.y, 1.38);
        float shimmer = 0.86 + 0.14 * sin(vUv.x * 10.0 + uTime * 0.45 + vUv.y * 4.5);
        float alpha = across * along * shimmer * uOpacity * 0.25;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  // Sunburst origin hovers gracefully over the central-right mountain saddle (x=10, y=54, z=-225)
  const rayConfigs = [
    // Downward divine shafts streaming across the indigo valley ridges & Scene 1 lavender field
    { x: 6, y: 48, z: -215, rotX: -0.24, rotY: 0.05, rotZ: 2.55, w: 24, h: 240 },
    { x: 6, y: 48, z: -215, rotX: -0.24, rotY: 0.08, rotZ: 2.2, w: 28, h: 245 },
    { x: 6, y: 48, z: -215, rotX: -0.22, rotY: 0.02, rotZ: 2.95, w: 26, h: 240 },
    { x: 6, y: 48, z: -215, rotX: -0.22, rotY: -0.05, rotZ: 3.38, w: 24, h: 240 },
    { x: 6, y: 48, z: -215, rotX: -0.22, rotY: -0.1, rotZ: 3.82, w: 22, h: 235 },
    { x: 6, y: 48, z: -215, rotX: -0.2, rotY: 0.14, rotZ: 1.85, w: 22, h: 220 },
    { x: 6, y: 48, z: -215, rotX: -0.2, rotY: -0.14, rotZ: 4.18, w: 22, h: 220 },
    // Upward & sweeping heavenly rays piercing the crimson-violet sky
    { x: 10, y: 54, z: -224, rotX: -0.18, rotY: 0.04, rotZ: 0.15, w: 28, h: 175 },
    { x: 10, y: 54, z: -224, rotX: -0.18, rotY: 0.12, rotZ: 0.62, w: 26, h: 170 },
    { x: 10, y: 54, z: -224, rotX: -0.18, rotY: 0.18, rotZ: 1.12, w: 22, h: 165 },
    { x: 10, y: 54, z: -224, rotX: -0.18, rotY: -0.08, rotZ: -0.45, w: 26, h: 170 },
    { x: 10, y: 54, z: -224, rotX: -0.18, rotY: -0.15, rotZ: -0.95, w: 22, h: 160 },
  ];

  const rayGeo = new THREE.PlaneGeometry(1, 1);
  rayGeo.translate(0, 0.5, 0);
  disposables.push(rayGeo, rayMat);

  for (const cfg of rayConfigs) {
    const shaft = new THREE.Mesh(rayGeo, rayMat);
    shaft.position.set(cfg.x, cfg.y, cfg.z);
    shaft.scale.set(cfg.w, cfg.h, 1);
    shaft.rotation.set(cfg.rotX, cfg.rotY, cfg.rotZ);
    shaft.renderOrder = 2;
    rayGroup.add(shaft);
  }
  group.add(rayGroup);

  // =========================================================================
  // 5. DRIFTING MORNING MIST & SUNLIT MOUNTAIN PASS CLOUDS
  // =========================================================================
  const mistPlanes: {
    mesh: THREE.Mesh;
    baseX: number;
    speed: number;
    baseOpacity: number;
  }[] = [];

  const mistGeo = new THREE.PlaneGeometry(1, 1);
  disposables.push(mistGeo);

  const meadowMistLayout = [
    { x: -24, y: 6.0, z: -92, sx: 84, sy: 18, op: 0.3, speed: 0.55 },
    { x: 24, y: 8.5, z: -124, sx: 105, sy: 22, op: 0.32, speed: -0.42 },
    { x: -32, y: 15.0, z: -162, sx: 125, sy: 26, op: 0.36, speed: 0.36 },
    { x: 18, y: 18.0, z: -192, sx: 135, sy: 28, op: 0.34, speed: -0.32 },
  ];

  for (const m of meadowMistLayout) {
    const mat = new THREE.MeshBasicMaterial({
      map: textures.mistSprite,
      color: new THREE.Color('#d2c0ea'), // Dreamy lavender-gold valley mist
      transparent: true,
      opacity: m.op * initialAtmo.mistOpacity,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(mistGeo, mat);
    mesh.position.set(m.x, m.y, m.z);
    mesh.scale.set(m.sx, m.sy, 1);
    mesh.renderOrder = 3;
    group.add(mesh);
    mistPlanes.push({ mesh, baseX: m.x, speed: m.speed, baseOpacity: m.op });
    disposables.push(mat);
  }

  // Luminous golden-rose cloud wisps hovering over the central pass for Scene 3 -> 4 ascent
  const passClouds: { mesh: THREE.Mesh; baseX: number; speed: number }[] = [];
  const passCloudLayout = [
    { x: -24, y: 54, z: -215, sx: 95, sy: 34, op: 0.4, speed: 0.45 },
    { x: 22, y: 58, z: -234, sx: 105, sy: 38, op: 0.44, speed: -0.38 },
    { x: -6, y: 64, z: -252, sx: 115, sy: 40, op: 0.42, speed: 0.32 },
    { x: 18, y: 55, z: -282, sx: 100, sy: 36, op: 0.36, speed: -0.44 },
    { x: -28, y: 48, z: -308, sx: 92, sy: 32, op: 0.32, speed: 0.5 },
  ];

  for (const c of passCloudLayout) {
    const mat = new THREE.MeshBasicMaterial({
      map: textures.mistSprite,
      color: new THREE.Color('#ffe8d2'),
      transparent: true,
      opacity: c.op,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(mistGeo, mat);
    mesh.position.set(c.x, c.y, c.z);
    mesh.scale.set(c.sx, c.sy, 1);
    mesh.renderOrder = 4;
    group.add(mesh);
    passClouds.push({ mesh, baseX: c.x, speed: c.speed });
    disposables.push(mat);
  }

  // =========================================================================
  // 6. AMBIENT FLOATING GOLDEN POLLEN & DUST MOTES
  // =========================================================================
  const moteCount = 560;
  const motePositions = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);

  for (let i = 0; i < moteCount; i++) {
    const isDesert = i >= 380;
    let x: number;
    let z: number;
    if (!isDesert) {
      x = (Math.random() - 0.5) * 90;
      z = 38 - Math.random() * 175;
    } else {
      x = (Math.random() - 0.5) * 84;
      z = -460 - Math.random() * 85;
    }
    const ground = getTerrainHeight(x, z);
    motePositions[i * 3] = x;
    motePositions[i * 3 + 1] = ground + 0.4 + Math.random() * 5.8;
    motePositions[i * 3 + 2] = z;
    moteSeeds[i] = Math.random() * 6.2831;
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 1));

  const moteUniforms = {
    uTime: { value: 0 },
  };

  const moteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: moteUniforms,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.35 + aSeed) * 1.15;
        p.y += sin(uTime * 0.55 + aSeed * 1.7) * 0.42;
        p.z += cos(uTime * 0.28 + aSeed * 1.3) * 0.85;

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        float dist = max(1.0, -mvPosition.z);
        gl_PointSize = clamp(24.0 / dist, 1.5, 5.5);
        vAlpha = smoothstep(130.0, 20.0, dist) * (0.34 + 0.34 * sin(uTime * 1.2 + aSeed * 3.0));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = pow(1.0 - d * 2.0, 2.0);
        gl_FragColor = vec4(1.0, 0.91, 0.76, glow * vAlpha);
      }
    `,
  });

  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  group.add(motePoints);
  disposables.push(moteGeo, moteMat);

  function applyAtmosphere(atmo: AtmospherePreset) {
    skyUniforms.uZenithColor.value.set(atmo.zenithColor);
    skyUniforms.uMidSkyColor.value.set(atmo.midSkyColor);
    skyUniforms.uHorizonColor.value.set(atmo.horizonColor);
    skyUniforms.uSunColor.value.set(atmo.sunColor);
    skyUniforms.uCloudLitColor.value.set(atmo.cloudLitColor);
    skyUniforms.uCloudShadowColor.value.set(atmo.cloudShadowColor);
    skyUniforms.uCloudCover.value = atmo.cloudCover;
    skyUniforms.uSunDir.value.set(...atmo.sunDirection).normalize();
    godRayUniforms.uOpacity.value = atmo.godRayOpacity;
  }

  function update(elapsed: number, cameraPos: THREE.Vector3, mistScale: number) {
    skyDome.position.copy(cameraPos);
    skyUniforms.uTime.value = elapsed;
    godRayUniforms.uTime.value = elapsed;
    moteUniforms.uTime.value = elapsed;

    for (const m of mistPlanes) {
      m.mesh.position.x = m.baseX + Math.sin(elapsed * 0.08 * m.speed) * 9.5;
      (m.mesh.material as THREE.MeshBasicMaterial).opacity =
        m.baseOpacity * mistScale;
    }

    for (const c of passClouds) {
      c.mesh.position.x = c.baseX + Math.sin(elapsed * 0.06 * c.speed) * 11.0;
    }
  }

  function dispose() {
    for (const item of disposables) {
      item.dispose();
    }
  }

  return {
    group,
    terrainMesh,
    skyUniforms,
    godRayUniforms,
    mistPlanes,
    passClouds,
    update,
    applyAtmosphere,
    dispose,
  };
}
