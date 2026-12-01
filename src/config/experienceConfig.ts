/**
 * Centralized Configuration for "Beyond the Horizon"
 * --------------------------------------------------
 * Edit texts, color palettes, camera framing, and animation timings here
 * without needing to touch the 3D rendering engine.
 */

export interface SceneCameraPreset {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

export interface AtmospherePreset {
  zenithColor: string;
  midSkyColor: string;
  horizonColor: string;
  sunColor: string;
  cloudLitColor: string;
  cloudShadowColor: string;
  cloudCover: number;
  fogColor: string;
  fogDensity: number;
  sunDirection: [number, number, number];
  sunLightIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  godRayOpacity: number;
  mistOpacity: number;
  exposure: number;
}

export const EXPERIENCE_CONFIG = {
  /**
   * Replace these placeholders with your personal messages whenever ready.
   * Supports multi-line text using "\n".
   */
  texts: {
    mountainHeading: 'Our dearest Chandramukhi ✨,',
    mountainParagraphs: [
      "All these flowers belong only to you, yep, every single one of them! If only we could, we'd fill your entire world with flowers, just to remind you how beautiful and special you are. 🌸\nAnd just like these countless flowers, may the world give you countless reasons to smile, but we genuinely wish to see you happy, always and forever.",
      'So, keep blooming, Kanishka. The world feels a little more beautiful with you in it. ❤️',
    ],
    goBeyondLabel: 'Go Beyond the Mountains',
    desertFinalParagraphs: [
      "And yeah, whenever life gets cloudy, just remember, you'll never have to face it alone. We'll always be right beside you.",
      "Just like here, we'd plant the whole world with flowers, even if all you ever needed was just one.",
      'You deserve to feel loved, cherished, warmth, and Because seeing you happy will always be worth it✨.',
    ],
    zoomHint: 'Scroll or zoom forward',
    panHint: 'Drag sideways to look around',
  },

  /**
   * Tall alpine wildflower spikes: royal purple lupines, fiery orange Indian paintbrush,
   * magenta fireweed, and soft sunlit lilac spikes (matching reference photos).
   */
  lavenderPalette: [
    '#7b54d6', // Royal alpine lupine purple
    '#9a74eb', // Sunlit lavender-blue lupine
    '#6642bf', // Deep wild lupine violet
    '#ff6422', // Fiery orange Indian paintbrush
    '#ff8234', // Warm tangerine paintbrush
    '#e44ea0', // Vivid magenta fireweed
    '#b580f0', // Soft glowing alpine lilac
    '#ffbe24', // Sunny goldenrod spike
  ],

  /**
   * Vibrant multi-species alpine wildflower meadow (cosmos, daisies, poppies, chamomile):
   * pure radiant daylight colors over lush emerald greenery.
   */
  flowerPalette: [
    '#ff62b0', // Radiant rose-pink cosmos
    '#ff88c6', // Soft sunlit pink cosmos
    '#ffcb18', // Bright golden-yellow alpine daisy
    '#ffb400', // Warm marigold gold
    '#ee2824', // Vivid scarlet meadow poppy
    '#fffef8', // Pure white oxeye / chamomile daisy
    '#ff7426', // Luminous tangerine cosmos
    '#e23292', // Deep vibrant magenta blossom
    '#b578ff', // Sunlit orchid-lavender bloom
    '#f4d6ff', // Pale lilac-white cosmos
    '#d91e36', // Rich crimson field poppy
    '#ffe03d', // Cheerful buttercup yellow
  ],

  /**
   * Scene 2 & 3 alpine meadow rhododendron, poppy & rose palette.
   */
  alpineFlowerPalette: [
    '#e61f9d', // Luminous alpine rhododendron fuchsia
    '#f542b3', // Glowing sunlit magenta blossom
    '#ff6eb8', // Bright sunlit pink petal
    '#ffcb26', // Golden alpine marigold accent
    '#ee2c38', // Vivid mountain poppy red
    '#fffaf2', // Crisp alpine white daisy
    '#b52a9e', // Royal alpine orchid
    '#9c3ec9', // Twilight violet blend
  ],

  /**
   * Sculpted 3D garden roses & Scene 4 desert oasis blossom palette.
   */
  rosePalette: [
    '#e02446', // Velvety scarlet-crimson rose
    '#ff589a', // Radiant rose-pink
    '#ffbe28', // Golden buttercup rose
    '#ff7a48', // Sunset coral-peach rose
    '#fff6ec', // Pure sunlit ivory rose
    '#d9328a', // Deep magenta rose
    '#a864e8', // Lavender-violet rose
    '#ff98be', // Soft blush garden rose
  ],

  /**
   * Camera framing for each of the four interconnected scenes.
   * Scene 1 sits cleanly just above the flower heights (y=2.38 vs terrain ~1.1m, blooms ~1.95m),
   * sweeping out cinematically across the colorful valley toward the snow-capped alpine range.
   */
  cameras: {
    scene1: {
      position: [0, 2.38, 35.6] as [number, number, number],
      lookAt: [0, 4.6, -55] as [number, number, number],
      fov: 56,
    },
    scene2: {
      position: [0, 2.85, -36] as [number, number, number],
      lookAt: [0, 8.0, -165] as [number, number, number],
      fov: 50,
    },
    scene3End: {
      position: [0, 5.4, -88] as [number, number, number],
      lookAt: [0, 34.0, -235] as [number, number, number],
      fov: 36,
    },
    mountainPassApex: {
      position: [0, 66.0, -238] as [number, number, number],
      lookAt: [0, 22.0, -420] as [number, number, number],
      fov: 52,
    },
    scene4: {
      position: [0, 4.35, -469.5] as [number, number, number],
      lookAt: [0, 1.95, -502] as [number, number, number],
      fov: 48,
    },
  },

  /**
   * Photorealistic atmospheric palettes smoothly interpolated across scenes.
   */
  atmospheres: {
    scene1: {
      // Crystal-clear cerulean alpine sky, billowing sunlit white cumulus clouds & snow-capped peaks
      zenithColor: '#0c6ec4',
      midSkyColor: '#48a4e8',
      horizonColor: '#cbe9fb',
      sunColor: '#fff7de',
      cloudLitColor: '#ffffff',
      cloudShadowColor: '#8aa8c8',
      cloudCover: 0.52,
      fogColor: '#b7daf2',
      fogDensity: 0.0019,
      sunDirection: [0.32, 0.29, -0.90],
      sunLightIntensity: 3.15,
      hemiSkyColor: '#9ad0fb',
      hemiGroundColor: '#2e5822',
      hemiIntensity: 1.06,
      godRayOpacity: 0.22,
      mistOpacity: 0.14,
      exposure: 1.06,
    } satisfies AtmospherePreset,

    scene2: {
      // Divine crimson-violet & golden sunrise bursting behind the snow-clad peaks & The Girl
      zenithColor: '#57155c',
      midSkyColor: '#d44874',
      horizonColor: '#ffba59',
      sunColor: '#fff1b8',
      cloudLitColor: '#ffad69',
      cloudShadowColor: '#5c2160',
      cloudCover: 0.44,
      fogColor: '#73578c',
      fogDensity: 0.0026,
      sunDirection: [0.055, 0.165, -0.985],
      sunLightIntensity: 3.35,
      hemiSkyColor: '#d47ca6',
      hemiGroundColor: '#242e48',
      hemiIntensity: 0.96,
      godRayOpacity: 0.95,
      mistOpacity: 0.30,
      exposure: 1.11,
    } satisfies AtmospherePreset,

    scene3: {
      zenithColor: '#4c1157',
      midSkyColor: '#db4b6d',
      horizonColor: '#ffc45e',
      sunColor: '#fff6c7',
      cloudLitColor: '#ffb76b',
      cloudShadowColor: '#521b5c',
      cloudCover: 0.4,
      fogColor: '#5e4c85',
      fogDensity: 0.0021,
      sunDirection: [0.055, 0.195, -0.979],
      sunLightIntensity: 3.55,
      hemiSkyColor: '#de82aa',
      hemiGroundColor: '#1f2b4a',
      hemiIntensity: 0.94,
      godRayOpacity: 1.08,
      mistOpacity: 0.26,
      exposure: 1.14,
    } satisfies AtmospherePreset,

    scene4: {
      zenithColor: '#3f6290',
      midSkyColor: '#c99374',
      horizonColor: '#f2b174',
      sunColor: '#ffe09e',
      cloudLitColor: '#ffd7a3',
      cloudShadowColor: '#7a5c54',
      cloudCover: 0.22,
      fogColor: '#dca97b',
      fogDensity: 0.0022,
      sunDirection: [-0.56, 0.31, -0.77],
      sunLightIntensity: 3.35,
      hemiSkyColor: '#dce0eb',
      hemiGroundColor: '#9c7148',
      hemiIntensity: 1.04,
      godRayOpacity: 0.24,
      mistOpacity: 0.08,
      exposure: 1.12,
    } satisfies AtmospherePreset,
  },

  /**
   * Key world coordinates shared by terrain, actors, and cameras.
   * Girl walks calmly over 30 seconds (~1.6 m/s human stride).
   */
  world: {
    girlStartZ: -49.5,
    girlEndZ: -97.5,
    desertCenterZ: -485.0,
  },

  /**
   * Animation durations in seconds.
   */
  timings: {
    flowerBloomDuration: 6.0,
    scene1To2Duration: 4.3,
    mountainJourneyDuration: 30.0,
    mountainPauseBeforeText: 1.2,
    mountainPauseBeforeArrow: 1.4,
    overMountainDuration: 7.4,
    desertPauseBeforeText: 1.4,
  },
} as const;
