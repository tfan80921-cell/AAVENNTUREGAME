import * as THREE from 'three';
import { tryLoadKTX2 } from './ktx2';

export type TextureQuality = 'high' | 'performance';

export interface ProceduralTextures {
  grass: THREE.Texture;
  road: THREE.Texture;
  ramp: THREE.Texture;
  sky: THREE.Texture;
  checker: THREE.Texture;
  contactShadow: THREE.Texture;
  desertSand: THREE.Texture;
  guajiraRoad: THREE.Texture;
  guajiraSky: THREE.Texture;
  wayuuPattern: THREE.Texture;
  coastalSand: THREE.Texture;
  coastalRoad: THREE.Texture;
  coastalSky: THREE.Texture;
  dispose: () => void;
  ensureTrack: (track: 'pradera' | 'guajira' | 'costa') => void;
}

function sizeFor(quality: TextureQuality, base: number): number {
  if (quality === 'performance') return Math.max(64, base >> 1);
  return base;
}

function finalize(
  tex: THREE.CanvasTexture,
  maxAnisotropy: number,
  opts: {
    wrapS?: THREE.Wrapping;
    wrapT?: THREE.Wrapping;
    repeat?: [number, number];
    anisotropy?: boolean;
    mips?: boolean;
  } = {}
): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = opts.wrapS ?? THREE.ClampToEdgeWrapping;
  tex.wrapT = opts.wrapT ?? THREE.ClampToEdgeWrapping;
  if (opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  const useMips = opts.mips !== false;
  tex.generateMipmaps = useMips;
  tex.minFilter = useMips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (opts.anisotropy !== false) tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeGrass(S: number, maxAniso: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#387634';
  ctx.fillRect(0, 0, S, S);
  const scale = S / 512;
  const blobs = Math.floor(190 * scale * scale);
  for (let i = 0; i < blobs; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const r = (18 + Math.random() * 48) * scale;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(72, 134, 62, 0.28)' : 'rgba(40, 92, 38, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineWidth = Math.max(1, 2 * scale);
  const strokes = Math.floor(520 * scale * scale);
  for (let i = 0; i < strokes; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    ctx.strokeStyle = Math.random() > 0.45 ? 'rgba(44, 102, 42, 0.55)' : 'rgba(84, 146, 72, 0.45)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 6 * scale, y - (5 + Math.random() * 6) * scale);
    ctx.stroke();
  }
  const dots = Math.floor(18 * scale);
  for (let i = 0; i < dots; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    ctx.fillStyle = '#D2D6C8';
    ctx.beginPath();
    ctx.arc(x, y, 2.2 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#C9A438';
    ctx.beginPath();
    ctx.arc(x, y, 1.1 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalize(new THREE.CanvasTexture(canvas), maxAniso, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    repeat: [36, 36],
  });
}

function makeRoad(S: number, maxAniso: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#2b2f35';
  ctx.fillRect(0, 0, S, S);
  const scale = S / 512;
  const noise = Math.floor(2800 * scale * scale);
  for (let i = 0; i < noise; i++) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    const b = 32 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgba(${b}, ${b + 4}, ${b + 8}, 0.28)`;
    ctx.fillRect(x, y, Math.max(1, 2 * scale), Math.max(1, 2 * scale));
  }
  const stripeH = Math.max(16, Math.floor(64 * scale));
  const kerbW = Math.max(8, Math.floor(24 * scale));
  for (let y = 0; y < S; y += stripeH) {
    const even = (y / stripeH) % 2 === 0;
    ctx.fillStyle = even ? '#B84E42' : '#D1CBC1';
    ctx.fillRect(0, y, kerbW, stripeH);
    ctx.fillRect(S - kerbW, y, kerbW, stripeH);
  }
  const edge = Math.max(2, Math.floor(6 * scale));
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(kerbW + 2, 0, edge, S);
  ctx.fillRect(S - kerbW - edge - 2, 0, edge, S);
  ctx.fillStyle = '#F8FAFC';
  const dashH = Math.max(12, Math.floor(48 * scale));
  const dashGap = Math.max(24, Math.floor(96 * scale));
  const dashW = Math.max(4, Math.floor(12 * scale));
  for (let y = Math.floor(16 * scale); y < S; y += dashGap) {
    ctx.fillRect(S / 2 - dashW / 2, y, dashW, dashH);
  }
  return finalize(new THREE.CanvasTexture(canvas), maxAniso, {
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.RepeatWrapping,
  });
}

function makeRamp(w: number, h: number, maxAniso: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0, '#B96824');
  grad.addColorStop(0.5, '#C49A30');
  grad.addColorStop(1, '#BA4D4D');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#D9E0E6';
  ctx.lineWidth = Math.max(8, 22 * (w / 256));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const sy = h / 512;
  const sx = w / 256;
  for (let y = 90 * sy; y <= 450 * sy; y += 110 * sy) {
    ctx.beginPath();
    ctx.moveTo(46 * sx, y + 40 * sy);
    ctx.lineTo(128 * sx, y - 20 * sy);
    ctx.lineTo(210 * sx, y + 40 * sy);
    ctx.stroke();
  }
  const side = Math.max(4, Math.floor(14 * sx));
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(0, 0, side, h);
  ctx.fillRect(w - side, 0, side, h);
  return finalize(new THREE.CanvasTexture(canvas), maxAniso);
}

function makeSky(h: number, stops: [number, string][]): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  for (const [t, c] of stops) grad.addColorStop(t, c);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, h);
  return finalize(new THREE.CanvasTexture(canvas), 1, { anisotropy: false, mips: false });
}

function makeChecker(w: number, h: number, maxAniso: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const sq = Math.max(16, Math.floor(32 * (w / 512)));
  for (let y = 0; y < h; y += sq) {
    for (let x = 0; x < w; x += sq) {
      ctx.fillStyle = (x / sq + y / sq) % 2 === 0 ? '#CFD5DC' : '#1E293B';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  return finalize(new THREE.CanvasTexture(canvas), maxAniso);
}

function makeContactShadow(S: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const mid = S / 2;
  const grad = ctx.createRadialGradient(mid, mid, S * 0.08, mid, mid, S * 0.47);
  grad.addColorStop(0, 'rgba(8, 16, 10, 0.86)');
  grad.addColorStop(0.58, 'rgba(8, 16, 10, 0.44)');
  grad.addColorStop(1, 'rgba(8, 16, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  return finalize(new THREE.CanvasTexture(canvas), 1, { anisotropy: false, mips: false });
}

function makeDesertSand(S: number, maxAniso: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#B88752';
  ctx.fillRect(0, 0, S, S);
  const scale = S / 512;
  const blobs = Math.floor(160 * scale * scale);
  for (let i = 0; i < blobs; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(198, 148, 92, 0.34)' : 'rgba(154, 104, 58, 0.28)';
    ctx.beginPath();
    ctx.arc(Math.random() * S, Math.random() * S, (16 + Math.random() * 44) * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(136, 90, 48, 0.22)';
  ctx.lineWidth = Math.max(1, 3 * scale);
  const step = Math.max(14, Math.floor(28 * scale));
  for (let y = step / 2; y < S; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= S; x += Math.max(32, S / 8)) {
      ctx.lineTo(x, y + Math.sin(x * 0.03 + y) * 5 * scale);
    }
    ctx.stroke();
  }
  const grains = Math.floor(420 * scale * scale);
  for (let i = 0; i < grains; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(120, 74, 42, 0.35)' : 'rgba(218, 182, 134, 0.35)';
    ctx.fillRect(Math.random() * S, Math.random() * S, Math.max(1, 3 * scale), Math.max(1, 2 * scale));
  }
  return finalize(new THREE.CanvasTexture(canvas), maxAniso, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    repeat: [34, 34],
  });
}

function makeGuajiraRoad(S: number, maxAniso: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6B4938';
  ctx.fillRect(0, 0, S, S);
  const scale = S / 512;
  const noise = Math.floor(1800 * scale * scale);
  for (let i = 0; i < noise; i++) {
    const v = 78 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgba(${v + 24}, ${v}, ${v - 16}, 0.26)`;
    ctx.fillRect(Math.random() * S, Math.random() * S, Math.max(1, 3 * scale), Math.max(1, 2 * scale));
  }
  const bandH = Math.max(12, Math.floor(32 * scale));
  const bandW = Math.max(10, Math.floor(28 * scale));
  const colors = ['#B83B3B', '#D69E2E', '#2A8C82', '#DFD6C5'];
  for (let y = 0; y < S; y += bandH) {
    ctx.fillStyle = colors[Math.floor(y / bandH) % colors.length];
    ctx.fillRect(0, y, bandW, bandH);
    ctx.fillRect(S - bandW, y, bandW, bandH);
  }
  const edge = Math.max(2, Math.floor(6 * scale));
  ctx.fillStyle = '#DFD6C5';
  ctx.fillRect(bandW + 2, 0, edge, S);
  ctx.fillRect(S - bandW - edge - 2, 0, edge, S);
  ctx.fillStyle = '#D9A74A';
  const dashH = Math.max(16, Math.floor(72 * scale));
  const dashGap = Math.max(32, Math.floor(128 * scale));
  const dashW = Math.max(4, Math.floor(14 * scale));
  for (let y = Math.floor(24 * scale); y < S; y += dashGap) {
    ctx.fillRect(S / 2 - dashW / 2, y, dashW, dashH);
  }
  return finalize(new THREE.CanvasTexture(canvas), maxAniso, {
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.RepeatWrapping,
  });
}

function makeWayuuPattern(S: number, maxAniso: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#E0D6C4';
  ctx.fillRect(0, 0, S, S);
  const scale = S / 256;
  const stripes = [
    { y: 0, h: 36, c: '#B83939' },
    { y: 36, h: 20, c: '#D69E2E' },
    { y: 56, h: 36, c: '#1F7A73' },
    { y: 92, h: 24, c: '#B84A6A' },
    { y: 116, h: 24, c: '#E0D6C4' },
    { y: 140, h: 36, c: '#B83939' },
    { y: 176, h: 20, c: '#D69E2E' },
    { y: 196, h: 36, c: '#1F7A73' },
    { y: 232, h: 24, c: '#B84A6A' },
  ];
  for (const st of stripes) {
    ctx.fillStyle = st.c;
    ctx.fillRect(0, st.y * scale, S, st.h * scale);
  }
  ctx.fillStyle = '#1E293B';
  for (let y = 18 * scale; y < S; y += 64 * scale) {
    for (let x = 16 * scale; x < S; x += 32 * scale) {
      ctx.beginPath();
      ctx.moveTo(x, y - 10 * scale);
      ctx.lineTo(x + 12 * scale, y);
      ctx.lineTo(x, y + 10 * scale);
      ctx.lineTo(x - 12 * scale, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  return finalize(new THREE.CanvasTexture(canvas), maxAniso, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
  });
}

function makeCoastalSand(S: number, maxAniso: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#C4AD74';
  ctx.fillRect(0, 0, S, S);
  const scale = S / 512;
  const blobs = Math.floor(160 * scale * scale);
  for (let i = 0; i < blobs; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(212, 190, 134, 0.35)' : 'rgba(170, 148, 96, 0.28)';
    ctx.beginPath();
    ctx.arc(Math.random() * S, Math.random() * S, (18 + Math.random() * 40) * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalize(new THREE.CanvasTexture(canvas), maxAniso, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    repeat: [34, 34],
  });
}

function makeCoastalRoad(S: number, maxAniso: number): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#404D59';
  ctx.fillRect(0, 0, S, S);
  const scale = S / 512;
  const bandH = Math.max(16, Math.floor(64 * scale));
  const bandW = Math.max(10, Math.floor(26 * scale));
  for (let y = 0; y < S; y += bandH) {
    ctx.fillStyle = (y / bandH) % 2 === 0 ? '#248A88' : '#DCD5C2';
    ctx.fillRect(0, y, bandW, bandH);
    ctx.fillRect(S - bandW, y, bandW, bandH);
  }
  const edge = Math.max(2, Math.floor(8 * scale));
  ctx.fillStyle = '#D6DFDF';
  ctx.fillRect(bandW + 2, 0, edge, S);
  ctx.fillRect(S - bandW - edge - 2, 0, edge, S);
  ctx.fillStyle = '#E0B548';
  const dashH = Math.max(16, Math.floor(72 * scale));
  const dashGap = Math.max(32, Math.floor(128 * scale));
  const dashW = Math.max(4, Math.floor(14 * scale));
  for (let y = Math.floor(24 * scale); y < S; y += dashGap) {
    ctx.fillRect(S / 2 - dashW / 2, y, dashW, dashH);
  }
  return finalize(new THREE.CanvasTexture(canvas), maxAniso, {
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.RepeatWrapping,
  });
}

/**
 * Procedural textures with adaptive resolution + lazy track packs.
 * quality 'performance' → ~1/4 pixel cost and fewer canvas draws at boot.
 */
export function createProceduralTextures(
  maxAnisotropy: number,
  quality: TextureQuality = 'high'
): ProceduralTextures {
  const S = sizeFor(quality, 512);
  const skyH = sizeFor(quality, 512);
  const rampW = sizeFor(quality, 256);
  const rampH = sizeFor(quality, 512);
  const checkerW = sizeFor(quality, 512);
  const checkerH = sizeFor(quality, 128);
  const shadowS = sizeFor(quality, 128);
  const wayuuS = sizeFor(quality, 256);

  // Core (Pradera + shared) — always built at startup
  const grass = makeGrass(S, maxAnisotropy);
  const road = makeRoad(S, maxAnisotropy);
  const ramp = makeRamp(rampW, rampH, maxAnisotropy);
  const sky = makeSky(skyH, [
    [0, '#3C6E91'],
    [0.36, '#5D8FA8'],
    [0.52, '#7AA595'],
    [0.62, '#5F8C60'],
    [1, '#366835'],
  ]);
  const checker = makeChecker(checkerW, checkerH, maxAnisotropy);
  const contactShadow = makeContactShadow(shadowS);

  // Lazy track packs
  let desertSand: THREE.Texture | null = null;
  let guajiraRoad: THREE.Texture | null = null;
  let guajiraSky: THREE.Texture | null = null;
  let wayuuPattern: THREE.Texture | null = null;
  let coastalSand: THREE.Texture | null = null;
  let coastalRoad: THREE.Texture | null = null;
  let coastalSky: THREE.Texture | null = null;

  const ensureGuajira = () => {
    if (!desertSand) desertSand = makeDesertSand(S, maxAnisotropy);
    if (!guajiraRoad) guajiraRoad = makeGuajiraRoad(S, maxAnisotropy);
    if (!guajiraSky) {
      guajiraSky = makeSky(skyH, [
        [0, '#1d7da8'],
        [0.32, '#48a4c2'],
        [0.5, '#e8b059'],
        [0.64, '#f28c38'],
        [1, '#a65328'],
      ]);
    }
    if (!wayuuPattern) wayuuPattern = makeWayuuPattern(wayuuS, maxAnisotropy);
  };

  const ensureCosta = () => {
    if (!coastalSand) coastalSand = makeCoastalSand(S, maxAnisotropy);
    if (!coastalRoad) coastalRoad = makeCoastalRoad(S, maxAnisotropy);
    if (!coastalSky) {
      coastalSky = makeSky(skyH, [
        [0, '#2E7294'],
        [0.38, '#5CA2B8'],
        [0.54, '#7FB2AA'],
        [0.65, '#3A7C88'],
        [1, '#265E6B'],
      ]);
    }
  };

  const ensureTrack = (track: 'pradera' | 'guajira' | 'costa') => {
    if (track === 'guajira') ensureGuajira();
    else if (track === 'costa') ensureCosta();
  };

  return {
    grass,
    road,
    ramp,
    sky,
    checker,
    contactShadow,
    get desertSand() {
      ensureGuajira();
      return desertSand!;
    },
    get guajiraRoad() {
      ensureGuajira();
      return guajiraRoad!;
    },
    get guajiraSky() {
      ensureGuajira();
      return guajiraSky!;
    },
    get wayuuPattern() {
      ensureGuajira();
      return wayuuPattern!;
    },
    get coastalSand() {
      ensureCosta();
      return coastalSand!;
    },
    get coastalRoad() {
      ensureCosta();
      return coastalRoad!;
    },
    get coastalSky() {
      ensureCosta();
      return coastalSky!;
    },
    ensureTrack,
    dispose: () => {
      grass.dispose();
      road.dispose();
      ramp.dispose();
      sky.dispose();
      checker.dispose();
      contactShadow.dispose();
      desertSand?.dispose();
      guajiraRoad?.dispose();
      guajiraSky?.dispose();
      wayuuPattern?.dispose();
      coastalSand?.dispose();
      coastalRoad?.dispose();
      coastalSky?.dispose();
    },
  };
}


/**
 * Optionally replace procedural albedos with pre-baked KTX2 from /public/textures.
 * Call after initKTX2Loader(renderer). Safe no-op if files are absent.
 */

/**
 * Optionally replace procedural albedos with pre-baked KTX2 from /public/textures.
 * Call after initKTX2Loader(renderer). If `root` is given, rebinds material.map
 * that still point at the old procedural texture (world already built).
 */
export async function enhanceTexturesWithKTX2(
  textures: ProceduralTextures,
  maxAnisotropy: number,
  root?: THREE.Object3D
): Promise<void> {
  const manifestResponse = await fetch('/textures/ktx2-manifest.json');
  if (!manifestResponse.ok) {
    throw new Error(`Failed to load KTX2 manifest: HTTP ${manifestResponse.status}`);
  }
  const availableTextures = new Set((await manifestResponse.json()) as string[]);

  const jobs: {
    key: 'grass' | 'road' | 'desertSand' | 'guajiraRoad' | 'coastalSand' | 'coastalRoad' | 'wayuuPattern';
    name: string;
    repeat?: [number, number];
    wrapT?: THREE.Wrapping;
  }[] = [
    { key: 'grass', name: 'grass', repeat: [36, 36] },
    { key: 'road', name: 'road', wrapT: THREE.RepeatWrapping },
    { key: 'desertSand', name: 'desertSand', repeat: [34, 34] },
    { key: 'guajiraRoad', name: 'guajiraRoad', wrapT: THREE.RepeatWrapping },
    { key: 'coastalSand', name: 'coastalSand', repeat: [34, 34] },
    { key: 'coastalRoad', name: 'coastalRoad', wrapT: THREE.RepeatWrapping },
    { key: 'wayuuPattern', name: 'wayuuPattern' },
  ];

  const rebind = (prev: THREE.Texture, next: THREE.Texture) => {
    if (!root) return;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat || !('map' in mat)) continue;
        const std = mat as THREE.MeshStandardMaterial;
        if (std.map === prev) {
          std.map = next;
          std.needsUpdate = true;
        }
      }
    });
  };

  await Promise.all(
    jobs.filter((job) => availableTextures.has(job.name)).map(async (job) => {
      const tex = await tryLoadKTX2(job.name, {
        anisotropy: maxAnisotropy,
        repeat: job.repeat,
        wrapS: job.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
        wrapT: job.wrapT ?? (job.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping),
        colorSpace: THREE.SRGBColorSpace,
      });
      if (!tex) return;

      const prev = (textures as unknown as Record<string, THREE.Texture>)[job.key];
      rebind(prev, tex);
      if (prev && prev !== tex) prev.dispose();

      Object.defineProperty(textures, job.key, {
        value: tex,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    })
  );
}
