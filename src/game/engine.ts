import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine, VehicleType } from './audio';
import { createProceduralTextures } from './textures';
import { buildCarModel, buildMotoModel, VehicleVisual } from './vehicles';
import { buildWorld, TrackId } from './world';

export type { TrackId };
export type SteerMode = 'auto' | 'manual';
export type WeatherMode = 'clear' | 'snow' | 'bubbles';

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
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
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

  private textures: ReturnType<typeof createProceduralTextures>;
  private world: ReturnType<typeof buildWorld>;
  private carVisual: VehicleVisual;
  private motoVisual: VehicleVisual;
  private vehicleContainer: THREE.Group;

  private trackId: TrackId = 'pradera';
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

  private particles: SparkParticle[] = [];
  private particleGeo: THREE.OctahedronGeometry;
  private particleColors = [0xeab308, 0xe05257, 0x3898c8, 0x6ba829, 0x916ab8, 0xdbe4ee];
  private nitroColors = [0xff5e1a, 0xfacc15, 0x38bdf8, 0xc084fc, 0x4ade80, 0xf43f5e];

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

    // Renderer configured per modern PBR + software WebGL standards
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.76;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene + soft misty nature horizon fog (zero glare)
    const atmo = TRACK_ATMOSPHERE[this.trackId];
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(atmo.bg);
    this.scene.fog = new THREE.Fog(atmo.fog, 110, 275);

    // Soft ambient reflection (very low intensity so nothing looks glossy/shiny)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.22;
    pmrem.dispose();

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.3, 460);

    // Crisp, gentle daylight rig with clear readable ground shadows
    this.hemiLight = new THREE.HemisphereLight(0x88b4c4, atmo.hemiGround, 0.44);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 0.96);
    this.sunLight.position.set(48, 52, 36);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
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

    // Textures & Friendly 3D Multi-Track World
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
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

    // Shared particle geometries
    this.particleGeo = new THREE.OctahedronGeometry(0.28, 0);
    this.smokeGeo = new THREE.DodecahedronGeometry(0.36, 1);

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

    // Clear active bursts & smoke
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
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

    // Rebuild world for selected track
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

  private spawnBurst(x: number, y: number, z: number, count: number, primaryColor?: number): void {
    for (let i = 0; i < count; i++) {
      const color =
        primaryColor !== undefined && i % 2 === 0
          ? primaryColor
          : this.particleColors[i % this.particleColors.length];
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 4 + Math.random() * 6.5;
      const vel = new THREE.Vector3(
        Math.cos(angle) * spd,
        4.5 + Math.random() * 5.5,
        Math.sin(angle) * spd
      );
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0, maxLife: 0.55 + Math.random() * 0.35 });
    }
  }

  private spawnNitroParticles(fx: number, fz: number): void {
    const rx = fz;
    const rz = -fx;
    const offsets = this.activeVehicle === 'car' ? [-0.62, 0.62] : [0];
    const rearDist = this.activeVehicle === 'car' ? 2.15 : 1.38;

    for (const sideX of offsets) {
      for (let i = 0; i < 2; i++) {
        const color = this.nitroColors[Math.floor(Math.random() * this.nitroColors.length)];
        const mat = new THREE.MeshBasicMaterial({ color });
        const mesh = new THREE.Mesh(this.particleGeo, mat);
        const px = this.pos.x - fx * rearDist + rx * sideX + (Math.random() - 0.5) * 0.25;
        const pz = this.pos.z - fz * rearDist + rz * sideX + (Math.random() - 0.5) * 0.25;
        mesh.position.set(px, this.pos.y + 0.42 + Math.random() * 0.22, pz);
        mesh.scale.setScalar(1.25 + Math.random() * 0.55);
        const vel = new THREE.Vector3(
          -fx * (8 + Math.random() * 7) + (Math.random() - 0.5) * 3.5,
          1.4 + Math.random() * 2.8,
          -fz * (8 + Math.random() * 7) + (Math.random() - 0.5) * 3.5
        );
        this.scene.add(mesh);
        this.particles.push({ mesh, vel, life: 0, maxLife: 0.32 + Math.random() * 0.2 });
      }
    }
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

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
      for (let i = 0; i < this.snowData.length; i++) {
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
      for (let i = 0; i < this.bubbleData.length; i++) {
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
        a.x += (a.origX - a.x) * dt * 1.5;
        a.z += (a.origZ - a.z) * dt * 1.5;
        a.group.position.set(a.x, 0, a.z);
        a.headPivot.rotation.x = Math.sin(elapsed * a.speed + a.phase) * 0.16;
        a.headPivot.rotation.y = Math.sin(elapsed * a.speed * 0.55 + a.phase) * 0.14;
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

    // Animate & check Golden Star-Coins
    for (let i = 0; i < this.world.coins.length; i++) {
      const coin = this.world.coins[i];
      if (coin.collected) {
        coin.respawnTimer -= dt;
        if (coin.respawnTimer <= 0) {
          coin.collected = false;
          coin.mesh.visible = true;
          coin.mesh.scale.setScalar(0.05);
        }
        continue;
      }

      if (coin.mesh.scale.x < 1) {
        const s = Math.min(1, coin.mesh.scale.x + dt * 3.5);
        coin.mesh.scale.setScalar(s);
      }

      coin.mesh.rotation.y += dt * 2.3;
      coin.mesh.position.y = coin.baseY + Math.sin(elapsed * 2.8 + coin.phase) * 0.28;

      const dx = this.pos.x - coin.x;
      const dz = this.pos.z - coin.z;
      const dy = this.pos.y + 1.1 - coin.mesh.position.y;
      if (dx * dx + dz * dz < 9.6 && Math.abs(dy) < 3.4) {
        coin.collected = true;
        coin.respawnTimer = 16;
        coin.mesh.visible = false;
        this.score += 1;
        this.sound.playCoin();
        this.spawnBurst(coin.x, coin.baseY, coin.z, 10);
        this.callbacks.onScoreChange(this.score, 1, '+1 ⭐');
      }
    }

    // Animate & check Floating Balloons above ramps
    for (let i = 0; i < this.world.balloons.length; i++) {
      const balloon = this.world.balloons[i];
      if (balloon.collected) {
        balloon.respawnTimer -= dt;
        if (balloon.respawnTimer <= 0) {
          balloon.collected = false;
          balloon.mesh.visible = true;
          balloon.mesh.scale.setScalar(0.05);
        }
        continue;
      }

      if (balloon.mesh.scale.x < 1) {
        const s = Math.min(1, balloon.mesh.scale.x + dt * 3.2);
        balloon.mesh.scale.setScalar(s);
      }

      balloon.mesh.position.y = balloon.baseY + Math.sin(elapsed * 2.1 + balloon.phase) * 0.38;
      balloon.mesh.rotation.z = Math.sin(elapsed * 1.5 + balloon.phase) * 0.08;
      balloon.mesh.rotation.y += dt * 0.7;

      const dx = this.pos.x - balloon.x;
      const dz = this.pos.z - balloon.z;
      const dy = this.pos.y + 1.25 - balloon.mesh.position.y;
      if (dx * dx + dz * dz < 11.5 && Math.abs(dy) < 2.85) {
        balloon.collected = true;
        balloon.respawnTimer = 18;
        balloon.mesh.visible = false;
        this.score += balloon.points;
        this.sound.playBalloon();
        this.spawnBurst(balloon.x, balloon.mesh.position.y, balloon.z, 16, balloon.color);
        const label = balloon.points >= 5 ? `+${balloon.points} 🎈 ¡Súper!` : `+${balloon.points} 🎈 ¡Globo!`;
        this.callbacks.onScoreChange(this.score, balloon.points, label);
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

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= 15 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += 7 * dt;
      p.mesh.rotation.y += 6 * dt;
      const s = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, s));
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

    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
    for (const sp of this.smokePuffs) {
      this.scene.remove(sp.mesh);
      sp.mat.dispose();
    }
    this.smokePuffs = [];
    this.particleGeo.dispose();
    this.smokeGeo.dispose();
    this.textures.dispose();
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
