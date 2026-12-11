import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BloomPass } from 'three/examples/jsm/postprocessing/BloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SoundEngine, VehicleType } from './audio';
import { createProceduralTextures, enhanceTexturesWithKTX2 } from './textures';
import { initKTX2Loader, disposeKTX2Loader } from './ktx2';
import { buildCarModel, buildMotoModel, VehicleVisual } from './vehicles';
import { buildWorld, TrackId } from './world';

export type { TrackId };
export type SteerMode = 'auto' | 'manual';
export type WeatherMode = 'clear' | 'snow' | 'bubbles';
export type QualityMode = 'auto' | 'high' | 'performance';

export interface NitroStatus {
  active: boolean;
  ready: boolean;
  progress: number; // 0..1 (drains while active, fills while cooling down, 1 when ready)
}

export interface ControlState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
}

export interface GameCallbacks {
  onScoreChange: (score: number, delta: number, label: string) => void;
  onVehicleChange: (vehicle: VehicleType) => void;
  onSpeedChange: (kmh: number) => void;
  onSteerModeChange?: (mode: SteerMode) => void;
  onWeatherChange?: (weather: WeatherMode) => void;
  onGearChange?: (gear: string) => void;
  onTrackChange?: (track: TrackId) => void;
  onNitroChange?: (status: NitroStatus) => void;
  onQualityChange?: (mode: QualityMode) => void;
  onLevelUp?: (level: number) => void;
}

/** CPU-side data for one instanced spark (no per-particle Mesh). */
interface SparkParticle {
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  startScale: number;
}

const TRACK_ATMOSPHERE: Record<TrackId, { bg: number; fog: number; hemiGround: number }> = {
  pradera: { bg: 0x6f9888, fog: 0x78a08e, hemiGround: 0x346432 },
  guajira: { bg: 0xb09878, fog: 0xb89d79, hemiGround: 0x8f663c },
  costa: { bg: 0x6ca2ad, fog: 0x79aeb8, hemiGround: 0x7b7454 },
};

const NITRO_ACTIVE_DURATION = 3.2;
const NITRO_COOLDOWN_DURATION = 4.2;

const VEHICLE_SPECS = {
  car: {
    maxSpeed: 30,
    maxReverse: -11,
    accel: 12.0,
    brakeDecel: 34,
    coastDrag: 9.5,
    turnRate: 2.05,
    leanMult: 0.08, // subtle gentle outward roll for car stability
    pitchAccel: -0.04,
    collisionRadius: 2.05,
    jumpBoost: 12.4,
    camDist: 12.2,
    camHeight: 5.8,
  },
  moto: {
    maxSpeed: 35,
    maxReverse: -10,
    accel: 15.0,
    brakeDecel: 38,
    coastDrag: 8.8,
    turnRate: 2.95,
    leanMult: -0.58, // deep MotoGP superbike lean INTO curves!
    pitchAccel: -0.4, // playful crisp wheelie on fast launch!
    collisionRadius: 1.45,
    jumpBoost: 14.0,
    camDist: 10.6,
    camHeight: 5.2,
  },
} as const;

// Pre-allocated vectors & dummy for zero per-frame GC
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _smoothedLookAt = new THREE.Vector3();
const _weatherDummy = new THREE.Object3D();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

/** Rough mobile / low-power device detection for quality presets. */
function detectMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua)) return true;
  // Touch + small screen is a strong signal for phones/tablets
  const touch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
  const small = Math.min(window.screen.width, window.screen.height) <= 900;
  return touch && small;
}

interface QualityProfile {
  pixelRatioCap: number;
  shadowMapSize: number;
  softShadows: boolean;
  environment: boolean;
  toneMapping: boolean;
  maxParticles: number;
  weatherDensity: number; // 0..1 multiplier for snow/bubble count at init
}

const QUALITY_PROFILES: Record<'high' | 'performance', QualityProfile> = {
  high: {
    pixelRatioCap: 2,
    shadowMapSize: 2048,
    softShadows: true,
    environment: true,
    toneMapping: true,
    maxParticles: 120,
    weatherDensity: 1,
  },
  performance: {
    pixelRatioCap: 1.25,
    shadowMapSize: 1024,
    softShadows: false,
    environment: false,
    toneMapping: false,
    maxParticles: 48,
    weatherDensity: 0.45,
  },
};

export class KidsDrivingEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private worldGroup: THREE.Group;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private sound: SoundEngine;
  private callbacks: GameCallbacks;
  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private quality: QualityMode = 'auto';

    // Control de mouse para vista (desktop)
    private mouseX = 0;
    private mouseY = 0;
    private mouseDown = false;
    private mouseSensitivity = 0.5;
    private yaw = 0; // rotación horizontal
    private pitch = 0; // rotación vertical
  private effectiveQuality: 'high' | 'performance' = 'high';
  private qualityProfile: QualityProfile = QUALITY_PROFILES.high;

  private maxParticles = 120;

  private textures: ReturnType<typeof createProceduralTextures>;
  private world: ReturnType<typeof buildWorld>;
  private carVisual: VehicleVisual;
  private motoVisual: VehicleVisual;
  private vehicleContainer: THREE.Group;

  private trackId: TrackId = 'guajira';
  private activeVehicle: VehicleType = 'car';
  private steerMode: SteerMode = 'auto';
  private autoLaneOffset = 0;
  private pos = new THREE.Vector3();
  private yaw = 0;
  private speed = 0;
  private velY = 0;
  private grounded = true;
  private wasOnRamp = false;
  private steerSmoothed = 0;
  private leanSmoothed = 0;
  private pitchSmoothed = 0;
  private bounceScale = 1;
  private lastBoingTime = 0;
  private score = 0;
  private lastReportedKmh = -1;
  private lastReportedGear = '';
  private weatherMode: WeatherMode = 'clear';

  // Nivel y progresión
  private level = 1;
  private experience = 0;
  private experienceToNextLevel = 100; // XP necesario para subir de nivel
  private starsCollected = 0;
  private coinsCollected = 0;
  private stuntsCompleted = 0;

  // Ciclo día/noche
  private timeOfDay = 0; // 0 = medianoche, 12 = mediodía, 24 = nuevo día
  private dayDuration = 120; // 2 minutos en segundos por ciclo completo
  private isDay = true;

  // Nitro / Turbo temporary speed burst state
  private nitroActiveTimer = 0;
  private nitroCooldownTimer = 0;
  private nitroParticleTimer = 0;
  private wasMotoWheelie = false;
  private lastNitroProgressStep = -1;
  private lastNitroActive = false;
  private lastNitroReady = true;
  private lastAnimalSoundAt = -10;
  private lastBirdSoundAt = -10;

  private controls: ControlState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
  };

  // Instanced spark particles (single draw call)
  private particles: SparkParticle[] = [];
  private particleFree: number[] = [];
  private particleMesh!: THREE.InstancedMesh;
  private particleGeo: THREE.OctahedronGeometry;
  private particleMat!: THREE.MeshBasicMaterial;
  private particleColors = [0xeab308, 0xe05257, 0x3898c8, 0x6ba829, 0x916ab8, 0xdbe4ee];
  private nitroColors = [0xff5e1a, 0xfacc15, 0x38bdf8, 0xc084fc, 0x4ade80, 0xf43f5e];
  private _particleDummy = new THREE.Object3D();
  private _particleColor = new THREE.Color();
  private particleCountActive = 0;

  private smokePuffs: SmokePuff[] = [];
  private smokeGeo: THREE.DodecahedronGeometry;
  private smokeTimer = 0;

  // Instanced soft weather systems (Snowflakes & Floating Bubbles)
  private snowMesh!: THREE.InstancedMesh;
  private snowData: { ox: number; y: number; oz: number; vy: number; sway: number; phase: number; sc: number }[] = [];
  private bubbleMesh!: THREE.InstancedMesh;
  private bubbleData: { ox: number; y: number; oz: number; vy: number; phase: number; sc: number }[] = [];

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: GameCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.sound = new SoundEngine();
    this.isSoftwareGl = detectSoftwareGl();
    this.isMobile = detectMobileDevice();

    // Resolve initial quality (auto → performance on software GL / mobile)
    this.effectiveQuality =
      this.isSoftwareGl || this.isMobile ? 'performance' : 'high';
    this.qualityProfile = QUALITY_PROFILES[this.effectiveQuality];
    this.maxParticles = this.qualityProfile.maxParticles; // 128 particles max

    // Renderer configured per modern PBR + software WebGL standards
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.effectiveQuality === 'high',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.applyToneMapping();
    this.applyPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = this.qualityProfile.softShadows
      ? THREE.PCFSoftShadowMap
      : THREE.PCFShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Post-processing pipeline: Bloom + Haze + Color Grading
    this.composer = new EffectComposer(this.renderer);
    this.composer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    // Render pass - renders the whole scene
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // Bloom pass - cinematic glow
    this.bloomPass = new BloomPass({
      strength: this.qualityProfile.bloomStrength || 0.8,
      kernelSize: BloomPass.KernelSize.LARGE,
      luminanceThreshold: 0.6,
      luminanceSmoothing: 0.86,
    });
    this.composer.addPass(this.bloomPass);

    // Haze pass - subtle atmosphere depth
    this.hazePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        cameraNear: { value: this.camera.near },
        cameraFar: { value: this.camera.far },
        hazeColor: { value: new THREE.Color(0x2a4b5c) },
        hazeDensity: { value: this.qualityProfile.hazeDensity || 0.015 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform float hazeDensity;
        uniform vec3 hazeColor;
        varying vec2 vUv;
        void main() {
          vec4 color = texture2D(tDiffuse, vUv);
          float haze = 1.0 - exp(-hazeDensity * 0.02);
          color = mix(color, vec4(hazeColor, 1.0), haze);
          gl_FragColor = color;
        }
      `,
    });
    this.composer.addPass(this.hazePass);

    // Color grading pass - overall tone
    this.colorGradingPass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        exposure: { value: this.qualityProfile.exposure || 1.0 },
        contrast: { value: this.qualityProfile.contrast || 1.1 },
        saturation: { value: this.qualityProfile.saturation || 1.0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform float exposure;
        uniform float contrast;
        uniform float saturation;
        varying vec2 vUv;
        void main() {
          vec4 color = texture2D(tDiffuse, vUv);
          color.a = 1.0;
          color.rgb = pow(color.rgb, vec3(0.678 / 1.0)); // exposure
          color.rgb = mix(vec3(0.5), color.rgb, 0.5 * (contrast - 1.0) + 0.5);
          color.rgb = vec3(
            0.33 * color.rgb.g + 0.67 * color.rgb.b,
            0.33 * color.rgb.r + 0.67 * color.rgb.g,
            0.33 * color.rgb.b + 0.67 * color.rgb.r
          ) * saturation + color.rgb * (1.0 - saturation);
          gl_FragColor = color;
        }
      `,
    });
    this.composer.addPass(this.colorGradingPass);

    // Scene + soft misty nature horizon fog (zero glare)
    const atmo = TRACK_ATMOSPHERE[this.trackId];
    this.scene = new THREE.Scene();

    // Post-processing pipeline: Bloom + Haze + Color Grading
    this.composer = new EffectComposer(this.renderer);
    this.composer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    // Render pass - renders the whole scene
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // Bloom pass - cinematic glow
    this.bloomPass = new BloomPass({
      strength: this.qualityProfile.bloomStrength || 0.8,
      kernelSize: BloomPass.KernelSize.LARGE,
      luminanceThreshold: 0.6,
      luminanceSmoothing: 0.86,
    });
    this.composer.addPass(this.bloomPass);

    // Haze pass - subtle atmosphere depth
    this.hazePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        cameraNear: { value: this.camera.near },
        cameraFar: { value: this.camera.far },
        hazeColor: { value: new THREE.Color(0x2a4b5c) },
        hazeDensity: { value: this.qualityProfile.hazeDensity || 0.015 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform float hazeDensity;
        uniform vec3 hazeColor;
        varying vec2 vUv;
        void main() {
          vec4 color = texture2D(tDiffuse, vUv);
          float haze = 1.0 - exp(-hazeDensity * 0.02);
          color = mix(color, vec4(hazeColor, 1.0), haze);
          gl_FragColor = color;
        }
      `,
    });
    this.composer.addPass(this.hazePass);

    // Color grading pass - overall tone
    this.colorGradingPass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        exposure: { value: this.qualityProfile.exposure || 1.0 },
        contrast: { value: this.qualityProfile.contrast || 1.1 },
        saturation: { value: this.qualityProfile.saturation || 1.0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform float exposure;
        uniform float contrast;
        uniform float saturation;
        varying vec2 vUv;
        void main() {
          vec4 color = texture2D(tDiffuse, vUv);
          color.a = 1.0;
          color.rgb = pow(color.rgb, vec3(0.678 / 1.0)); // exposure
          color.rgb = mix(vec3(0.5), color.rgb, 0.5 * (contrast - 1.0) + 0.5);
          color.rgb = vec3(
            0.33 * color.rgb.g + 0.67 * color.rgb.b,
            0.33 * color.rgb.r + 0.67 * color.rgb.g,
            0.33 * color.rgb.b + 0.67 * color.rgb.r
          ) * saturation + color.rgb * (1.0 - saturation);
          gl_FragColor = color;
        }
      `,
    });
    this.composer.addPass(this.colorGradingPass);

    this.scene.background = new THREE.Color(atmo.bg);
    this.scene.fog = new THREE.Fog(atmo.fog, 110, 275);

    // Soft ambient reflection (very low intensity so nothing looks glossy/shiny)
    if (this.qualityProfile.environment) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environmentIntensity = 0.22;
      pmrem.dispose();
    } else {
      this.scene.environment = null;
      this.scene.environmentIntensity = 0;
    }

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.3, 460);

    // Crisp, gentle daylight rig with clear readable ground shadows
    this.hemiLight = new THREE.HemisphereLight(0x88b4c4, atmo.hemiGround, 0.44);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 0.96);
    this.sunLight.position.set(48, 52, 36);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowSize = this.isSoftwareGl ? 0 : this.qualityProfile.shadowMapSize;
    this.sunLight.shadow.mapSize.width = shadowSize;
    this.sunLight.shadow.mapSize.height = shadowSize;
    const d = 40;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 190;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x88ab9c, 0.16);
    rimLight.position.set(-50, 40, -60);
    this.scene.add(rimLight);

    // Textures (adaptive resolution + lazy track packs) & world
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso, this.effectiveQuality);
    this.textures.ensureTrack(this.trackId);
    // Optional KTX2: replace procedural albedos when public/textures/*.ktx2 exist
    void initKTX2Loader(this.renderer)
      .then(() => enhanceTexturesWithKTX2(this.textures, maxAniso, this.worldGroup))
      .catch(() => {
        /* transcoder optional — procedural stays active */
      });
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.world = buildWorld(this.worldGroup, this.textures, this.trackId);

    // Build both detailed procedural vehicles inside a shared container
    this.vehicleContainer = new THREE.Group();
    this.carVisual = buildCarModel(this.textures.contactShadow);
    this.motoVisual = buildMotoModel(this.textures.contactShadow);
    this.motoVisual.root.visible = false;
    this.vehicleContainer.add(this.carVisual.root, this.motoVisual.root);
    this.scene.add(this.vehicleContainer);

    // Shared particle geometries + instanced spark pool
    this.particleGeo = new THREE.OctahedronGeometry(0.28, 0);
    this.smokeGeo = new THREE.DodecahedronGeometry(0.36, 1);
    this.initParticleSystem();

    // Instanced soft snowflakes & decorative floating bubbles
    this.initWeatherSystems();

    // Initialize at start position facing along the wide straight track
    this.pos.copy(this.world.startPosition);
    this.yaw = this.world.startYaw;
    this.vehicleContainer.position.copy(this.pos);
    this.vehicleContainer.rotation.y = this.yaw;
    this.snapCameraImmediate();

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event listeners
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('mousedown', (e) => {
      this.mouseDown = true;
    });
    window.addEventListener('mouseup', (e) => {
      this.mouseDown = false;
    });
    window.addEventListener('mousemove', (e) => {
      if (this.mouseDown) {
        this.mouseX = e.clientX;
        this.mouseY = e.clientY;
      }
    });
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);

    // Start loop
    this.clock.start();
    this.tick();
  }

  public unlockAudio(): void {
    this.sound.unlock();
  }

  public setSoundEnabled(on: boolean): void {
    this.sound.setSoundEnabled(on);
  }

  public setMusicEnabled(on: boolean): void {
    this.sound.setMusicEnabled(on);
  }

  public setControl(key: keyof ControlState, active: boolean): void {
    if (active) this.sound.unlock();
    this.controls[key] = active;
  }

  public activateNitro(): boolean {
    this.sound.unlock();
    if (this.nitroActiveTimer > 0 || this.nitroCooldownTimer > 0) return false;
    this.nitroActiveTimer = NITRO_ACTIVE_DURATION;
    this.nitroCooldownTimer = 0;
    this.nitroParticleTimer = 0;
    this.speed = Math.max(this.speed, 13.5);
    this.bounceScale = 1.16;
    this.sound.playNitro();
    this.spawnBurst(this.pos.x, this.pos.y + 0.9, this.pos.z, 18, 0xff7722);
    this.emitNitroStatus(true);
    return true;
  }

  private emitNitroStatus(force = false): void {
    const active = this.nitroActiveTimer > 0;
    const ready = !active && this.nitroCooldownTimer <= 0;
    let progress = 1;
    if (active) {
      progress = Math.max(0, Math.min(1, this.nitroActiveTimer / NITRO_ACTIVE_DURATION));
    } else if (this.nitroCooldownTimer > 0) {
      progress = Math.max(0, Math.min(1, 1 - this.nitroCooldownTimer / NITRO_COOLDOWN_DURATION));
    }
    const step = Math.round(progress * 40);
    if (force || active !== this.lastNitroActive || ready !== this.lastNitroReady || step !== this.lastNitroProgressStep) {
      this.lastNitroActive = active;
      this.lastNitroReady = ready;
      this.lastNitroProgressStep = step;
      this.callbacks.onNitroChange?.({ active, ready, progress });
    }
  }

  public setTrack(trackId: TrackId): void {
    this.sound.unlock();
    if (this.trackId === trackId) return;
    this.trackId = trackId;

    // Dispose old world geometry & materials (preserving shared textures)
    this.worldGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
    this.worldGroup.clear();

    // Clear active bursts & smoke (instanced sparks recycled into free list)
    for (let i = 0; i < this.particles.length; i++) {
      if (this.particles[i].active) this.freeParticle(i);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    for (const sp of this.smokePuffs) {
      this.scene.remove(sp.mesh);
      sp.mat.dispose();
    }
    this.smokePuffs = [];

    // Update biome atmosphere colors
    const atmo = TRACK_ATMOSPHERE[trackId];
    (this.scene.background as THREE.Color).setHex(atmo.bg);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(atmo.fog);
    }
    this.hemiLight.groundColor.setHex(atmo.hemiGround);

    // Ensure track-specific textures exist (lazy), then rebuild world
    this.textures.ensureTrack(trackId);
    this.world = buildWorld(this.worldGroup, this.textures, trackId);

    // Place player cleanly at new track starting grid
    this.pos.copy(this.world.startPosition);
    this.yaw = this.world.startYaw;
    this.speed = 0;
    this.velY = 0;
    this.grounded = true;
    this.wasOnRamp = false;
    this.autoLaneOffset = 0;
    this.leanSmoothed = 0;
    this.pitchSmoothed = 0;
    this.nitroActiveTimer = 0;
    this.nitroCooldownTimer = 0;
    this.emitNitroStatus(true);
    this.vehicleContainer.position.copy(this.pos);
    this.vehicleContainer.rotation.y = this.yaw;
    this.snapCameraImmediate();
    this.sound.playReset();
    this.callbacks.onTrackChange?.(trackId);
  }

  public getTrack(): TrackId {
    return this.trackId;
  }

  public setSteerMode(mode: SteerMode): void {
    this.sound.unlock();
    if (this.steerMode === mode) return;
    this.steerMode = mode;
    this.autoLaneOffset = 0;
    this.sound.playSwitch(mode === 'auto' ? 'car' : 'moto');
    this.callbacks.onSteerModeChange?.(mode);
  }

  public getSteerMode(): SteerMode {
    return this.steerMode;
  }

  public setWeatherMode(mode: WeatherMode): void {
    this.sound.unlock();
    if (this.weatherMode === mode) return;
    this.weatherMode = mode;
    this.snowMesh.visible = mode === 'snow';
    this.bubbleMesh.visible = mode === 'bubbles';
    this.sound.playSwitch(mode === 'bubbles' ? 'moto' : 'car');
    this.callbacks.onWeatherChange?.(mode);
  }

  public getWeatherMode(): WeatherMode {
    return this.weatherMode;
  }

  public setVehicle(type: VehicleType): void {
    this.sound.unlock();
    if (this.activeVehicle === type) return;
    this.activeVehicle = type;
    this.carVisual.root.visible = type === 'car';
    this.motoVisual.root.visible = type === 'moto';
    this.bounceScale = 1.2;
    this.spawnBurst(this.pos.x, this.pos.y + 1.4, this.pos.z, 14);
    this.sound.playSwitch(type);
    this.callbacks.onVehicleChange(type);
  }

  public resetPosition(): void {
    this.sound.unlock();
    this.pos.copy(this.world.startPosition);
    this.yaw = this.world.startYaw;
    this.speed = 0;
    this.velY = 0;
    this.grounded = true;
    this.wasOnRamp = false;
    this.leanSmoothed = 0;
    this.pitchSmoothed = 0;
    this.bounceScale = 1.18;
    this.nitroActiveTimer = 0;
    this.nitroCooldownTimer = 0;
    this.emitNitroStatus(true);
    this.vehicleContainer.position.copy(this.pos);
    this.vehicleContainer.rotation.y = this.yaw;
    this.snapCameraImmediate();
    this.spawnBurst(this.pos.x, this.pos.y + 1.5, this.pos.z, 12);
    this.sound.playReset();
  }

  private snapCameraImmediate(): void {
    const spec = VEHICLE_SPECS[this.activeVehicle];
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    this.camera.position.set(
      this.pos.x - fx * spec.camDist,
      this.pos.y + spec.camHeight,
      this.pos.z - fz * spec.camDist
    );
    _smoothedLookAt.set(
      this.pos.x + fx * 6.0,
      this.pos.y + 1.6,
      this.pos.z + fz * 6.0
    );
    this.camera.lookAt(_smoothedLookAt);
  }

  private initParticleSystem(): void {
    const capacity = 128;
    this.particleMat = new THREE.MeshBasicMaterial();
    this.particleMesh = new THREE.InstancedMesh(this.particleGeo, this.particleMat, capacity);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.count = capacity;
    this.scene.add(this.particleMesh);

    this.particles = [];
    this.particleFree = [];
    for (let i = 0; i < capacity; i++) {
      this.particles.push({
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
      });
      this.particleFree.push(i);
      this._particleDummy.position.set(0, -9999, 0);
      this._particleDummy.scale.setScalar(0.001);
      this._particleDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._particleDummy.matrix);
      this._particleColor.setRGB(0, 0, 0);
      this.particleMesh.setColorAt(i, this._particleColor);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.particleCountActive = 0;
  }

  private allocParticle(): number {
    if (this.particleFree.length === 0) return -1;
    return this.particleFree.pop()!;
  }

  private freeParticle(idx: number): void {
    const p = this.particles[idx];
    if (!p || !p.active) return;
    p.active = false;
    this.particleCountActive = Math.max(0, this.particleCountActive - 1);
    this._particleDummy.position.set(0, -9999, 0);
    this._particleDummy.scale.setScalar(0.001);
    this._particleDummy.updateMatrix();
    this.particleMesh.setMatrixAt(idx, this._particleDummy.matrix);
    this.particleFree.push(idx);
  }

  private spawnBurst(x: number, y: number, z: number, count: number, primaryColor?: number): void {
    const budget = Math.max(0, this.maxParticles - this.particleCountActive);
    const toSpawn = Math.min(count, budget, this.particleFree.length);
    if (toSpawn <= 0) return;

    for (let i = 0; i < toSpawn; i++) {
      const idx = this.allocParticle();
      if (idx < 0) break;
      const color =
        primaryColor !== undefined && i % 2 === 0
          ? primaryColor
          : this.particleColors[i % this.particleColors.length];
      const angle = (i / toSpawn) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 4 + Math.random() * 6.5;
      const p = this.particles[idx];
      p.active = true;
      p.vx = Math.cos(angle) * spd;
      p.vy = 4.5 + Math.random() * 5.5;
      p.vz = Math.sin(angle) * spd;
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.35;
      p.scale = 1;
      this.particleCountActive++;

      this._particleDummy.position.set(x, y, z);
      this._particleDummy.scale.setScalar(1);
      this._particleDummy.rotation.set(Math.random(), Math.random(), Math.random());
      this._particleDummy.updateMatrix();
      this.particleMesh.setMatrixAt(idx, this._particleDummy.matrix);
      this._particleColor.setHex(color);
      this.particleMesh.setColorAt(idx, this._particleColor);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private spawnNitroParticles(fx: number, fz: number): void {
    if (this.particleCountActive >= this.maxParticles - 4) return;

    const rx = fz;
    const rz = -fx;
    const offsets = this.activeVehicle === 'car' ? [-0.62, 0.62] : [0];
    const rearDist = this.activeVehicle === 'car' ? 2.15 : 1.38;
    const perSide = this.effectiveQuality === 'performance' ? 1 : 2;

    for (const sideX of offsets) {
      for (let n = 0; n < perSide; n++) {
        const idx = this.allocParticle();
        if (idx < 0) return;
        const color = this.nitroColors[Math.floor(Math.random() * this.nitroColors.length)];
        const px = this.pos.x - fx * rearDist + rx * sideX + (Math.random() - 0.5) * 0.25;
        const pz = this.pos.z - fz * rearDist + rz * sideX + (Math.random() - 0.5) * 0.25;
        const py = this.pos.y + 0.42 + Math.random() * 0.22;
        const p = this.particles[idx];
        p.active = true;
        p.vx = -fx * (8 + Math.random() * 7) + (Math.random() - 0.5) * 3.5;
        p.vy = 1.4 + Math.random() * 2.8;
        p.vz = -fz * (8 + Math.random() * 7) + (Math.random() - 0.5) * 3.5;
        p.life = 0;
        p.maxLife = 0.32 + Math.random() * 0.2;
        p.scale = 1.25 + Math.random() * 0.55;
        this.particleCountActive++;

        this._particleDummy.position.set(px, py, pz);
        this._particleDummy.scale.setScalar(p.scale);
        this._particleDummy.rotation.set(0, 0, 0);
        this._particleDummy.updateMatrix();
        this.particleMesh.setMatrixAt(idx, this._particleDummy.matrix);
        this._particleColor.setHex(color);
        this.particleMesh.setColorAt(idx, this._particleColor);
      }
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyPixelRatio();
  };

  private applyPixelRatio(): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const cap = this.qualityProfile.pixelRatioCap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  private applyToneMapping(): void {
    if (this.qualityProfile.toneMapping) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 0.76;
    } else {
      this.renderer.toneMapping = THREE.NoToneMapping;
      this.renderer.toneMappingExposure = 1;
    }
  }

  /** Public API: switch quality / performance mode at runtime. */
  public setQualityMode(mode: QualityMode): void {
    this.qualityMode = mode;
    let next: 'high' | 'performance';
    if (mode === 'auto') {
      next = this.isSoftwareGl || this.isMobile ? 'performance' : 'high';
    } else {
      next = mode;
    }
    if (next === this.effectiveQuality && mode !== 'auto') {
      // still notify UI
      this.callbacks.onQualityChange?.(mode);
    console.log(`Quality mode changed to: ${mode} (effective: ${next})`);
      return;
    }
    this.effectiveQuality = next;
    this.qualityProfile = QUALITY_PROFILES[next];
    this.maxParticles = this.qualityProfile.maxParticles;

    // Pixel ratio
    this.applyPixelRatio();

    // Shadows
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = this.qualityProfile.softShadows
        ? THREE.PCFSoftShadowMap
        : THREE.PCFShadowMap;
      this.sunLight.castShadow = true;
      const size = this.qualityProfile.shadowMapSize;
      this.sunLight.shadow.mapSize.set(size, size);
      this.sunLight.shadow.map?.dispose();
      // force rebuild on next frame
      this.sunLight.shadow.needsUpdate = true;
    }

    // Tone mapping
    this.applyToneMapping();

    // Environment map (expensive)
    if (this.qualityProfile.environment && !this.scene.environment) {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environmentIntensity = 0.22;
      pmrem.dispose();
    } else if (!this.qualityProfile.environment) {
      this.scene.environment = null;
      this.scene.environmentIntensity = 0;
    }

    // Weather density: hide extra instances by scaling count via visible range
    // (snow/bubble meshes stay; updateWeather already respects visibility flags)
    if (this.snowMesh) {
      this.snowMesh.count = Math.max(
        8,
        Math.floor(this.snowData.length * this.qualityProfile.weatherDensity)
      );
    }
    if (this.bubbleMesh) {
      this.bubbleMesh.count = Math.max(
        8,
        Math.floor(this.bubbleData.length * this.qualityProfile.weatherDensity)
      );
    }

    this.callbacks.onQualityChange?.(mode);
  }

  public getQualityMode(): QualityMode {
    return this.qualityMode;
  }

  public getEffectiveQuality(): 'high' | 'performance' {
    return this.effectiveQuality;
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private afterDraw(cb: () => void): void {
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

  private tick = (): void => {
    if (this.disposed) return;

    const rawDelta = this.clock.getDelta();
    const dt = Math.min(rawDelta, 0.05);
    const elapsed = this.clock.elapsedTime;

    this.updatePhysics(dt, elapsed);
    this.updateWorldAnimations(dt, elapsed);
    this.updateWeather(dt, elapsed);
    this.updateParticles(dt);
    this.updateCamera(dt);
    this.updateTime(dt);

    this.sunLight.position.set(this.pos.x + 48, 52, this.pos.z + 36);
    this.sunLight.target.position.set(this.pos.x, 0, this.pos.z);

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updatePhysics(dt: number, elapsed: number): void {
    const spec = VEHICLE_SPECS[this.activeVehicle];
    const visual = this.activeVehicle === 'car' ? this.carVisual : this.motoVisual;

    // 0. Update Nitro / Turbo Timers
    if (this.nitroActiveTimer > 0) {
      this.nitroActiveTimer = Math.max(0, this.nitroActiveTimer - dt);
      if (this.nitroActiveTimer === 0) {
        this.nitroCooldownTimer = NITRO_COOLDOWN_DURATION;
      }
    } else if (this.nitroCooldownTimer > 0) {
      this.nitroCooldownTimer = Math.max(0, this.nitroCooldownTimer - dt);
    }
    this.emitNitroStatus();

    const isNitro = this.nitroActiveTimer > 0 && !this.controls.backward;
    const effectiveMaxSpeed = isNitro ? spec.maxSpeed * 1.42 : spec.maxSpeed;
    const effectiveAccel = isNitro ? spec.accel * 2.15 : spec.accel;
    const gasActive = this.controls.forward || isNitro;

    // 1. Acceleration / Braking / Coasting
    if (this.controls.backward) {
      this.speed -= (this.speed > 0 ? spec.brakeDecel : spec.accel * 0.72) * dt;
    } else if (gasActive) {
      this.speed += (this.speed < 0 ? spec.brakeDecel : effectiveAccel) * dt;
    } else {
      if (Math.abs(this.speed) < 0.25) {
        this.speed = 0;
      } else {
        this.speed -= Math.sign(this.speed) * spec.coastDrag * dt;
      }
    }
    // Smooth bleed-down if coming off Nitro boost back toward normal maxSpeed
    if (!isNitro && this.speed > spec.maxSpeed) {
      this.speed = Math.max(spec.maxSpeed, this.speed - spec.coastDrag * 0.9 * dt);
    }
    this.speed = THREE.MathUtils.clamp(this.speed, spec.maxReverse, effectiveMaxSpeed);

    // 2. Steering
    const reverseFlip = this.speed < -0.5 ? -1 : 1;
    let steerInput = (this.controls.left ? 1 : 0) - (this.controls.right ? 1 : 0);

    if (this.steerMode === 'auto') {
      const targetLane = steerInput * -3.0;
      this.autoLaneOffset = THREE.MathUtils.damp(this.autoLaneOffset, targetLane, 4.5, dt);

      const reversing = this.speed < -0.25;
      const lookAheadDist = reversing
        ? -(9.5 + Math.abs(this.speed) * 0.25)
        : 10.5 + Math.max(0, this.speed) * 0.42;
      const guide = this.world.getTrackGuidePoint(this.pos.x, this.pos.z, lookAheadDist, this.autoLaneOffset);

      const desiredYaw = reversing
        ? Math.atan2(this.pos.x - guide.x, this.pos.z - guide.z)
        : Math.atan2(guide.x - this.pos.x, guide.z - this.pos.z);

      const err = Math.atan2(Math.sin(desiredYaw - this.yaw), Math.cos(desiredYaw - this.yaw));
      const airScale = this.grounded ? 1 : 0.35;
      steerInput = THREE.MathUtils.clamp((err / 0.44) * reverseFlip, -1, 1) * airScale;
    }

    this.steerSmoothed = THREE.MathUtils.damp(this.steerSmoothed, steerInput, this.steerMode === 'auto' ? 12 : 10, dt);

    const speedFactor = 0.42 + 0.58 * Math.min(1, Math.abs(this.speed) / 8);
    const autoTurnBoost = this.steerMode === 'auto' ? 1.18 : 1.0;
    if (Math.abs(this.speed) > 0.15 || gasActive || this.controls.backward) {
      this.yaw += this.steerSmoothed * spec.turnRate * autoTurnBoost * speedFactor * reverseFlip * dt;
    }

    // 3. Move forward along heading
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    this.pos.x += fx * this.speed * dt;
    this.pos.z += fz * this.speed * dt;

    // 4. Ramps, Jumps & Gravity
    const groundInfo = this.world.getGroundHeight(this.pos.x, this.pos.z);

    if (this.grounded) {
      if (groundInfo.onRamp) {
        this.pos.y = groundInfo.y;
        this.wasOnRamp = true;
        if (groundInfo.rampLaunchBoost > 0 && this.speed > 9) {
          const launchStrength = spec.jumpBoost * Math.min(1.28, Math.abs(this.speed) / 22);
          this.velY = launchStrength;
          this.grounded = false;
          this.wasOnRamp = false;
          this.sound.playJump();
        }
      } else if (this.wasOnRamp) {
        this.wasOnRamp = false;
        if (this.speed > 7 && this.pos.y > 0.6) {
          this.velY = Math.max(this.velY, spec.jumpBoost * Math.min(1.22, Math.abs(this.speed) / 22));
          this.grounded = false;
          this.sound.playJump();
        } else {
          this.grounded = false;
        }
      } else {
        this.pos.y = groundInfo.y;
      }
    } else {
      this.velY -= 26.0 * dt;
      this.pos.y += this.velY * dt;
      if (this.pos.y <= groundInfo.y) {
        this.pos.y = groundInfo.y;
        if (this.velY < -6) {
          this.bounceScale = 0.88;
          this.spawnBurst(this.pos.x, this.pos.y + 0.3, this.pos.z, 6);
        }
        this.velY = 0;
        this.grounded = true;
      }
    }

    // 5. Smart Anti-Stuck Collisions: Deflect smoothly toward open side
    for (let i = 0; i < this.world.obstacles.length; i++) {
      const obs = this.world.obstacles[i];
      const dx = this.pos.x - obs.x;
      const dz = this.pos.z - obs.z;
      const minDist = obs.radius + spec.collisionRadius;
      const d2 = dx * dx + dz * dz;
      if (d2 < minDist * minDist && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const nz = dz / d;

        const curFx = Math.sin(this.yaw);
        const curFz = Math.cos(this.yaw);

        const t1x = -nz;
        const t1z = nx;
        const dotT1 = curFx * t1x + curFz * t1z;
        const sideSign = dotT1 >= 0 ? 1 : -1;
        const tx = t1x * sideSign;
        const tz = t1z * sideSign;

        this.pos.x = obs.x + nx * (minDist + 0.34) + tx * 0.55;
        this.pos.z = obs.z + nz * (minDist + 0.34) + tz * 0.55;

        const escX = nx * 0.45 + tx * 0.89;
        const escZ = nz * 0.45 + tz * 0.89;
        const escapeYaw = Math.atan2(escX, escZ);
        let yawDiff = escapeYaw - this.yaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

        const impactHeadOn = -(curFx * nx + curFz * nz);
        this.yaw += THREE.MathUtils.clamp(yawDiff * (impactHeadOn > 0.5 ? 0.58 : 0.38), -0.68, 0.68);

        if (impactHeadOn > 0.68) {
          this.speed = -Math.sign(this.speed || 1) * Math.max(4.5, Math.abs(this.speed) * 0.36);
        } else {
          this.speed = Math.sign(this.speed || 1) * Math.max(5.5, Math.abs(this.speed) * 0.64);
        }

        if (this.grounded) {
          this.velY = 3.2;
          this.grounded = false;
        }
        this.bounceScale = 1.14;
        if (elapsed - this.lastBoingTime > 0.35) {
          this.lastBoingTime = elapsed;
          this.sound.playBoing();
          this.spawnBurst(this.pos.x, this.pos.y + 1.0, this.pos.z, 6);
        }
      }
    }

    // 6. Soft Elastic Outer Fence Boundary
    const distFromCenter = Math.hypot(this.pos.x, this.pos.z);
    const maxR = this.world.boundaryRadius - spec.collisionRadius;
    if (distFromCenter > maxR) {
      const nx = this.pos.x / distFromCenter;
      const nz = this.pos.z / distFromCenter;
      const curFx = Math.sin(this.yaw);
      const curFz = Math.cos(this.yaw);

      const t1x = -nz;
      const t1z = nx;
      const sideSign = curFx * t1x + curFz * t1z >= 0 ? 1 : -1;
      const escX = -nx * 0.62 + t1x * sideSign * 0.78;
      const escZ = -nz * 0.62 + t1z * sideSign * 0.78;

      this.pos.x = nx * (maxR - 0.45);
      this.pos.z = nz * (maxR - 0.45);

      const inwardYaw = Math.atan2(escX, escZ);
      let diff = inwardYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += THREE.MathUtils.clamp(diff * 0.48, -0.65, 0.65);

      this.speed = Math.sign(this.speed || 1) * Math.max(5.2, Math.abs(this.speed) * 0.55);

      if (elapsed - this.lastBoingTime > 0.4) {
        this.lastBoingTime = elapsed;
        this.sound.playBoing();
      }
    }

    // 7. Visual Vehicle Transforms (MotoGP corner hang-off + ultra-realistic Full Nitro Wheelie!)
    this.vehicleContainer.position.copy(this.pos);
    this.vehicleContainer.rotation.y = this.yaw;

    const speedRatio = Math.min(1, Math.abs(this.speed) / 11);
    const targetLean = this.steerSmoothed * spec.leanMult * speedRatio * reverseFlip;
    this.leanSmoothed = THREE.MathUtils.damp(this.leanSmoothed, targetLean, 9.5, dt);

    let targetPitch = 0;
    if (groundInfo.onRamp && this.grounded) {
      targetPitch = -0.22;
    } else if (!this.grounded) {
      targetPitch = THREE.MathUtils.clamp(-this.velY * 0.032, -0.35, 0.25);
    } else if (this.activeVehicle === 'moto' && isNitro && this.speed >= 0) {
      // Realistic 3-phase Full-Nitro Moto Wheelie: snap up -> balance-point micro-modulation -> controlled set-down
      const nitroElapsed = NITRO_ACTIVE_DURATION - this.nitroActiveTimer;
      const snapUp = 1 - Math.pow(Math.max(0, 1 - nitroElapsed / 0.34), 2.5);
      const setDown = this.nitroActiveTimer < 0.45 ? 0.38 + 0.62 * (this.nitroActiveTimer / 0.45) : 1.0;
      const steerDrop = 1 - Math.min(0.36, Math.abs(this.steerSmoothed) * 0.32);
      const balanceWave = Math.sin(elapsed * 6.8) * 0.048 + Math.sin(elapsed * 12.4) * 0.022;
      targetPitch = -(0.78 * snapUp * setDown * steerDrop + balanceWave * snapUp);
    } else if (this.activeVehicle === 'moto' && gasActive && this.speed >= 0 && this.speed < 19.5) {
      // Punchy launch wheelie ("picar la moto") on fast takeoff
      const launchWindow =
        this.speed < 12
          ? Math.min(1, (this.speed + 2.5) / 8.5)
          : Math.max(0, 1 - (this.speed - 12) / 7.5);
      targetPitch = spec.pitchAccel * launchWindow;
    } else if (this.controls.backward && this.speed > 1.8) {
      // Realistic front fork / suspension dive when braking hard
      targetPitch = this.activeVehicle === 'moto' ? 0.12 : 0.06;
    } else if ((gasActive && this.speed > 0 && this.speed < 14) || isNitro) {
      targetPitch = spec.pitchAccel * (isNitro ? 1.5 : 1.0);
    }

    const pitchLambda = this.activeVehicle === 'moto' && isNitro ? 12.5 : 9.5;
    this.pitchSmoothed = THREE.MathUtils.damp(this.pitchSmoothed, targetPitch, pitchLambda, dt);

    // Trigger realistic front-fork landing suspension compress when front tire touches back down from wheelie
    const isWheelieNow = this.activeVehicle === 'moto' && this.grounded && this.pitchSmoothed < -0.36;
    if (this.wasMotoWheelie && !isWheelieNow && this.grounded && this.pitchSmoothed > -0.22) {
      this.bounceScale = 0.89;
      this.spawnBurst(this.pos.x + fx * 1.15, this.pos.y + 0.15, this.pos.z + fz * 1.15, 5, 0xdce2e8);
    }
    this.wasMotoWheelie = isWheelieNow || (this.wasMotoWheelie && this.pitchSmoothed < -0.2);

    visual.bodyTilt.rotation.z = this.leanSmoothed;
    visual.bodyTilt.rotation.x = this.pitchSmoothed;

    // Exact rear-axle pivot kinematics so the rear tire stays locked cleanly on the asphalt during 45°+ wheelies!
    if (this.activeVehicle === 'moto' && this.grounded && this.pitchSmoothed < -0.005) {
      const theta = -this.pitchSmoothed;
      visual.bodyTilt.position.y = 0.5 * (1 - Math.cos(theta)) + 1.06 * Math.sin(theta);
      visual.bodyTilt.position.z = 0.5 * Math.sin(theta) + 1.06 * (Math.cos(theta) - 1);
    } else if (this.activeVehicle === 'moto' && this.grounded && this.pitchSmoothed > 0.005) {
      visual.bodyTilt.position.y = -Math.sin(this.pitchSmoothed) * 0.28;
      visual.bodyTilt.position.z = 0;
    } else {
      visual.bodyTilt.position.y = 0;
      visual.bodyTilt.position.z = 0;
    }

    // Dynamic MotoGP rider hang-off posture, wheelie counter-lean balance & inside knee-out
    if (this.activeVehicle === 'moto' && visual.riderPivot) {
      const leanNorm = THREE.MathUtils.clamp(-this.leanSmoothed / 0.58, -1, 1);
      const wheelieAmt = THREE.MathUtils.clamp((-this.pitchSmoothed - 0.06) / 0.72, 0, 1);
      const balanceCounterLean = wheelieAmt * 0.34 + Math.sin(elapsed * 6.8) * 0.025 * wheelieAmt;
      visual.riderPivot.position.x = leanNorm * 0.24;
      visual.riderPivot.position.y = 1.24 - Math.abs(leanNorm) * 0.08 + wheelieAmt * 0.05;
      visual.riderPivot.position.z = -0.18 - wheelieAmt * 0.14;
      visual.riderPivot.rotation.z = -leanNorm * 0.24;
      visual.riderPivot.rotation.y = leanNorm * 0.22;
      visual.riderPivot.rotation.x = balanceCounterLean;

      if (visual.leftKneePivot && visual.rightKneePivot) {
        const leftOpen = Math.max(0, leanNorm);
        const rightOpen = Math.max(0, -leanNorm);
        visual.leftKneePivot.rotation.z = -leftOpen * 0.42;
        visual.leftKneePivot.position.x = 0.24 + leftOpen * 0.12;
        visual.rightKneePivot.rotation.z = rightOpen * 0.42;
        visual.rightKneePivot.position.x = -0.24 - rightOpen * 0.12;
      }
    }

    this.bounceScale = THREE.MathUtils.damp(this.bounceScale, 1.0, 12, dt);
    const invXZ = 1 / Math.sqrt(this.bounceScale);
    visual.bodyTilt.scale.set(invXZ, this.bounceScale, invXZ);

    // Independent wheel spin: during high moto wheelies rear drive tire accelerates while lifted front wheel coasts slower
    const wheelSpinDelta = (this.speed * dt) / 0.5;
    if (this.activeVehicle === 'moto' && visual.spinWheels.length >= 2) {
      const frontWheelAirFactor = this.pitchSmoothed < -0.22 ? 0.38 : 1.0;
      const rearDriveFactor = isNitro && this.grounded ? 1.18 : 1.0;
      visual.spinWheels[0].rotation.x += wheelSpinDelta * frontWheelAirFactor;
      visual.spinWheels[1].rotation.x += wheelSpinDelta * rearDriveFactor;
    } else {
      for (let i = 0; i < visual.spinWheels.length; i++) {
        visual.spinWheels[i].rotation.x += wheelSpinDelta;
      }
    }
    const steerVisualAngle = this.steerSmoothed * (this.activeVehicle === 'moto' ? 0.34 : 0.44);
    for (let i = 0; i < visual.steerPivots.length; i++) {
      visual.steerPivots[i].rotation.y = steerVisualAngle;
    }

    const brakingPressed = this.controls.backward;
    visual.brakeLightMat.color.setHex(brakingPressed ? 0xff3b3b : 0xb82424);
    visual.brakeLightMat.emissiveIntensity = brakingPressed ? 1.65 : 0.12;

    if (this.grounded && brakingPressed && this.speed > 7.5) {
      this.smokeTimer -= dt;
      const interval = this.speed > 18 ? 0.032 : 0.06;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = interval;
        this.spawnBrakeSmoke(fx, fz, this.speed);
      }
    } else if (this.activeVehicle === 'moto' && this.grounded && isNitro && this.pitchSmoothed < -0.45) {
      // Rear-tire traction wisps while standing the moto up on full nitro
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.055;
        this.spawnBrakeSmoke(fx, fz, Math.max(14, this.speed * 0.65));
      }
    } else {
      this.smokeTimer = 0;
    }

    // Colorful Nitro Turbo Particle Trail
    if (isNitro) {
      this.nitroParticleTimer -= dt;
      if (this.nitroParticleTimer <= 0) {
        this.nitroParticleTimer = 0.025;
        this.spawnNitroParticles(fx, fz);
      }
    } else {
      this.nitroParticleTimer = 0;
    }

    const heightAboveGround = Math.max(0, this.pos.y - groundInfo.y);
    visual.shadowMesh.position.y = -heightAboveGround + 0.06;
    visual.shadowMesh.position.x = this.activeVehicle === 'moto' ? -this.leanSmoothed * 0.32 : 0;
    const wheelieShadowShrink = this.activeVehicle === 'moto' && this.pitchSmoothed < -0.2 ? Math.max(0.68, 1 + this.pitchSmoothed * 0.36) : 1;
    const shadowScale = Math.max(0.45, 1 - heightAboveGround * 0.08);
    visual.shadowMesh.scale.set(shadowScale, shadowScale * wheelieShadowShrink, 1);
    (visual.shadowMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0.24, 0.86 - heightAboveGround * 0.09);

    // Update 8-gear vehicle engine + crisp deceleration downshifts + brake audio
    const currentGear = this.sound.updateVehicleAudio(
      this.speed,
      spec.maxSpeed,
      this.activeVehicle,
      gasActive,
      this.controls.backward,
      this.grounded,
      isNitro
    );
    const gearLabel = this.speed < -0.5 ? 'R' : `${currentGear}ª`;
    if (gearLabel !== this.lastReportedGear) {
      this.lastReportedGear = gearLabel;
      this.callbacks.onGearChange?.(gearLabel);
    }
    const kmh = Math.round(Math.abs(this.speed) * 2.2);
    if (kmh !== this.lastReportedKmh) {
      this.lastReportedKmh = kmh;
      this.callbacks.onSpeedChange(kmh);
    }
  }

  private initWeatherSystems(): void {
    // Full capacity allocated; .count is reduced in performance mode
    const snowCount = 220;
    const snowGeo = new THREE.OctahedronGeometry(0.18, 0);
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xdbe6ee,
      roughness: 0.9,
      metalness: 0.0,
    });
    this.snowMesh = new THREE.InstancedMesh(snowGeo, snowMat, snowCount);
    this.snowMesh.visible = false;
    this.snowMesh.frustumCulled = false;
    this.snowMesh.count = Math.max(
      8,
      Math.floor(snowCount * this.qualityProfile.weatherDensity)
    );
    this.snowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < snowCount; i++) {
      const ox = (Math.random() - 0.5) * 110;
      const y = Math.random() * 28;
      const oz = (Math.random() - 0.5) * 110;
      const sc = 0.65 + Math.random() * 0.65;
      this.snowData.push({
        ox,
        y,
        oz,
        vy: 2.2 + Math.random() * 1.6,
        sway: 0.8 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        sc,
      });
      _weatherDummy.position.set(ox, y, oz);
      _weatherDummy.scale.setScalar(sc);
      _weatherDummy.updateMatrix();
      this.snowMesh.setMatrixAt(i, _weatherDummy.matrix);
    }
    this.snowMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.snowMesh);

    const bubbleCount = 150;
    const bubbleGeo = new THREE.SphereGeometry(0.36, 12, 10);
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.06,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    this.bubbleMesh = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bubbleCount);
    this.bubbleMesh.visible = false;
    this.bubbleMesh.frustumCulled = false;
    this.bubbleMesh.count = Math.max(
      8,
      Math.floor(bubbleCount * this.qualityProfile.weatherDensity)
    );
    this.bubbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const pastelPalette = [0x9ad8eb, 0xe8b4d9, 0xb8e6c1, 0xf2dc9b, 0xc7b8f0];
    const tmpCol = new THREE.Color();
    for (let i = 0; i < bubbleCount; i++) {
      const ox = (Math.random() - 0.5) * 104;
      const y = 0.6 + Math.random() * 23;
      const oz = (Math.random() - 0.5) * 104;
      const sc = 0.6 + Math.random() * 0.85;
      this.bubbleData.push({
        ox,
        y,
        oz,
        vy: 1.35 + Math.random() * 1.45,
        phase: Math.random() * Math.PI * 2,
        sc,
      });
      _weatherDummy.position.set(ox, y, oz);
      _weatherDummy.scale.setScalar(sc);
      _weatherDummy.updateMatrix();
      this.bubbleMesh.setMatrixAt(i, _weatherDummy.matrix);
      tmpCol.setHex(pastelPalette[i % pastelPalette.length]);
      this.bubbleMesh.setColorAt(i, tmpCol);
    }
    this.bubbleMesh.instanceMatrix.needsUpdate = true;
    if (this.bubbleMesh.instanceColor) this.bubbleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.bubbleMesh);
  }

  private updateWeather(dt: number, elapsed: number): void {
    if (this.weatherMode === 'snow') {
      const half = 55;
      const n = this.snowMesh.count; // respects performance density
      for (let i = 0; i < n; i++) {
        const f = this.snowData[i];
        f.y -= f.vy * dt;
        if (f.y < 0.2) f.y = 28;
        const wx = this.pos.x + ((((f.ox + elapsed * 1.4 - this.pos.x + half) % (half * 2)) + half * 2) % (half * 2)) - half + Math.sin(elapsed * 1.3 + f.phase) * f.sway;
        const wz = this.pos.z + ((((f.oz + elapsed * 0.6 - this.pos.z + half) % (half * 2)) + half * 2) % (half * 2)) - half + Math.cos(elapsed * 1.1 + f.phase) * f.sway;
        _weatherDummy.position.set(wx, f.y, wz);
        _weatherDummy.rotation.set(elapsed + f.phase, elapsed * 0.8 + f.phase, 0);
        _weatherDummy.scale.setScalar(f.sc);
        _weatherDummy.updateMatrix();
        this.snowMesh.setMatrixAt(i, _weatherDummy.matrix);
      }
      this.snowMesh.instanceMatrix.needsUpdate = true;
    } else if (this.weatherMode === 'bubbles') {
      const half = 52;
      const n = this.bubbleMesh.count; // respects performance density
      for (let i = 0; i < n; i++) {
        const b = this.bubbleData[i];
        b.y += b.vy * dt;
        if (b.y > 24.5) b.y = 0.5;
        const wx = this.pos.x + ((((b.ox - this.pos.x + half) % (half * 2)) + half * 2) % (half * 2)) - half + Math.sin(elapsed * 1.4 + b.phase) * 1.5;
        const wz = this.pos.z + ((((b.oz - this.pos.z + half) % (half * 2)) + half * 2) % (half * 2)) - half + Math.cos(elapsed * 1.2 + b.phase) * 1.5;
        const pulse = b.sc * (1 + Math.sin(elapsed * 2.6 + b.phase) * 0.08);
        _weatherDummy.position.set(wx, b.y, wz);
        _weatherDummy.rotation.set(0, 0, 0);
        _weatherDummy.scale.set(pulse * 1.04, pulse * 0.96, pulse * 1.04);
        _weatherDummy.updateMatrix();
        this.bubbleMesh.setMatrixAt(i, _weatherDummy.matrix);
      }
      this.bubbleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private spawnBrakeSmoke(fx: number, fz: number, currentSpeed: number): void {
    const rx = fz;
    const rz = -fx;
    const rearOffsets = this.activeVehicle === 'car' ? [-1.14, 1.14] : [0];
    const rearDist = this.activeVehicle === 'car' ? 1.32 : 1.12;
    const intensity = Math.min(1, (currentSpeed - 7.5) / 18);
    const playfulColors = [0xfef08a, 0xfde047, 0xbae6fd, 0xfbcfe8, 0x99f6e4, 0xffffff];

    for (const sideX of rearOffsets) {
      const color = playfulColors[Math.floor(Math.random() * playfulColors.length)];
      const mat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.85,
        metalness: 0.1,
        transparent: true,
        opacity: 0.65 + intensity * 0.3,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.smokeGeo, mat);
      const sx = this.pos.x - fx * rearDist + rx * sideX + (Math.random() - 0.5) * 0.28;
      const sz = this.pos.z - fz * rearDist + rz * sideX + (Math.random() - 0.5) * 0.28;
      mesh.position.set(sx, this.pos.y + 0.22, sz);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const startScale = 0.55 + intensity * 0.5;
      mesh.scale.setScalar(startScale);
      this.scene.add(mesh);

      const vel = new THREE.Vector3(
        -fx * (1.5 + Math.random() * 1.8) + (Math.random() - 0.5) * 2.2,
        1.8 + Math.random() * 2.0 + intensity * 1.2,
        -fz * (1.5 + Math.random() * 1.8) + (Math.random() - 0.5) * 2.2
      );
      this.smokePuffs.push({
        mesh,
        mat,
        vel,
        life: 0,
        maxLife: 0.5 + Math.random() * 0.4,
        startScale,
      });

      // Spawn sparkling kid-friendly dust particles
      if (Math.random() < 0.65) {
        const pMat = new THREE.MeshBasicMaterial({
          color: playfulColors[Math.floor(Math.random() * playfulColors.length)],
          transparent: true,
          opacity: 0.85,
        });
        const pMesh = new THREE.Mesh(this.particleGeo, pMat);
        pMesh.position.set(sx, this.pos.y + 0.15, sz);
        this.scene.add(pMesh);
        const pVel = new THREE.Vector3(
          (Math.random() - 0.5) * 4.5,
          1.5 + Math.random() * 2.5,
          (Math.random() - 0.5) * 4.5
        );
        this.particles.push({
          mesh: pMesh,
          vel: pVel,
          life: 0,
          maxLife: 0.4 + Math.random() * 0.3,
        });
      }
    }
  }

  private updateWorldAnimations(dt: number, elapsed: number): void {
    if (this.world.windmillBlades) {
      this.world.windmillBlades.rotation.z -= dt * 0.85;
    }

    // Gentle Caribbean shoreline wave motion (La Guajira bay)
    for (let i = 0; i < this.world.animatedWaves.length; i++) {
      const w = this.world.animatedWaves[i];
      w.mesh.position.z = w.baseZ + Math.sin(elapsed * 1.45 + w.phase) * w.amp;
    }

    // Grazing head nods, tail swishes, proximity sounds & road-crossing animal fleeing reactions!
    // Per-kind movement speeds for more fluid/natural animation
    const kindSpeeds = {
      cow: 1.1,      // Grazing animals: slow
      goat: 1.3,     // Mountain animals: medium
      flamingo: 0.9, // Wading birds: slow
      iguana: 0.7,   // Reptile: very slow
      chicken: 1.6,  // Scratching: fast
      horse: 1.8,    // Running: fast
      wayuu_woman: 1.0,  // Walking: normal
      wayuu_child: 1.4,    // Playing: slightly faster
      anteater: 0.8,   // Slow wanderer
    };
    for (let i = 0; i < this.world.animatedAnimals.length; i++) {
      const a = this.world.animatedAnimals[i];
      const adx = this.pos.x - a.x;
      const adz = this.pos.z - a.z;
      const distSq = adx * adx + adz * adz;

      if (distSq < 16 * 16) {
        if (!a.fleeing) {
          a.fleeing = true;
          a.fleeTimer = 2.5;
          if (a.soundCooldown <= 0 && elapsed - this.lastAnimalSoundAt > 2.0) {
            if (a.kind === 'cow') this.sound.playCowMoo();
            else if (a.kind === 'goat') this.sound.playGoatBleat();
            else if (a.kind === 'chicken') this.sound.playChickenCluck();
            else if (a.kind === 'horse') this.sound.playHorseNeigh();
            else if (a.kind === 'donkey') this.sound.playGoatBleat();
            else this.sound.playGoatBleat();
            a.soundCooldown = 6.0;
            this.lastAnimalSoundAt = elapsed;
          }
        }
      }

      if (a.fleeing) {
        a.fleeTimer -= dt;
        const sideDirX = -adz;
        const sideDirZ = adx;
        const len = Math.hypot(sideDirX, sideDirZ) || 1;
        const targetX = a.origX + (sideDirX / len) * 3.8;
        const targetZ = a.origZ + (sideDirZ / len) * 3.8;
        a.x += (targetX - a.x) * dt * 4.0;
        a.z += (targetZ - a.z) * dt * 4.0;
        a.group.position.set(a.x, 0, a.z);
        a.headPivot.rotation.y = Math.atan2(adx, adz) - a.group.rotation.y;

        if (a.fleeTimer <= 0) {
          a.fleeing = false;
        }
      } else {
        // Use kind-specific speed for smoother, varied movement
        const speed = kindSpeeds[a.kind] || 1.5;
        a.x += (a.origX - a.x) * dt * speed;
        a.z += (a.origZ - a.z) * dt * speed;
        a.group.position.set(a.x, 0, a.z);
        a.headPivot.rotation.x = Math.sin(elapsed * a.speed * speed + a.phase) * 0.16;
        a.headPivot.rotation.y = Math.sin(elapsed * a.speed * 0.55 + a.phase) * 0.14;
      }
      // Mother-child behavior: wayuu children follow their mothers
      if (a.kind === 'wayuu_child' && a.motherIndex >= 0 && a.motherIndex < this.world.animatedAnimals.length) {
        const mother = this.world.animatedAnimals[a.motherIndex];
        if (mother && mother.kind === 'wayuu_woman') {
          // Child follows mother with a small offset (1.5 units away)
          const offset = 1.5;
          const dx = mother.x - a.x;
          const dz = mother.z - a.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.5) {
            // Move child towards mother, keeping some distance
            const moveSpeed = 3.0;
            const targetDist = Math.max(offset, dist);
            const dxNorm = dx / dist;
            const dzNorm = dz / dist;
            a.x += dxNorm * Math.min(moveSpeed * dt, dist - offset);
            a.z += dzNorm * Math.min(moveSpeed * dt, dist - offset);
          }
        }
      }
      a.tailPivot.rotation.z = Math.sin(elapsed * a.speed * 2.2 + a.phase) * 0.24;

      if (a.soundCooldown > 0) {
        a.soundCooldown = Math.max(0, a.soundCooldown - dt);
      }
    }

    // Sinuous slither motion for Guajira snakes!
    for (let i = 0; i < this.world.animatedSnakes.length; i++) {
      const s = this.world.animatedSnakes[i];
      s.group.rotation.y = s.baseYaw + Math.sin(elapsed * 1.4 + s.phase) * 0.08;
      s.headPivot.rotation.y = Math.sin(elapsed * 2.8 + s.phase) * 0.28;
      s.headPivot.rotation.x = Math.sin(elapsed * 3.4 + s.phase) * 0.1;
      s.tailPivot.rotation.y = Math.sin(elapsed * 4.2 + s.phase) * 0.34;
    }

    // Regional flying birds with smooth flapping wings & coastal seagull/songbird calls!
    for (let i = 0; i < this.world.animatedBirds.length; i++) {
      const b = this.world.animatedBirds[i];
      const ang = elapsed * b.speed + b.phase;
      const nx = b.centerX + Math.cos(ang) * b.radiusX;
      const nz = b.centerZ + Math.sin(ang) * b.radiusZ;
      const dx = -Math.sin(ang) * b.radiusX * b.speed;
      const dz = Math.cos(ang) * b.radiusZ * b.speed;
      b.group.position.set(
        nx,
        b.baseY + Math.sin(elapsed * 1.6 + b.phase) * 1.15,
        nz
      );
      b.group.rotation.y = Math.atan2(dx, dz);
      const flap = Math.sin(elapsed * b.flapSpeed + b.phase) * 0.55;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;

      if (b.soundCooldown > 0) {
        b.soundCooldown = Math.max(0, b.soundCooldown - dt);
      }
      if (b.soundCooldown <= 0 && elapsed - this.lastBirdSoundAt > 2.9) {
        const bdx = this.pos.x - nx;
        const bdz = this.pos.z - nz;
        if (bdx * bdx + bdz * bdz < 56 * 56) {
          if (b.species === 'seagull' || b.species === 'flamingo') {
            this.sound.playSeagull();
          } else {
            this.sound.playBirdChirp();
          }
          b.soundCooldown = 7.0 + Math.random() * 5.0;
          this.lastBirdSoundAt = elapsed;
        }
      }
    }

    for (let i = 0; i < this.world.clouds.length; i++) {
      const c = this.world.clouds[i];
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 160) c.group.position.x = -160;
    }

    // Animate & check Golden Star-Coins (InstancedMesh)
    {
      const coinMesh = this.world.coinMesh;
      let coinMatricesDirty = false;
      for (let i = 0; i < this.world.coins.length; i++) {
        const coin = this.world.coins[i];
        if (coin.collected) {
          coin.respawnTimer -= dt;
          if (coin.respawnTimer <= 0) {
            coin.collected = false;
            coin.scale = 0.05;
            coinMatricesDirty = true;
          }
          continue;
        }

        if (coin.scale < 1) {
          coin.scale = Math.min(1, coin.scale + dt * 3.5);
        }

        const bobY = coin.baseY + Math.sin(elapsed * 2.8 + coin.phase) * 0.28;
        const rotY = elapsed * 2.3 + coin.phase;

        _weatherDummy.position.set(coin.x, bobY, coin.z);
        _weatherDummy.rotation.set(0.35, rotY, 0.15);
        _weatherDummy.scale.setScalar(coin.scale);
        _weatherDummy.updateMatrix();
        coinMesh.setMatrixAt(coin.index, _weatherDummy.matrix);
        coinMatricesDirty = true;

        const dx = this.pos.x - coin.x;
        const dz = this.pos.z - coin.z;
        const dy = this.pos.y + 1.1 - bobY;
        if (dx * dx + dz * dz < 9.6 && Math.abs(dy) < 3.4) {
          coin.collected = true;
          coin.respawnTimer = 16;
          // Hide instance by scaling to ~0
          coin.scale = 0;
          _weatherDummy.position.set(coin.x, -999, coin.z);
          _weatherDummy.scale.setScalar(0.001);
          _weatherDummy.updateMatrix();
          coinMesh.setMatrixAt(coin.index, _weatherDummy.matrix);
          this.score += 1;
          this.sound.playCoin();
          this.spawnBurst(coin.x, coin.baseY, coin.z, 10);
        console.log(`Score +1, total: ${this.score}`);
          this.callbacks.onScoreChange(this.score, 1, '+1 ⭐');
        }
      }
      if (coinMatricesDirty) {
        coinMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // Animate & check Floating Balloons (InstancedMesh)
    {
      const balloonMesh = this.world.balloonMesh;
      let balDirty = false;
      for (let i = 0; i < this.world.balloons.length; i++) {
        const balloon = this.world.balloons[i];
        if (balloon.collected) {
          balloon.respawnTimer -= dt;
          if (balloon.respawnTimer <= 0) {
            balloon.collected = false;
            balloon.scale = 0.05;
            balDirty = true;
          }
          continue;
        }

        if (balloon.scale < 1) {
          balloon.scale = Math.min(1, balloon.scale + dt * 3.2);
        }

        const bobY = balloon.baseY + Math.sin(elapsed * 2.1 + balloon.phase) * 0.38;
        const rotZ = Math.sin(elapsed * 1.5 + balloon.phase) * 0.08;
        const rotY = elapsed * 0.7 + balloon.phase;
        const s = balloon.scale * balloon.baseScale;

        _weatherDummy.position.set(balloon.x, bobY, balloon.z);
        _weatherDummy.rotation.set(0, rotY, rotZ);
        _weatherDummy.scale.set(0.96 * s, 1.18 * s, 0.96 * s);
        _weatherDummy.updateMatrix();
        balloonMesh.setMatrixAt(balloon.index, _weatherDummy.matrix);
        balDirty = true;

        const dx = this.pos.x - balloon.x;
        const dz = this.pos.z - balloon.z;
        const dy = this.pos.y + 1.25 - bobY;
        if (dx * dx + dz * dz < 11.5 && Math.abs(dy) < 2.85) {
          balloon.collected = true;
          balloon.respawnTimer = 18;
          balloon.scale = 0;
          _weatherDummy.position.set(balloon.x, -999, balloon.z);
          _weatherDummy.scale.setScalar(0.001);
          _weatherDummy.updateMatrix();
          balloonMesh.setMatrixAt(balloon.index, _weatherDummy.matrix);
          this.score += balloon.points;
          this.sound.playBalloon();
          this.spawnBurst(balloon.x, bobY, balloon.z, 16, balloon.color);
          const label =
            balloon.points >= 5
              ? `+${balloon.points} 🎈 ¡Súper!`
              : `+${balloon.points} 🎈 ¡Globo!`;
          this.callbacks.onScoreChange(this.score, balloon.points, label);
        }
      }
      if (balDirty) {
        balloonMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // Check Celebration Arches
    for (let i = 0; i < this.world.arches.length; i++) {
      const arch = this.world.arches[i];
      if (arch.cooldown > 0) {
        arch.cooldown -= dt;
        continue;
      }
      const dx = this.pos.x - arch.x;
      const dz = this.pos.z - arch.z;
      if (dx * dx + dz * dz < arch.radius * arch.radius) {
        arch.cooldown = 5.5;
        this.score += 5;
        this.sound.playArch();
        this.spawnBurst(this.pos.x, this.pos.y + 3.2, this.pos.z, 18);
        this.callbacks.onScoreChange(this.score, 5, '+5 🌈 ¡Súper!');
      }
    }
  }

  // Métodos públicos para sistema de puntuación y progresión
  addStar(): void {
    this.starsCollected++;
    this.experience += 10;
    this.score += 10;
    if (this.experience >= this.experienceToNextLevel) {
      this.levelUp();
    }
    this.callbacks.onScoreChange(this.score, 10, '+10 ⭐');
  }

  addCoin(): void {
    this.coinsCollected++;
    this.experience += 5;
    this.score += 5;
    if (this.experience >= this.experienceToNextLevel) {
      this.levelUp();
    }
    this.callbacks.onScoreChange(this.score, 5, '+5 🪙');
  }

  addStunt(points: number): void {
    this.stuntsCompleted++;
    this.experience += points;
    this.score += points;
    if (this.experience >= this.experienceToNextLevel) {
      this.levelUp();
    }
    this.callbacks.onScoreChange(this.score, points, `+${points} 🤸`);
  }

  private levelUp(): void {
    this.level++;
    this.experience -= this.experienceToNextLevel;
    this.experienceToNextLevel = Math.floor(this.experienceToNextLevel * 1.5); // Próxima requiere más XP
    this.callbacks.onLevelUp(this.level);
  }

  // Actualizar ciclo día/nova
  private updateTime(dt: number): void {
    // Avanzar tiempo (1 ciclo completo = dayDuration segundos)
    this.timeOfDay += dt;
    if (this.timeOfDay >= this.dayDuration) {
      this.timeOfDay -= this.dayDuration;
    }
    // Determinar si es día o noche basándose en la posición del sol
    // 0 = medianoche, 6 = amanecer, 12 = mediodía, 18 = atardecer, 24 = nuevo día
    const timeRatio = this.timeOfDay / this.dayDuration;
    this.isDay = timeRatio < 0.5 || timeRatio > 1.5; // Lógica simplificada: día desde amanecer (6) hasta atardecer (18)
    
    // Aquí afectaríamos al ambiente: luz, cielo, estrellas, etc.
    // this.callbacks.onTimeChange?.(this.timeOfDay, this.isDay);
  }

  private updateParticles(dt: number): void {
    let matrixDirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.freeParticle(i);
        matrixDirty = true;
        continue;
      }
      p.vy -= 15 * dt;
      // Read current matrix position via dummy is costly; integrate in place
      // We store velocity only — re-read last matrix is hard without pos fields.
      // Keep position in the matrix by extracting, updating, writing back.
      this.particleMesh.getMatrixAt(i, this._particleDummy.matrix);
      this._particleDummy.matrix.decompose(
        this._particleDummy.position,
        this._particleDummy.quaternion,
        this._particleDummy.scale
      );
      this._particleDummy.position.x += p.vx * dt;
      this._particleDummy.position.y += p.vy * dt;
      this._particleDummy.position.z += p.vz * dt;
      this._particleDummy.rotation.x += 7 * dt;
      this._particleDummy.rotation.y += 6 * dt;
      const s = Math.max(0.01, (1 - p.life / p.maxLife) * p.scale);
      this._particleDummy.scale.setScalar(s);
      this._particleDummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._particleDummy.matrix);
      matrixDirty = true;
    }
    if (matrixDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }

    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const sp = this.smokePuffs[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        this.scene.remove(sp.mesh);
        sp.mat.dispose();
        this.smokePuffs.splice(i, 1);
        continue;
      }
      const progress = sp.life / sp.maxLife;
      sp.vel.multiplyScalar(1 - Math.min(0.9, dt * 2.0));
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.x += 3.2 * dt;
      sp.mesh.rotation.y += 4.5 * dt;
      const bounce = Math.sin(progress * Math.PI * 1.5) * 0.25;
      sp.mesh.scale.setScalar(sp.startScale * (1 + progress * 2.8 + bounce));
      sp.mat.opacity = (1 - progress) * 0.78;
    }
  }

  private updateCamera(dt: number): void {
    // Mouse-driven camera rotation (desktop)
    if (this.mouseDown) {
      this.yaw += (this.mouseX - 250) * this.mouseSensitivity * dt;
      this.pitch -= (this.mouseY - 250) * this.mouseSensitivity * dt;
      // Clamp pitch to prevent flipping
      this.pitch = Math.max(-Math.PI / 2 + 0.2, Math.min(Math.PI / 2 - 0.2, this.pitch));
    }

    const spec = VEHICLE_SPECS[this.activeVehicle];
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);

    const wheelieCam =
      this.activeVehicle === 'moto'
        ? THREE.MathUtils.clamp((-this.pitchSmoothed - 0.18) / 0.56, 0, 1)
        : 0;
    const camDist = spec.camDist + wheelieCam * 2.0;
    const camHeight = spec.camHeight + Math.max(0, this.pos.y * 0.25) - wheelieCam * 0.55;

    _camTargetPos.set(
      this.pos.x - fx * camDist,
      this.pos.y + camHeight,
      this.pos.z - fz * camDist
    );

    const posLambda = 6.2;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, posLambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, posLambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, posLambda, dt);

    _camLookAt.set(
      this.pos.x + fx * 6.4,
      this.pos.y + 1.65 + wheelieCam * 0.65,
      this.pos.z + fz * 6.4
    );
    const lookLambda = 9.0;
    _smoothedLookAt.x = THREE.MathUtils.damp(_smoothedLookAt.x, _camLookAt.x, lookLambda, dt);
    _smoothedLookAt.y = THREE.MathUtils.damp(_smoothedLookAt.y, _camLookAt.y, lookLambda, dt);
    _smoothedLookAt.z = THREE.MathUtils.damp(_smoothedLookAt.z, _camLookAt.z, lookLambda, dt);
    this.camera.lookAt(_smoothedLookAt);

    const nitroFovBoost = this.nitroActiveTimer > 0 ? 8.5 + wheelieCam * 3.5 : 0;
    const targetFov = 56 + Math.min(1, Math.abs(this.speed) / 30) * 6.5 + nitroFovBoost;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.particles = [];
    this.particleFree = [];
    this.particleCountActive = 0;
    if (this.particleMesh) {
      this.scene.remove(this.particleMesh);
      this.particleMesh.dispose();
    }
    this.particleMat?.dispose();
    for (const sp of this.smokePuffs) {
      this.scene.remove(sp.mesh);
      sp.mat.dispose();
    }
    this.smokePuffs = [];
    this.particleGeo.dispose();
    this.smokeGeo.dispose();
    this.textures.dispose();
    disposeKTX2Loader();
    this.sound.dispose();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
