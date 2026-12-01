import * as THREE from 'three';
import { getTerrainHeight, fbm2D } from './terrainMath';
import { EXPERIENCE_CONFIG } from '../config/experienceConfig';
import { ProceduralTexturePack } from './proceduralTextures';

export interface FloraSystem {
  group: THREE.Group;
  setFlowerGrowth: (progress: number) => void;
  setDesertGrowth: (progress: number) => void;
  setSunDirection: (dir: THREE.Vector3) => void;
  update: (elapsed: number) => void;
  dispose: () => void;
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
 * Multi-segment curved tapered grass blade geometry (3 vertical segments)
 * pivoted at bottom-center (y = 0).
 */
function createGrassBladeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array([
    -0.025, 0.0, 0.0,
     0.025, 0.0, 0.0,
    -0.019, 0.2, 0.012,
     0.019, 0.2, 0.012,
    -0.011, 0.4, 0.04,
     0.011, 0.4, 0.04,
     0.0,   0.62, 0.09,
  ]);
  const indices = [
    0, 1, 2,
    1, 3, 2,
    2, 3, 4,
    3, 5, 4,
    4, 5, 6,
  ];
  const uvs = new Float32Array([
    0, 0,
    1, 0,
    0, 0.35,
    1, 0.35,
    0, 0.72,
    1, 0.72,
    0.5, 1.0,
  ]);

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Crossed two-plane broadleaf emerald foliage rosette (pivoted at ground y = 0)
 * creating the rich, shaded deep-green leaf canopy beneath the blossoms.
 */
function createFoliageTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const planes = [
    { yaw: 0, tilt: 0.16, w: 0.46, h: 0.44 },
    { yaw: Math.PI * 0.5, tilt: -0.14, w: 0.46, h: 0.42 },
  ];

  for (const pl of planes) {
    const base = positions.length / 3;
    const c = Math.cos(pl.yaw);
    const s = Math.sin(pl.yaw);
    const hw = pl.w * 0.5;
    const topZ = Math.sin(pl.tilt) * pl.h;
    const pts: [number, number, number, number, number][] = [
      [-hw, 0, 0, 0, 0],
      [hw, 0, 0, 1, 0],
      [-hw, pl.h, topZ, 0, 1],
      [hw, pl.h, topZ, 1, 1],
    ];
    for (const [lx, ly, lz, u, v] of pts) {
      positions.push(lx * c - lz * s, ly, lx * s + lz * c);
      uvs.push(u, v);
    }
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Billowing 3-plane star cluster for sunlit lavender spike mounds.
 * Wide 3D crossing ensures rich volumetric silhouette even when panning sideways ±46°.
 */
function createLavenderTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const planes = [
    { yaw: 0.0, tilt: 0.14, w: 0.78, h: 0.78 },
    { yaw: Math.PI / 3, tilt: -0.12, w: 0.76, h: 0.82 },
    { yaw: (Math.PI * 2) / 3, tilt: 0.1, w: 0.76, h: 0.76 },
  ];

  for (const pl of planes) {
    const base = positions.length / 3;
    const c = Math.cos(pl.yaw);
    const s = Math.sin(pl.yaw);
    const hw = pl.w * 0.5;
    const topZ = Math.sin(pl.tilt) * pl.h;
    const pts: [number, number, number, number, number][] = [
      [-hw * 0.84, 0, 0, 0, 0],
      [hw * 0.84, 0, 0, 1, 0],
      [-hw, pl.h, topZ, 0, 1],
      [hw, pl.h, topZ, 1, 1],
    ];
    for (const [lx, ly, lz, u, v] of pts) {
      positions.push(lx * c - lz * s, ly, lx * s + lz * c);
      uvs.push(u, v);
    }
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Slender dark-green flower stem for the photorealistic 5-petal meadow blossoms.
 * Pivoted at ground y = 0, rising smoothly to y = 0.74.
 */
function createSlenderStemGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const h = 0.74;
  const positions = new Float32Array([
    -0.011, 0.0, 0.0,
     0.011, 0.0, 0.0,
    -0.008, h * 0.55, 0.014,
     0.008, h * 0.55, 0.014,
    -0.006, h, 0.032,
     0.006, h, 0.032,
  ]);
  const uvs = new Float32Array([
    0, 0,
    1, 0,
    0, 0.55,
    1, 0.55,
    0, 1,
    1, 1,
  ]);
  const indices = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4];
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Gently cupped 3D blossom dish (4x4 subdivided quad curved organically like real cosmos/daisy petals)
 * mapped with our 512x512 photorealistic 8-petal alpine wildflower texture.
 * Tilted naturally ~47° upward & toward viewer so flowers open richly beneath the raised camera!
 */
function createCuppedBlossomHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.35, 0.35, 4, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r = Math.hypot(x, y) / 0.175;
    const cupZ = r * r * 0.045 + Math.sin(Math.atan2(y, x) * 8.0) * 0.007 * r;
    pos.setZ(i, cupZ);
  }
  geo.rotateX(-0.82);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted rose stem + three curved leaves + green calyx sepals at tip (y = 0.84).
 */
function createRoseStemGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const rings = 4;
  const sides = 4;
  const stemHeight = 0.84;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const y = t * stemHeight;
    const rad = THREE.MathUtils.lerp(0.015, 0.0085, t);
    const leanX = Math.sin(t * Math.PI * 0.65) * 0.02;
    for (let s = 0; s < sides; s++) {
      const ang = (s / sides) * Math.PI * 2;
      positions.push(leanX + Math.cos(ang) * rad, y, Math.sin(ang) * rad);
      uvs.push(s / sides, t);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const next = (s + 1) % sides;
      const a = r * sides + s;
      const b = r * sides + next;
      const c = (r + 1) * sides + s;
      const d = (r + 1) * sides + next;
      indices.push(a, b, c, b, d, c);
    }
  }

  const addLeaf = (yBase: number, yaw: number, size: number) => {
    const baseIdx = positions.length / 3;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const localPts = [
      [0.0, 0.0, 0.0],
      [-0.056 * size, 0.056 * size, 0.08 * size],
      [0.056 * size, 0.056 * size, 0.08 * size],
      [0.0, 0.072 * size, 0.195 * size],
    ];
    for (let i = 0; i < localPts.length; i++) {
      const [lx, ly, lz] = localPts[i];
      positions.push(lx * cosY - lz * sinY, yBase + ly, lx * sinY + lz * cosY);
      uvs.push(i % 2, yBase / stemHeight);
    }
    indices.push(baseIdx, baseIdx + 1, baseIdx + 3);
    indices.push(baseIdx, baseIdx + 3, baseIdx + 2);
  };

  addLeaf(0.28, 0.4, 1.05);
  addLeaf(0.45, 2.55, 0.95);
  addLeaf(0.58, 4.7, 0.82);

  for (let s = 0; s < 5; s++) {
    const yaw = (s / 5) * Math.PI * 2;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const baseIdx = positions.length / 3;
    const pts = [
      [0.0, 0.0, 0.0],
      [-0.022, 0.028, 0.044],
      [0.022, 0.028, 0.044],
      [0.0, 0.05, 0.078],
    ];
    for (let i = 0; i < pts.length; i++) {
      const [lx, ly, lz] = pts[i];
      positions.push(lx * cosY - lz * sinY, stemHeight - 0.015 + ly, lx * sinY + lz * cosY);
      uvs.push(0.5, 0.98);
    }
    indices.push(baseIdx, baseIdx + 1, baseIdx + 3);
    indices.push(baseIdx, baseIdx + 3, baseIdx + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted layered 3D Rose Blossom geometry (outer + inner velvety cupped petals).
 */
function createRoseCorollaGeometry(isInnerLayer: boolean): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const petalCount = isInnerLayer ? 6 : 7;
  const radius = isInnerLayer ? 0.11 : 0.19;
  const height = isInnerLayer ? 0.155 : 0.165;
  const tilt = isInnerLayer ? 0.44 : 0.88;
  const angleOffset = isInnerLayer ? Math.PI / 6 : 0;

  for (let p = 0; p < petalCount; p++) {
    const yaw = (p / petalCount) * Math.PI * 2 + angleOffset;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const baseIdx = positions.length / 3;

    const wMid = radius * 0.78;
    const wTop = radius * 0.64;
    const outMid = radius * tilt * 0.68;
    const outTop = radius * tilt * 1.12;
    const curlBack = isInnerLayer ? 0.008 : -0.022;

    const pts: [number, number, number, number, number][] = [
      [0.0, 0.0, 0.01, 0.5, 0.0],
      [-wMid, height * 0.46, outMid, 0.0, 0.5],
      [0.0, height * 0.52, outMid * 1.18, 0.5, 0.5],
      [wMid, height * 0.46, outMid, 1.0, 0.5],
      [-wTop, height * 0.94, outTop + curlBack, 0.14, 1.0],
      [0.0, height * 1.06, outTop * 1.14 + curlBack, 0.5, 1.0],
      [wTop, height * 0.94, outTop + curlBack, 0.86, 1.0],
    ];

    for (const [lx, ly, lz, u, v] of pts) {
      positions.push(lx * cosY - lz * sinY, ly, lx * sinY + lz * cosY);
      uvs.push(u, v);
    }

    indices.push(
      baseIdx + 0, baseIdx + 1, baseIdx + 2,
      baseIdx + 0, baseIdx + 2, baseIdx + 3,
      baseIdx + 1, baseIdx + 4, baseIdx + 5,
      baseIdx + 1, baseIdx + 5, baseIdx + 2,
      baseIdx + 2, baseIdx + 5, baseIdx + 6,
      baseIdx + 2, baseIdx + 6, baseIdx + 3
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createFloraSystem(textures: ProceduralTexturePack): FloraSystem {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const rand = seededRand(90125);

  const sharedUniforms = {
    uTime: { value: 0 },
    uGrowth: { value: 0 },
    uDesertGrowth: { value: 0.72 },
    uSunDir: {
      value: new THREE.Vector3(...EXPERIENCE_CONFIG.atmospheres.scene1.sunDirection).normalize(),
    },
  };

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  const innerColorTmp = new THREE.Color();

  // =========================================================================
  // 1. LUSH DEEP-EMERALD BROADLEAF FOLIAGE BED (5,400 Crossed Leaf Tufts)
  // Creates the dense, shaded natural greenery beneath the flowers so bare soil disappears.
  // =========================================================================
  const foliageCount = 5400;
  const foliageGeo = createFoliageTuftGeometry();
  const foliagePhases = new Float32Array(foliageCount);

  const foliageMat = new THREE.MeshStandardMaterial({
    map: textures.foliageMap,
    alphaTest: 0.36,
    roughness: 0.84,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  foliageMat.customProgramCacheKey = () => 'meadow-broadleaf-foliage-v3';

  foliageMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        attribute float aPhase;
        uniform float uTime;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float h = clamp(position.y / 0.44, 0.0, 1.0);
        vec3 orig = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float sway = sin(uTime * 1.25 + orig.x * 0.14 + orig.z * 0.12 + aPhase);
        transformed.x += sway * 0.055 * h * h;
        `
      );
  };

  const foliageMesh = new THREE.InstancedMesh(foliageGeo, foliageMat, foliageCount);
  foliageMesh.frustumCulled = false;
  foliageMesh.receiveShadow = true;

  for (let i = 0; i < foliageCount; i++) {
    let x: number;
    let z: number;
    const roll = rand();
    if (roll < 0.38) {
      // Wide foreground span so sideways looking sees unbroken lush emerald foliage
      x = (rand() - 0.5) * 90;
      z = 35.6 - rand() * 32;
    } else if (roll < 0.68) {
      const dt = rand();
      x = (rand() - 0.5) * (96 + dt * 130);
      z = 10 - dt * 52;
    } else if (roll < 0.86) {
      x = (rand() - 0.5) * 140;
      z = -34 - rand() * 58;
    } else {
      x = (rand() - 0.5) * 150;
      z = -90 - rand() * 52;
    }
    const y = getTerrainHeight(x, z) - 0.04;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = 0.85 + rand() * 0.95;
    dummy.scale.set(sc, sc * (0.78 + rand() * 0.42), sc);
    dummy.updateMatrix();
    foliageMesh.setMatrixAt(i, dummy.matrix);
    colorTmp.set('#ffffff').offsetHSL(0, 0, (rand() - 0.5) * 0.16);
    foliageMesh.setColorAt(i, colorTmp);
    foliagePhases[i] = rand() * Math.PI * 2;
  }
  foliageGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(foliagePhases, 1));
  foliageMesh.instanceMatrix.needsUpdate = true;
  if (foliageMesh.instanceColor) foliageMesh.instanceColor.needsUpdate = true;
  group.add(foliageMesh);
  disposables.push(foliageGeo, foliageMat);

  // =========================================================================
  // 1B. BILLOWING BACKLIT LAVENDER MOUNDS (9,500 Lavender Spike Clusters)
  // Creates the lush undulating waves of sunlit lavender-purple spikes sweeping
  // far sideways to both edges and out to the distant tree-line!
  // =========================================================================
  const lavenderCount = 13500;
  const lavGeo = createLavenderTuftGeometry();
  const lavDelays = new Float32Array(lavenderCount);
  const lavPhases = new Float32Array(lavenderCount);

  const lavMat = new THREE.MeshStandardMaterial({
    map: textures.lavenderMap,
    alphaTest: 0.28,
    roughness: 0.62,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  lavMat.customProgramCacheKey = () => 'meadow-lavender-mounds-v1';

  lavMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uGrowth = sharedUniforms.uGrowth;
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        attribute float aDelay;
        attribute float aPhase;
        uniform float uTime;
        uniform float uGrowth;
        varying float vLavHeight;
        varying vec3 vLavWorldPos;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vLavHeight = uv.y;
        float g = clamp((uGrowth - aDelay) / 0.58, 0.0, 1.0);
        float rise = 1.0 - pow(1.0 - g, 2.4);
        transformed.y *= max(0.002, rise);
        transformed.xz *= mix(0.32, 1.0, rise);

        vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float bend = uv.y * uv.y * rise;
        float sway = sin(uTime * 1.3 + instPos.x * 0.12 + instPos.z * 0.1 + aPhase);
        transformed.x += sway * 0.11 * bend;
        transformed.z += cos(uTime * 1.05 + aPhase * 1.2) * 0.065 * bend;
        vLavWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
        #include <common>
        uniform vec3 uSunDir;
        varying float vLavHeight;
        varying vec3 vLavWorldPos;
        `
      )
      .replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        // Rich shaded foliage base, crisp sunlit colorful wildflower spikes (lupines, paintbrush, fireweed)
        diffuseColor.rgb *= mix(0.76, 1.15, smoothstep(0.15, 0.92, vLavHeight));
        vec3 vDir = normalize(vLavWorldPos - cameraPosition);
        float backSun = pow(max(dot(vDir, normalize(uSunDir)), 0.0), 3.0);
        diffuseColor.rgb += vec3(0.36, 0.30, 0.22) * backSun * smoothstep(0.35, 1.0, vLavHeight) * 0.55;
        `
      );
  };

  const lavMesh = new THREE.InstancedMesh(lavGeo, lavMat, lavenderCount);
  lavMesh.frustumCulled = false;

  const lavPalette = EXPERIENCE_CONFIG.lavenderPalette.map((h) => new THREE.Color(h));

  for (let i = 0; i < lavenderCount; i++) {
    let x: number;
    let z: number;
    const roll = rand();

    if (roll < 0.38) {
      // Wide foreground alpine lupine & Indian paintbrush clusters framing the bottom sweep
      x = (rand() - 0.5) * 95;
      z = 34.1 - rand() * 32;
      if (Math.abs(x) < 1.5 && z > 33.4) {
        x += x >= 0 ? 1.65 : -1.65;
      }
    } else if (roll < 0.78) {
      // Sweeping mid-to-horizon undulating wildflower bands extending across the valley
      const dt = rand();
      x = (rand() - 0.5) * (95 + dt * 165);
      z = 8 - dt * 105;
    } else {
      // Blending organically into Scene 2 foothills
      const dt = rand();
      x = (rand() - 0.5) * 145;
      z = -38 - dt * 52;
      if (Math.hypot(x, z - EXPERIENCE_CONFIG.world.girlStartZ) < 1.35) {
        x += x >= 0 ? 1.5 : -1.5;
      }
    }

    const moundWave =
      Math.sin(x * 0.34 + z * 0.15) * 0.5 +
      Math.cos(x * 0.18 - z * 0.26) * 0.5;
    const y = getTerrainHeight(x, z) - 0.03;
    dummy.position.set(x, y, z);
    dummy.rotation.set(
      (rand() - 0.5) * 0.16,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.16
    );
    const moundScale = 0.8 + (moundWave * 0.5 + 0.5) * 0.55;
    const sc = (0.72 + rand() * 0.44) * moundScale * (z < 6 ? 1.2 : 1.0);
    dummy.scale.set(sc * 1.08, sc, sc * 1.08);
    dummy.updateMatrix();
    lavMesh.setMatrixAt(i, dummy.matrix);

    // Organic botanical species drifts (purple lupine clumps, orange paintbrush patches, pink fireweed)
    const patchN = fbm2D(x * 0.09 + 4.1, z * 0.09 - 2.3, 2) * 0.5 + 0.5;
    const palIdx =
      rand() < 0.65
        ? Math.floor(patchN * lavPalette.length) % lavPalette.length
        : Math.floor(rand() * lavPalette.length);
    const col = lavPalette[Math.max(0, palIdx)];
    colorTmp
      .copy(col)
      .offsetHSL((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.06);
    lavMesh.setColorAt(i, colorTmp);

    const normDist = THREE.MathUtils.clamp((35.5 - z) / 96, 0, 1);
    lavDelays[i] = normDist * 0.42 + rand() * 0.25;
    lavPhases[i] = rand() * Math.PI * 2;
  }

  lavGeo.setAttribute('aDelay', new THREE.InstancedBufferAttribute(lavDelays, 1));
  lavGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(lavPhases, 1));
  lavMesh.instanceMatrix.needsUpdate = true;
  if (lavMesh.instanceColor) lavMesh.instanceColor.needsUpdate = true;
  group.add(lavMesh);
  disposables.push(lavGeo, lavMat);

  // =========================================================================
  // 2. SWAYING BACKLIT MEADOW GRASS (28,000 Blades with Sun Translucency)
  // =========================================================================
  const grassCount = 34000;
  const grassGeo = createGrassBladeGeometry();
  const grassPhases = new Float32Array(grassCount);

  const grassMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    roughness: 0.74,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  grassMat.customProgramCacheKey = () => 'meadow-grass-backlit-v3';

  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        attribute float aPhase;
        uniform float uTime;
        varying float vBladeTip;
        varying vec3 vGrassWorldPos;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vBladeTip = uv.y;
        float bend = uv.y * uv.y;
        vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float windWave = sin(uTime * 1.45 + instOrigin.x * 0.14 + instOrigin.z * 0.11 + aPhase);
        float gust = sin(uTime * 0.62 + instOrigin.x * 0.05 - instOrigin.z * 0.07) * 0.55 + 0.45;
        transformed.x += (windWave * 0.11 + gust * 0.05) * bend;
        transformed.z += (cos(uTime * 1.15 + aPhase * 1.4) * 0.06) * bend;
        transformed.y -= abs(windWave) * 0.022 * bend;
        vGrassWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
        #include <common>
        uniform vec3 uSunDir;
        varying float vBladeTip;
        varying vec3 vGrassWorldPos;
        `
      )
      .replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec3 rootTint = vec3(0.32, 0.44, 0.28);
        vec3 tipTint  = vec3(1.06, 1.14, 0.84);
        diffuseColor.rgb *= mix(rootTint, tipTint, smoothstep(0.0, 0.95, vBladeTip));
        // Golden backlit grass tip translucency
        vec3 viewDir = normalize(vGrassWorldPos - cameraPosition);
        float sss = pow(max(dot(viewDir, normalize(uSunDir)), 0.0), 3.0);
        diffuseColor.rgb += vec3(0.45, 0.36, 0.14) * sss * vBladeTip * 0.55;
        `
      );
  };

  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassMesh.frustumCulled = false;
  grassMesh.receiveShadow = true;

  const gPalette = [
    new THREE.Color('#2f6a20'),
    new THREE.Color('#3f7f29'),
    new THREE.Color('#529431'),
    new THREE.Color('#25551a'),
    new THREE.Color('#64a33b'),
  ];

  // =========================================================================
  // 2B. PLACE 28,000 SUNLIT MEADOW GRASS BLADES
  // =========================================================================
  for (let i = 0; i < grassCount; i++) {
    let x: number;
    let z: number;
    const zoneRoll = rand();
    if (zoneRoll < 0.3) {
      x = (rand() - 0.5) * 92;
      z = 34.4 - rand() * 34;
    } else if (zoneRoll < 0.58) {
      x = (rand() - 0.5) * 180;
      z = 10 - rand() * 52;
    } else if (zoneRoll < 0.8) {
      x = (rand() - 0.5) * 165;
      z = -34 - rand() * 60;
    } else {
      x = (rand() - 0.5) * 155;
      z = -92 - rand() * 50;
    }
    const y = getTerrainHeight(x, z) - 0.03;
    dummy.position.set(x, y, z);
    dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
    const scaleH = 0.62 + rand() * 0.82;
    const scaleW = 0.82 + rand() * 0.72;
    dummy.scale.set(scaleW, scaleH, scaleW);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(i, dummy.matrix);
    const baseG = gPalette[Math.floor(rand() * gPalette.length)];
    colorTmp.copy(baseG).offsetHSL((rand() - 0.5) * 0.028, 0, (rand() - 0.5) * 0.06);
    grassMesh.setColorAt(i, colorTmp);
    grassPhases[i] = rand() * Math.PI * 2;
  }

  grassGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(grassPhases, 1));
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  group.add(grassMesh);
  disposables.push(grassGeo, grassMat);

  // =========================================================================
  // 3. VIBRANT COLORFUL ALPINE WILDFLOWER OCEAN (10,500 Cosmos, Daisies & Poppies)
  // Explodes in radiant pink, golden yellow, scarlet red, crisp white, orange & lilac
  // stretching all the way to the mountain foothills with organic bud-to-bloom growth!
  // =========================================================================
  const blossomCount = 15500;
  const bStemGeo = createSlenderStemGeometry();
  const bHeadGeo = createCuppedBlossomHeadGeometry();
  const bDelays = new Float32Array(blossomCount);
  const bPhases = new Float32Array(blossomCount);

  const bStemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#274d20'),
    roughness: 0.78,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  bStemMat.customProgramCacheKey = () => 'meadow-blossom-stem-v3';

  bStemMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uGrowth = sharedUniforms.uGrowth;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        attribute float aDelay;
        attribute float aPhase;
        uniform float uTime;
        uniform float uGrowth;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float localG = clamp((uGrowth - aDelay) / 0.54, 0.0, 1.0);
        float stemRise = 1.0 - pow(1.0 - localG, 2.7);
        transformed.y *= max(0.001, stemRise);
        vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float sway = sin(uTime * 1.4 + instPos.x * 0.14 + instPos.z * 0.11 + aPhase);
        float swayZ = cos(uTime * 1.1 + aPhase * 1.3);
        float hf = clamp(transformed.y / 0.74, 0.0, 1.0);
        transformed.x += sway * 0.095 * hf * hf;
        transformed.z += swayZ * 0.06 * hf * hf;
        `
      );
  };

  const bHeadMat = new THREE.MeshStandardMaterial({
    map: textures.blossomMap,
    alphaTest: 0.32,
    roughness: 0.52,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  bHeadMat.customProgramCacheKey = () => 'meadow-blossom-head-v3';

  bHeadMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uGrowth = sharedUniforms.uGrowth;
    shader.uniforms.uSunDir = sharedUniforms.uSunDir;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        attribute float aDelay;
        attribute float aPhase;
        uniform float uTime;
        uniform float uGrowth;
        varying vec3 vPetalWorldPos;
        varying float vRadialOut;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vRadialOut = clamp(length(uv - vec2(0.5)) * 2.0, 0.0, 1.0);
        float stemG = clamp((uGrowth - aDelay) / 0.54, 0.0, 1.0);
        float stemRise = 1.0 - pow(1.0 - stemG, 2.7);

        // Bud emerges on stem tip, then unfurls petal dish smoothly outward!
        float budAppear = smoothstep(0.10, 0.45, stemG);
        float bloomOpen = clamp((uGrowth - aDelay - 0.18) / 0.58, 0.0, 1.0);
        bloomOpen = bloomOpen * bloomOpen * (3.0 - 2.0 * bloomOpen);

        float spread = mix(0.22, 1.0, bloomOpen) * budAppear;
        transformed.xy *= spread;
        // Tight bud curls deeper inward before opening flat & velvety
        transformed.z = transformed.z * mix(2.2, 1.0, bloomOpen) * budAppear;

        // Attach to rising stem tip (y = 0.74 * stemRise, z = 0.032)
        transformed.y += 0.735 * stemRise;
        transformed.z += 0.032 * stemRise;

        vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float sway = sin(uTime * 1.4 + instPos.x * 0.14 + instPos.z * 0.11 + aPhase);
        float swayZ = cos(uTime * 1.1 + aPhase * 1.3);
        float ts = stemRise * stemRise;
        transformed.x += sway * 0.095 * ts;
        transformed.z += swayZ * 0.06 * ts;

        vPetalWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        `
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
        #include <common>
        uniform vec3 uSunDir;
        varying vec3 vPetalWorldPos;
        varying float vRadialOut;
        `
      )
      .replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        // Natural sunlit petal subsurface glow without muddying pure daylight hues
        vec3 viewDir = normalize(vPetalWorldPos - cameraPosition);
        float backLight = pow(max(dot(viewDir, normalize(uSunDir)), 0.0), 3.0);
        vec3 warmTransmission = vec3(0.32, 0.28, 0.22) * (0.4 + 0.6 * vRadialOut);
        diffuseColor.rgb += warmTransmission * backLight * 0.52;
        `
      );
  };

  const bStemMesh = new THREE.InstancedMesh(bStemGeo, bStemMat, blossomCount);
  const bHeadMesh = new THREE.InstancedMesh(bHeadGeo, bHeadMat, blossomCount);
  bStemMesh.frustumCulled = false;
  bHeadMesh.frustumCulled = false;

  const blossomPalette = EXPERIENCE_CONFIG.flowerPalette.map((h) => new THREE.Color(h));
  const alpinePalette = EXPERIENCE_CONFIG.alpineFlowerPalette.map((h) => new THREE.Color(h));

  for (let i = 0; i < blossomCount; i++) {
    let x: number;
    let z: number;
    const roll = rand();

    if (roll < 0.34) {
      // Lush colorful foreground wildflower sea right below the raised camera angle!
      x = (rand() - 0.5) * 86;
      z = 34.3 - rand() * 24;
      if (Math.abs(x) < 1.35 && z > 33.7) {
        x += x >= 0 ? 1.5 : -1.5;
      }
    } else if (roll < 0.62) {
      // Endless sweeping mid-to-horizon colorful valley sea
      const dt = rand();
      const spreadX = 92 + dt * 165;
      x = (rand() - 0.5) * spreadX;
      z = 16 - dt * 56;
    } else if (roll < 0.84) {
      // Scene 2 lush alpine meadow ocean surrounding The Girl
      const dt = rand();
      const spreadX = 90 + dt * 118;
      x = (rand() - 0.5) * spreadX;
      z = -34 - dt * 56;
      if (Math.hypot(x, z - EXPERIENCE_CONFIG.world.girlStartZ) < 1.15) {
        x += x >= 0 ? 1.3 : -1.3;
      }
    } else {
      // Scene 3 colorful rhododendron & wildflower foothills along the 30-second walk
      const dt = rand();
      const spreadX = 92 + dt * 105;
      x = (rand() - 0.5) * spreadX;
      z = -88 - dt * 54;
    }

    const y = getTerrainHeight(x, z) - 0.025;
    dummy.position.set(x, y, z);
    dummy.rotation.set(
      (rand() - 0.5) * 0.22,
      (rand() - 0.5) * 1.65,
      (rand() - 0.5) * 0.22
    );
    const distScale = z < 8 ? 1.3 : 1.04;
    const sc = (0.78 + rand() * 0.58) * distScale;
    dummy.scale.set(sc, sc * (0.8 + rand() * 0.38), sc);
    dummy.updateMatrix();

    bStemMesh.setMatrixAt(i, dummy.matrix);
    bHeadMesh.setMatrixAt(i, dummy.matrix);

    // Natural multi-species alpine wildflower color drifts (pink cosmos, golden yellow, scarlet poppy, white daisy!)
    const drift = fbm2D(x * 0.075, z * 0.075, 2) * 0.5 + 0.5;
    if (z < -36 && rand() < 0.72) {
      const aIdx = Math.floor(
        (rand() < 0.55 ? drift : rand()) * alpinePalette.length
      ) % alpinePalette.length;
      colorTmp
        .copy(alpinePalette[aIdx])
        .offsetHSL((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.05);
    } else {
      // Mix natural organic color clusters (55%) with lively wildflower diversity (45%)
      const idx =
        rand() < 0.55
          ? Math.floor(drift * blossomPalette.length) % blossomPalette.length
          : Math.floor(rand() * blossomPalette.length);
      colorTmp
        .copy(blossomPalette[Math.max(0, idx)])
        .offsetHSL((rand() - 0.5) * 0.022, (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.05);
    }
    bHeadMesh.setColorAt(i, colorTmp);

    const normDist = THREE.MathUtils.clamp((35.2 - z) / 88, 0, 1);
    bDelays[i] = normDist * 0.44 + rand() * 0.26;
    bPhases[i] = rand() * Math.PI * 2;
  }

  const bDelayAttr = new THREE.InstancedBufferAttribute(bDelays, 1);
  const bPhaseAttr = new THREE.InstancedBufferAttribute(bPhases, 1);
  bStemGeo.setAttribute('aDelay', bDelayAttr);
  bStemGeo.setAttribute('aPhase', bPhaseAttr);
  bHeadGeo.setAttribute('aDelay', bDelayAttr);
  bHeadGeo.setAttribute('aPhase', bPhaseAttr);

  bStemMesh.instanceMatrix.needsUpdate = true;
  bHeadMesh.instanceMatrix.needsUpdate = true;
  if (bHeadMesh.instanceColor) bHeadMesh.instanceColor.needsUpdate = true;

  group.add(bStemMesh, bHeadMesh);
  disposables.push(bStemGeo, bHeadGeo, bStemMat, bHeadMat);

  // =========================================================================
  // 4. SCULPTED 3D GARDEN ROSES (3,600 Multi-Layered Bud-to-Bloom Roses)
  // Woven naturally through the field for rich 3D volume, roses & color diversity!
  // =========================================================================
  const roseCount = 4800;
  const stemGeo = createRoseStemGeometry();
  const outerPetalGeo = createRoseCorollaGeometry(false);
  const innerPetalGeo = createRoseCorollaGeometry(true);

  const flowerDelays = new Float32Array(roseCount);
  const flowerPhases = new Float32Array(roseCount);

  const stemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#2f5d24'),
    roughness: 0.74,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  stemMat.customProgramCacheKey = () => 'meadow-rose-stem-v3';

  stemMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uGrowth = sharedUniforms.uGrowth;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        attribute float aDelay;
        attribute float aPhase;
        uniform float uTime;
        uniform float uGrowth;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float localG = clamp((uGrowth - aDelay) / 0.54, 0.0, 1.0);
        float stemRise = 1.0 - pow(1.0 - localG, 2.7);
        transformed.y *= max(0.001, stemRise);
        transformed.xz *= mix(0.22, 1.0, stemRise);

        vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float sway = sin(uTime * 1.35 + instPos.x * 0.14 + instPos.z * 0.11 + aPhase);
        float swayZ = cos(uTime * 1.05 + aPhase * 1.3);
        float heightFrac = clamp(transformed.y / 0.84, 0.0, 1.0);
        transformed.x += sway * 0.105 * heightFrac * heightFrac;
        transformed.z += swayZ * 0.062 * heightFrac * heightFrac;
        `
      );
  };

  const createRosePetalMaterial = (
    isInner: boolean,
    growthUniform: { value: number },
    cacheKey: string
  ) => {
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: textures.petalGrain,
      roughness: isInner ? 0.5 : 0.42,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    mat.customProgramCacheKey = () => cacheKey;

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = sharedUniforms.uTime;
      shader.uniforms.uGrowth = growthUniform;
      shader.uniforms.uSunDir = sharedUniforms.uSunDir;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `
          #include <common>
          attribute float aDelay;
          attribute float aPhase;
          uniform float uTime;
          uniform float uGrowth;
          varying float vPetalV;
          varying vec3 vRoseWorldPos;
          `
        )
        .replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vPetalV = uv.y;
          float stemG = clamp((uGrowth - aDelay) / 0.54, 0.0, 1.0);
          float stemRise = 1.0 - pow(1.0 - stemG, 2.7);

          float budAppear = smoothstep(0.12, 0.48, stemG);
          float bloomStart = ${isInner ? '0.30' : '0.20'};
          float bloomOpen = clamp((uGrowth - aDelay - bloomStart) / 0.58, 0.0, 1.0);
          bloomOpen = bloomOpen * bloomOpen * (3.0 - 2.0 * bloomOpen);

          float radialSpread = mix(${isInner ? '0.24' : '0.18'}, 1.0, bloomOpen);
          float verticalScale = mix(0.46, 1.0, bloomOpen) * budAppear;
          float tipUnfurl = uv.y * uv.y * bloomOpen * ${isInner ? '0.02' : '0.045'};

          transformed.xz *= radialSpread * budAppear;
          transformed.y = transformed.y * verticalScale - tipUnfurl;
          transformed.y += 0.825 * stemRise;

          vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float sway = sin(uTime * 1.35 + instPos.x * 0.14 + instPos.z * 0.11 + aPhase);
          float swayZ = cos(uTime * 1.05 + aPhase * 1.3);
          float tipSway = stemRise * stemRise;
          transformed.x += sway * 0.105 * tipSway;
          transformed.z += swayZ * 0.062 * tipSway;

          vRoseWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          `
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `
          #include <common>
          uniform vec3 uSunDir;
          varying float vPetalV;
          varying vec3 vRoseWorldPos;
          `
        )
        .replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          diffuseColor.rgb *= mix(0.72, 1.18, vPetalV);
          // Warm backlit translucency on rose petal edges
          vec3 viewDir = normalize(vRoseWorldPos - cameraPosition);
          float backGlow = pow(max(dot(viewDir, normalize(uSunDir)), 0.0), 2.8);
          diffuseColor.rgb += vec3(0.42, 0.22, 0.24) * backGlow * vPetalV * 0.65;
          `
        );
    };
    return mat;
  };

  const outerPetalMat = createRosePetalMaterial(
    false,
    sharedUniforms.uGrowth,
    'meadow-outer-rose-v3'
  );
  const innerPetalMat = createRosePetalMaterial(
    true,
    sharedUniforms.uGrowth,
    'meadow-inner-rose-v3'
  );

  const stemMesh = new THREE.InstancedMesh(stemGeo, stemMat, roseCount);
  const outerMesh = new THREE.InstancedMesh(outerPetalGeo, outerPetalMat, roseCount);
  const innerMesh = new THREE.InstancedMesh(innerPetalGeo, innerPetalMat, roseCount);
  stemMesh.frustumCulled = false;
  outerMesh.frustumCulled = false;
  innerMesh.frustumCulled = false;

  const roseColors = EXPERIENCE_CONFIG.rosePalette.map((h) => new THREE.Color(h));

  for (let i = 0; i < roseCount; i++) {
    let x: number;
    let z: number;
    const roll = rand();
    if (roll < 0.26) {
      x = (rand() - 0.5) * 76;
      z = 34.4 - rand() * 26;
      if (Math.abs(x) < 1.15 && z > 33.6) {
        x += x >= 0 ? 1.35 : -1.35;
      }
    } else if (roll < 0.56) {
      const dt = rand();
      x = (rand() - 0.5) * (82 + dt * 135);
      z = 12 - dt * 52;
    } else if (roll < 0.82) {
      const dt = rand();
      x = (rand() - 0.5) * (84 + dt * 105);
      z = -34 - dt * 56;
      if (Math.hypot(x, z - EXPERIENCE_CONFIG.world.girlStartZ) < 1.15) {
        x += x >= 0 ? 1.35 : -1.35;
      }
    } else {
      const dt = rand();
      x = (rand() - 0.5) * (90 + dt * 100);
      z = -88 - dt * 54;
    }

    const y = getTerrainHeight(x, z) - 0.025;
    dummy.position.set(x, y, z);
    dummy.rotation.set(
      (rand() - 0.5) * 0.16,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.16
    );
    const sc = 0.82 + rand() * 0.58;
    dummy.scale.set(sc, sc * (0.85 + rand() * 0.35), sc);
    dummy.updateMatrix();

    stemMesh.setMatrixAt(i, dummy.matrix);
    outerMesh.setMatrixAt(i, dummy.matrix);
    innerMesh.setMatrixAt(i, dummy.matrix);

    const chosen = roseColors[Math.floor(rand() * roseColors.length)];
    colorTmp.copy(chosen).offsetHSL((rand() - 0.5) * 0.025, 0, (rand() - 0.5) * 0.06);
    outerMesh.setColorAt(i, colorTmp);
    innerColorTmp.copy(colorTmp).lerp(new THREE.Color('#ffe0a6'), 0.24);
    innerMesh.setColorAt(i, innerColorTmp);

    const normDist = THREE.MathUtils.clamp((35 - z) / 86, 0, 1);
    flowerDelays[i] = normDist * 0.44 + rand() * 0.26;
    flowerPhases[i] = rand() * Math.PI * 2;
  }

  const delayAttr = new THREE.InstancedBufferAttribute(flowerDelays, 1);
  const phaseAttr = new THREE.InstancedBufferAttribute(flowerPhases, 1);
  stemGeo.setAttribute('aDelay', delayAttr);
  stemGeo.setAttribute('aPhase', phaseAttr);
  outerPetalGeo.setAttribute('aDelay', delayAttr);
  outerPetalGeo.setAttribute('aPhase', phaseAttr);
  innerPetalGeo.setAttribute('aDelay', delayAttr);
  innerPetalGeo.setAttribute('aPhase', phaseAttr);

  stemMesh.instanceMatrix.needsUpdate = true;
  outerMesh.instanceMatrix.needsUpdate = true;
  innerMesh.instanceMatrix.needsUpdate = true;
  if (outerMesh.instanceColor) outerMesh.instanceColor.needsUpdate = true;
  if (innerMesh.instanceColor) innerMesh.instanceColor.needsUpdate = true;

  group.add(stemMesh, outerMesh, innerMesh);
  disposables.push(
    stemGeo,
    outerPetalGeo,
    innerPetalGeo,
    stemMat,
    outerPetalMat,
    innerPetalMat
  );

  // =========================================================================
  // 5. SCENE 4 BEYOND THE MOUNTAINS — LUSH POST-MOUNTAIN FLOWERS SLOWLY
  //    TAPERING OUT RIGHT TO WHERE THE 5 PEOPLE ARE PLANTING FLOWERS!
  //    • z = -384 .. -468 : Abundant, dense sea of colorful blooms right after the mountains
  //    • z = -468 .. -482.5 : Slowly, naturally decreasing flower density
  //    • z = -482.5 .. -487 : Freshly planted individual blooms right beside the 5 planters
  // =========================================================================
  const planterFrontierSpots: [number, number][] = [
    [-2.4, -483.2], // Beside kneeling indigo planter (front left-center)
    [2.3, -483.5],  // Being watered by ivory-tunic caretaker (front right-center)
    [0.2, -485.4],  // Being tended by burgundy planter (center)
    [5.1, -486.0],  // Near forest-emerald basket carrier (right)
    [-5.2, -485.9], // Beside slate-plum trowel planter (left)
  ];

  // Rejection-sampled organic distribution: dense near mountains -> gradually thinning to zero at frontier!
  const sampleBeyondTaperingPos = (
    maxDenseZ: number,
    endEdgeZ: number,
    allowNearPlanters: boolean
  ): { x: number; z: number; densityT: number } => {
    // 10% of frontier blooms placed neatly in small newly-planted clusters right beside the 5 planters
    if (allowNearPlanters && rand() < 0.085) {
      const spot = planterFrontierSpots[Math.floor(rand() * planterFrontierSpots.length)];
      const a = rand() * Math.PI * 2;
      const r = 0.25 + rand() * 0.95;
      return {
        x: spot[0] + Math.cos(a) * r,
        z: spot[1] + Math.sin(a) * r,
        densityT: 0.28,
      };
    }

    for (let tries = 0; tries < 24; tries++) {
      // Split samples between the sweeping post-mountain sea (-384..-466) and the visible tapering foreground (-466..-483)
      const inForegroundTaper = rand() < 0.56;
      const z = inForegroundTaper
        ? -464.5 - rand() * 19.0
        : -384.0 - rand() * 82.0;

      const xSpread = inForegroundTaper ? 23.0 : 44.0;
      const x = (rand() - 0.5) * 2.0 * xSpread;

      // Natural wavy frontier boundary right around z = -482.2
      const edgeWave =
        Math.sin(x * 0.16) * 1.55 +
        Math.cos(x * 0.34 + 1.1) * 0.75 +
        fbm2D(x * 0.08, z * 0.08, 2) * 1.8;
      const localEndZ = endEdgeZ + edgeWave;

      if (z < localEndZ) continue;

      // Smoothly decreasing probability from 1.0 (dense at z >= maxDenseZ) down to ~0.0 at localEndZ!
      const rawT = THREE.MathUtils.clamp((z - localEndZ) / (maxDenseZ - localEndZ), 0, 1);
      // Curved falloff so the decrease feels slow, poetic, and unmistakable
      const keepProb = Math.pow(rawT, 1.55);
      // Slight radial taper on far left/right flanks
      const sideFade = 1.0 - THREE.MathUtils.smoothstep(Math.abs(x), xSpread * 0.68, xSpread);

      if (rand() < keepProb * (0.35 + 0.65 * sideFade)) {
        return { x, z, densityT: rawT };
      }
    }
    return { x: (rand() - 0.5) * 28.0, z: -440.0 - rand() * 24.0, densityT: 0.9 };
  };

  // 5A. Vibrant colorful alpine cosmos, daisies, poppies & chamomile beyond the mountains
  const desertBlossomCount = 2400;
  const dBStemGeo = createSlenderStemGeometry();
  const dBHeadGeo = createCuppedBlossomHeadGeometry();
  const dBPhases = new Float32Array(desertBlossomCount);

  const dBStemMat = bStemMat.clone();
  dBStemMat.customProgramCacheKey = () => 'desert-blossom-stem-taper-v2';
  dBStemMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        attribute float aPhase;
        uniform float uTime;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float sway = sin(uTime * 1.35 + instPos.x * 0.16 + instPos.z * 0.14 + aPhase);
        float hf = clamp(transformed.y / 0.74, 0.0, 1.0);
        transformed.x += sway * 0.085 * hf * hf;
        transformed.z += cos(uTime * 1.05 + aPhase) * 0.05 * hf * hf;
        `
      );
  };

  const dBHeadMat = bHeadMat.clone();
  dBHeadMat.customProgramCacheKey = () => 'desert-blossom-head-taper-v2';
  dBHeadMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        attribute float aPhase;
        uniform float uTime;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        transformed.y += 0.735;
        transformed.z += 0.032;
        vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float sway = sin(uTime * 1.35 + instPos.x * 0.16 + instPos.z * 0.14 + aPhase);
        transformed.x += sway * 0.085;
        transformed.z += cos(uTime * 1.05 + aPhase) * 0.05;
        `
      );
  };

  const dBStemMesh = new THREE.InstancedMesh(dBStemGeo, dBStemMat, desertBlossomCount);
  const dBHeadMesh = new THREE.InstancedMesh(dBHeadGeo, dBHeadMat, desertBlossomCount);
  dBStemMesh.frustumCulled = false;
  dBHeadMesh.frustumCulled = false;

  for (let i = 0; i < desertBlossomCount; i++) {
    const { x, z, densityT } = sampleBeyondTaperingPos(-465.0, -482.2, true);
    const y = getTerrainHeight(x, z) - 0.02;
    dummy.position.set(x, y, z);
    dummy.rotation.set(
      (rand() - 0.5) * 0.2,
      (rand() - 0.5) * 1.6,
      (rand() - 0.5) * 0.2
    );
    // Slightly shorter delicate young blooms right near the thinning frontier so planters stay 100% clear!
    const heightEase = 0.56 + 0.44 * Math.sqrt(densityT);
    const sc = (0.72 + rand() * 0.52) * heightEase;
    dummy.scale.set(sc, sc * (0.82 + rand() * 0.28), sc);
    dummy.updateMatrix();
    dBStemMesh.setMatrixAt(i, dummy.matrix);
    dBHeadMesh.setMatrixAt(i, dummy.matrix);

    const drift = fbm2D(x * 0.1, z * 0.1, 2) * 0.5 + 0.5;
    const idx =
      rand() < 0.58
        ? Math.floor(drift * blossomPalette.length) % blossomPalette.length
        : Math.floor(rand() * blossomPalette.length);
    colorTmp
      .copy(blossomPalette[Math.max(0, idx)])
      .offsetHSL((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.05);
    dBHeadMesh.setColorAt(i, colorTmp);

    dBPhases[i] = rand() * Math.PI * 2;
  }

  const dBPhaseAttr = new THREE.InstancedBufferAttribute(dBPhases, 1);
  dBStemGeo.setAttribute('aPhase', dBPhaseAttr);
  dBHeadGeo.setAttribute('aPhase', dBPhaseAttr);
  dBStemMesh.instanceMatrix.needsUpdate = true;
  dBHeadMesh.instanceMatrix.needsUpdate = true;
  if (dBHeadMesh.instanceColor) dBHeadMesh.instanceColor.needsUpdate = true;
  group.add(dBStemMesh, dBHeadMesh);
  disposables.push(dBStemGeo, dBHeadGeo, dBStemMat, dBHeadMat);

  // 5B. Tall purple lupines, orange paintbrush & magenta spikes tapering from the mountains
  const desertLavCount = 1200;
  const dLavGeo = createLavenderTuftGeometry();
  const dLavPhases = new Float32Array(desertLavCount);
  const dLavMat = lavMat.clone();
  dLavMat.customProgramCacheKey = () => 'desert-lavender-taper-v2';
  dLavMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        attribute float aPhase;
        uniform float uTime;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float bend = uv.y * uv.y;
        float sway = sin(uTime * 1.25 + instPos.x * 0.14 + instPos.z * 0.14 + aPhase);
        transformed.x += sway * 0.095 * bend;
        transformed.z += cos(uTime * 1.0 + aPhase) * 0.055 * bend;
        `
      );
  };

  const dLavMesh = new THREE.InstancedMesh(dLavGeo, dLavMat, desertLavCount);
  dLavMesh.frustumCulled = false;

  for (let i = 0; i < desertLavCount; i++) {
    const { x, z, densityT } = sampleBeyondTaperingPos(-462.0, -481.2, false);
    const y = getTerrainHeight(x, z) - 0.03;
    dummy.position.set(x, y, z);
    dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
    const sc = (0.58 + rand() * 0.44) * (0.52 + 0.48 * Math.sqrt(densityT));
    dummy.scale.set(sc * 1.04, sc, sc * 1.04);
    dummy.updateMatrix();
    dLavMesh.setMatrixAt(i, dummy.matrix);

    const col = lavPalette[Math.floor(rand() * lavPalette.length)];
    colorTmp.copy(col).offsetHSL((rand() - 0.5) * 0.02, 0, (rand() - 0.5) * 0.06);
    dLavMesh.setColorAt(i, colorTmp);
    dLavPhases[i] = rand() * Math.PI * 2;
  }
  dLavGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(dLavPhases, 1));
  dLavMesh.instanceMatrix.needsUpdate = true;
  if (dLavMesh.instanceColor) dLavMesh.instanceColor.needsUpdate = true;
  group.add(dLavMesh);
  disposables.push(dLavGeo, dLavMat);

  // 5C. Sculpted 3D roses weaving through the tapering flower edge & newly planted right by the 5 people!
  const desertFlowerCount = 520;
  const dStemGeo = createRoseStemGeometry();
  const dOuterGeo = createRoseCorollaGeometry(false);
  const dInnerGeo = createRoseCorollaGeometry(true);
  const dDelays = new Float32Array(desertFlowerCount);
  const dPhases = new Float32Array(desertFlowerCount);

  const dStemMat = stemMat.clone();
  dStemMat.customProgramCacheKey = () => 'desert-rose-stem-v5';
  dStemMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uGrowth = sharedUniforms.uDesertGrowth;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
        #include <common>
        attribute float aDelay;
        attribute float aPhase;
        uniform float uTime;
        uniform float uGrowth;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float localG = clamp((uGrowth - aDelay) / 0.45, 0.35, 1.0);
        float stemRise = 1.0 - pow(1.0 - localG, 2.2);
        transformed.y *= max(0.25, stemRise);
        transformed.xz *= mix(0.65, 1.0, stemRise);
        float sway = sin(uTime * 1.2 + aPhase) * 0.055 * (transformed.y / 0.84);
        transformed.x += sway;
        `
      );
  };

  const dOuterMat = createRosePetalMaterial(
    false,
    sharedUniforms.uDesertGrowth,
    'desert-outer-rose-v5'
  );
  const dInnerMat = createRosePetalMaterial(
    true,
    sharedUniforms.uDesertGrowth,
    'desert-inner-rose-v5'
  );

  const dStemMesh = new THREE.InstancedMesh(dStemGeo, dStemMat, desertFlowerCount);
  const dOuterMesh = new THREE.InstancedMesh(dOuterGeo, dOuterMat, desertFlowerCount);
  const dInnerMesh = new THREE.InstancedMesh(dInnerGeo, dInnerMat, desertFlowerCount);
  dStemMesh.frustumCulled = false;
  dOuterMesh.frustumCulled = false;
  dInnerMesh.frustumCulled = false;

  for (let i = 0; i < desertFlowerCount; i++) {
    // 25% of roses placed right at the active planting spots beside the 5 people so you see fresh vibrant roses!
    let x: number;
    let z: number;
    let scaleMod = 1.0;
    if (i < 130) {
      const spot = planterFrontierSpots[i % planterFrontierSpots.length];
      const a = rand() * Math.PI * 2;
      const r = 0.18 + rand() * 1.15;
      x = spot[0] + Math.cos(a) * r;
      z = spot[1] + Math.sin(a) * r;
      scaleMod = 0.72 + rand() * 0.28;
    } else {
      const s = sampleBeyondTaperingPos(-464.0, -482.5, false);
      x = s.x;
      z = s.z;
      scaleMod = 0.68 + 0.34 * Math.sqrt(s.densityT);
    }
    const y = getTerrainHeight(x, z) - 0.015;

    dummy.position.set(x, y, z);
    dummy.rotation.set((rand() - 0.5) * 0.1, rand() * Math.PI * 2, (rand() - 0.5) * 0.1);
    const scale = (0.72 + rand() * 0.45) * scaleMod;
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();

    dStemMesh.setMatrixAt(i, dummy.matrix);
    dOuterMesh.setMatrixAt(i, dummy.matrix);
    dInnerMesh.setMatrixAt(i, dummy.matrix);

    const chosen = roseColors[Math.floor(rand() * roseColors.length)];
    colorTmp.copy(chosen);
    dOuterMesh.setColorAt(i, colorTmp);
    innerColorTmp.copy(chosen).lerp(new THREE.Color('#ffe1a8'), 0.25);
    dInnerMesh.setColorAt(i, innerColorTmp);

    dDelays[i] = i < 130 ? rand() * 0.28 : 0.0;
    dPhases[i] = rand() * Math.PI * 2;
  }

  const dDelayAttr = new THREE.InstancedBufferAttribute(dDelays, 1);
  const dPhaseAttr = new THREE.InstancedBufferAttribute(dPhases, 1);
  dStemGeo.setAttribute('aDelay', dDelayAttr);
  dStemGeo.setAttribute('aPhase', dPhaseAttr);
  dOuterGeo.setAttribute('aDelay', dDelayAttr);
  dOuterGeo.setAttribute('aPhase', dPhaseAttr);
  dInnerGeo.setAttribute('aDelay', dDelayAttr);
  dInnerGeo.setAttribute('aPhase', dPhaseAttr);

  dStemMesh.instanceMatrix.needsUpdate = true;
  dOuterMesh.instanceMatrix.needsUpdate = true;
  dInnerMesh.instanceMatrix.needsUpdate = true;
  if (dOuterMesh.instanceColor) dOuterMesh.instanceColor.needsUpdate = true;
  if (dInnerMesh.instanceColor) dInnerMesh.instanceColor.needsUpdate = true;

  group.add(dStemMesh, dOuterMesh, dInnerMesh);
  disposables.push(dStemGeo, dOuterGeo, dInnerGeo, dStemMat, dOuterMat, dInnerMat);

  // 5D. Lush emerald grass tapering naturally alongside the flowers into bare golden desert sand
  const desertGrassCount = 2600;
  const desertGrassGeo = createGrassBladeGeometry();
  const desertGrassPhases = new Float32Array(desertGrassCount);
  const desertGrassMesh = new THREE.InstancedMesh(
    desertGrassGeo,
    grassMat,
    desertGrassCount
  );
  desertGrassMesh.frustumCulled = false;

  for (let i = 0; i < desertGrassCount; i++) {
    const { x, z, densityT } = sampleBeyondTaperingPos(-464.0, -482.2, true);
    const y = getTerrainHeight(x, z) - 0.02;

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    const sc = (0.42 + rand() * 0.52) * (0.45 + 0.55 * Math.sqrt(densityT));
    dummy.scale.set(sc * 0.9, sc, sc * 0.9);
    dummy.updateMatrix();
    desertGrassMesh.setMatrixAt(i, dummy.matrix);
    desertGrassMesh.setColorAt(i, gPalette[Math.floor(rand() * gPalette.length)]);
    desertGrassPhases[i] = rand() * Math.PI * 2;
  }
  desertGrassGeo.setAttribute(
    'aPhase',
    new THREE.InstancedBufferAttribute(desertGrassPhases, 1)
  );
  desertGrassMesh.instanceMatrix.needsUpdate = true;
  if (desertGrassMesh.instanceColor) desertGrassMesh.instanceColor.needsUpdate = true;
  group.add(desertGrassMesh);
  disposables.push(desertGrassGeo);

  return {
    group,
    setFlowerGrowth: (progress: number) => {
      sharedUniforms.uGrowth.value = progress;
    },
    setDesertGrowth: (progress: number) => {
      sharedUniforms.uDesertGrowth.value = progress;
    },
    setSunDirection: (dir: THREE.Vector3) => {
      sharedUniforms.uSunDir.value.copy(dir).normalize();
    },
    update: (elapsed: number) => {
      sharedUniforms.uTime.value = elapsed;
    },
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
