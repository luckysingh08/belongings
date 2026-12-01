/**
 * Continuous World Terrain Mathematics
 * ------------------------------------
 * Single source of truth for elevation and biome blending across all 4 scenes:
 *   Meadow:    z from +70  to -125
 *   Mountains: z from -125 to -375 (cascading multi-ridge indigo alpine range
 *              with sharp central-left pyramid peak, sunlit right slope, and central pass)
 *   Desert:    z from -375 to -840 (planting oasis around x=0, z=-493)
 */

function fract(v: number): number {
  return v - Math.floor(v);
}

function hash2D(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return fract(n);
}

export function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    value += amp * (valueNoise2D(x * freq, z * freq) * 2 - 1);
    freq *= 2.04;
    amp *= 0.5;
  }
  return value;
}

export function ridgeNoise2D(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.55;
  let freq = 1.0;
  let weight = 1.0;
  for (let i = 0; i < octaves; i++) {
    let n = 1.0 - Math.abs(valueNoise2D(x * freq, z * freq) * 2 - 1);
    n = n * n * weight;
    weight = Math.min(1.0, Math.max(0.0, n * 1.6));
    value += n * amp;
    freq *= 2.12;
    amp *= 0.5;
  }
  return value;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Organically curved alpine peak helper with sweeping sinuous arête ridges
 * and smooth concave-convex glacial shoulders (avoids rigid geometric pyramids).
 */
function alpinePeak(
  x: number,
  z: number,
  cx: number,
  cz: number,
  radiusX: number,
  radiusZ: number,
  height: number,
  ribCount: number,
  ribPhase: number
): number {
  const dx = (x - cx) / radiusX;
  const dz = (z - cz) / radiusZ;
  const dist = Math.hypot(dx, dz);
  if (dist >= 1.24) return 0;

  // Gently curve the ridge spines as they sweep down the mountain flank
  const curvedAngle = Math.atan2(dz, dx) + dist * 0.65 * Math.sin(ribPhase + 0.7);
  const rib =
    0.9 +
    0.15 * Math.cos(curvedAngle * ribCount + ribPhase) +
    0.055 * Math.sin(curvedAngle * (ribCount + 2) - ribPhase * 1.3);
  const effDist = dist / rib;
  if (effDist >= 1.0) return 0;

  // Smooth natural S-curved alpine shoulder blending gently into curved summit crest
  const u = 1.0 - effDist;
  const curvedShoulder = u * u * (3.0 - 2.0 * u);
  const alpineCrest = Math.pow(u, 1.55);
  return (curvedShoulder * 0.52 + alpineCrest * 0.48) * height;
}

/**
 * Computes exact ground elevation (Y) at any world (x, z) coordinate.
 */
export function getTerrainHeight(x: number, z: number): number {
  // 1. Broad, gently curving emerald alpine valley floor (z > -145)
  const meadowMask = 1.0 - smoothstep(-126, -172, z);
  const centerPathCradle = smoothstep(7, 42, Math.abs(x));
  const meadowRoll =
    (Math.sin(x * 0.017 + Math.cos(z * 0.014) * 0.6) * Math.cos(z * 0.018) * 1.05 +
      fbm2D(x * 0.013, z * 0.013, 3) * 1.45) *
      (0.24 + 0.76 * centerPathCradle);

  // Gracefully curving lateral valley hills cradling the wildflower basin
  const valleyWallDist = Math.max(0, Math.abs(x) - 70);
  const valleyWallZ = smoothstep(55, -130, z);
  const lateralCurve = smoothstep(0, 175, valleyWallDist);
  const lateralValleyRise =
    lateralCurve * 34.0 * (0.35 + 0.65 * valleyWallZ) +
    smoothstep(85, 240, Math.abs(x)) *
      (12.0 + 16.0 * (fbm2D(x * 0.012 + 2.1, z * 0.012, 3) * 0.5 + 0.5)) *
      valleyWallZ;

  const meadowY = Math.max(0.2, meadowRoll + 0.95 + lateralValleyRise);

  // 2. Layered Green Forested Foothills (midground layer right before the snow-capped range)
  const foothillEnvZ =
    smoothstep(-96, -142, z) * (1.0 - smoothstep(-185, -240, z));
  let foothillY = 0;
  if (foothillEnvZ > 0.0001) {
    const centralValleyOpen = smoothstep(14, 62, Math.abs(x));
    const hillWave =
      (14.0 + 16.0 * (fbm2D(x * 0.015 + 3.4, z * 0.018 - 1.2, 3) * 0.5 + 0.5)) *
      (0.18 + 0.82 * centralValleyOpen);
    foothillY = hillWave * foothillEnvZ;
  }

  // 3. Grand Panoramic Snow-Capped Alpine Mountain Amphitheater (z between -115 and -400)
  const mountainEnvelopeZ =
    smoothstep(-114, -182, z) * (1.0 - smoothstep(-318, -402, z));

  let mountainY = 0;
  if (mountainEnvelopeZ > 0.0001) {
    // Domain-warped coordinates so geological ridges bend and fold naturally
    const warpX = x + fbm2D(x * 0.012, z * 0.012, 2) * 16.0;
    const warpZ = z + fbm2D(x * 0.012 + 7.1, z * 0.012 - 4.3, 2) * 16.0;

    // Sweeping horseshoe valley slopes descending on the far left & right flanks
    const rightFlankSlope =
      smoothstep(24, 155, x) *
      smoothstep(-105, -168, z) *
      (1.0 - smoothstep(-275, -345, z)) *
      78.0;
    const leftFlankSlope =
      smoothstep(26, 160, -x) *
      smoothstep(-105, -168, z) *
      (1.0 - smoothstep(-275, -345, z)) *
      76.0;

    // Iconic jagged snow-clad alpine peaks arrayed across the panoramic horizon:
    // Central-left towering Matterhorn/Hood hero peak
    const pHeroLeft = alpinePeak(warpX, warpZ, -28, -222, 62, 64, 108, 3, 0.4);
    // Central-right sunlit glacial massif framing the golden sunrise pass
    const pHeroRight = alpinePeak(warpX, warpZ, 56, -228, 76, 68, 114, 3, 1.7);
    // Mid-center distant spire peeking majestically behind the central valley saddle
    const pCenterFar = alpinePeak(warpX, warpZ, 8, -286, 64, 58, 94, 4, 2.2);
    // Sweeping left alpine peaks extending far sideways
    const pLeftMid = alpinePeak(warpX, warpZ, -92, -198, 70, 62, 96, 3, 2.6);
    const pLeftFar = alpinePeak(warpX, warpZ, -158, -228, 86, 76, 112, 4, 0.9);
    const pLeftOuter = alpinePeak(warpX, warpZ, -238, -202, 95, 82, 104, 3, 1.3);
    // Sweeping right alpine peaks extending far sideways
    const pRightMid = alpinePeak(warpX, warpZ, 128, -206, 76, 66, 102, 3, 0.8);
    const pRightFar = alpinePeak(warpX, warpZ, 198, -222, 92, 78, 116, 4, 2.4);
    const pRightOuter = alpinePeak(warpX, warpZ, 268, -194, 96, 82, 105, 3, 1.9);

    // Continuous jagged far alpine spine connecting all peaks seamlessly
    const farRangeSpine =
      smoothstep(-210, -278, z) *
      (1.0 - smoothstep(-322, -392, z)) *
      (42.0 + 52.0 * ridgeNoise2D(warpX * 0.009 + 1.8, warpZ * 0.011 - 2.1, 4));

    // Gentle sunlit central pass saddle around x = +4 (for Scene 3 -> 4 flight!)
    const passCarve = 1.0 - 0.56 * Math.exp(-((x - 4) * (x - 4)) / (2 * 24 * 24));

    // Multi-scale geological crags, sharp arêtes, and eroded cliff gullies
    const primaryCrags = ridgeNoise2D(warpX * 0.02 + 1.3, warpZ * 0.02 + 7.7, 5) * 26.0;
    const fineGullies = ridgeNoise2D(x * 0.052 - 3.2, z * 0.052 + 4.8, 3) * 6.5;
    const screeDetail = fbm2D(x * 0.085, z * 0.085, 2) * 2.2;

    const baseRidge = Math.max(
      rightFlankSlope,
      leftFlankSlope,
      pHeroLeft,
      pHeroRight,
      pCenterFar * (0.58 + 0.42 * passCarve),
      pLeftMid,
      pLeftFar,
      pLeftOuter,
      pRightMid,
      pRightFar,
      pRightOuter,
      farRangeSpine * (0.52 + 0.48 * passCarve)
    );

    const cragFactor = smoothstep(6, 36, baseRidge);
    mountainY =
      (baseRidge + (primaryCrags + fineGullies + screeDetail) * cragFactor * (0.35 + 0.65 * passCarve)) *
      mountainEnvelopeZ;
  }

  // 4. Vast Barren Desert Basin & Rolling Dunes (z < -365)
  const desertMask = smoothstep(-360, -422, z);
  let desertY = 0;
  if (desertMask > 0.0001) {
    const distFromOasis = Math.hypot(x * 0.65, z + 478);
    const oasisFlatten = smoothstep(16, 46, distFromOasis);

    const duneWave =
      Math.sin(x * 0.022 + z * 0.018 + fbm2D(x * 0.01, z * 0.01, 2) * 1.8) *
        2.6 +
      Math.cos(x * 0.013 - z * 0.024) * 1.8 +
      fbm2D(x * 0.019 + 12.0, z * 0.019 - 5.0, 3) * 2.2;

    const farHorizonDunes =
      smoothstep(-540, -720, z) *
      (4.2 +
        Math.sin(x * 0.015 + 0.8) * 3.2 +
        Math.abs(fbm2D(x * 0.009, z * 0.009, 2)) * 6.0);

    desertY = 2.0 + duneWave * (0.14 + 0.86 * oasisFlatten) + farHorizonDunes;
  }

  const baseFloor = meadowY * meadowMask + desertY * desertMask;
  return baseFloor + Math.max(foothillY, mountainY);
}

export interface BiomeWeights {
  meadow: number;
  alpineSlope: number;
  rock: number;
  snow: number;
  desert: number;
  oasisSoil: number;
}

/**
 * Returns normalized biome weights for smooth terrain shading and material blending.
 */
export function getBiomeWeights(x: number, z: number, y: number): BiomeWeights {
  const desertZone = smoothstep(-338, -415, z);
  const mountainZone =
    smoothstep(-142, -200, z) * (1.0 - smoothstep(-335, -410, z));

  // Green emerald foothills stay lush up to ~26-34m before transitioning into alpine granite!
  const rockNoise = fbm2D(x * 0.032 + 2.4, z * 0.032 - 1.9, 2) * 7.0;
  const rockByHeight = smoothstep(22.0, 44.0, y + rockNoise);
  const rock = Math.max(mountainZone * 0.65 * smoothstep(16.0, 32.0, y), rockByHeight);

  // Lush rolling foothills & rhododendron hillside zone
  const alpineSlope =
    smoothstep(-65, -125, z) *
    (1.0 - smoothstep(-172, -218, z)) *
    (1.0 - smoothstep(28.0, 50.0, y));

  // Realistic alpine snowfields & glaciers draping upper ridges and couloirs (starts ~44-66m!)
  const snowNoise =
    fbm2D(x * 0.036, z * 0.036, 3) * 14.0 +
    ridgeNoise2D(x * 0.048, z * 0.048, 2) * 8.0;
  const snow = smoothstep(46.0, 74.0, y + snowNoise) * (1.0 - desertZone);

  // Lush meadow extends just beyond the far foot of the mountains (z = -375..-468),
  // then slowly fades into warm sandy desert right where the flowers end (z = -483)!
  const edgeWave = Math.sin(x * 0.14) * 2.4 + fbm2D(x * 0.06, z * 0.06, 2) * 3.5;
  const beyondMeadowFade =
    smoothstep(-355, -395, z) *
    (1.0 - smoothstep(-462 + edgeWave, -482 + edgeWave, z)) *
    (1.0 - smoothstep(26, 48, Math.abs(x)));

  const distFromFrontier = Math.hypot(x * 0.62, z + 483.5);
  const oasisSoil = (1.0 - smoothstep(4.5, 12.5, distFromFrontier)) * desertZone;

  const meadow = Math.max(
    0,
    ((1.0 - desertZone) + beyondMeadowFade * 0.82) * (1.0 - rock * 0.9)
  );
  const effectiveDesert = Math.max(0, desertZone * (1.0 - beyondMeadowFade * 0.78) * (1.0 - rock * 0.68));

  return {
    meadow,
    alpineSlope,
    rock: rock * (1.0 - snow * 0.72),
    snow,
    desert: effectiveDesert,
    oasisSoil,
  };
}
