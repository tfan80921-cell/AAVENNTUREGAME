import * as THREE from 'three';
import { ProceduralTextures } from './textures';


/** Shared low-cost materials for InstancedMesh props (no maps, Lambert). */
function makeInstancedColorMat(
  color = 0xffffff,
  opts: { roughness?: number; metalness?: number; flat?: boolean; basic?: boolean } = {}
): THREE.Material {
  if (opts.basic) {
    return new THREE.MeshBasicMaterial({ color });
  }
  // Lambert is much cheaper than Standard for hundreds of instances
  return new THREE.MeshLambertMaterial({
    color,
    flatShading: opts.flat ?? false,
  });
}


export type TrackId = 'pradera' | 'guajira' | 'costa';

export interface RampDef {
  x: number;
  z: number;
  yaw: number;
  width: number;
  length: number;
  height: number;
}

export interface ObstacleDef {
  x: number;
  z: number;
  radius: number;
}

export interface CoinItem {
  /** Index into WorldData.coinMesh InstancedMesh */
  index: number;
  x: number;
  baseY: number;
  z: number;
  collected: boolean;
  respawnTimer: number;
  phase: number;
  /** Current display scale (0..1 for pop-in) */
  scale: number;
}

export interface ArchItem {
  x: number;
  z: number;
  yaw: number;
  radius: number;
  cooldown: number;
}

export interface CloudItem {
  group: THREE.Group;
  speed: number;
  baseX: number;
  baseZ: number;
}

export interface BalloonItem {
  /** Index into WorldData.balloonMesh InstancedMesh */
  index: number;
  x: number;
  baseY: number;
  z: number;
  points: number;
  color: number;
  collected: boolean;
  respawnTimer: number;
  phase: number;
  scale: number;
  /** Base scale (super balloons larger) */
  baseScale: number;
}

export interface AnimatedAnimal {
  kind: 'cow' | 'goat' | 'goat_kid' | 'flamingo' | 'iguana' | 'chicken' | 'horse' | 'wayuu_woman' | 'wayuu_child' | 'anteater' | 'donkey';
  group: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group;
  x: number;
  z: number;
  origX: number;
  origZ: number;
  motherIndex?: number;
  phase: number;
  speed: number;
  soundCooldown: number;
  fleeing: boolean;
  fleeTimer: number;
}

export interface AnimatedSnake {
  group: THREE.Group;
  headPivot: THREE.Group;
  tailPivot: THREE.Group;
  baseYaw: number;
  phase: number;
}

export type BirdSpecies = 'meadow_hawk' | 'bluebird' | 'flamingo' | 'cardinal' | 'seagull' | 'macaw';

export interface AnimatedBird {
  species: BirdSpecies;
  group: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  centerX: number;
  centerZ: number;
  baseY: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
  flapSpeed: number;
  soundCooldown: number;
}

export interface AnimatedWave {
  mesh: THREE.Mesh;
  baseZ: number;
  amp: number;
  phase: number;
}

export interface WorldData {
  trackId: TrackId;
  startPosition: THREE.Vector3;
  startYaw: number;
  boundaryRadius: number;
  ramps: RampDef[];
  obstacles: ObstacleDef[];
  coins: CoinItem[];
  /** Single draw-call golden star-coins */
  coinMesh: THREE.InstancedMesh;
  balloons: BalloonItem[];
  /** Single draw-call balloons */
  balloonMesh: THREE.InstancedMesh;
  arches: ArchItem[];
  clouds: CloudItem[];
  windmillBlades: THREE.Group | null;
  animatedAnimals: AnimatedAnimal[];
  animatedSnakes: AnimatedSnake[];
  animatedBirds: AnimatedBird[];
  animatedWaves: AnimatedWave[];
  getGroundHeight: (x: number, z: number) => { y: number; onRamp: boolean; rampLaunchBoost: number };
  getTrackGuidePoint: (x: number, z: number, lookAheadDist: number, lateralOffset?: number) => { x: number; z: number };
}

function getTrackWaypoints(trackId: TrackId): THREE.Vector3[] {
  if (trackId === 'guajira') {
    return [
      new THREE.Vector3(-46, 0, 56),
      new THREE.Vector3(6, 0, 66),
      new THREE.Vector3(56, 0, 48),
      new THREE.Vector3(78, 0, 8),
      new THREE.Vector3(52, 0, -24),
      new THREE.Vector3(64, 0, -64),
      new THREE.Vector3(14, 0, -72),
      new THREE.Vector3(-34, 0, -48),
      new THREE.Vector3(-74, 0, -56),
      new THREE.Vector3(-82, 0, -6),
      new THREE.Vector3(-68, 0, 32),
    ];
  }
  if (trackId === 'costa') {
    return [
      new THREE.Vector3(-48, 0, 52),
      new THREE.Vector3(0, 0, 68),
      new THREE.Vector3(52, 0, 56),
      new THREE.Vector3(78, 0, 14),
      new THREE.Vector3(64, 0, -34),
      new THREE.Vector3(24, 0, -58),
      new THREE.Vector3(-18, 0, -44),
      new THREE.Vector3(-56, 0, -64),
      new THREE.Vector3(-80, 0, -20),
      new THREE.Vector3(-72, 0, 26),
    ];
  }
  return [
    new THREE.Vector3(-42, 0, 56),
    new THREE.Vector3(0, 0, 62),
    new THREE.Vector3(46, 0, 54),
    new THREE.Vector3(74, 0, 22),
    new THREE.Vector3(72, 0, -24),
    new THREE.Vector3(44, 0, -60),
    new THREE.Vector3(0, 0, -50),
    new THREE.Vector3(-40, 0, -64),
    new THREE.Vector3(-76, 0, -34),
    new THREE.Vector3(-78, 0, 18),
  ];
}

export function buildWorld(
  container: THREE.Group,
  textures: ProceduralTextures,
  trackId: TrackId = 'pradera'
): WorldData {
  const boundaryRadius = 114;

  // 1. Calm Biome Sky Dome
  const skyTex =
    trackId === 'guajira'
      ? textures.guajiraSky
      : trackId === 'costa'
        ? textures.coastalSky
        : textures.sky;
  const skyGeo = new THREE.SphereGeometry(360, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  container.add(new THREE.Mesh(skyGeo, skyMat));

  // 2. Biome Ground Plane
  const groundTex =
    trackId === 'guajira'
      ? textures.desertSand
      : trackId === 'costa'
        ? textures.coastalSand
        : textures.grass;
  const groundGeo = new THREE.CircleGeometry(340, 64);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: 0.96,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  container.add(ground);

  // 3. Smooth Closed-Loop Track Mesh
  const trackWaypoints = getTrackWaypoints(trackId);
  const trackCurve = new THREE.CatmullRomCurve3(trackWaypoints, true, 'catmullrom', 0.5);
  const trackWidth = 14.5;
  const trackSamples = 260;
  const trackPoints = trackCurve.getSpacedPoints(trackSamples);

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const totalTrackLen = trackCurve.getLength();
  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const right = new THREE.Vector3();

  for (let i = 0; i <= trackSamples; i++) {
    const t = i / trackSamples;
    const pt = trackCurve.getPointAt(t % 1);
    trackCurve.getTangentAt(t % 1, tangent).normalize();
    right.crossVectors(tangent, up).normalize();

    const leftX = pt.x - right.x * (trackWidth * 0.5);
    const leftZ = pt.z - right.z * (trackWidth * 0.5);
    const rightX = pt.x + right.x * (trackWidth * 0.5);
    const rightZ = pt.z + right.z * (trackWidth * 0.5);

    positions.push(leftX, 0.04, leftZ, rightX, 0.04, rightZ);
    normals.push(0, 1, 0, 0, 1, 0);
    const vCoord = (t * totalTrackLen) / 14;
    uvs.push(0, vCoord, 1, vCoord);

    if (i < trackSamples) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }

  const trackGeo = new THREE.BufferGeometry();
  trackGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  trackGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  trackGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  trackGeo.setIndex(indices);

  const roadTex =
    trackId === 'guajira'
      ? textures.guajiraRoad
      : trackId === 'costa'
        ? textures.coastalRoad
        : textures.road;
  const trackMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.88,
    metalness: 0.01,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const trackMesh = new THREE.Mesh(trackGeo, trackMat);
  trackMesh.receiveShadow = true;
  container.add(trackMesh);

  const distToTrack = (x: number, z: number): number => {
    let minD2 = Infinity;
    for (let i = 0; i < trackPoints.length; i += 2) {
      const dx = x - trackPoints[i].x;
      const dz = z - trackPoints[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) minD2 = d2;
    }
    return Math.sqrt(minD2);
  };

  // Pre-compute 320 spaced track guide samples + right-hand vectors for zero-GC auto-steering
  const guideCount = 320;
  const guideSamples: { x: number; z: number; rx: number; rz: number }[] = [];
  for (let i = 0; i < guideCount; i++) {
    const t = i / guideCount;
    const pt = trackCurve.getPointAt(t);
    trackCurve.getTangentAt(t, tangent).normalize();
    right.crossVectors(tangent, up).normalize();
    guideSamples.push({ x: pt.x, z: pt.z, rx: right.x, rz: right.z });
  }

  const getTrackGuidePoint = (x: number, z: number, lookAheadDist: number, lateralOffset = 0) => {
    let bestIdx = 0;
    let minD2 = Infinity;
    for (let i = 0; i < guideCount; i++) {
      const s = guideSamples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        bestIdx = i;
      }
    }
    const stepShift = Math.round((lookAheadDist / totalTrackLen) * guideCount);
    const targetIdx = (((bestIdx + stepShift) % guideCount) + guideCount) % guideCount;
    const target = guideSamples[targetIdx];
    return {
      x: target.x + target.rx * lateralOffset,
      z: target.z + target.rz * lateralOffset,
    };
  };

  const startT = 0.08;
  const startPt = trackCurve.getPointAt(startT);
  const startTan = trackCurve.getTangentAt(startT).normalize();
  const startPosition = new THREE.Vector3(startPt.x, 0, startPt.z);
  const startYaw = Math.atan2(startTan.x, startTan.z);

  // 4. Start/Finish Checkered Arch
  const archStartPt = trackCurve.getPointAt(0.115);
  const archStartTan = trackCurve.getTangentAt(0.115).normalize();
  const archStartYaw = Math.atan2(archStartTan.x, archStartTan.z);
  buildStartArch(container, archStartPt.x, archStartPt.z, archStartYaw, textures.checker);

  // 5. Gentle Jump Ramps
  const ramps: RampDef[] = [];
  const addRamp = (x: number, z: number, yaw: number, width: number, length: number, height: number) => {
    ramps.push({ x, z, yaw, width, length, height });
    buildRampMesh(container, x, z, yaw, width, length, height, textures.ramp);
  };

  const r1Pt = trackCurve.getPointAt(0.32);
  const r1Tan = trackCurve.getTangentAt(0.32).normalize();
  addRamp(r1Pt.x, r1Pt.z, Math.atan2(r1Tan.x, r1Tan.z), 7.4, 11.5, 2.25);

  const r2Pt = trackCurve.getPointAt(0.84);
  const r2Tan = trackCurve.getTangentAt(0.84).normalize();
  addRamp(r2Pt.x, r2Pt.z, Math.atan2(r2Tan.x, r2Tan.z), 7.4, 11.5, 2.25);

  if (trackId === 'guajira') {
    addRamp(-14, 18, Math.PI * 0.28, 7.2, 11.0, 2.3);
    addRamp(18, -10, -Math.PI * 0.58, 7.2, 11.0, 2.15);
    addRamp(-2, 34, Math.PI * 0.92, 7.4, 10.5, 2.05);
  } else if (trackId === 'costa') {
    addRamp(-20, 14, Math.PI * 0.22, 7.2, 11.0, 2.35);
    addRamp(24, -4, -Math.PI * 0.6, 7.2, 11.0, 2.15);
    addRamp(2, 26, Math.PI, 7.6, 10.5, 2.0);
  } else {
    addRamp(-18, 12, Math.PI * 0.25, 7.2, 11.0, 2.35);
    addRamp(22, -6, -Math.PI * 0.65, 7.2, 11.0, 2.1);
    addRamp(0, 24, Math.PI, 7.6, 10.5, 2.0);
  }

  // 6. Celebration Arches (Rainbow / Wayuu Kanasü)
  const arches: ArchItem[] = [];
  const archTrackTs = [0.21, 0.48, 0.68, 0.94];
  for (const t of archTrackTs) {
    const pt = trackCurve.getPointAt(t);
    const tan = trackCurve.getTangentAt(t).normalize();
    const yaw = Math.atan2(tan.x, tan.z);
    if (trackId === 'guajira') {
      buildWayuuArch(container, pt.x, pt.z, yaw, 7.8, textures.wayuuPattern);
    } else {
      buildRainbowArch(container, pt.x, pt.z, yaw, 7.6);
    }
    arches.push({ x: pt.x, z: pt.z, yaw, radius: 6.2, cooldown: 0 });
  }
  if (trackId === 'guajira') {
    buildWayuuArch(container, -12, -18, Math.PI * 0.25, 7.0, textures.wayuuPattern);
    arches.push({ x: -12, z: -18, yaw: Math.PI * 0.25, radius: 5.8, cooldown: 0 });
  } else {
    buildRainbowArch(container, -24, -14, Math.PI * 0.3, 6.8);
    arches.push({ x: -24, z: -14, yaw: Math.PI * 0.3, radius: 5.8, cooldown: 0 });
  }

  // 7. Spinning Golden Star-Coins (InstancedMesh — 1 draw call)
  const coins: CoinItem[] = [];
  const coinPositions: { x: number; y: number; z: number; phase: number }[] = [];

  const queueCoin = (x: number, y: number, z: number, phase: number) => {
    coinPositions.push({ x, y, z, phase });
  };

  for (let i = 0; i < 20; i++) {
    const t = (0.14 + i * 0.044) % 1;
    const pt = trackCurve.getPointAt(t);
    queueCoin(pt.x, 1.55, pt.z, i * 0.6);
  }
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const fx = Math.sin(r.yaw);
    const fz = Math.cos(r.yaw);
    queueCoin(r.x + fx * (r.length * 0.42), r.height + 1.9, r.z + fz * (r.length * 0.42), i * 1.1);
    queueCoin(r.x + fx * (r.length * 0.88), r.height + 2.4, r.z + fz * (r.length * 0.88), i * 1.1 + 0.5);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    queueCoin(4 + Math.cos(a) * 14, 1.55, -22 + Math.sin(a) * 14, i * 0.8);
  }

  // Shared star geometry: outer rim disc + inner octahedron star (merged via group baked into instances as single octahedron star for perf)
  const coinGeo = new THREE.OctahedronGeometry(0.95, 0);
  // Coins: single shared Standard material (few instances, OK to keep slight metal)
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xd4a428,
    roughness: 0.55,
    metalness: 0.3,
    emissive: 0x5a3a08,
    emissiveIntensity: 0.12,
    envMapIntensity: 0.15,
  });
  const coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, coinPositions.length);
  coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  coinMesh.castShadow = true;
  coinMesh.frustumCulled = false;
  const _coinDummy = new THREE.Object3D();
  for (let i = 0; i < coinPositions.length; i++) {
    const c = coinPositions[i];
    _coinDummy.position.set(c.x, c.y, c.z);
    _coinDummy.scale.setScalar(1);
    _coinDummy.rotation.set(0, c.phase, 0);
    _coinDummy.updateMatrix();
    coinMesh.setMatrixAt(i, _coinDummy.matrix);
    coins.push({
      index: i,
      x: c.x,
      baseY: c.y,
      z: c.z,
      collected: false,
      respawnTimer: 0,
      phase: c.phase,
      scale: 1,
    });
  }
  coinMesh.instanceMatrix.needsUpdate = true;
  container.add(coinMesh);

  // 7b. Floating Colorful Balloons (InstancedMesh — 1 draw call)
  const balloons: BalloonItem[] = [];
  const balloonColors = [0xe64956, 0x2a96d6, 0xeba823, 0x8d57cf, 0x45ab4e, 0xe66fa3];
  const balloonDefs: { x: number; y: number; z: number; color: number; points: number; phase: number }[] = [];

  const queueBalloon = (x: number, y: number, z: number, color: number, points: number, phase: number) => {
    balloonDefs.push({ x, y, z, color, points, phase });
  };

  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const fx = Math.sin(r.yaw);
    const fz = Math.cos(r.yaw);
    const rx = fz;
    const rz = -fx;

    const arcDefs = [
      { distMult: 0.74, side: -1.1, heightAdd: 2.8, pts: 3 },
      { distMult: 1.18, side: 0.0, heightAdd: 3.9, pts: 5 },
      { distMult: 1.62, side: 1.1, heightAdd: 3.25, pts: 3 },
    ];
    arcDefs.forEach((def, bidx) => {
      const bx = r.x + fx * (r.length * def.distMult) + rx * def.side;
      const bz = r.z + fz * (r.length * def.distMult) + rz * def.side;
      const by = r.height + def.heightAdd;
      const color = balloonColors[(i * 3 + bidx) % balloonColors.length];
      queueBalloon(bx, by, bz, color, def.pts, i * 1.4 + bidx * 1.1);
    });
  }

  const balloonGeo = new THREE.SphereGeometry(1.12, 14, 12);
  // White base + instanceColor (no unique materials / maps per balloon)
  const balloonMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const balloonMesh = new THREE.InstancedMesh(balloonGeo, balloonMat, Math.max(1, balloonDefs.length));
  balloonMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  balloonMesh.castShadow = true;
  balloonMesh.frustumCulled = false;
  const _balDummy = new THREE.Object3D();
  const _balCol = new THREE.Color();
  for (let i = 0; i < balloonDefs.length; i++) {
    const b = balloonDefs[i];
    const baseScale = b.points >= 5 ? 1.18 : 1.0;
    _balDummy.position.set(b.x, b.y, b.z);
    _balDummy.scale.set(0.96 * baseScale, 1.18 * baseScale, 0.96 * baseScale);
    _balDummy.rotation.set(0, 0, 0);
    _balDummy.updateMatrix();
    balloonMesh.setMatrixAt(i, _balDummy.matrix);
    _balCol.setHex(b.color);
    balloonMesh.setColorAt(i, _balCol);
    balloons.push({
      index: i,
      x: b.x,
      baseY: b.y,
      z: b.z,
      points: b.points,
      color: b.color,
      collected: false,
      respawnTimer: 0,
      phase: b.phase,
      scale: 1,
      baseScale,
    });
  }
  balloonMesh.instanceMatrix.needsUpdate = true;
  if (balloonMesh.instanceColor) balloonMesh.instanceColor.needsUpdate = true;
  container.add(balloonMesh);

  const obstacles: ObstacleDef[] = [];
  const animatedAnimals: AnimatedAnimal[] = [];
  const animatedSnakes: AnimatedSnake[] = [];
  const animatedBirds: AnimatedBird[] = [];
  const animatedWaves: AnimatedWave[] = [];
  let windmillBlades: THREE.Group | null = null;

  const isClearForProp = (x: number, z: number, minPad: number): boolean => {
    if (distToTrack(x, z) < trackWidth * 0.5 + minPad) return false;
    if (trackId === 'guajira' && Math.hypot(x - 10, z + 148) < 67 + minPad) return false;
    for (const r of ramps) {
      if (Math.hypot(x - r.x, z - r.z) < 13) return false;
    }
    for (const a of arches) {
      if (Math.hypot(x - a.x, z - a.z) < 10) return false;
    }
    for (const o of obstacles) {
      if (Math.hypot(x - o.x, z - o.z) < o.radius + minPad) return false;
    }
    if (Math.hypot(x - 4, z + 22) < 19) return false;
    return true;
  };

  let seed = trackId === 'guajira' ? 7841 : trackId === 'costa' ? 5399 : 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const clouds: CloudItem[] = [];

  if (trackId === 'guajira') {
    // =========================================================================
    // LA GUAJIRA: Rancherías, Enramadas con Chinchorros, Mochilas Wayuu,
    // Corrales de Yotojoro, Vacas, Chivos, Cardones, Divi-Divi y Mar Caribe
    // =========================================================================

    // Caribbean Desert Lagoon / Cabo de la Vela Cove
    buildPond(container, -36, 16, 10.5, 0x248ea6, 0xc7a372);
    obstacles.push({ x: -36, z: 16, radius: 10.8 });

    // Open Turquoise Caribbean Sea Bay along the northern Guajira coast (Cabo de la Vela / Punta Gallinas!)
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x1e8ca6,
      roughness: 0.4,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const shallowsMat = new THREE.MeshStandardMaterial({
      color: 0x3eb4c4,
      roughness: 0.45,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const wetSandMat = new THREE.MeshStandardMaterial({
      color: 0xd9be8c,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const foamMat = new THREE.MeshStandardMaterial({
      color: 0xe6f4f7,
      roughness: 0.72,
      transparent: true,
      opacity: 0.75,
    });

    // Outer Caribbean Sea sector spanning West -> North -> East horizon (z < 16)
    const outerSeaRing = new THREE.Mesh(
      new THREE.RingGeometry(boundaryRadius + 3.5, 336, 72, 1, -0.18, Math.PI + 0.36),
      seaMat
    );
    outerSeaRing.rotation.x = -Math.PI / 2;
    outerSeaRing.position.y = 0.03;
    container.add(outerSeaRing);

    const outerShallows = new THREE.Mesh(
      new THREE.RingGeometry(boundaryRadius + 0.5, boundaryRadius + 10, 64, 1, -0.15, Math.PI + 0.3),
      shallowsMat
    );
    outerShallows.rotation.x = -Math.PI / 2;
    outerShallows.position.y = 0.025;
    container.add(outerShallows);

    // Close Scenic Caribbean Cove right beside the northern track curve!
    const coveSand = new THREE.Mesh(new THREE.CircleGeometry(68, 48), wetSandMat);
    coveSand.rotation.x = -Math.PI / 2;
    coveSand.position.set(10, 0.015, -148);
    container.add(coveSand);

    const coveShallows = new THREE.Mesh(new THREE.CircleGeometry(64, 48), shallowsMat);
    coveShallows.rotation.x = -Math.PI / 2;
    coveShallows.position.set(10, 0.035, -148);
    container.add(coveShallows);

    const coveDeep = new THREE.Mesh(new THREE.CircleGeometry(57, 48), seaMat);
    coveDeep.rotation.x = -Math.PI / 2;
    coveDeep.position.set(10, 0.045, -148);
    container.add(coveDeep);

    // Gentle animated white surf wave strips along the close Caribbean shoreline
    for (let w = 0; w < 5; w++) {
      const waveMesh = new THREE.Mesh(
        new THREE.BoxGeometry(16 + (w % 2) * 5, 0.08, 0.75),
        foamMat
      );
      const wx = -26 + w * 18;
      const baseZ = -86 - Math.abs(wx - 10) * 0.14;
      waveMesh.position.set(wx, 0.06, baseZ);
      waveMesh.rotation.y = (wx - 10) * -0.012;
      container.add(waveMesh);
      animatedWaves.push({ mesh: waveMesh, baseZ, amp: 0.9, phase: w * 1.15 });
    }

    // Colorful Wayuu Fishing Sailboats (Cayucos) floating in the Guajira Caribbean Sea!
    const boatSpecs = [
      { x: -16, z: -104, yaw: 0.45, sailColor: 0xe64956 },
      { x: 18, z: -99, yaw: -0.6, sailColor: 0xf2b729 },
      { x: 46, z: -110, yaw: 0.9, sailColor: 0x2a96d6 },
    ];
    for (const bs of boatSpecs) {
      const boat = new THREE.Group();
      boat.position.set(bs.x, 0.12, bs.z);
      boat.rotation.y = bs.yaw;
      const hullMat = new THREE.MeshStandardMaterial({ color: 0x7a5130, roughness: 0.85 });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 3.8), hullMat);
      hull.position.y = 0.22;
      hull.castShadow = true;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 3.4, 7), hullMat);
      mast.position.set(0, 1.9, 0.2);
      const sail = new THREE.Mesh(
        new THREE.ConeGeometry(1.25, 2.5, 3),
        new THREE.MeshStandardMaterial({ color: bs.sailColor, roughness: 0.72, side: THREE.DoubleSide })
      );
      sail.position.set(0, 2.05, 0.15);
      sail.scale.set(0.15, 1.0, 1.1);
      boat.add(hull, mast, sail);
      container.add(boat);
    }

    // Landmark 1: Wayuu Ranchería + Enramada with Chinchorros & Mochila Stand (Center-East Oasis)
    buildWayuuRancheria(container, 28, 22, 0.35, textures.wayuuPattern, textures.contactShadow);
    obstacles.push({ x: 28, z: 22, radius: 5.6 });

    buildMochilaStand(container, 18, 26, -0.4, textures.wayuuPattern, textures.contactShadow);
    obstacles.push({ x: 18, z: 26, radius: 2.6 });

    // Wayuu women and children around Ranchería 1
    const w1 = buildWayuuWoman(container, 24, 23, 0.5, 1.1, textures.wayuuPattern, textures.contactShadow);
    animatedAnimals.push(w1);
    const c1 = buildWayuuChild(container, 21, 24, -0.8, 0.95, textures.wayuuPattern, textures.contactShadow, 0); // mother: w1
    animatedAnimals.push(c1);
    const c2 = buildWayuuChild(container, 19, 28, 1.2, 0.9, textures.wayuuPattern, textures.contactShadow, 0); // mother: w1 same group
    animatedAnimals.push(c2);

    // Landmark 2: Second Wayuu Ranchería + Enramada (North-West Zone)
    buildWayuuRancheria(container, -44, -22, 1.15, textures.wayuuPattern, textures.contactShadow);
    obstacles.push({ x: -44, z: -22, radius: 5.6 });

    buildMochilaStand(container, -24, 34, 0.65, textures.wayuuPattern, textures.contactShadow);
    obstacles.push({ x: -24, z: 34, radius: 2.6 });

    const w2 = buildWayuuWoman(container, -40, -20, -1.2, 1.08, textures.wayuuPattern, textures.contactShadow);
    animatedAnimals.push(w2);
    const w3 = buildWayuuWoman(container, -22, 32, 0.4, 1.05, textures.wayuuPattern, textures.contactShadow);
    animatedAnimals.push(w3);
    const c3 = buildWayuuChild(container, -42, -25, 0.8, 0.92, textures.wayuuPattern, textures.contactShadow, 1); // mother: w2
    animatedAnimals.push(c3);

    // Landmark 3: Mochila stand roadside
    buildMochilaStand(container, 40, -40, -1.1, textures.wayuuPattern, textures.contactShadow);
    obstacles.push({ x: 40, z: -40, radius: 2.6 });

    const w4 = buildWayuuWoman(container, 37, -38, 1.6, 1.1, textures.wayuuPattern, textures.contactShadow);
    animatedAnimals.push(w4);
    const c4 = buildWayuuChild(container, 42, -42, -0.5, 0.95, textures.wayuuPattern, textures.contactShadow, 2); // mother: w3/w4 group
    animatedAnimals.push(c4);

    // Landmark 3: Yotojoro Corrals with Goats & Cows
    buildYotojoroCorral(container, 32, -8, 6.8, textures.contactShadow);
    obstacles.push({ x: 32, z: -8, radius: 6.2 });

    // Helper to place cows & goats right beside the road edge ("cerca del camino") so players clearly see & hear them!
    const roadAnimalSpot = (t: number, side: 1 | -1, extraDist: number) => {
      const pt = trackCurve.getPointAt(t % 1);
      const tan = trackCurve.getTangentAt(t % 1).normalize();
      const rt = new THREE.Vector3().crossVectors(tan, up).normalize();
      const x = pt.x + rt.x * side * (trackWidth * 0.5 + extraDist);
      const z = pt.z + rt.z * side * (trackWidth * 0.5 + extraDist);
      const yawToRoad = Math.atan2(-rt.x * side, -rt.z * side);
      return { x, z, yawToRoad };
    };

    // Vacas (Cows) — placed right near the road shoulders + inside the corral!
    const roadsideCows: { t: number; side: 1 | -1; dist: number; yawOffset: number; variant: 'spotted' | 'brown'; scale: number }[] = [
      { t: 0.14, side: 1, dist: 3.6, yawOffset: 0.25, variant: 'spotted', scale: 1.1 },
      { t: 0.155, side: 1, dist: 4.4, yawOffset: -0.45, variant: 'brown', scale: 1.02 },
      { t: 0.28, side: -1, dist: 3.5, yawOffset: 0.35, variant: 'spotted', scale: 1.08 },
      { t: 0.41, side: 1, dist: 3.7, yawOffset: -0.2, variant: 'brown', scale: 1.05 },
      { t: 0.56, side: -1, dist: 3.6, yawOffset: 0.4, variant: 'spotted', scale: 1.1 },
      { t: 0.58, side: -1, dist: 4.5, yawOffset: -0.5, variant: 'spotted', scale: 1.0 },
      { t: 0.72, side: 1, dist: 3.5, yawOffset: 0.2, variant: 'brown', scale: 1.06 },
      { t: 0.89, side: -1, dist: 3.7, yawOffset: -0.35, variant: 'spotted', scale: 1.08 },
    ];
    roadsideCows.forEach((c, idx) => {
      const spot = roadAnimalSpot(c.t, c.side, c.dist);
      if (distToTrack(spot.x, spot.z) > trackWidth * 0.5 + 2.3) {
        const anim = buildCow(
          container,
          spot.x,
          spot.z,
          spot.yawToRoad + c.yawOffset,
          c.scale,
          c.variant,
          textures.contactShadow
        );
        anim.phase = idx * 1.1;
        anim.soundCooldown = 1.5 + idx * 0.6;
        animatedAnimals.push(anim);
        obstacles.push({ x: spot.x, z: spot.z, radius: 1.85 * c.scale });
      }
    });
    // Extra cows inside the Yotojoro corral
    [
      { x: 30, z: -9, yaw: 0.5, variant: 'spotted' as const, scale: 1.08 },
      { x: 35, z: -6, yaw: -2.1, variant: 'brown' as const, scale: 1.04 },
    ].forEach((c, idx) => {
      const anim = buildCow(container, c.x, c.z, c.yaw, c.scale, c.variant, textures.contactShadow);
      anim.phase = idx * 1.3 + 0.5;
      anim.soundCooldown = 2.0;
      animatedAnimals.push(anim);
      obstacles.push({ x: c.x, z: c.z, radius: 1.85 * c.scale });
    });

    // Manadas de Chivos (Goat Herds) — always in herds, with bold chivos crossing the road!
    const goatColors = [0xf2eadc, 0xc88a55, 0x9c6238, 0xe5d8c0];
    const goatHerds = [
      { t: 0.08, side: -1 as const },
      { t: 0.28, side: 1 as const },
      { t: 0.55, side: -1 as const },
      { t: 0.82, side: 1 as const },
    ];
    goatHerds.forEach((herd, hIdx) => {
      const herdOffsets = [
        { dist: 1.2, dtOffset: -0.006, scale: 1.06, yaw: 0.15 }, // chivo crossing/standing right on the road!
        { dist: 3.5, dtOffset: 0.004, scale: 0.98, yaw: -0.45 },
        { dist: 4.2, dtOffset: 0.014, scale: 1.02, yaw: 0.35 },
      ];
      const motherIndices: number[] = [];
      herdOffsets.forEach((ho, i) => {
        const spot = roadAnimalSpot(herd.t + ho.dtOffset, herd.side, ho.dist);
        const anim = buildGoat(
          container,
          spot.x,
          spot.z,
          spot.yawToRoad + ho.yaw,
          ho.scale,
          goatColors[(hIdx * 3 + i) % goatColors.length],
          textures.contactShadow
        );
        anim.phase = hIdx * 1.4 + i * 0.6;
        anim.soundCooldown = 1.0 + i * 0.4;
        motherIndices.push(animatedAnimals.length);
        animatedAnimals.push(anim);
        obstacles.push({ x: spot.x, z: spot.z, radius: 1.25 * ho.scale });
      });

      const kidOffsets = [
        { dist: 2.5, dtOffset: -0.001, scale: 0.66, yaw: -0.2, mother: 0 },
        { dist: 5.2, dtOffset: 0.01, scale: 0.7, yaw: 0.25, mother: 2 },
      ];
      kidOffsets.forEach((kid, i) => {
        const spot = roadAnimalSpot(herd.t + kid.dtOffset, herd.side, kid.dist);
        const anim = buildGoat(
          container,
          spot.x,
          spot.z,
          spot.yawToRoad + kid.yaw,
          kid.scale,
          goatColors[(hIdx * 3 + i + 1) % goatColors.length],
          textures.contactShadow,
          true,
          motherIndices[kid.mother]
        );
        anim.phase = hIdx * 1.7 + i * 0.8;
        anim.soundCooldown = 1.8 + i * 0.4;
        animatedAnimals.push(anim);
        obstacles.push({ x: spot.x, z: spot.z, radius: 0.9 * kid.scale });
      });
    });

    // Osos Hormigueros (Solitary Guajira Anteaters)
    const anteaters = [
      { x: -38, z: 32, yaw: 1.1, scale: 1.12 },
      { x: 45, z: -38, yaw: -0.7, scale: 1.16 },
      { x: -58, z: -42, yaw: 2.3, scale: 1.08 },
    ];
    anteaters.forEach((ae, idx) => {
      const anim = buildAnteater(container, ae.x, ae.z, ae.yaw, ae.scale, textures.contactShadow);
      anim.phase = idx * 1.5;
      animatedAnimals.push(anim);
      obstacles.push({ x: ae.x, z: ae.z, radius: 1.4 * ae.scale });
    });
    // Corral & ranchería goats
    [
      { x: 29, z: -5, yaw: 1.6, color: 0xf2eadc, scale: 1.04 },
      { x: 34, z: -11, yaw: -0.9, color: 0xc88a55, scale: 0.98 },
      { x: 23, z: 16, yaw: -1.8, color: 0xe5d8c0, scale: 1.02 },
    ].forEach((g, idx) => {
      const anim = buildGoat(container, g.x, g.z, g.yaw, g.scale, g.color, textures.contactShadow);
      anim.phase = idx * 1.1;
      anim.soundCooldown = 2.0;
      animatedAnimals.push(anim);
      obstacles.push({ x: g.x, z: g.z, radius: 1.28 * g.scale });
    });

    // Wading Pink Flamingos (Tococo) near the Cabo de la Vela desert lagoon!
    const wadingFlamingos = [
      { x: -29, z: 12, yaw: 0.7 },
      { x: -31, z: 22, yaw: -1.1 },
      { x: -41, z: 14, yaw: 2.0 },
    ];
    wadingFlamingos.forEach((f, idx) => {
      const anim = buildWadingFlamingo(container, f.x, f.z, f.yaw, textures.contactShadow);
      anim.phase = idx * 1.4;
      animatedAnimals.push(anim);
    });

    // Iguanas de La Guajira (emerald & golden-green iguanas with dorsal crests basking along roadside!)
    const iguanaSpots: { x: number; z: number; yaw: number; scale: number; emerald: boolean }[] = [
      { x: -24, z: 48, yaw: 0.5, scale: 1.35, emerald: true },
      { x: -12, z: 54, yaw: -0.9, scale: 1.25, emerald: false },
      { x: 24, z: 46, yaw: 2.1, scale: 1.35, emerald: true },
      { x: 64, z: 32, yaw: -2.4, scale: 1.28, emerald: false },
      { x: 62, z: -12, yaw: 1.2, scale: 1.3, emerald: true },
      { x: 46, z: -50, yaw: -0.4, scale: 1.32, emerald: false },
      { x: 0, z: -56, yaw: 0.8, scale: 1.36, emerald: true },
      { x: -46, z: -38, yaw: 2.6, scale: 1.28, emerald: true },
      { x: -66, z: -16, yaw: -1.5, scale: 1.3, emerald: false },
      { x: -56, z: 38, yaw: 0.3, scale: 1.35, emerald: true },
      { x: 10, z: 18, yaw: -2.0, scale: 1.25, emerald: true },
      { x: -18, z: -14, yaw: 1.5, scale: 1.3, emerald: false },
    ];
    iguanaSpots.forEach((ig, idx) => {
      if (distToTrack(ig.x, ig.z) > trackWidth * 0.5 + 1.4) {
        const anim = buildIguana(container, ig.x, ig.z, ig.yaw, ig.scale, ig.emerald, textures.contactShadow);
        anim.phase = idx * 0.85;
        animatedAnimals.push(anim);
      }
    });

    // Culebras de La Guajira (colorful banded coral & desert boa snakes slithering in sunny sand clearings!)
    const snakeSpots: { x: number; z: number; yaw: number; scale: number; variant: 'coral' | 'desert' }[] = [
      { x: -30, z: 46, yaw: 0.4, scale: 1.28, variant: 'coral' },
      { x: -4, z: 53, yaw: -1.2, scale: 1.3, variant: 'desert' },
      { x: 36, z: 44, yaw: 1.8, scale: 1.25, variant: 'coral' },
      { x: 66, z: 18, yaw: -2.2, scale: 1.32, variant: 'desert' },
      { x: 54, z: -42, yaw: 0.6, scale: 1.26, variant: 'coral' },
      { x: 24, z: -58, yaw: -0.8, scale: 1.3, variant: 'desert' },
      { x: -18, z: -56, yaw: 2.3, scale: 1.28, variant: 'coral' },
      { x: -58, z: -44, yaw: 1.1, scale: 1.24, variant: 'desert' },
      { x: -68, z: 6, yaw: -0.3, scale: 1.3, variant: 'coral' },
      { x: -48, z: 44, yaw: 2.7, scale: 1.26, variant: 'desert' },
      { x: 2, z: -8, yaw: -1.7, scale: 1.28, variant: 'coral' },
    ];
    snakeSpots.forEach((sn, idx) => {
      if (distToTrack(sn.x, sn.z) > trackWidth * 0.5 + 1.3) {
        const anim = buildSnake(container, sn.x, sn.z, sn.yaw, sn.scale, sn.variant, textures.contactShadow);
        anim.phase = idx * 0.95;
        animatedSnakes.push(anim);
      }
    });

    // Flying Regional Birds of La Guajira: Coastal Seagulls (Gaviotas), Pink Flamingos & Cardinals!
    for (let i = 0; i < 9; i++) {
      const species: BirdSpecies = i < 4 ? 'seagull' : i < 7 ? 'flamingo' : 'cardinal';
      const isSeagull = species === 'seagull';
      const isFlamingo = species === 'flamingo';
      animatedBirds.push(
        buildBird(
          container,
          species,
          isSeagull ? -20 + i * 22 : isFlamingo ? -36 + (i - 5) * 14 : (i - 7) * 32,
          isSeagull ? -82 : isFlamingo ? 16 : i % 2 === 0 ? 28 : -22,
          isSeagull ? 13 + (i % 2) * 3 : isFlamingo ? 14 + (i - 4) * 2 : 11 + (i % 3) * 3,
          isSeagull ? 36 + i * 5 : isFlamingo ? 26 + i * 4 : 32 + i * 5,
          isSeagull ? 22 + i * 4 : isFlamingo ? 22 + i * 4 : 26 + i * 5,
          isSeagull ? 0.42 + i * 0.03 : isFlamingo ? 0.34 + i * 0.03 : 0.45 + i * 0.04,
          i * 1.15
        )
      );
    }

    // Cardón cacti by type — InstancedMesh (column + arms)
    const cactusMat1 = makeInstancedColorMat(0x3b7a44);
    const cactusMat2 = makeInstancedColorMat(0x4c8b4e);
    const fruitMat = makeInstancedColorMat(0xd1525a);
    const maxCacti = 42;
    const cactusBodyMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.55, 0.65, 4.2, 8),
      cactusMat1,
      maxCacti
    );
    const cactusArmMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.28, 0.32, 1.6, 6),
      cactusMat2,
      maxCacti * 2
    );
    const cactusFruitMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.22, 6, 6),
      fruitMat,
      maxCacti * 2
    );
    cactusBodyMesh.castShadow = true;
    cactusArmMesh.castShadow = true;
    cactusBodyMesh.count = 0;
    cactusArmMesh.count = 0;
    cactusFruitMesh.count = 0;
    const _cactusDummy = new THREE.Object3D();
    let cactiPlaced = 0;
    let attempts = 0;
    while (cactiPlaced < maxCacti && attempts < 600) {
      attempts++;
      const angle = rand() * Math.PI * 2;
      const rad = 12 + rand() * (boundaryRadius - 18);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearForProp(x, z, 4.6)) continue;

      const sc = 0.85 + rand() * 0.55;
      const yaw = rand() * Math.PI * 2;
      _cactusDummy.position.set(x, 2.1 * sc, z);
      _cactusDummy.scale.set(sc, sc, sc);
      _cactusDummy.rotation.set(0, yaw, 0);
      _cactusDummy.updateMatrix();
      cactusBodyMesh.setMatrixAt(cactusBodyMesh.count++, _cactusDummy.matrix);

      // Two arms
      for (const side of [-1, 1]) {
        _cactusDummy.position.set(x + side * 0.7 * sc, 2.8 * sc, z);
        _cactusDummy.scale.set(sc, sc * 0.7, sc);
        _cactusDummy.rotation.set(0, yaw, side * 0.9);
        _cactusDummy.updateMatrix();
        cactusArmMesh.setMatrixAt(cactusArmMesh.count++, _cactusDummy.matrix);
        _cactusDummy.position.set(x + side * 1.1 * sc, 3.5 * sc, z);
        _cactusDummy.scale.set(sc, sc, sc);
        _cactusDummy.rotation.set(0, 0, 0);
        _cactusDummy.updateMatrix();
        cactusFruitMesh.setMatrixAt(cactusFruitMesh.count++, _cactusDummy.matrix);
      }
      obstacles.push({ x, z, radius: 1.25 * sc });
      cactiPlaced++;
    }
    for (const m of [cactusBodyMesh, cactusArmMesh, cactusFruitMesh]) {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
      container.add(m);
    }

    // Iconic Wind-Bent Divi-Divi Trees
    const diviTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4d34, roughness: 0.95 });
    const diviLeafMat = new THREE.MeshStandardMaterial({ color: 0x527d3c, roughness: 0.92 });
    let diviPlaced = 0;
    attempts = 0;
    while (diviPlaced < 18 && attempts < 360) {
      attempts++;
      const angle = rand() * Math.PI * 2;
      const rad = 16 + rand() * (boundaryRadius - 22);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearForProp(x, z, 5.2)) continue;
      const sc = 0.9 + rand() * 0.45;
      buildDiviDiviTree(container, x, z, sc, diviTrunkMat, diviLeafMat, textures.contactShadow);
      obstacles.push({ x, z, radius: 1.65 * sc });
      diviPlaced++;
    }

    // Warm Terracotta Sandstone Rocks & Desert Shrubs
    const sandstoneMat = new THREE.MeshStandardMaterial({ color: 0xa66e46, roughness: 0.92 });
    let rocksPlaced = 0;
    attempts = 0;
    while (rocksPlaced < 16 && attempts < 240) {
      attempts++;
      const angle = rand() * Math.PI * 2;
      const rad = 18 + rand() * (boundaryRadius - 24);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearForProp(x, z, 4.8)) continue;
      const rScale = 1.15 + rand() * 1.15;
      const rockGroup = new THREE.Group();
      const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(rScale, 1), sandstoneMat);
      mainRock.scale.set(1.25, 0.72, 1.0);
      mainRock.position.y = rScale * 0.42;
      mainRock.castShadow = true;
      mainRock.receiveShadow = true;
      const sideRock = new THREE.Mesh(new THREE.DodecahedronGeometry(rScale * 0.58, 0), sandstoneMat);
      sideRock.position.set(rScale * 0.78, rScale * 0.3, rScale * 0.3);
      sideRock.castShadow = true;
      rockGroup.add(mainRock, sideRock);
      rockGroup.position.set(x, 0, z);
      rockGroup.rotation.y = rand() * Math.PI * 2;
      container.add(rockGroup);
      obstacles.push({ x, z, radius: rScale * 1.15 });
      rocksPlaced++;
    }

    // Desert Scrub Tufts (Trupillo / dry shrubs)
    const scrubCount = 95;
    const scrubGeo = new THREE.DodecahedronGeometry(0.85, 1);
    const scrubMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94 });
    const scrubMesh = new THREE.InstancedMesh(scrubGeo, scrubMat, scrubCount);
    scrubMesh.castShadow = true;
    const scrubPalette = [0x6e8544, 0x858a48, 0x5c783f, 0x99804c];
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    let sIdx = 0;
    for (let i = 0; i < 380 && sIdx < scrubCount; i++) {
      const a = rand() * Math.PI * 2;
      const rad = 10 + rand() * (boundaryRadius - 12);
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      if (distToTrack(x, z) < trackWidth * 0.5 + 3.0) continue;
      if (!isClearForProp(x, z, 2.4)) continue;
      const sc = 0.65 + rand() * 0.75;
      dummy.position.set(x, sc * 0.38, z);
      dummy.scale.set(sc * 1.3, sc * 0.65, sc * 1.15);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.updateMatrix();
      scrubMesh.setMatrixAt(sIdx, dummy.matrix);
      tmpColor.setHex(scrubPalette[sIdx % scrubPalette.length]);
      scrubMesh.setColorAt(sIdx, tmpColor);
      sIdx++;
    }
    scrubMesh.count = sIdx;
    scrubMesh.instanceMatrix.needsUpdate = true;
    if (scrubMesh.instanceColor) scrubMesh.instanceColor.needsUpdate = true;
    scrubMesh.computeBoundingSphere();
    container.add(scrubMesh);

    // Desert Yotojoro Perimeter Fence + Terracotta Dunes & Pilón de Azúcar Mesas
    buildCountryFenceRing(container, boundaryRadius + 2.5, 0x9c7b56, 0x8a6b49);
    buildGuajiraHorizon(container, boundaryRadius + 24, cactusMat1, fruitMat, rand);
  } else if (trackId === 'costa') {
    // =========================================================================
    // COSTA PALMERAS: Mar Caribe, Palmeras, Faro Costero, Sombrillas y Olas
    // =========================================================================
    buildPond(container, -32, 18, 10.5, 0x2692ad, 0xd4c294);
    obstacles.push({ x: -32, z: 18, radius: 10.8 });

    // Coastal Lighthouse Landmark
    buildLighthouse(container, 28, 20, textures.contactShadow);
    obstacles.push({ x: 28, z: 20, radius: 4.2 });

    // Outer Caribbean Turquoise Sea Halo around the Beach Island
    const seaRing = new THREE.Mesh(
      new THREE.RingGeometry(boundaryRadius + 6, 330, 64),
      new THREE.MeshStandardMaterial({
        color: 0x218099,
        roughness: 0.42,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    seaRing.rotation.x = -Math.PI / 2;
    seaRing.position.y = 0.02;
    container.add(seaRing);

    // Palms by type — InstancedMesh (trunk + frond cone)
    const palmTrunkMat = makeInstancedColorMat(0x85603e);
    const palmLeafMat = makeInstancedColorMat(0x3b8c42);
    const maxPalms = 46;
    const palmTrunkMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.38, 5.2, 8),
      palmTrunkMat,
      maxPalms
    );
    const palmFrondMesh = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.8, 2.4, 6),
      palmLeafMat,
      maxPalms * 5
    );
    palmTrunkMesh.castShadow = true;
    palmFrondMesh.castShadow = true;
    palmTrunkMesh.count = 0;
    palmFrondMesh.count = 0;
    const _palmDummy = new THREE.Object3D();
    let palms = 0;
    let attempts = 0;
    while (palms < maxPalms && attempts < 550) {
      attempts++;
      const angle = rand() * Math.PI * 2;
      const rad = 12 + rand() * (boundaryRadius - 17);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearForProp(x, z, 5.0)) continue;
      const sc = 0.85 + rand() * 0.45;
      const yaw = rand() * Math.PI * 2;
      _palmDummy.position.set(x, 2.6 * sc, z);
      _palmDummy.scale.set(sc, sc, sc);
      _palmDummy.rotation.set(0.08, yaw, 0.04);
      _palmDummy.updateMatrix();
      palmTrunkMesh.setMatrixAt(palmTrunkMesh.count++, _palmDummy.matrix);
      for (let f = 0; f < 5; f++) {
        const fy = 5.2 * sc;
        const a = (f / 5) * Math.PI * 2 + yaw;
        _palmDummy.position.set(x + Math.cos(a) * 0.3 * sc, fy, z + Math.sin(a) * 0.3 * sc);
        _palmDummy.scale.set(sc * 0.9, sc * 0.85, sc * 0.9);
        _palmDummy.rotation.set(0.55, a, 0);
        _palmDummy.updateMatrix();
        palmFrondMesh.setMatrixAt(palmFrondMesh.count++, _palmDummy.matrix);
      }
      obstacles.push({ x, z, radius: 1.35 * sc });
      palms++;
    }
    palmTrunkMesh.instanceMatrix.needsUpdate = true;
    palmFrondMesh.instanceMatrix.needsUpdate = true;
    palmTrunkMesh.computeBoundingSphere();
    palmFrondMesh.computeBoundingSphere();
    container.add(palmTrunkMesh, palmFrondMesh);

    // Colorful Beach Umbrellas
    const umbColors = [0xe05257, 0x2b8ec4, 0xeba823, 0x2ca07a];
    let umbPlaced = 0;
    attempts = 0;
    while (umbPlaced < 12 && attempts < 260) {
      attempts++;
      const angle = rand() * Math.PI * 2;
      const rad = 16 + rand() * (boundaryRadius - 24);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearForProp(x, z, 4.4)) continue;
      buildBeachUmbrella(container, x, z, umbColors[umbPlaced % umbColors.length], textures.contactShadow);
      obstacles.push({ x, z, radius: 1.8 });
      umbPlaced++;
    }

    buildCountryFenceRing(container, boundaryRadius + 2.5, 0xc2b28a, 0xb0a07a);

    // Flying Regional Birds of Costa Palmeras: Seagulls & Tropical Macaws!
    for (let i = 0; i < 7; i++) {
      const isMacaw = i >= 4;
      animatedBirds.push(
        buildBird(
          container,
          isMacaw ? 'macaw' : 'seagull',
          isMacaw ? (i - 5) * 35 : (i - 1.5) * 28,
          isMacaw ? 10 : -12 + i * 10,
          isMacaw ? 13 + (i % 2) * 3 : 16 + i * 2.2,
          30 + i * 7,
          24 + i * 6,
          isMacaw ? 0.44 + i * 0.03 : 0.36 + i * 0.04,
          i * 1.05
        )
      );
    }
  } else {
    // =========================================================================
    // PRADERA VERDE: Classic Meadow, Windmill, Pond, Forest & Green Valley
    // =========================================================================
    windmillBlades = buildWindmill(container, 28, 22, textures.contactShadow);
    obstacles.push({ x: 28, z: 22, radius: 4.0 });

    buildPond(container, -36, 18, 9.5, 0x2d7d99, 0x98a4b0);
    obstacles.push({ x: -36, z: 18, radius: 9.8 });

    // Trees by type — InstancedMesh (trunk + foliage per species)
    // Shared trunk mat; foliage uses white + instanceColor for variety (no texture maps)
    const treeTrunkMat = makeInstancedColorMat(0x6b4423);
    const pineLeafMat = makeInstancedColorMat(0xffffff); // colored per-instance
    const roundLeafMat = makeInstancedColorMat(0xffffff);

    const maxPines = 32;
    const maxRound = 32;
    const pineTrunkMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.42, 0.68, 2.8, 8),
      treeTrunkMat,
      maxPines
    );
    const pineLeafMesh = new THREE.InstancedMesh(
      new THREE.ConeGeometry(2.4, 3.6, 8),
      pineLeafMat,
      maxPines * 3
    );
    const roundTrunkMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.45, 0.72, 3.4, 8),
      treeTrunkMat,
      maxRound
    );
    const roundLeafMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(2.1, 10, 8),
      roundLeafMat,
      maxRound * 3
    );
    for (const m of [pineTrunkMesh, pineLeafMesh, roundTrunkMesh, roundLeafMesh]) {
      m.castShadow = true;
      m.frustumCulled = true;
      m.count = 0;
    }

    const _propDummy = new THREE.Object3D();
    const _instColor = new THREE.Color();
    const placeInstance = (
      mesh: THREE.InstancedMesh,
      x: number,
      y: number,
      z: number,
      sx: number,
      sy: number,
      sz: number,
      ry: number
    ) => {
      if (mesh.count >= mesh.instanceMatrix.count) return;
      _propDummy.position.set(x, y, z);
      _propDummy.scale.set(sx, sy, sz);
      _propDummy.rotation.set(0, ry, 0);
      _propDummy.updateMatrix();
      mesh.setMatrixAt(mesh.count, _propDummy.matrix);
      mesh.count++;
    };

    let treesPlaced = 0;
    let attempts = 0;
    while (treesPlaced < 58 && attempts < 600) {
      attempts++;
      const angle = rand() * Math.PI * 2;
      const rad = 12 + rand() * (boundaryRadius - 18);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearForProp(x, z, 5.2)) continue;

      const scale = 0.85 + rand() * 0.5;
      const yaw = rand() * Math.PI * 2;
      const isPine = rand() > 0.48;

      if (isPine) {
        if (pineTrunkMesh.count >= maxPines) continue;
        placeInstance(pineTrunkMesh, x, 1.4 * scale, z, scale, scale, scale, yaw);
        const pinePalette = [0x2d6a2e, 0x3b7d3b, 0x245e3d, 0x467f58];
        const leafHex = pinePalette[treesPlaced % pinePalette.length];
        _instColor.setHex(leafHex);
        for (const [yy, sxy, sy] of [
          [3.8, 1, 1],
          [5.8, 0.78, 0.85],
          [7.5, 0.55, 0.7],
        ] as const) {
          const idx = pineLeafMesh.count;
          placeInstance(pineLeafMesh, x, yy * scale, z, scale * sxy, scale * sy, scale * sxy, yaw);
          pineLeafMesh.setColorAt(idx, _instColor);
        }
      } else {
        if (roundTrunkMesh.count >= maxRound) continue;
        placeInstance(roundTrunkMesh, x, 1.7 * scale, z, scale, scale, scale, yaw);
        const roundPalette = [0x3b7d3b, 0x4a8c44, 0x2d6a2e, 0x467f58];
        const leafHex = roundPalette[treesPlaced % roundPalette.length];
        _instColor.setHex(leafHex);
        for (const [xx, yy, zz, sc] of [
          [0, 4.7, 0, 1],
          [-1.2, 3.9, 0.4, 0.7],
          [1.15, 4.0, -0.4, 0.65],
        ] as const) {
          const idx = roundLeafMesh.count;
          placeInstance(
            roundLeafMesh,
            x + xx * scale,
            yy * scale,
            z + zz * scale,
            scale * sc,
            scale * sc * 0.95,
            scale * sc,
            yaw
          );
          roundLeafMesh.setColorAt(idx, _instColor);
        }
      }
      obstacles.push({ x, z, radius: 1.55 * scale });
      treesPlaced++;
    }
    for (const m of [pineTrunkMesh, pineLeafMesh, roundTrunkMesh, roundLeafMesh]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
      container.add(m);
    }

    const bushCount = 110;
    const bushGeo = new THREE.DodecahedronGeometry(0.95, 1);
    const bushMat = makeInstancedColorMat(0xffffff);
    const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    bushMesh.castShadow = true;
    bushMesh.receiveShadow = true;
    const bushPalette = [0x2d6a2e, 0x387836, 0x45883f, 0x265c3b];
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    let bIdx = 0;
    for (let i = 0; i < 420 && bIdx < bushCount; i++) {
      const a = rand() * Math.PI * 2;
      const rad = 8 + rand() * (boundaryRadius - 10);
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      if (distToTrack(x, z) < trackWidth * 0.5 + 3.0) continue;
      if (!isClearForProp(x, z, 2.5)) continue;
      const sc = 0.7 + rand() * 0.8;
      dummy.position.set(x, sc * 0.45, z);
      dummy.scale.set(sc * 1.25, sc * 0.8, sc * 1.15);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.updateMatrix();
      bushMesh.setMatrixAt(bIdx, dummy.matrix);
      tmpColor.setHex(bushPalette[bIdx % bushPalette.length]);
      bushMesh.setColorAt(bIdx, tmpColor);
      bIdx++;
    }
    bushMesh.count = bIdx;
    bushMesh.instanceMatrix.needsUpdate = true;
    if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
    bushMesh.computeBoundingSphere();
    container.add(bushMesh);

    const rockMat = new THREE.MeshStandardMaterial({ color: 0x768494, roughness: 0.92 });
    let rocksPlaced = 0;
    attempts = 0;
    while (rocksPlaced < 12 && attempts < 200) {
      attempts++;
      const angle = rand() * Math.PI * 2;
      const rad = 20 + rand() * (boundaryRadius - 28);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      if (!isClearForProp(x, z, 5.0)) continue;

      const rScale = 1.2 + rand() * 1.1;
      const rockGroup = new THREE.Group();
      const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(rScale, 1), rockMat);
      mainRock.scale.set(1.2, 0.75, 1.0);
      mainRock.position.y = rScale * 0.45;
      mainRock.castShadow = true;
      mainRock.receiveShadow = true;
      const sideRock = new THREE.Mesh(new THREE.DodecahedronGeometry(rScale * 0.6, 0), rockMat);
      sideRock.position.set(rScale * 0.8, rScale * 0.32, rScale * 0.3);
      sideRock.castShadow = true;
      rockGroup.add(mainRock, sideRock);
      rockGroup.position.set(x, 0, z);
      rockGroup.rotation.y = rand() * Math.PI * 2;
      container.add(rockGroup);
      obstacles.push({ x, z, radius: rScale * 1.15 });
      rocksPlaced++;
    }

    const flowerCount = 90;
    const flowerGeo = new THREE.SphereGeometry(0.42, 8, 8);
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xd9e0d9, roughness: 0.85 });
    const flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
    const flowerPalette = [0xc95a5a, 0xc9a838, 0xc7748d, 0x5c96bd, 0x916ab8];
    let fIdx = 0;
    for (let i = 0; i < 320 && fIdx < flowerCount; i++) {
      const a = rand() * Math.PI * 2;
      const rad = 10 + rand() * (boundaryRadius - 14);
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      if (distToTrack(x, z) < trackWidth * 0.5 + 2.2) continue;
      dummy.position.set(x, 0.24, z);
      const sc = 0.7 + rand() * 0.75;
      dummy.scale.set(sc, sc * 0.65, sc);
      dummy.updateMatrix();
      flowerMesh.setMatrixAt(fIdx, dummy.matrix);
      tmpColor.setHex(flowerPalette[fIdx % flowerPalette.length]);
      flowerMesh.setColorAt(fIdx, tmpColor);
      fIdx++;
    }
    flowerMesh.count = fIdx;
    flowerMesh.instanceMatrix.needsUpdate = true;
    if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
    flowerMesh.computeBoundingSphere();
    container.add(flowerMesh);

    buildCountryFenceRing(container, boundaryRadius + 2.5, 0xb09878, 0xa18868);

  // Leaf materials for horizon hills
  const leafMats: THREE.Material[] = [
    new THREE.MeshStandardMaterial({ color: 0x6b8e23, roughness: 0.95 }),
    new THREE.MeshStandardMaterial({ color: 0x5c7a1e, roughness: 0.97 }),
    new THREE.MeshStandardMaterial({ color: 0x4a6e18, roughness: 0.96 }),
  ];

  buildHorizonHills(container, boundaryRadius + 26, treeTrunkMat, leafMats, rand);

    // Flying Regional Birds of Pradera Verde: Valley Hawks & Song Bluebirds!
    for (let i = 0; i < 6; i++) {
      const isHawk = i < 2;
      animatedBirds.push(
        buildBird(
          container,
          isHawk ? 'meadow_hawk' : 'bluebird',
          (i - 2.5) * 24,
          (i % 2 === 0 ? 18 : -20),
          isHawk ? 18 + i * 3 : 11 + (i % 3) * 2.5,
          34 + i * 7,
          28 + i * 6,
          isHawk ? 0.3 + i * 0.05 : 0.46 + i * 0.04,
          i * 1.2
        )
      );
    }
  }

  // Soft Clouds
  const cloudMat = new THREE.MeshStandardMaterial({
    color: trackId === 'guajira' ? 0xded5c8 : 0xc9d7db,
    roughness: 1.0,
    metalness: 0.0,
  });
  for (let i = 0; i < 16; i++) {
    const cg = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const r = 4.5 + rand() * 4.5;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
      puff.position.set((p - puffs / 2) * 4.8, (rand() - 0.3) * 2.2, (rand() - 0.5) * 3.5);
      puff.scale.set(1.2, 0.75, 1.0);
      cg.add(puff);
    }
    const cx = (rand() - 0.5) * 280;
    const cz = (rand() - 0.5) * 260;
    const cy = 44 + rand() * 24;
    cg.position.set(cx, cy, cz);
    container.add(cg);
    clouds.push({ group: cg, speed: 1.2 + rand() * 1.6, baseX: cx, baseZ: cz });
  }

  const getGroundHeight = (x: number, z: number) => {
    let bestY = 0;
    let onRamp = false;
    let rampLaunchBoost = 0;

    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const dx = x - r.x;
      const dz = z - r.z;
      const sinY = Math.sin(r.yaw);
      const cosY = Math.cos(r.yaw);
      const localX = dx * cosY - dz * sinY;
      const localZ = dx * sinY + dz * cosY;

      const halfW = r.width * 0.5 + 0.4;
      const halfL = r.length * 0.5;
      if (Math.abs(localX) <= halfW && localZ >= -halfL - 0.5 && localZ <= halfL + 0.4) {
        const t = THREE.MathUtils.clamp((localZ + halfL) / r.length, 0, 1);
        const y = t * r.height;
        if (y >= bestY) {
          bestY = y;
          onRamp = true;
          if (t > 0.82) rampLaunchBoost = 1;
        }
      }
    }
    return { y: bestY, onRamp, rampLaunchBoost };
  };

  return {
    trackId,
    startPosition,
    startYaw,
    boundaryRadius,
    ramps,
    obstacles,
    coins,
    coinMesh,
    balloons,
    balloonMesh,
    arches,
    clouds,
    windmillBlades,
    animatedAnimals,
    animatedSnakes,
    animatedBirds,
    animatedWaves,
    getGroundHeight,
    getTrackGuidePoint,
  };
}

function buildStartArch(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  checkerTex: THREE.CanvasTexture
): void {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = yaw;

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xc95a4c, roughness: 0.65 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xd4a428, roughness: 0.55 });
  const bannerMat = new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.65 });

  const span = 8.4;
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 7.6, 16), pillarMat);
    pillar.position.set(side * span, 3.8, 0);
    pillar.castShadow = true;
    group.add(pillar);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 14), capMat);
    cap.position.set(side * span, 7.8, 0);
    cap.castShadow = true;
    group.add(cap);
  }

  const banner = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 1.0, 1.85, 0.5), bannerMat);
  banner.position.set(0, 6.75, 0);
  banner.castShadow = true;
  group.add(banner);

  container.add(group);
}

function buildRampMesh(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  width: number,
  length: number,
  height: number,
  rampTex: THREE.CanvasTexture
): void {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = yaw;

  const shape = new THREE.Shape();
  shape.moveTo(-length / 2, 0);
  shape.lineTo(length / 2, 0);
  shape.lineTo(length / 2, height);
  shape.lineTo(-length / 2, 0);

  const sideMat = new THREE.MeshStandardMaterial({ color: 0xc26e28, roughness: 0.75 });
  const wedgeGeo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  wedgeGeo.translate(0, 0, -width / 2);
  wedgeGeo.rotateY(-Math.PI / 2);
  const wedge = new THREE.Mesh(wedgeGeo, sideMat);
  wedge.castShadow = true;
  wedge.receiveShadow = true;
  group.add(wedge);

  const slopeLen = Math.hypot(length, height);
  const slopeAngle = Math.atan2(height, length);
  const deckGeo = new THREE.PlaneGeometry(width - 0.1, slopeLen);
  const deckMat = new THREE.MeshStandardMaterial({
    map: rampTex,
    roughness: 0.68,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.rotation.x = -Math.PI / 2 - slopeAngle;
  deck.position.set(0, height * 0.5 + 0.04, 0);
  deck.receiveShadow = true;
  group.add(deck);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xd0d7de, roughness: 0.6 });
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.35, slopeLen), railMat);
    rail.position.set(side * (width * 0.5 + 0.05), height * 0.5 + 0.22, 0);
    rail.rotation.x = -slopeAngle;
    rail.castShadow = true;
    group.add(rail);
  }

  container.add(group);
}

function buildRainbowArch(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  radius: number
): void {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = yaw;

  const colors = [0xb84c50, 0xc29832, 0x568c2e, 0x296a96, 0x724ea6];
  colors.forEach((hex, idx) => {
    const bandR = radius + (colors.length - 1 - idx) * 0.42;
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.72,
      metalness: 0.02,
    });
    const band = new THREE.Mesh(new THREE.TorusGeometry(bandR, 0.24, 10, 32, Math.PI), mat);
    band.position.y = 0.6;
    band.castShadow = true;
    group.add(band);
  });

  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xc9d7db, roughness: 0.96 });
  for (const side of [-1, 1]) {
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 10), cloudMat);
    c1.position.set(side * (radius + 0.8), 1.0, 0);
    c1.scale.set(1.2, 0.8, 1.0);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(1.0, 12, 10), cloudMat);
    c2.position.set(side * (radius + 1.8), 0.7, 0.35);
    c2.castShadow = true;
    group.add(c1, c2);
  }

  container.add(group);
}

function buildWayuuArch(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  radius: number,
  wayuuTex: THREE.CanvasTexture
): void {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = yaw;

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5334, roughness: 0.9 });
  const wovenMat = new THREE.MeshStandardMaterial({ map: wayuuTex, roughness: 0.78 });
  const tasselMat = new THREE.MeshStandardMaterial({ color: 0xb83939, roughness: 0.82 });

  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 7.2, 12), woodMat);
    post.position.set(side * radius, 3.6, 0);
    post.castShadow = true;
    group.add(post);

    const pot = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xb66b43, roughness: 0.88 })
    );
    pot.scale.set(1.0, 0.85, 1.0);
    pot.position.set(side * (radius + 1.15), 0.75, 0);
    pot.castShadow = true;
    group.add(pot);
  }

  // Curved Wayuu Woven Loom Canopy
  const archSpan = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.42, 10, 28, Math.PI), wovenMat);
  archSpan.position.y = 2.6;
  archSpan.castShadow = true;
  group.add(archSpan);

  // Decorative woven banner beam + hanging tassels
  const banner = new THREE.Mesh(new THREE.BoxGeometry(radius * 2 + 0.6, 1.35, 0.45), wovenMat);
  banner.position.set(0, 6.75, 0);
  banner.castShadow = true;
  group.add(banner);

  for (let i = -3; i <= 3; i++) {
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.68, 8), tasselMat);
    tassel.position.set(i * 1.9, 5.8, 0);
    tassel.rotation.x = Math.PI;
    group.add(tassel);
  }

  container.add(group);
}

// Detailed Wayuu Ranchería + Enramada + Woven Chinchorros + Clay Múcura Water Jars
function buildWayuuRancheria(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  wayuuTex: THREE.CanvasTexture,
  shadowTex: THREE.Texture
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 11.5),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.56 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  g.add(sh);

  const adobeMat = new THREE.MeshStandardMaterial({ color: 0xc89a6e, roughness: 0.94 });
  const thatchMat = new THREE.MeshStandardMaterial({ color: 0xa68956, roughness: 0.96 });
  const yotojoroMat = new THREE.MeshStandardMaterial({ color: 0x7a593a, roughness: 0.92 });
  const clayMat = new THREE.MeshStandardMaterial({ color: 0xb6633c, roughness: 0.85 });
  const chinchorroMat = new THREE.MeshStandardMaterial({
    map: wayuuTex,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });

  // Main Bahareque Casa (Ranchería cabin)
  const house = new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.2, 4.4), adobeMat);
  house.position.set(-1.6, 1.6, 0);
  house.castShadow = true;
  house.receiveShadow = true;
  g.add(house);

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.15, 0.18), yotojoroMat);
  door.position.set(-1.6, 1.08, 2.22);
  g.add(door);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.2, 4), thatchMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(-1.6, 4.3, 0);
  roof.castShadow = true;
  g.add(roof);

  // Shaded Enramada (Open Cactus-Wood Porch) right beside the Ranchería
  const postCoords = [
    [1.8, -2.1],
    [4.8, -2.1],
    [1.8, 2.1],
    [4.8, 2.1],
  ];
  for (const [px, pz] of postCoords) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.1, 8), yotojoroMat);
    post.position.set(px, 1.55, pz);
    post.castShadow = true;
    g.add(post);
  }
  const enramadaRoof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 5.0), thatchMat);
  enramadaRoof.position.set(3.2, 3.12, 0);
  enramadaRoof.castShadow = true;
  g.add(enramadaRoof);

  // Woven Chinchorro Hammock hanging gracefully inside the Enramada!
  const hammockCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(1.85, 2.25, -1.9),
    new THREE.Vector3(3.1, 1.05, 0),
    new THREE.Vector3(4.65, 2.25, 1.9)
  );
  const hammockGeo = new THREE.TubeGeometry(hammockCurve, 18, 0.45, 8, false);
  const hammock = new THREE.Mesh(hammockGeo, chinchorroMat);
  hammock.scale.set(1.3, 0.35, 1.0);
  hammock.castShadow = true;
  g.add(hammock);

  // Traditional Clay Múcura Water Jars by the doorway
  for (const [jx, jz, jScale] of [
    [-0.1, 2.6, 1.0],
    [0.65, 2.45, 0.78],
  ]) {
    const jarBody = new THREE.Mesh(new THREE.SphereGeometry(0.42 * jScale, 12, 10), clayMat);
    jarBody.position.set(jx, 0.42 * jScale, jz);
    jarBody.castShadow = true;
    const jarNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * jScale, 0.2 * jScale, 0.32 * jScale, 10), clayMat);
    jarNeck.position.set(jx, 0.82 * jScale, jz);
    g.add(jarBody, jarNeck);
  }

  container.add(g);
}

// Wayuu Mochila Artisanal Stall displaying colorful woven bags
function buildMochilaStand(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  wayuuTex: THREE.CanvasTexture,
  shadowTex: THREE.Texture
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 5.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.5 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  g.add(sh);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7d5736, roughness: 0.9 });
  const awningMat = new THREE.MeshStandardMaterial({ map: wayuuTex, roughness: 0.76, side: THREE.DoubleSide });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xdfd4be, roughness: 0.85 });

  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 2.9, 8), woodMat);
    post.position.set(side * 1.8, 1.45, 0);
    post.castShadow = true;
    g.add(post);
  }
  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.1, 8), woodMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, 2.65, 0);
  crossbar.castShadow = true;
  g.add(crossbar);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.14, 1.8), awningMat);
  awning.position.set(0, 2.92, 0);
  awning.rotation.x = 0.18;
  awning.castShadow = true;
  g.add(awning);

  const table = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.75, 1.15), woodMat);
  table.position.set(0, 0.38, 0);
  table.castShadow = true;
  g.add(table);

  // Hanging Mochilas Wayuu
  const bagColors = [0xc93b3b, 0xd69e2e, 0x1d7a73, 0xc24a72];
  for (let i = 0; i < 4; i++) {
    const bx = -1.2 + i * 0.8;
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 6), ropeMat);
    strap.position.set(bx, 2.3, 0.25);
    const bag = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.32, 0.55, 12),
      new THREE.MeshStandardMaterial({ color: bagColors[i], map: wayuuTex, roughness: 0.8 })
    );
    bag.position.set(bx, 1.82, 0.25);
    bag.castShadow = true;
    g.add(strap, bag);
  }

  // Two Mochilas resting on display table
  for (let i = 0; i < 2; i++) {
    const bag = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.45, 12), awningMat);
    bag.position.set(-0.6 + i * 1.2, 0.98, 0.12);
    bag.castShadow = true;
    g.add(bag);
  }

  container.add(g);
}

// Wayuu Woman (Mujer Wayuu with colorful traditional manta & mochila)
function buildWayuuWoman(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  scale: number,
  wayuuTex: THREE.CanvasTexture,
  shadowTex: THREE.Texture
): AnimatedAnimal {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  g.scale.setScalar(scale);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 2.2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.48 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  g.add(sh);

  const mantaMat = new THREE.MeshStandardMaterial({ map: wayuuTex, roughness: 0.78, side: THREE.DoubleSide });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8d5b3d, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });
  const bagMat = new THREE.MeshStandardMaterial({ map: wayuuTex, roughness: 0.82 });

  const dress = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.58, 1.45, 10), mantaMat);
  dress.position.y = 0.78;
  dress.castShadow = true;
  g.add(dress);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.58, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), skinMat);
  head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 10), hairMat);
  hair.scale.set(1.02, 0.95, 1.05);
  hair.position.set(0, 0.04, -0.02);

  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 10), mantaMat);
  wrap.position.set(0, 0.12, 0);

  headPivot.add(head, hair, wrap);
  g.add(headPivot);

  const mochila = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.22, 8), bagMat);
  mochila.position.set(0.35, 0.85, 0.08);
  g.add(mochila);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.78, 0);
  g.add(tailPivot);

  container.add(g);
  return {
    kind: 'wayuu_woman',
    group: g,
    headPivot,
    tailPivot,
    x,
    z,
    origX: x,
    origZ: z,
    phase: Math.random() * Math.PI * 2,  // Random phase offset so they don't sync
    speed: 1.2 + Math.random() * 0.3,     // Slight speed variation per person
    soundCooldown: 0,
    fleeing: false,
    fleeTimer: 0,
  };
}

// Wayuu Child (Niño Wayuu playing near rancherías)
function buildWayuuChild(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  scale: number,
  wayuuTex: THREE.CanvasTexture,
  shadowTex: THREE.Texture,
  motherIndex: number = -1): AnimatedAnimal {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  g.scale.setScalar(scale);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.8),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.45 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  g.add(sh);

  const mantaMat = new THREE.MeshStandardMaterial({ map: wayuuTex, roughness: 0.78, side: THREE.DoubleSide });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x986342, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });

  const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 1.05, 10), mantaMat);
  tunic.position.y = 0.55;
  tunic.castShadow = true;
  g.add(tunic);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.2, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), skinMat);
  head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 10), hairMat);
  hair.position.set(0, 0.03, -0.02);

  headPivot.add(head, hair);
  g.add(headPivot);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.55, 0);
  g.add(tailPivot);

  container.add(g);
    return {
      kind: 'wayuu_child',
      group: g,
      headPivot,
      tailPivot,
      x,
      z,
      origX: x,
      origZ: z,
      phase: Math.random() * Math.PI * 2,  // Random phase offset so they don't sync
      speed: 1.4 + Math.random() * 0.3,   // Slight speed variation per child
      soundCooldown: 0,
      fleeing: false,
      fleeTimer: 0,
    };
}

// Traditional Yotojoro Wooden Desert Corral
function buildYotojoroCorral(
  container: THREE.Group,
  x: number,
  z: number,
  radius: number,
  shadowTex: THREE.Texture
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2.1, radius * 2.1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.28 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.02;
  g.add(sh);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x85603e, roughness: 0.92 });
  const troughMat = new THREE.MeshStandardMaterial({ color: 0x6b4b30, roughness: 0.9 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x3b8ea5, roughness: 0.5 });

  const posts = 16;
  for (let i = 0; i < posts; i++) {
    if (i === 0 || i === 1) continue; // wide gate opening
    const a = (i / posts) * Math.PI * 2;
    const px = Math.cos(a) * radius;
    const pz = Math.sin(a) * radius;
    // Slight size variation: standard (0.14/1.55) or slightly thicker (0.16/1.55)
    const thickness = i % 3 === 0 ? 0.16 : 0.14;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(thickness, thickness, 1.55, 7), woodMat);
    post.position.set(px, 0.77, pz);
    post.castShadow = true;
    g.add(post);

    if (i < posts - 1 && i !== posts - 1) {
      const nextA = ((i + 1) / posts) * Math.PI * 2;
      if (i + 1 !== 1) {
        const nx = Math.cos(nextA) * radius;
        const nz = Math.sin(nextA) * radius;
        const len = Math.hypot(nx - px, nz - pz);
        const railYaw = Math.atan2(nx - px, nz - pz);
        for (const ry of [0.55, 1.15]) {
          const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 6), woodMat);
          rail.rotation.z = Math.PI / 2;
          rail.rotation.y = railYaw + Math.PI / 2;
          rail.position.set((px + nx) * 0.5, ry, (pz + nz) * 0.5);
          rail.castShadow = true;
          g.add(rail);
        }
      }
    }
  }

  // Wooden water trough inside the corral
  const trough = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 0.9), troughMat);
  trough.position.set(-1.8, 0.28, -2.0);
  trough.castShadow = true;
  const water = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.1, 0.7), waterMat);
  water.position.set(-1.8, 0.52, -2.0);
  g.add(trough, water);

  container.add(g);
}

// Detailed Sculpted Spotted / Brown Vaca (Cow) with rounded torso, curved horns, snout nostrils & cowbell
function buildCow(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  scale: number,
  variant: 'spotted' | 'brown',
  shadowTex: THREE.Texture
): AnimatedAnimal {
  const cow = new THREE.Group();
  cow.position.set(x, 0, z);
  cow.rotation.y = yaw;
  cow.scale.setScalar(scale);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.7, 3.7),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.56 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  cow.add(sh);

  const coatMat = new THREE.MeshStandardMaterial({
    color: variant === 'spotted' ? 0xf4f0e6 : 0xa35f34,
    roughness: 0.84,
  });
  const patchMat = new THREE.MeshStandardMaterial({
    color: variant === 'spotted' ? 0x22262c : 0xf2e8d4,
    roughness: 0.85,
  });
  const snoutMat = new THREE.MeshStandardMaterial({ color: 0xe8a5a1, roughness: 0.76 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xe3d8be, roughness: 0.62 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.85 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x99382e, roughness: 0.82 });

  // Rounded muscular barrel torso + shoulders + hips
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 1.05, 10, 16), coatMat);
  body.rotation.x = Math.PI / 2;
  body.scale.set(1.06, 1.02, 0.96);
  body.position.set(0, 1.18, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  cow.add(body);

  const shoulderHump = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), coatMat);
  shoulderHump.scale.set(0.95, 0.95, 0.85);
  shoulderHump.position.set(0, 1.32, 0.48);
  shoulderHump.castShadow = true;
  cow.add(shoulderHump);

  // Curved organic spots / markings
  const saddlePatch = new THREE.Mesh(new THREE.CapsuleGeometry(0.57, 0.44, 8, 14), patchMat);
  saddlePatch.rotation.x = Math.PI / 2;
  saddlePatch.scale.set(1.04, 0.95, 0.95);
  saddlePatch.position.set(0.02, 1.24, 0.16);
  const hipPatch = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), patchMat);
  hipPatch.scale.set(0.75, 0.92, 0.92);
  hipPatch.position.set(0.32, 1.16, -0.48);
  const flankPatch = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 10), patchMat);
  flankPatch.scale.set(0.7, 0.85, 0.9);
  flankPatch.position.set(-0.34, 1.1, 0.46);
  cow.add(saddlePatch, hipPatch, flankPatch);

  // 4 jointed legs + hooves
  const legOffsets = [
    [-0.36, -0.64],
    [0.36, -0.64],
    [-0.36, 0.64],
    [0.36, 0.64],
  ];
  for (const [lx, lz] of legOffsets) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.24, 6, 10), coatMat);
    thigh.position.set(lx, 0.68, lz);
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.42, 8), coatMat);
    shin.position.set(lx, 0.34, lz);
    shin.castShadow = true;
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.15, 8), hoofMat);
    hoof.position.set(lx, 0.075, lz);
    cow.add(thigh, shin, hoof);
  }

  // Pink udder + teats underneath
  const udder = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), snoutMat);
  udder.position.set(0, 0.68, -0.42);
  udder.scale.set(1.1, 0.72, 1.0);
  cow.add(udder);
  for (const [tx, tz] of [[-0.08, -0.48], [0.08, -0.48], [-0.08, -0.36], [0.08, -0.36]]) {
    const teat = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.12, 6), snoutMat);
    teat.position.set(tx, 0.52, tz);
    cow.add(teat);
  }

  // Articulated Neck + Collar + Sculpted Head + Wide Snout
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.38, 0.84);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.58, 12), coatMat);
  neck.position.set(0, 0.06, 0.16);
  neck.rotation.x = 0.62;
  neck.castShadow = true;
  headPivot.add(neck);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.055, 8, 18), strapMat);
  collar.position.set(0, -0.02, 0.15);
  collar.rotation.x = 0.68;
  headPivot.add(collar);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.41, 14, 12), coatMat);
  cranium.scale.set(0.95, 0.94, 1.12);
  cranium.position.set(0, 0.18, 0.48);
  cranium.castShadow = true;
  headPivot.add(cranium);

  const facePatch = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), patchMat);
  facePatch.scale.set(0.8, 0.9, 0.8);
  facePatch.position.set(0.18, 0.24, 0.56);
  headPivot.add(facePatch);

  // Cute round wide pink cow muzzle with nostrils
  const muzzle = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.26, 8, 12), snoutMat);
  muzzle.rotation.z = Math.PI / 2;
  muzzle.scale.set(0.92, 1.0, 0.92);
  muzzle.position.set(0, 0.04, 0.84);
  muzzle.castShadow = true;
  headPivot.add(muzzle);

  for (const s of [-1, 1]) {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 7), hoofMat);
    nostril.position.set(s * 0.13, 0.07, 1.02);
    headPivot.add(nostril);

    // Floppy ears + pink inner ear
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.2, 6, 8), patchMat);
    ear.rotation.z = -s * 1.15;
    ear.position.set(s * 0.44, 0.26, 0.38);
    headPivot.add(ear);

    // 2-segment curved creamy horns
    const hornBase = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.09, 0.24, 8), hornMat);
    hornBase.position.set(s * 0.26, 0.52, 0.38);
    hornBase.rotation.z = -s * 0.72;
    const hornTip = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.22, 8), hornMat);
    hornTip.position.set(s * 0.39, 0.65, 0.41);
    hornTip.rotation.z = -s * 0.22;
    headPivot.add(hornBase, hornTip);

    // Expressive eyes (white sclera + dark pupil)
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 10), whiteMat);
    sclera.position.set(s * 0.3, 0.26, 0.68);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), hoofMat);
    pupil.position.set(s * 0.34, 0.26, 0.73);
    headPivot.add(sclera, pupil);
  }

  // Brass cowbell hanging under neck!
  const bell = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.24, 10),
    new THREE.MeshStandardMaterial({ color: 0xdfb135, roughness: 0.42, metalness: 0.4 })
  );
  bell.position.set(0, -0.34, 0.24);
  headPivot.add(bell);
  cow.add(headPivot);

  // Flowing Tail Pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.4, -0.96);
  const tailStem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.78, 7), coatMat);
  tailStem.position.set(0, -0.38, -0.05);
  tailStem.rotation.x = 0.14;
  const tailTuft = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 8), patchMat);
  tailTuft.position.set(0, -0.82, -0.1);
  tailTuft.rotation.x = Math.PI;
  tailPivot.add(tailStem, tailTuft);
  cow.add(tailPivot);

  container.add(cow);
  return { kind: 'cow', group: cow, headPivot, tailPivot, x, z, origX: x, origZ: z, phase: 0, speed: 1.4, soundCooldown: 0, fleeing: false, fleeTimer: 0 };
}

// Detailed Nimble La Guajira Chivo (Goat) with curved capsule torso, floppy ears, swept horns & goatee beard
function buildGoat(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  scale: number,
  coatColor: number,
  shadowTex: THREE.Texture,
  isKid = false,
  motherIndex?: number
): AnimatedAnimal {
  const goat = new THREE.Group();
  goat.position.set(x, 0, z);
  goat.rotation.y = yaw;
  goat.scale.setScalar(scale);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 2.5),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.5 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  goat.add(sh);

  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.86 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x4d3627, roughness: 0.88 });
  const muzzleMat = new THREE.MeshStandardMaterial({ color: 0xe6c8b5, roughness: 0.8 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xcbc0a6, roughness: 0.65 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.75 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });

  // Rounded capsule body + contrasting back/belly markings
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.64, 8, 12), coatMat);
  body.rotation.x = Math.PI / 2;
  body.scale.set(0.95, 1.0, 0.95);
  body.position.set(0, 0.82, 0);
  body.castShadow = true;
  goat.add(body);

  const backStripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.62, 6, 8), trimMat);
  backStripe.rotation.x = Math.PI / 2;
  backStripe.position.set(0, 1.06, -0.02);
  goat.add(backStripe);

  const legCoords = [
    [-0.21, -0.42],
    [0.21, -0.42],
    [-0.21, 0.42],
    [0.21, 0.42],
  ];
  for (const [lx, lz] of legCoords) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.36, 6, 8), coatMat);
    leg.position.set(lx, 0.36, lz);
    leg.castShadow = true;
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 7), hoofMat);
    hoof.position.set(lx, 0.05, lz);
    goat.add(leg, hoof);
  }

  // Expressive Head + Curved Swept-Back Horns + Floppy Ears + Goatee Beard
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.02, 0.52);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.48, 10), coatMat);
  neck.position.set(0, 0.18, 0.08);
  neck.rotation.x = 0.44;
  neck.castShadow = true;
  headPivot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), coatMat);
  head.scale.set(0.9, 0.92, 1.25);
  head.position.set(0, 0.42, 0.28);
  head.castShadow = true;
  headPivot.add(head);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), muzzleMat);
  snout.scale.set(0.95, 0.85, 1.2);
  snout.position.set(0, 0.34, 0.53);
  headPivot.add(snout);

  if (!isKid) {
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.28, 7), trimMat);
    beard.position.set(0, 0.14, 0.48);
    beard.rotation.x = Math.PI + 0.15;
    headPivot.add(beard);
  }

  for (const s of [-1, 1]) {
    // Long drooping Guajira goat ears
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.18, 5, 8), trimMat);
    ear.position.set(s * 0.25, 0.36, 0.18);
    ear.rotation.z = -s * 0.52;
    ear.rotation.x = 0.2;
    headPivot.add(ear);

    if (!isKid) {
      // 2-segment gracefully curved horns sweeping back
      const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.062, 0.24, 7), hornMat);
      h1.position.set(s * 0.12, 0.65, 0.18);
      h1.rotation.x = -0.58;
      h1.rotation.z = -s * 0.18;
      const h2 = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.22, 7), hornMat);
      h2.position.set(s * 0.17, 0.78, 0.03);
      h2.rotation.x = -1.15;
      h2.rotation.z = -s * 0.25;
      headPivot.add(h1, h2);
    }

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), whiteMat);
    sclera.position.set(s * 0.18, 0.47, 0.4);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.035, 7, 7), hoofMat);
    pupil.position.set(s * 0.21, 0.47, 0.43);
    headPivot.add(sclera, pupil);
  }
  goat.add(headPivot);

  // Perky Tail Pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.0, -0.56);
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.16, 5, 7), trimMat);
  tail.position.set(0, 0.09, -0.06);
  tail.rotation.x = -0.6;
  tailPivot.add(tail);
  goat.add(tailPivot);

  container.add(goat);
  return {
    kind: isKid ? 'goat_kid' : 'goat',
    group: goat,
    headPivot,
    tailPivot,
    x,
    z,
    origX: x,
    origZ: z,
    ...(isKid && motherIndex !== undefined ? { motherIndex } : {}),
    phase: 0,
    speed: isKid ? 2.4 : 2.1,
    soundCooldown: 0,
    fleeing: false,
    fleeTimer: 0,
  };
}

// Solitary Guajira Oso Hormiguero (Anteater)
function buildAnteater(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  scale: number,
  shadowTex: THREE.Texture
): AnimatedAnimal {
  const anteater = new THREE.Group();
  anteater.position.set(x, 0, z);
  anteater.rotation.y = yaw;
  anteater.scale.setScalar(scale);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 2.8),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.52 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  anteater.add(sh);

  const furMat = new THREE.MeshStandardMaterial({ color: 0x6e5c4a, roughness: 0.92 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0x2b241d, roughness: 0.88 });
  const snoutMat = new THREE.MeshStandardMaterial({ color: 0x8a7762, roughness: 0.84 });
  const clawMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.7 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.85, 8, 12), furMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.78, 0);
  body.castShadow = true;
  anteater.add(body);

  const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.39, 0.32, 6, 8), stripeMat);
  stripe.rotation.x = Math.PI / 2;
  stripe.rotation.z = 0.35;
  stripe.position.set(0.12, 0.85, 0.15);
  anteater.add(stripe);

  for (const [lx, lz] of [[-0.24, -0.42], [0.24, -0.42], [-0.24, 0.42], [0.24, 0.42]]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.4, 6, 8), furMat);
    leg.position.set(lx, 0.38, lz);
    leg.castShadow = true;
    const claw = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.14), clawMat);
    claw.position.set(lx, 0.04, lz + 0.05);
    anteater.add(leg, claw);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.95, 0.52);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), furMat);
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.55, 8), snoutMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 0.02, 0.32);
  headPivot.add(head, snout);
  anteater.add(headPivot);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.95, -0.62);
  const bushyTail = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 10), furMat);
  bushyTail.rotation.x = -Math.PI / 2.3;
  bushyTail.position.set(0, 0.12, -0.45);
  tailPivot.add(bushyTail);
  anteater.add(tailPivot);

  container.add(anteater);
  return {
    kind: 'anteater',
    group: anteater,
    headPivot,
    tailPivot,
    x,
    z,
    origX: x,
    origZ: z,
    phase: 0,
    speed: 1.1,
    soundCooldown: 0,
    fleeing: false,
    fleeTimer: 0,
  };
}

// Wading Pink Flamingo (Flamenco Rosado de La Guajira)
function buildWadingFlamingo(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  shadowTex: THREE.Texture
): AnimatedAnimal {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.8),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.42 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.04;
  g.add(sh);

  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.72 });
  const coralMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.7 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.78 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });

  for (const lx of [-0.14, 0.14]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 1.35, 6), legMat);
    leg.position.set(lx, 0.68, 0);
    leg.castShadow = true;
    g.add(leg);
  }

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), pinkMat);
  body.scale.set(0.85, 0.75, 1.35);
  body.position.set(0, 1.38, 0);
  body.castShadow = true;
  g.add(body);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.52, 0.42);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.95, 8), coralMat);
  neck.position.set(0, 0.46, 0.08);
  neck.rotation.x = 0.16;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), pinkMat);
  head.position.set(0, 0.96, 0.18);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 7), beakMat);
  beak.position.set(0, 0.88, 0.34);
  beak.rotation.x = Math.PI * 0.68;
  headPivot.add(neck, head, beak);
  g.add(headPivot);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.42, -0.5);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 7), coralMat);
  tail.rotation.x = -Math.PI / 2.2;
  tail.position.set(0, 0, -0.15);
  tailPivot.add(tail);
  g.add(tailPivot);

  container.add(g);
  return { kind: 'flamingo', group: g, headPivot, tailPivot, x, z, origX: x, origZ: z, phase: 0, speed: 1.5, soundCooldown: 0, fleeing: false, fleeTimer: 0 };
}

// Detailed La Guajira Iguana (with dorsal crest spines, dewlap & banded tail!)
function buildIguana(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  scale: number,
  emerald: boolean,
  shadowTex: THREE.Texture
): AnimatedAnimal {
  const ig = new THREE.Group();
  ig.position.set(x, 0, z);
  ig.rotation.y = yaw;
  ig.scale.setScalar(scale);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.48 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  ig.add(sh);

  const skinMat = new THREE.MeshStandardMaterial({
    color: emerald ? 0x2ca05a : 0x6f9e38,
    roughness: 0.78,
  });
  const bellyMat = new THREE.MeshStandardMaterial({ color: 0xbfe07a, roughness: 0.82 });
  const crestMat = new THREE.MeshStandardMaterial({
    color: emerald ? 0x1e6f48 : 0xd49a2a,
    roughness: 0.72,
  });
  const dewlapMat = new THREE.MeshStandardMaterial({ color: 0xe67e35, roughness: 0.76 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.5 });

  // Splayed reptile torso
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.92, 8, 12), skinMat);
  body.rotation.x = Math.PI / 2;
  body.scale.set(1.15, 1.0, 0.85);
  body.position.set(0, 0.34, 0);
  body.castShadow = true;
  ig.add(body);

  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.8, 6, 10), bellyMat);
  belly.rotation.x = Math.PI / 2;
  belly.position.set(0, 0.25, 0);
  ig.add(belly);

  // Dorsal spine crest ridge down the back!
  for (let i = 0; i < 6; i++) {
    const spine = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 5), crestMat);
    spine.position.set(0, 0.61, 0.38 - i * 0.16);
    spine.rotation.x = -0.18;
    ig.add(spine);
  }

  // 4 splayed lizard legs
  const legPos = [
    [-0.36, 0.36],
    [0.36, 0.36],
    [-0.38, -0.36],
    [0.38, -0.36],
  ];
  for (const [lx, lz] of legPos) {
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.34, 6), skinMat);
    upper.position.set(lx, 0.26, lz);
    upper.rotation.z = lx > 0 ? -0.82 : 0.82;
    upper.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.2), skinMat);
    foot.position.set(lx + (lx > 0 ? 0.14 : -0.14), 0.06, lz + 0.04);
    ig.add(upper, foot);
  }

  // Animated Head + Dewlap Papada
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.42, 0.56);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.48), skinMat);
  head.position.set(0, 0.08, 0.2);
  head.castShadow = true;
  headPivot.add(head);

  const dewlap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), dewlapMat);
  dewlap.scale.set(0.35, 1.15, 0.9);
  dewlap.position.set(0, -0.1, 0.14);
  headPivot.add(dewlap);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 7), eyeMat);
    eye.position.set(s * 0.18, 0.15, 0.28);
    headPivot.add(eye);
  }
  ig.add(headPivot);

  // Animated Long Banded Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.3, -0.58);
  for (let t = 0; t < 4; t++) {
    const r = 0.15 - t * 0.032;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.78, r, 0.46, 7),
      t % 2 === 0 ? skinMat : crestMat
    );
    seg.rotation.x = Math.PI / 2;
    seg.position.set(Math.sin(t * 0.55) * 0.1, -t * 0.03, -0.22 - t * 0.4);
    seg.rotation.z = t * 0.08;
    seg.castShadow = true;
    tailPivot.add(seg);
  }
  ig.add(tailPivot);

  container.add(ig);
  return { kind: 'iguana', group: ig, headPivot, tailPivot, x, z, origX: x, origZ: z, phase: 0, speed: 1.9, soundCooldown: 0, fleeing: false, fleeTimer: 0 };
}

// Detailed Colorful La Guajira Culebra / Snake (S-curved banded body + raised alert head!)
function buildSnake(
  container: THREE.Group,
  x: number,
  z: number,
  yaw: number,
  scale: number,
  variant: 'coral' | 'desert',
  shadowTex: THREE.Texture
): AnimatedSnake {
  const sn = new THREE.Group();
  sn.position.set(x, 0, z);
  sn.rotation.y = yaw;
  sn.scale.setScalar(scale);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 2.8),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.44 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  sn.add(sh);

  const matA = new THREE.MeshStandardMaterial({
    color: variant === 'coral' ? 0xd9413b : 0xb57b3b,
    roughness: 0.72,
  });
  const matB = new THREE.MeshStandardMaterial({
    color: variant === 'coral' ? 0xf2dfc2 : 0x4b5c34,
    roughness: 0.76,
  });
  const matC = new THREE.MeshStandardMaterial({
    color: variant === 'coral' ? 0x1e242c : 0xe0b254,
    roughness: 0.76,
  });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 });
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });

  // Sinuous S-curved body segments along the sand
  const segCount = 10;
  for (let i = 0; i < segCount; i++) {
    const t = i / (segCount - 1);
    const radius = 0.18 - t * 0.085;
    const sx = Math.sin(t * Math.PI * 2.2) * 0.48;
    const sz = 0.6 - t * 1.9;
    const sy = radius + (i === 0 ? 0.14 : 0.02);
    const mat = i % 3 === 0 ? matA : i % 3 === 1 ? matB : matC;
    const seg = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 9), mat);
    seg.scale.set(1.05, 0.88, 1.35);
    seg.position.set(sx, sy, sz);
    seg.castShadow = true;
    sn.add(seg);
  }

  // Raised alert neck & head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.34, 0.68);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.38, 8), matA);
  neck.position.set(0, 0.14, 0.08);
  neck.rotation.x = 0.35;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), matA);
  head.scale.set(1.15, 0.76, 1.35);
  head.position.set(0, 0.32, 0.22);
  head.castShadow = true;
  headPivot.add(neck, head);

  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 7), eyeMat);
    eye.position.set(s * 0.16, 0.38, 0.32);
    headPivot.add(eye);
  }
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, 0.22), tongueMat);
  tongue.position.set(0, 0.29, 0.52);
  headPivot.add(tongue);
  sn.add(headPivot);

  // Curled tail tip pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.set(Math.sin(Math.PI * 2.2) * 0.48, 0.1, -1.32);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.36, 7), matC);
  tip.rotation.x = -Math.PI / 2.2;
  tip.position.set(0, 0.04, -0.16);
  tailPivot.add(tip);
  sn.add(tailPivot);

  container.add(sn);
  return { group: sn, headPivot, tailPivot, baseYaw: yaw, phase: 0 };
}

// Flying Regional Birds (Flamingos, Cardinals, Hawks, Bluebirds, Seagulls, Macaws)
function buildBird(
  container: THREE.Group,
  species: 'meadow_hawk' | 'bluebird' | 'flamingo' | 'cardinal' | 'seagull' | 'macaw',
  centerX: number,
  centerZ: number,
  baseY: number,
  radiusX: number,
  radiusZ: number,
  speed: number,
  phase: number
): AnimatedBird {
  const palette = {
    meadow_hawk: { body: 0x7a5434, wing: 0x5c3e24, accent: 0xd8cdb8, beak: 0xeab308, scale: 1.25, longNeck: false },
    bluebird: { body: 0x2b8cd6, wing: 0x1d68a8, accent: 0xf4f5ef, beak: 0xf59e0b, scale: 0.85, longNeck: false },
    flamingo: { body: 0xf472b6, wing: 0xfb7185, accent: 0x1e293b, beak: 0x1e293b, scale: 1.35, longNeck: true },
    cardinal: { body: 0xdc2626, wing: 0xb91c1c, accent: 0xfca5a5, beak: 0xf59e0b, scale: 0.92, longNeck: false },
    seagull: { body: 0xf1f5f9, wing: 0xcbd5e1, accent: 0x475569, beak: 0xf59e0b, scale: 1.15, longNeck: false },
    macaw: { body: 0xdc2626, wing: 0x2563eb, accent: 0xfacc15, beak: 0xf8fafc, scale: 1.2, longNeck: false },
  }[species];

  const bird = new THREE.Group();
  bird.scale.setScalar(palette.scale);

  const bodyMat = new THREE.MeshStandardMaterial({ color: palette.body, roughness: 0.72 });
  const wingMat = new THREE.MeshStandardMaterial({ color: palette.wing, roughness: 0.74, side: THREE.DoubleSide });
  const accentMat = new THREE.MeshStandardMaterial({ color: palette.accent, roughness: 0.75 });
  const beakMat = new THREE.MeshStandardMaterial({ color: palette.beak, roughness: 0.6 });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), bodyMat);
  torso.scale.set(0.72, 0.65, 1.5);
  bird.add(torso);

  if (palette.longNeck) {
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 7), bodyMat);
    neck.rotation.x = Math.PI / 2 - 0.12;
    neck.position.set(0, 0.06, 0.78);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), bodyMat);
    head.position.set(0, 0.12, 1.16);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 6), beakMat);
    beak.rotation.x = Math.PI / 2 + 0.35;
    beak.position.set(0, 0.06, 1.32);
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6), accentMat);
    legs.rotation.x = Math.PI / 2;
    legs.position.set(0, -0.04, -0.88);
    bird.add(neck, head, beak, legs);
  } else {
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 9, 8), bodyMat);
    head.position.set(0, 0.14, 0.56);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 6), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.12, 0.78);
    bird.add(head, beak);
    if (species === 'cardinal') {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 6), bodyMat);
      crest.position.set(0, 0.34, 0.5);
      crest.rotation.x = -0.35;
      bird.add(crest);
    }
  }

  const tailFan = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.52), accentMat);
  tailFan.position.set(0, 0.02, -0.68);
  bird.add(tailFan);

  const leftWing = new THREE.Group();
  leftWing.position.set(0.2, 0.06, 0.08);
  const lwBlade = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.05, 0.44), wingMat);
  lwBlade.position.set(0.58, 0, -0.05);
  const lwTip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.045, 0.32), accentMat);
  lwTip.position.set(1.26, 0, -0.1);
  leftWing.add(lwBlade, lwTip);
  bird.add(leftWing);

  const rightWing = new THREE.Group();
  rightWing.position.set(-0.2, 0.06, 0.08);
  const rwBlade = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.05, 0.44), wingMat);
  rwBlade.position.set(-0.58, 0, -0.05);
  const rwTip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.045, 0.32), accentMat);
  rwTip.position.set(-1.26, 0, -0.1);
  rightWing.add(rwBlade, rwTip);
  bird.add(rightWing);

  container.add(bird);
  return {
    species,
    group: bird,
    leftWing,
    rightWing,
    centerX,
    centerZ,
    baseY,
    radiusX,
    radiusZ,
    speed,
    phase,
    flapSpeed: species === 'flamingo' || species === 'meadow_hawk' ? 6.2 : 9.2,
    soundCooldown: 1.5 + (phase % 3),
  };
}

function buildCardonCactus(
  container: THREE.Group,
  x: number,
  z: number,
  scale: number,
  yaw: number,
  cactusMat: THREE.Material,
  fruitMat: THREE.Material,
  shadowTex: THREE.Texture
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  g.scale.setScalar(scale);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 3.8),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.45 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  g.add(sh);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.45, 4.4, 10), cactusMat);
  trunk.position.y = 2.2;
  trunk.castShadow = true;
  const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), cactusMat);
  topCap.position.y = 4.4;
  g.add(trunk, topCap);

  // 2 iconic arms
  const armSpecs = [
    { side: -1, y: 2.0, h: 1.9 },
    { side: 1, y: 2.6, h: 1.6 },
  ];
  for (const arm of armSpecs) {
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.05, 8), cactusMat);
    elbow.rotation.z = Math.PI / 2;
    elbow.position.set(arm.side * 0.65, arm.y, 0);
    elbow.castShadow = true;
    const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, arm.h, 8), cactusMat);
    vert.position.set(arm.side * 1.15, arm.y + arm.h * 0.5, 0);
    vert.castShadow = true;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), cactusMat);
    cap.position.set(arm.side * 1.15, arm.y + arm.h, 0);
    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), fruitMat);
    flower.position.set(arm.side * 1.15, arm.y + arm.h + 0.22, 0);
    g.add(elbow, vert, cap, flower);
  }

  container.add(g);
}

function buildDiviDiviTree(
  container: THREE.Group,
  x: number,
  z: number,
  scale: number,
  trunkMat: THREE.Material,
  leafMat: THREE.Material,
  shadowTex: THREE.Texture
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 5.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.48 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  g.add(sh);

  // Wind-sculpted leaning trunk (characteristic of La Guajira's trade winds!)
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.58, 3.4, 9), trunkMat);
  trunk.position.set(0.45, 1.6, 0);
  trunk.rotation.z = -0.3;
  trunk.castShadow = true;
  g.add(trunk);

  const canopy1 = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 10), leafMat);
  canopy1.scale.set(1.55, 0.45, 1.1);
  canopy1.position.set(1.3, 3.25, 0);
  canopy1.castShadow = true;

  const canopy2 = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), leafMat);
  canopy2.scale.set(1.4, 0.42, 0.95);
  canopy2.position.set(2.35, 2.95, 0.35);
  canopy2.castShadow = true;
  g.add(canopy1, canopy2);

  container.add(g);
}

function buildGuajiraHorizon(
  container: THREE.Group,
  ringRadius: number,
  cactusMat: THREE.Material,
  fruitMat: THREE.Material,
  rand: () => number
): void {
  const duneMats = [0xc9945e, 0xba824d, 0xb07244].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.96 })
  );
  const mesaMats = [0xa8643e, 0x995836, 0xb8764a].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 })
  );

  // Warm Sand Dunes & Terracotta Pilón de Azúcar Mesas on the inland desert side (z > -20),
  // leaving the northern Caribbean Sea horizon wide open to the ocean!
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + (rand() - 0.5) * 0.1;
    const dist = ringRadius + 10 + rand() * 18;
    const r = 28 + rand() * 18;
    const h = 11 + rand() * 10;
    const z = Math.sin(a) * dist;
    if (z < -12) continue;
    const dune = new THREE.Mesh(
      new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      duneMats[i % duneMats.length]
    );
    dune.scale.set(1.45, h / r, 1.0);
    dune.rotation.y = -a;
    dune.position.set(Math.cos(a) * dist, -1.5, z);
    container.add(dune);
  }

  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.5) / 20) * Math.PI * 2 + (rand() - 0.5) * 0.1;
    const dist = ringRadius + 52 + rand() * 22;
    const r = 38 + rand() * 24;
    const h = 22 + rand() * 15;
    const z = Math.sin(a) * dist;
    if (z < -28) continue;
    const mesa = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.48, r, h, 14),
      mesaMats[i % mesaMats.length]
    );
    mesa.position.set(Math.cos(a) * dist, h * 0.42 - 1.5, z);
    mesa.rotation.y = -a;
    container.add(mesa);
  }

  // Cardón Cacti outside fence along the desert southern/side edges (open ocean stays clear!)
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * Math.PI * 2 + (rand() - 0.5) * 0.08;
    const dist = ringRadius - 10 + rand() * 20;
    const z = Math.sin(a) * dist;
    if (z < -8) continue;
    const sc = 1.25 + rand() * 0.85;
    const g = new THREE.Group();
    g.position.set(Math.cos(a) * dist, 0, z);
    g.rotation.y = rand() * Math.PI * 2;
    g.scale.setScalar(sc);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.45, 4.4, 8), cactusMat);
    trunk.position.y = 2.2;
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), fruitMat);
    fl.position.y = 4.45;
    g.add(trunk, fl);
    container.add(g);
  }
}

function buildPalmTree(
  container: THREE.Group,
  x: number,
  z: number,
  scale: number,
  yaw: number,
  trunkMat: THREE.Material,
  leafMat: THREE.Material,
  shadowTex: THREE.Texture
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  g.scale.setScalar(scale);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 4.8),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.45 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  g.add(sh);

  for (let s = 0; s < 5; s++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.32 - s * 0.03, 0.36 - s * 0.03, 1.35, 8), trunkMat);
    seg.position.set(s * 0.24, 0.65 + s * 1.18, 0);
    seg.rotation.z = -0.14;
    seg.castShadow = true;
    g.add(seg);
  }

  const crown = new THREE.Group();
  crown.position.set(1.1, 6.2, 0);
  for (let f = 0; f < 6; f++) {
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.2, 5), leafMat);
    frond.rotation.z = -Math.PI / 2.25;
    frond.position.set(Math.cos((f / 6) * Math.PI * 2) * 1.35, -0.25, Math.sin((f / 6) * Math.PI * 2) * 1.35);
    frond.rotation.y = -(f / 6) * Math.PI * 2;
    frond.castShadow = true;
    crown.add(frond);
  }
  g.add(crown);

  container.add(g);
}

function buildBeachUmbrella(
  container: THREE.Group,
  x: number,
  z: number,
  color: number,
  shadowTex: THREE.Texture
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 4.4),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.46 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  g.add(sh);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 3.0, 8),
    new THREE.MeshStandardMaterial({ color: 0xded8cc, roughness: 0.7 })
  );
  pole.position.y = 1.5;
  pole.castShadow = true;
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(2.1, 0.85, 10),
    new THREE.MeshStandardMaterial({ color, roughness: 0.75 })
  );
  canopy.position.y = 2.95;
  canopy.castShadow = true;
  g.add(pole, canopy);

  container.add(g);
}

function buildLighthouse(
  container: THREE.Group,
  x: number,
  z: number,
  shadowTex: THREE.Texture
): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(8.2, 8.2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.56 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  g.add(sh);

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.82 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc24343, roughness: 0.72 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x26323f, roughness: 0.7 });

  const b1 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.1, 3.6, 14), whiteMat);
  b1.position.y = 1.8;
  b1.castShadow = true;
  const b2 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 3.4, 14), redMat);
  b2.position.y = 5.3;
  b2.castShadow = true;
  const b3 = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.2, 3.4, 14), whiteMat);
  b3.position.y = 8.7;
  b3.castShadow = true;
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 1.8, 12), new THREE.MeshStandardMaterial({ color: 0xe8c454, roughness: 0.45 }));
  lantern.position.y = 11.3;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 2.2, 12), darkMat);
  roof.position.y = 13.3;
  roof.castShadow = true;

  g.add(b1, b2, b3, lantern, roof);
  container.add(g);
}

function buildStylizedTree(
  container: THREE.Group,
  x: number,
  z: number,
  scale: number,
  isPine: boolean,
  trunkMat: THREE.Material,
  leafMat: THREE.Material,
  shadowTex?: THREE.Texture
): void {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  tree.scale.setScalar(scale);

  if (shadowTex) {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.56,
      })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.03;
    tree.add(sh);
  }

  if (isPine) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.68, 2.8, 10), trunkMat);
    trunk.position.y = 1.4;
    trunk.castShadow = true;
    tree.add(trunk);

    const tier1 = new THREE.Mesh(new THREE.ConeGeometry(2.8, 3.8, 10), leafMat);
    tier1.position.y = 3.8;
    tier1.castShadow = true;
    const tier2 = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3.2, 10), leafMat);
    tier2.position.y = 5.8;
    tier2.castShadow = true;
    const tier3 = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.5, 10), leafMat);
    tier3.position.y = 7.5;
    tier3.castShadow = true;
    tree.add(tier1, tier2, tier3);
  } else {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 3.4, 10), trunkMat);
    trunk.position.y = 1.7;
    trunk.castShadow = true;
    tree.add(trunk);

    const crownMain = new THREE.Mesh(new THREE.SphereGeometry(2.3, 14, 12), leafMat);
    crownMain.position.set(0, 4.7, 0);
    crownMain.castShadow = true;
    const crownL = new THREE.Mesh(new THREE.SphereGeometry(1.65, 12, 10), leafMat);
    crownL.position.set(-1.35, 3.9, 0.5);
    crownL.castShadow = true;
    const crownR = new THREE.Mesh(new THREE.SphereGeometry(1.55, 12, 10), leafMat);
    crownR.position.set(1.3, 4.0, -0.5);
    crownR.castShadow = true;
    tree.add(crownMain, crownL, crownR);
  }

  container.add(tree);
}

function buildWindmill(
  container: THREE.Group,
  x: number,
  z: number,
  shadowTex: THREE.Texture
): THREE.Group {
  const mill = new THREE.Group();
  mill.position.set(x, 0, z);

  const sh = new THREE.Mesh(
    new THREE.PlaneGeometry(8.2, 8.2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.62 })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  mill.add(sh);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xc24343, roughness: 0.68 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x855538, roughness: 0.86 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xd4a428, roughness: 0.6 });

  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.2, 9.5, 12), wallMat);
  tower.position.y = 4.75;
  tower.castShadow = true;
  tower.receiveShadow = true;
  mill.add(tower);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.7, 3.2, 12), roofMat);
  roof.position.y = 11.1;
  roof.castShadow = true;
  mill.add(roof);

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 0.4), woodMat);
  door.position.set(0, 1.2, 3.05);
  mill.add(door);

  const blades = new THREE.Group();
  blades.position.set(0, 8.2, 2.35);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 12), woodMat);
  hub.rotation.x = Math.PI / 2;
  blades.add(hub);

  for (let i = 0; i < 4; i++) {
    const armGroup = new THREE.Group();
    armGroup.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 5.2, 0.16), woodMat);
    spar.position.y = 2.6;
    spar.castShadow = true;
    const sail = new THREE.Mesh(new THREE.BoxGeometry(1.15, 3.8, 0.08), sailMat);
    sail.position.set(0.55, 3.1, 0.06);
    sail.castShadow = true;
    armGroup.add(spar, sail);
    blades.add(armGroup);
  }

  mill.add(blades);
  container.add(mill);
  return blades;
}

function buildPond(
  container: THREE.Group,
  x: number,
  z: number,
  radius: number,
  waterHex: number,
  rimHex: number
): void {
  const pondGroup = new THREE.Group();
  pondGroup.position.set(x, 0, z);

  const waterMat = new THREE.MeshStandardMaterial({
    color: waterHex,
    roughness: 0.68,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(radius, 32), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.05;
  water.receiveShadow = true;
  pondGroup.add(water);

  const stoneMat = new THREE.MeshStandardMaterial({ color: rimHex, roughness: 0.92 });
  const count = 24;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), stoneMat);
    stone.scale.set(1.2, 0.55, 1.0);
    stone.position.set(Math.cos(a) * radius, 0.25, Math.sin(a) * radius);
    stone.castShadow = true;
    pondGroup.add(stone);
  }

  const duck = new THREE.Group();
  const duckYellow = new THREE.MeshStandardMaterial({ color: 0xd4a428, roughness: 0.6 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xc95a2a, roughness: 0.65 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 12), duckYellow);
  body.scale.set(1.0, 0.78, 1.25);
  body.position.y = 0.42;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 12), duckYellow);
  head.position.set(0, 0.98, 0.52);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 10), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.95, 1.02);
  duck.add(body, head, beak);
  duck.position.set(1.5, 0.05, -1.2);
  duck.rotation.y = 0.6;
  pondGroup.add(duck);

  container.add(pondGroup);
}

function buildCountryFenceRing(
  container: THREE.Group,
  radius: number,
  postHex: number,
  railHex: number
): void {
  const postMat = new THREE.MeshStandardMaterial({ color: postHex, roughness: 0.9 });
  const railMat = new THREE.MeshStandardMaterial({ color: railHex, roughness: 0.9 });

  const postsCount = 72;
  const postGeo = new THREE.BoxGeometry(0.45, 2.2, 0.45);
  const postMesh = new THREE.InstancedMesh(postGeo, postMat, postsCount);

  const segLen = (2 * Math.PI * radius) / postsCount + 0.2;
  const railGeo = new THREE.BoxGeometry(segLen, 0.24, 0.16);
  const railMesh = new THREE.InstancedMesh(railGeo, railMat, postsCount * 2);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < postsCount; i++) {
    const a = (i / postsCount) * Math.PI * 2;
    const px = Math.cos(a) * radius;
    const pz = Math.sin(a) * radius;
    dummy.position.set(px, 1.1, pz);
    dummy.rotation.set(0, -a, 0);
    dummy.updateMatrix();
    postMesh.setMatrixAt(i, dummy.matrix);

    const nextA = ((i + 0.5) / postsCount) * Math.PI * 2;
    const rx = Math.cos(nextA) * radius;
    const rz = Math.sin(nextA) * radius;
    dummy.rotation.set(0, -nextA + Math.PI / 2, 0);
    dummy.position.set(rx, 0.85, rz);
    dummy.updateMatrix();
    railMesh.setMatrixAt(i * 2, dummy.matrix);

    dummy.position.set(rx, 1.65, rz);
    dummy.updateMatrix();
    railMesh.setMatrixAt(i * 2 + 1, dummy.matrix);
  }
  postMesh.instanceMatrix.needsUpdate = true;
  railMesh.instanceMatrix.needsUpdate = true;
  postMesh.computeBoundingSphere();
  railMesh.computeBoundingSphere();
  container.add(postMesh, railMesh);
}

function buildHorizonHills(
  container: THREE.Group,
  ringRadius: number,
  trunkMat: THREE.Material,
  leafMats: THREE.Material[],
  rand: () => number
): void {
  const nearHillColors = [0x3c7d3b, 0x336e34, 0x478a43];
  const nearMats = nearHillColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.97 }));
  const farHillColors = [0x2c6135, 0x346b3e, 0x265432];
  const farMats = farHillColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.98 }));

  const innerCount = 28;
  for (let i = 0; i < innerCount; i++) {
    const a = (i / innerCount) * Math.PI * 2 + (rand() - 0.5) * 0.1;
    const dist = ringRadius + 8 + rand() * 18;
    const r = 28 + rand() * 18;
    const h = 14 + rand() * 12;
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      nearMats[i % nearMats.length]
    );
    hill.scale.set(1.35, h / r, 1.0);
    hill.rotation.y = -a;
    hill.position.set(Math.cos(a) * dist, -1.5, Math.sin(a) * dist);
    container.add(hill);
  }

  const outerCount = 26;
  for (let i = 0; i < outerCount; i++) {
    const a = ((i + 0.5) / outerCount) * Math.PI * 2 + (rand() - 0.5) * 0.1;
    const dist = ringRadius + 52 + rand() * 24;
    const r = 42 + rand() * 26;
    const h = 28 + rand() * 18;
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      farMats[i % farMats.length]
    );
    hill.scale.set(1.45, h / r, 1.05);
    hill.rotation.y = -a;
    hill.position.set(Math.cos(a) * dist, -2.0, Math.sin(a) * dist);
    container.add(hill);
  }

  for (let i = 0; i < 88; i++) {
    const a = (i / 88) * Math.PI * 2 + (rand() - 0.5) * 0.08;
    const dist = ringRadius - 14 + rand() * 24;
    const sc = 1.15 + rand() * 0.75;
    buildStylizedTree(
      container,
      Math.cos(a) * dist,
      Math.sin(a) * dist,
      sc,
      i % 3 !== 0,
      trunkMat,
      leafMats[i % leafMats.length]
    );
  }
}

// Donkey (Burro) - similar to goat but with longer ears and different coat pattern
function buildDonkey(container: THREE.Group, x: number, z: number, yaw: number, scale: number, coatColor: number, shadowTex: THREE.Texture): AnimatedAnimal {
  const donkey = new THREE.Group();
  donkey.position.set(x, 0, z);
  donkey.rotation.y = yaw;
  donkey.scale.setScalar(scale);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.5 }));
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.03;
  donkey.add(sh);
  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.8 });
  const maneMat = new THREE.MeshStandardMaterial({ color: 0x4a351a, roughness: 0.7 });
  const muzzleMat = new THREE.MeshStandardMaterial({ color: 0xe8c0bc, roughness: 0.75 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x1a140f, roughness: 0.8 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  // Rounded body
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.72, 8, 12), coatMat);
  body.rotation.x = Math.PI / 2;
  body.scale.set(0.98, 1.02, 0.95);
  body.position.set(0, 0.9, 0);
  body.castShadow = true;
  donkey.add(body);
  // Legs
  const legCoords = [[-0.25, -0.5], [0.25, -0.5], [-0.25, 0.5], [0.25, 0.5]];
  for (const [lx, lz] of legCoords) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.4, 6, 8), coatMat);
    leg.position.set(lx, 0.42, lz);
    leg.castShadow = true;
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.12, 7), hoofMat);
    hoof.position.set(lx, 0.08, lz);
    donkey.add(leg, hoof);
  }
  // Head + long ears
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.1, 0.6);
  donkey.add(headPivot);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), coatMat);
  head.scale.set(1.05, 1.1, 1.0);
  head.position.set(0, 0.5, 0.3);
  head.castShadow = true;
  headPivot.add(head);
  // Long ears
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.RectangleGeometry(0.15, 0.3), maneMat);
    ear.position.set(s * 0.35, 0.65, -0.1);
    ear.rotation.z = s * 0.3;
    ear.rotation.x = 0.1;
    headPivot.add(ear);
  }
  // Muzzle
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), muzzleMat);
  muzzle.position.set(0, 0.25, 0.35);
  muzzle.castShadow = true;
  headPivot.add(muzzle);
  // Tail
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6), coatMat);
  tail.position.set(-0.4, 0.5, 0);
  tail.castShadow = true;
  donkey.add(tail);
  return {
    kind: 'donkey',
    group: donkey,
    headPivot: donkey.getObjectByName('headPivot') || donkey,
    tailPivot: donkey,
    x, z, origX: x, origZ: z,
    phase: 0, speed: 1.2, soundCooldown: 0, fleeing: false, fleeTimer: 0
  };

// Montaña - Track montañoso con nubes y atardecer
}
function buildMountainTrack(container: THREE.Group, trackId: TrackId = 'mountana'): void {
  const g = new THREE.Group();
  g.position.set(0, 0, 0);
  // Sky box for mountain environment
  const skyColor = 0x87ceeb;
  const groundColor = 0x228b22;
  const fogColor = 0x9acd32;
  // Create sky sphere
  const sky = new THREE.Group();
  const skyGeo = new THREE.SphereGeometry(500, 32, 32);
  const skyMat = new THREE.MeshBasicMaterial({ color: skyColor, side: THREE.BackSide });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  sky.add(skyMesh);
  // Add sun (yellow sphere)
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(20, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xffff00 })
  );
  sun.position.set(100, 80, 80);
  sky.add(sun);
  // Add clouds (white spheres)
  const cloudCount = 10;
  for (let i = 0; i < cloudCount; i++) {
    const cloud = new THREE.Mesh(
      new THREE.SphereGeometry(8 + Math.random() * 12, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff, opacity: 0.8, transparent: true })
    );
    cloud.position.set(
      (Math.random() - 0.5) * 150,
      50 + Math.random() * 50,
      (Math.random() - 0.5) * 150
    );
    cloud.scale.set(0.8 + Math.random() * 0.5, 0.8 + Math.random() * 0.5, 0.8 + Math.random() * 0.5);
    sky.add(cloud);
  }
  g.add(sky);
  // Mountain terrain
  const mountainGroup = new THREE.Group();
  mountainGroup.position.set(0, 20, 0);
  // Create several mountains
  const mountainCount = 5;
  for (let i = 0; i < mountainCount; i++) {
    const height = 30 + Math.random() * 50;
    const mountain = new THREE.Group();
    mountain.position.set(
      (Math.random() - 0.5) * 100,
      height / 2,
      (Math.random() - 0.5) * 100
    );
    // Mountain body
    const mountainBody = new THREE.Mesh(
      new THREE.ConeGeometry(20 + Math.random() * 30, height, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.8 })
    );
    mountainBody.position.set(0, height / 2, 0);
    mountain.add(mountainBody);
    // Add some trees
    const treeCount = 5 + Math.random() * 5;
    for (let j = 0; j < treeCount; j++) {
      const treeHeight = 10 + Math.random() * 15;
      const tree = new THREE.Group();
      tree.position.set(
        (Math.random() - 0.5) * 30,
        treeHeight / 2,
        (Math.random() - 0.5) * 30
    );
    // Tree trunk
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 2, treeHeight, 8),
      new THREE.MeshStandardMaterial({ color: 0x8b4513 })
    );
    trunk.position.set(0, treeHeight / 2, 0);
    tree.add(trunk);
    // Tree foliage
    const foliage = new THREE.Mesh(
      new THREE.SphereGeometry(3, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x228b22 })
    );
    foliage.position.set(0, treeHeight, 0);
    tree.add(foliage);
    mountain.add(tree);
    }
    mountainGroup.add(mountain);
  }
  g.add(mountainGroup);
  // Fog
  container.fog = new THREE.FogExp2(fogColor, 0.02);
  container.add(g);
}
