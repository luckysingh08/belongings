import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import gsap from 'gsap';
import {
  EXPERIENCE_CONFIG,
  AtmospherePreset,
} from '../config/experienceConfig';
import { createProceduralTexturePack } from './proceduralTextures';
import { createWorldEnvironment } from './worldEnvironment';
import { createFloraSystem } from './floraSystem';
import { createGirlCharacter } from './girlCharacter';
import { createDesertPlanters } from './desertPlanters';
import { AmbientAudioEngine } from './ambientAudio';

export type SceneId = 1 | 2 | 3 | 4;

export interface ExperienceUIState {
  scene: SceneId;
  isTransitioning: boolean;
  showMountainText: boolean;
  showGoBeyond: boolean;
  showDesertText: boolean;
  showZoomHint: boolean;
  showPanHint: boolean;
  webglError: string | null;
}

type StateListener = (state: ExperienceUIState) => void;

/**
 * Detects software WebGL renderers (SwiftShader, llvmpipe, WARP) so we can
 * scale purely rendering cost without altering scene content, lighting, or layout.
 */
function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CinematicWorld {
  private container: HTMLElement;
  private listener: StateListener;
  private renderer!: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private audio = new AmbientAudioEngine();

  private uiState: ExperienceUIState = {
    scene: 1,
    isTransitioning: false,
    showMountainText: false,
    showGoBeyond: false,
    showDesertText: false,
    showZoomHint: false,
    showPanHint: true,
    webglError: null,
  };

  // Reusable math vectors (zero GC in render loop)
  private camPos = new THREE.Vector3(...EXPERIENCE_CONFIG.cameras.scene1.position);
  private camLookAt = new THREE.Vector3(...EXPERIENCE_CONFIG.cameras.scene1.lookAt);
  private renderedLookAt = new THREE.Vector3();
  private lookDirTmp = new THREE.Vector3();
  private pointerTarget = { x: 0, y: 0 };
  private pointerSmooth = { x: 0, y: 0 };
  private dragYawTarget = 0;
  private dragYawSmooth = 0;
  private dragPitchTarget = 0;
  private dragPitchSmooth = 0;
  private isDraggingView = false;
  private lastDragClient = { x: 0, y: 0 };

  // Dynamic lighting & atmosphere state tweened smoothly by GSAP
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private fog!: THREE.FogExp2;

  private envSystem!: ReturnType<typeof createWorldEnvironment>;
  private floraSystem!: ReturnType<typeof createFloraSystem>;
  private girl!: ReturnType<typeof createGirlCharacter>;
  private desertPlanters!: ReturnType<typeof createDesertPlanters>;
  private textures!: ReturnType<typeof createProceduralTexturePack>;

  private atmoState = {
    mistOpacity: EXPERIENCE_CONFIG.atmospheres.scene1.mistOpacity,
    flowerGrowth: 0,
    desertGrowth: 0.78,
    girlZ: EXPERIENCE_CONFIG.world.girlStartZ,
    sunDirX: EXPERIENCE_CONFIG.atmospheres.scene1.sunDirection[0],
    sunDirY: EXPERIENCE_CONFIG.atmospheres.scene1.sunDirection[1],
    sunDirZ: EXPERIENCE_CONFIG.atmospheres.scene1.sunDirection[2],
  };

  private activeTimeline: gsap.core.Timeline | null = null;
  private bloomTween: gsap.core.Tween | null = null;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private pinchStartDist = 0;

  constructor(container: HTMLElement, listener: StateListener) {
    this.container = container;
    this.listener = listener;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.init();
  }

  private emitState(patch: Partial<ExperienceUIState>) {
    this.uiState = { ...this.uiState, ...patch };
    this.listener(this.uiState);
  }

  private init() {
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.emitState({
        webglError:
          'WebGL is unavailable on this browser or device. Please enable hardware acceleration to explore this 3D experience.',
      });
      return;
    }

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure =
      EXPERIENCE_CONFIG.atmospheres.scene1.exposure;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // Scene & Exponential Atmospheric Fog
    this.scene = new THREE.Scene();
    const atmo1 = EXPERIENCE_CONFIG.atmospheres.scene1;
    this.fog = new THREE.FogExp2(atmo1.fogColor, atmo1.fogDensity);
    this.scene.fog = this.fog;

    // Procedural Studio Environment Map for natural PBR depth & sheen
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    this.scene.environmentIntensity = 0.42;
    pmremGenerator.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      EXPERIENCE_CONFIG.cameras.scene1.fov,
      width / height,
      0.15,
      1600
    );
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLookAt);

    // 3-Point Atmospheric Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(
      atmo1.hemiSkyColor,
      atmo1.hemiGroundColor,
      atmo1.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(
      atmo1.sunColor,
      atmo1.sunLightIntensity
    );
    this.sunLight.position.set(16, 26, -120);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 260;
    const d = 48;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle soft frontal fill so the girl's back silhouette & flowers stay dimensional
    this.rimLight = new THREE.DirectionalLight('#ffe4c4', 0.48);
    this.rimLight.position.set(-18, 22, 60);
    this.scene.add(this.rimLight);

    // Build Procedural Textures & World Modules
    this.textures = createProceduralTexturePack(this.renderer);
    this.envSystem = createWorldEnvironment(this.textures, atmo1);
    this.scene.add(this.envSystem.group);

    this.floraSystem = createFloraSystem(this.textures);
    this.scene.add(this.floraSystem.group);

    this.girl = createGirlCharacter(
      this.textures,
      EXPERIENCE_CONFIG.world.girlStartZ
    );
    this.scene.add(this.girl.group);

    this.desertPlanters = createDesertPlanters(this.textures);
    this.scene.add(this.desertPlanters.group);

    // Subtle photographic solar halation & cloud-rim bloom on hardware GPUs only
    // (Software WebGL skips multi-pass post-processing to remain fast and consistent)
    if (!this.isSoftwareGl) {
      const composer = new EffectComposer(this.renderer);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.28, // Gentle photographic halation — never neon or washed out
        0.62,
        0.84
      );
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloom;
      this.renderer.compile(this.scene, this.camera);
    }

    // Attach responsive & interactive listeners
    window.addEventListener('resize', this.handleResize);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    window.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    window.addEventListener('touchmove', this.handleTouchMove, { passive: true });

    // Start organic Scene 1 flower growth animation from tiny buds to full blossoms!
    this.startFlowerBloom();

    // Start render loop
    this.clock.start();
    this.tick();
  }

  private startFlowerBloom() {
    this.atmoState.flowerGrowth = 0.02;
    this.floraSystem.setFlowerGrowth(this.atmoState.flowerGrowth);
    this.bloomTween?.kill();
    this.bloomTween = gsap.to(this.atmoState, {
      flowerGrowth: 1.65,
      duration: EXPERIENCE_CONFIG.timings.flowerBloomDuration,
      ease: 'power1.inOut',
      onUpdate: () => {
        this.floraSystem.setFlowerGrowth(this.atmoState.flowerGrowth);
      },
    });
  }

  /**
   * Smoothly interpolates sky dome, fog, directional sun, hemisphere fill,
   * god rays, mist, and exposure inside a GSAP timeline.
   */
  private tweenAtmosphere(
    tl: gsap.core.Timeline,
    target: AtmospherePreset,
    duration: number,
    position: string | number = 0
  ) {
    const skyU = this.envSystem.skyUniforms;
    const targetZenith = new THREE.Color(target.zenithColor);
    const targetMidSky = new THREE.Color(target.midSkyColor);
    const targetHorizon = new THREE.Color(target.horizonColor);
    const targetSun = new THREE.Color(target.sunColor);
    const targetCloudLit = new THREE.Color(target.cloudLitColor);
    const targetCloudShadow = new THREE.Color(target.cloudShadowColor);
    const targetFog = new THREE.Color(target.fogColor);
    const targetHemiSky = new THREE.Color(target.hemiSkyColor);
    const targetHemiGround = new THREE.Color(target.hemiGroundColor);

    tl.to(
      skyU.uZenithColor.value,
      { r: targetZenith.r, g: targetZenith.g, b: targetZenith.b, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      skyU.uMidSkyColor.value,
      { r: targetMidSky.r, g: targetMidSky.g, b: targetMidSky.b, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      skyU.uHorizonColor.value,
      { r: targetHorizon.r, g: targetHorizon.g, b: targetHorizon.b, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      skyU.uSunColor.value,
      { r: targetSun.r, g: targetSun.g, b: targetSun.b, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      skyU.uCloudLitColor.value,
      { r: targetCloudLit.r, g: targetCloudLit.g, b: targetCloudLit.b, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      skyU.uCloudShadowColor.value,
      { r: targetCloudShadow.r, g: targetCloudShadow.g, b: targetCloudShadow.b, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      skyU.uCloudCover,
      { value: target.cloudCover, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      this.fog.color,
      { r: targetFog.r, g: targetFog.g, b: targetFog.b, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      this.fog,
      { density: target.fogDensity, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      this.sunLight.color,
      { r: targetSun.r, g: targetSun.g, b: targetSun.b, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      this.sunLight,
      { intensity: target.sunLightIntensity, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      this.hemiLight.color,
      { r: targetHemiSky.r, g: targetHemiSky.g, b: targetHemiSky.b, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      this.hemiLight.groundColor,
      { r: targetHemiGround.r, g: targetHemiGround.g, b: targetHemiGround.b, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      this.hemiLight,
      { intensity: target.hemiIntensity, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      this.envSystem.godRayUniforms.uOpacity,
      { value: target.godRayOpacity, duration, ease: 'power2.inOut' },
      position
    );
    tl.to(
      this.atmoState,
      {
        mistOpacity: target.mistOpacity,
        sunDirX: target.sunDirection[0],
        sunDirY: target.sunDirection[1],
        sunDirZ: target.sunDirection[2],
        duration,
        ease: 'power2.inOut',
        onUpdate: () => {
          skyU.uSunDir.value
            .set(this.atmoState.sunDirX, this.atmoState.sunDirY, this.atmoState.sunDirZ)
            .normalize();
          this.floraSystem.setSunDirection(skyU.uSunDir.value);
        },
      },
      position
    );
    tl.to(
      this.renderer,
      { toneMappingExposure: target.exposure, duration, ease: 'power2.inOut' },
      position
    );
  }

  private killActiveTimeline() {
    if (this.activeTimeline) {
      this.activeTimeline.kill();
      this.activeTimeline = null;
    }
  }

  // =========================================================================
  // SCENE NAVIGATION & CINEMATIC TRANSITIONS
  // =========================================================================

  private resetSidewaysLook() {
    this.dragYawTarget = 0;
    this.dragPitchTarget = 0;
  }

  public navigateNext() {
    if (this.uiState.isTransitioning) return;
    this.resetSidewaysLook();
    if (this.uiState.scene === 1) {
      this.transitionToScene2();
    } else if (this.uiState.scene === 2) {
      this.startMountainJourney();
    }
  }

  public navigatePrev() {
    this.resetSidewaysLook();
    if (this.uiState.scene === 3) {
      // Allow gracefully returning to Scene 2 even mid-walk if the viewer presses <
      this.transitionBackToScene2();
      return;
    }
    if (this.uiState.isTransitioning) return;
    if (this.uiState.scene === 2) {
      this.transitionBackToScene1();
    } else if (this.uiState.scene === 4) {
      this.transitionBackFromDesert();
    }
  }

  public goBeyondMountains() {
    if (this.uiState.isTransitioning || this.uiState.scene !== 3) return;
    this.resetSidewaysLook();
    this.transitionToDesert();
  }

  public toggleAudio(): boolean {
    const enabled = this.audio.toggle();
    if (enabled) {
      this.audio.setSceneMood(this.uiState.scene);
    }
    return enabled;
  }

  /**
   * Scene 1 -> Scene 2: Smooth continuous glide across the blooming meadow,
   * revealing the girl standing with wide-open arms facing the colossal mountains & sunrise.
   */
  private transitionToScene2() {
    this.killActiveTimeline();
    this.emitState({
      isTransitioning: true,
      showMountainText: false,
      showGoBeyond: false,
      showDesertText: false,
      showZoomHint: false,
    });

    // Ensure flowers finish blooming smoothly if user navigates early
    if (this.atmoState.flowerGrowth < 1.55) {
      this.bloomTween?.kill();
      gsap.to(this.atmoState, {
        flowerGrowth: 1.65,
        duration: 2.2,
        ease: 'power2.out',
        onUpdate: () => this.floraSystem.setFlowerGrowth(this.atmoState.flowerGrowth),
      });
    }

    this.girl.setPoseMode('peacefulOpen');
    this.girl.setWorldZ(EXPERIENCE_CONFIG.world.girlStartZ);
    this.atmoState.girlZ = EXPERIENCE_CONFIG.world.girlStartZ;

    const dur = EXPERIENCE_CONFIG.timings.scene1To2Duration;
    const cam2 = EXPERIENCE_CONFIG.cameras.scene2;
    const tl = gsap.timeline({
      onComplete: () => {
        this.activeTimeline = null;
        this.emitState({
          scene: 2,
          isTransitioning: false,
          showZoomHint: true,
        });
      },
    });
    this.activeTimeline = tl;
    this.audio.setSceneMood(2);

    // Slight graceful arc upward as we glide over the roses toward the girl
    tl.to(
      this.camPos,
      {
        x: cam2.position[0],
        z: cam2.position[2],
        duration: dur,
        ease: 'power2.inOut',
      },
      0
    );
    tl.to(
      this.camPos,
      {
        y: 5.2,
        duration: dur * 0.45,
        ease: 'sine.out',
      },
      0
    );
    tl.to(
      this.camPos,
      {
        y: cam2.position[1],
        duration: dur * 0.55,
        ease: 'sine.inOut',
      },
      dur * 0.45
    );

    tl.to(
      this.camLookAt,
      {
        x: cam2.lookAt[0],
        y: cam2.lookAt[1],
        z: cam2.lookAt[2],
        duration: dur,
        ease: 'power2.inOut',
      },
      0
    );
    tl.to(
      this.camera,
      {
        fov: cam2.fov,
        duration: dur,
        ease: 'power2.inOut',
        onUpdate: () => this.camera.updateProjectionMatrix(),
      },
      0
    );

    this.tweenAtmosphere(tl, EXPERIENCE_CONFIG.atmospheres.scene2, dur, 0);
  }

  /**
   * Scene 2 -> Scene 1: Smooth continuous pullback across the flower meadow.
   */
  private transitionBackToScene1() {
    this.killActiveTimeline();
    this.emitState({
      isTransitioning: true,
      showZoomHint: false,
    });

    const dur = 3.4;
    const cam1 = EXPERIENCE_CONFIG.cameras.scene1;
    const tl = gsap.timeline({
      onComplete: () => {
        this.activeTimeline = null;
        this.emitState({
          scene: 1,
          isTransitioning: false,
        });
      },
    });
    this.activeTimeline = tl;
    this.audio.setSceneMood(1);

    tl.to(
      this.camPos,
      {
        x: cam1.position[0],
        y: cam1.position[1],
        z: cam1.position[2],
        duration: dur,
        ease: 'power2.inOut',
      },
      0
    );
    tl.to(
      this.camLookAt,
      {
        x: cam1.lookAt[0],
        y: cam1.lookAt[1],
        z: cam1.lookAt[2],
        duration: dur,
        ease: 'power2.inOut',
      },
      0
    );
    tl.to(
      this.camera,
      {
        fov: cam1.fov,
        duration: dur,
        ease: 'power2.inOut',
        onUpdate: () => this.camera.updateProjectionMatrix(),
      },
      0
    );

    this.tweenAtmosphere(tl, EXPERIENCE_CONFIG.atmospheres.scene1, dur, 0);
  }

  /**
   * Scene 2 -> Scene 3: The 30-Second Cinematic Mountain Walk
   * Girl lowers her wide-open sunrise arms and begins a graceful, realistic
   * 30-second walk forward through the blooming alpine flowers toward the divine
   * indigo mountains. Camera floats smoothly behind and gently rises with subtle
   * telephoto compression until the colossal sunlit peaks & golden starburst fill
   * the entire screen, followed by a serene pause, text reveal, and top ^ cue.
   */
  public startMountainJourney() {
    if (this.uiState.isTransitioning || this.uiState.scene !== 2) return;
    this.killActiveTimeline();

    this.emitState({
      scene: 3,
      isTransitioning: true,
      showZoomHint: false,
      showMountainText: false,
      showGoBeyond: false,
    });

    const dur = EXPERIENCE_CONFIG.timings.mountainJourneyDuration; // 30.0s peaceful walk
    const cam3 = EXPERIENCE_CONFIG.cameras.scene3End;
    const walkStartZ = EXPERIENCE_CONFIG.world.girlStartZ;
    const walkEndZ = EXPERIENCE_CONFIG.world.girlEndZ;

    this.girl.setPoseMode('walking');
    this.girl.setWalkIntensity(1.0);
    this.atmoState.girlZ = walkStartZ;
    this.audio.setSceneMood(3);

    const tl = gsap.timeline({
      onComplete: () => {
        this.activeTimeline = null;
        this.emitState({
          scene: 3,
          isTransitioning: false,
        });
      },
    });
    this.activeTimeline = tl;

    // 1. Girl walks calmly & steadily over the full 30 seconds (~1.6 m/s human stride),
    // accelerating softly from rest and decelerating peacefully at the alpine foothills.
    tl.to(
      this.atmoState,
      {
        girlZ: walkEndZ,
        duration: dur - 0.8,
        ease: 'sine.inOut',
        onUpdate: () => {
          this.girl.setWorldZ(this.atmoState.girlZ);
          const progress =
            (this.atmoState.girlZ - walkStartZ) / (walkEndZ - walkStartZ);
          if (progress > 0.9) {
            const decel = 1.0 - (progress - 0.9) / 0.1;
            this.girl.setWalkIntensity(Math.max(0, decel));
          }
        },
        onComplete: () => {
          this.girl.setWalkIntensity(0);
          this.girl.setPoseMode('gazingPause');
        },
      },
      0.8
    );

    // 2. Meditative 30-second tracking camera: gentle poetic arc keeping her walking naturally
    // in frame while she gradually grows smaller against the colossal sunlit indigo peaks!
    tl.to(
      this.camPos,
      {
        x: 2.1,
        y: 3.15,
        z: -54.5,
        duration: dur * 0.36,
        ease: 'sine.inOut',
      },
      0
    );
    tl.to(
      this.camPos,
      {
        x: -1.3,
        y: 4.15,
        z: -73.0,
        duration: dur * 0.34,
        ease: 'sine.inOut',
      },
      dur * 0.36
    );
    tl.to(
      this.camPos,
      {
        x: cam3.position[0],
        y: cam3.position[1],
        z: cam3.position[2],
        duration: dur * 0.3,
        ease: 'power2.out',
      },
      dur * 0.7
    );

    // LookAt smoothly tracks her peaceful walk, then rises grandly so the divine peaks fill 100% of frame
    tl.to(
      this.camLookAt,
      {
        x: 0.4,
        y: 12.5,
        z: -190,
        duration: dur * 0.45,
        ease: 'sine.inOut',
      },
      0
    );
    tl.to(
      this.camLookAt,
      {
        x: cam3.lookAt[0],
        y: cam3.lookAt[1],
        z: cam3.lookAt[2],
        duration: dur * 0.55,
        ease: 'power2.inOut',
      },
      dur * 0.45
    );

    // Slow telephoto lens compression makes the distant mountains swell monumentally across the 30s
    tl.to(
      this.camera,
      {
        fov: cam3.fov,
        duration: dur,
        ease: 'sine.inOut',
        onUpdate: () => this.camera.updateProjectionMatrix(),
      },
      0
    );

    this.tweenAtmosphere(tl, EXPERIENCE_CONFIG.atmospheres.scene3, dur * 0.85, 0);

    // 3. Quiet cinematic pause once she stops and the divine mountains fill the screen
    const textTime = dur + EXPERIENCE_CONFIG.timings.mountainPauseBeforeText;
    tl.call(
      () => {
        this.emitState({ showMountainText: true });
      },
      [],
      textTime
    );

    // 4. Reveal subtle top "^ Go Beyond the Mountains" only after expansion & text settle
    const arrowTime =
      textTime + EXPERIENCE_CONFIG.timings.mountainPauseBeforeArrow;
    tl.call(
      () => {
        this.emitState({ showGoBeyond: true });
      },
      [],
      arrowTime
    );
  }

  /**
   * Scene 3 -> Scene 2: Smoothly return back across the meadow to the open-arms sunrise view.
   */
  private transitionBackToScene2() {
    this.killActiveTimeline();
    this.emitState({
      isTransitioning: true,
      showMountainText: false,
      showGoBeyond: false,
    });

    const dur = 3.6;
    const cam2 = EXPERIENCE_CONFIG.cameras.scene2;
    this.girl.setPoseMode('peacefulOpen');
    this.girl.setWalkIntensity(0);

    const tl = gsap.timeline({
      onComplete: () => {
        this.activeTimeline = null;
        this.emitState({
          scene: 2,
          isTransitioning: false,
          showZoomHint: true,
        });
      },
    });
    this.activeTimeline = tl;
    this.audio.setSceneMood(2);

    tl.to(
      this.atmoState,
      {
        girlZ: EXPERIENCE_CONFIG.world.girlStartZ,
        duration: dur * 0.7,
        ease: 'power2.inOut',
        onUpdate: () => this.girl.setWorldZ(this.atmoState.girlZ),
      },
      0
    );
    tl.to(
      this.camPos,
      {
        x: cam2.position[0],
        y: cam2.position[1],
        z: cam2.position[2],
        duration: dur,
        ease: 'power2.inOut',
      },
      0
    );
    tl.to(
      this.camLookAt,
      {
        x: cam2.lookAt[0],
        y: cam2.lookAt[1],
        z: cam2.lookAt[2],
        duration: dur,
        ease: 'power2.inOut',
      },
      0
    );
    tl.to(
      this.camera,
      {
        fov: cam2.fov,
        duration: dur,
        ease: 'power2.inOut',
        onUpdate: () => this.camera.updateProjectionMatrix(),
      },
      0
    );
    this.tweenAtmosphere(tl, EXPERIENCE_CONFIG.atmospheres.scene2, dur, 0);
  }

  /**
   * Scene 3 -> Scene 4 ("Go Beyond the Mountains"):
   * Soars grandly upward over the sunlit mountain pass through golden clouds,
   * then descends into the vast barren desert where 5 people are planting flowers.
   */
  private transitionToDesert() {
    this.killActiveTimeline();
    this.emitState({
      isTransitioning: true,
      showMountainText: false,
      showGoBeyond: false,
      showDesertText: false,
    });

    const dur = EXPERIENCE_CONFIG.timings.overMountainDuration;
    const apex = EXPERIENCE_CONFIG.cameras.mountainPassApex;
    const cam4 = EXPERIENCE_CONFIG.cameras.scene4;
    this.audio.setSceneMood(4);

    // Start desert flowers gently slightly lower so a few visibly bloom as we arrive
    this.atmoState.desertGrowth = 0.62;
    this.floraSystem.setDesertGrowth(0.62);

    const tl = gsap.timeline({
      onComplete: () => {
        this.activeTimeline = null;
        this.emitState({
          scene: 4,
          isTransitioning: false,
        });
      },
    });
    this.activeTimeline = tl;

    // Phase A: Soar majestically up to the sunlit central mountain pass & through golden clouds
    tl.to(
      this.camPos,
      {
        x: apex.position[0],
        y: apex.position[1],
        z: apex.position[2],
        duration: dur * 0.40,
        ease: 'power2.in',
      },
      0
    );
    tl.to(
      this.camLookAt,
      {
        x: 0,
        y: 12.0,
        z: -425,
        duration: dur * 0.40,
        ease: 'power1.inOut',
      },
      0
    );
    tl.to(
      this.camera,
      {
        fov: apex.fov,
        duration: dur * 0.40,
        ease: 'power1.inOut',
        onUpdate: () => this.camera.updateProjectionMatrix(),
      },
      0
    );

    // Phase B: Swoop down just past the mountains over the lush sea of flowers as they begin to thin out
    tl.to(
      this.camPos,
      {
        x: 0,
        y: 14.5,
        z: -420,
        duration: dur * 0.30,
        ease: 'sine.inOut',
      },
      dur * 0.40
    );
    tl.to(
      this.camLookAt,
      {
        x: 0,
        y: 2.2,
        z: -486,
        duration: dur * 0.30,
        ease: 'sine.inOut',
      },
      dur * 0.40
    );

    // Phase C: Settle gently right where the flowers taper off, revealing the 5 people planting flowers!
    tl.to(
      this.camPos,
      {
        x: cam4.position[0],
        y: cam4.position[1],
        z: cam4.position[2],
        duration: dur * 0.30,
        ease: 'power2.out',
      },
      dur * 0.70
    );
    tl.to(
      this.camLookAt,
      {
        x: cam4.lookAt[0],
        y: cam4.lookAt[1],
        z: cam4.lookAt[2],
        duration: dur * 0.30,
        ease: 'power2.out',
      },
      dur * 0.70
    );
    tl.to(
      this.camera,
      {
        fov: cam4.fov,
        duration: dur * 0.60,
        ease: 'power2.out',
        onUpdate: () => this.camera.updateProjectionMatrix(),
      },
      dur * 0.40
    );

    // Seamlessly morph atmosphere to dramatic golden-amber desert light as we crest the ridge
    this.tweenAtmosphere(
      tl,
      EXPERIENCE_CONFIG.atmospheres.scene4,
      dur * 0.68,
      dur * 0.3
    );

    // Gently bloom the newly planted oasis flowers as the viewer settles in
    tl.to(
      this.atmoState,
      {
        desertGrowth: 1.05,
        duration: 4.5,
        ease: 'power1.out',
        onUpdate: () =>
          this.floraSystem.setDesertGrowth(this.atmoState.desertGrowth),
      },
      dur * 0.65
    );

    // Reveal the final horizon-scrolling text after a peaceful moment in Scene 4
    tl.call(
      () => {
        this.emitState({ showDesertText: true });
      },
      [],
      dur + EXPERIENCE_CONFIG.timings.desertPauseBeforeText
    );
  }

  /**
   * Scene 4 -> Scene 3: Graceful flight back across the mountain pass if viewer clicks <.
   */
  private transitionBackFromDesert() {
    this.killActiveTimeline();
    this.emitState({
      isTransitioning: true,
      showDesertText: false,
    });

    const dur = 5.4;
    const apex = EXPERIENCE_CONFIG.cameras.mountainPassApex;
    const cam3 = EXPERIENCE_CONFIG.cameras.scene3End;
    this.audio.setSceneMood(3);

    const tl = gsap.timeline({
      onComplete: () => {
        this.activeTimeline = null;
        this.emitState({
          scene: 3,
          isTransitioning: false,
          showMountainText: true,
          showGoBeyond: true,
        });
      },
    });
    this.activeTimeline = tl;

    tl.to(
      this.camPos,
      {
        x: apex.position[0],
        y: apex.position[1],
        z: apex.position[2],
        duration: dur * 0.48,
        ease: 'power2.in',
      },
      0
    );
    tl.to(
      this.camLookAt,
      {
        x: 0,
        y: 30,
        z: -260,
        duration: dur * 0.48,
        ease: 'power1.inOut',
      },
      0
    );
    tl.to(
      this.camPos,
      {
        x: cam3.position[0],
        y: cam3.position[1],
        z: cam3.position[2],
        duration: dur * 0.52,
        ease: 'power2.out',
      },
      dur * 0.48
    );
    tl.to(
      this.camLookAt,
      {
        x: cam3.lookAt[0],
        y: cam3.lookAt[1],
        z: cam3.lookAt[2],
        duration: dur * 0.52,
        ease: 'power2.out',
      },
      dur * 0.48
    );
    tl.to(
      this.camera,
      {
        fov: cam3.fov,
        duration: dur,
        ease: 'power2.inOut',
        onUpdate: () => this.camera.updateProjectionMatrix(),
      },
      0
    );
    this.tweenAtmosphere(tl, EXPERIENCE_CONFIG.atmospheres.scene3, dur * 0.7, dur * 0.25);
  }

  // =========================================================================
  // EVENT HANDLERS (Resize, Parallax, Wheel Zoom, Pinch Zoom, Context Safety)
  // =========================================================================

  private handleResize = () => {
    if (this.disposed || !this.renderer) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(width, height);
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.isDraggingView = true;
    this.lastDragClient.x = e.clientX;
    this.lastDragClient.y = e.clientY;
  };

  private handlePointerUp = () => {
    this.isDraggingView = false;
  };

  private handlePointerMove = (e: PointerEvent) => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = (e.clientY / window.innerHeight) * 2 - 1;
    this.pointerTarget.x = nx;
    this.pointerTarget.y = ny;

    if (this.isDraggingView && !this.uiState.isTransitioning) {
      const dx = e.clientX - this.lastDragClient.x;
      const dy = e.clientY - this.lastDragClient.y;
      this.lastDragClient.x = e.clientX;
      this.lastDragClient.y = e.clientY;

      // Dragging left/right pans smoothly sideways across up to ±46 degrees!
      this.dragYawTarget = THREE.MathUtils.clamp(
        this.dragYawTarget + dx * 0.0024,
        -0.8,
        0.8
      );
      this.dragPitchTarget = THREE.MathUtils.clamp(
        this.dragPitchTarget + dy * 0.0012,
        -0.16,
        0.24
      );
      if (this.uiState.showPanHint && Math.abs(dx) > 2) {
        this.emitState({ showPanHint: false });
      }
    }
  };

  private handleWheel = (e: WheelEvent) => {
    // Zooming forward in Scene 2 smoothly launches the Scene 3 mountain journey
    if (
      this.uiState.scene === 2 &&
      !this.uiState.isTransitioning &&
      e.deltaY > 18
    ) {
      this.startMountainJourney();
    }
  };

  private handleTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      this.pinchStartDist = Math.hypot(dx, dy);
    }
  };

  private handleTouchMove = (e: TouchEvent) => {
    if (
      e.touches.length === 2 &&
      this.uiState.scene === 2 &&
      !this.uiState.isTransitioning &&
      this.pinchStartDist > 0
    ) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (dist - this.pinchStartDist > 36) {
        this.pinchStartDist = 0;
        this.startMountainJourney();
      }
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  };

  private handleContextRestored = () => {
    if (!this.disposed) {
      this.tick();
    }
  };

  // =========================================================================
  // RENDER LOOP (GPU rAF vs Software WebGL Fence-Sync Pacing)
  // =========================================================================

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const delta = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    // Silky damped pointer parallax, interactive sideways yaw/pan, and breathing sway
    this.pointerSmooth.x = THREE.MathUtils.damp(
      this.pointerSmooth.x,
      this.pointerTarget.x,
      3.2,
      delta
    );
    this.pointerSmooth.y = THREE.MathUtils.damp(
      this.pointerSmooth.y,
      this.pointerTarget.y,
      3.2,
      delta
    );
    this.dragYawSmooth = THREE.MathUtils.damp(
      this.dragYawSmooth,
      this.dragYawTarget,
      4.2,
      delta
    );
    this.dragPitchSmooth = THREE.MathUtils.damp(
      this.dragPitchSmooth,
      this.dragPitchTarget,
      4.2,
      delta
    );

    const parallaxAmp = this.uiState.isTransitioning ? 0.28 : 1.0;
    const breathY = Math.sin(elapsed * 0.55) * 0.05;
    const breathX = Math.cos(elapsed * 0.38) * 0.04;

    // Gentle lateral camera glide + yaw rotation to explore the wide 3D landscape sideways
    const lateralSlide = -this.dragYawSmooth * 3.8 * parallaxAmp;
    this.camera.position.set(
      this.camPos.x + lateralSlide + this.pointerSmooth.x * 0.85 * parallaxAmp + breathX,
      this.camPos.y - this.pointerSmooth.y * 0.25 * parallaxAmp + breathY,
      this.camPos.z
    );

    // Rotate base lookAt vector smoothly around Y for natural wide sideways panorama
    this.lookDirTmp.subVectors(this.camLookAt, this.camPos);
    const totalYaw =
      this.dragYawSmooth * parallaxAmp - this.pointerSmooth.x * 0.14 * parallaxAmp;
    const distXZ = Math.hypot(this.lookDirTmp.x, this.lookDirTmp.z);
    const baseYaw = Math.atan2(this.lookDirTmp.x, this.lookDirTmp.z);
    const newYaw = baseYaw + totalYaw;

    this.renderedLookAt.set(
      this.camera.position.x + Math.sin(newYaw) * distXZ,
      this.camLookAt.y +
        (this.dragPitchSmooth - this.pointerSmooth.y * 0.05) *
          distXZ *
          0.35 *
          parallaxAmp,
      this.camera.position.z + Math.cos(newYaw) * distXZ
    );
    this.camera.lookAt(this.renderedLookAt);

    // Keep shadow frustum anchored smoothly around the active focal zone
    const anchorZ = this.camera.position.z - 22;
    this.sunLight.target.position.set(0, 2, anchorZ);
    this.sunLight.position.set(
      this.atmoState.sunDirX * 110,
      Math.max(18, this.atmoState.sunDirY * 115),
      anchorZ + this.atmoState.sunDirZ * 110
    );

    // Update world modules
    this.envSystem.update(elapsed, this.camera.position, this.atmoState.mistOpacity);
    this.floraSystem.update(elapsed);
    this.girl.update(elapsed, delta);
    this.desertPlanters.update(elapsed);

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.killActiveTimeline();
    this.bloomTween?.kill();

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('touchstart', this.handleTouchStart);
    window.removeEventListener('touchmove', this.handleTouchMove);

    if (this.renderer) {
      this.renderer.domElement.removeEventListener(
        'pointerdown',
        this.handlePointerDown
      );
      this.renderer.domElement.removeEventListener(
        'webglcontextlost',
        this.handleContextLost
      );
      this.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        this.handleContextRestored
      );
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }

    this.composer?.dispose();
    this.envSystem?.dispose();
    this.floraSystem?.dispose();
    this.girl?.dispose();
    this.desertPlanters?.dispose();
    this.textures?.dispose();
    this.audio.dispose();
  }
}
