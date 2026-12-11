import * as THREE from 'three';

export interface ProceduralTextures {
  grass: THREE.CanvasTexture;
  road: THREE.CanvasTexture;
  ramp: THREE.CanvasTexture;
  sky: THREE.CanvasTexture;
  checker: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  desertSand: THREE.CanvasTexture;
  guajiraRoad: THREE.CanvasTexture;
  guajiraSky: THREE.CanvasTexture;
  wayuuPattern: THREE.CanvasTexture;
  coastalSand: THREE.CanvasTexture;
  coastalRoad: THREE.CanvasTexture;
  coastalSky: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Deep, lush, matte forest-meadow grass texture (zero glare)
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 512;
  grassCanvas.height = 512;
  const gCtx = grassCanvas.getContext('2d')!;
  gCtx.fillStyle = '#387634';
  gCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 190; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 18 + Math.random() * 48;
    gCtx.fillStyle = Math.random() > 0.5 ? 'rgba(72, 134, 62, 0.28)' : 'rgba(40, 92, 38, 0.28)';
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();
  }
  gCtx.lineWidth = 2;
  for (let i = 0; i < 520; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    gCtx.strokeStyle = Math.random() > 0.45 ? 'rgba(44, 102, 42, 0.55)' : 'rgba(84, 146, 72, 0.45)';
    gCtx.beginPath();
    gCtx.moveTo(x, y);
    gCtx.lineTo(x + (Math.random() - 0.5) * 6, y - 5 - Math.random() * 6);
    gCtx.stroke();
  }
  for (let i = 0; i < 18; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    gCtx.fillStyle = '#D2D6C8';
    gCtx.beginPath();
    gCtx.arc(x, y, 2.2, 0, Math.PI * 2);
    gCtx.fill();
    gCtx.fillStyle = '#C9A438';
    gCtx.beginPath();
    gCtx.arc(x, y, 1.1, 0, Math.PI * 2);
    gCtx.fill();
  }

  const grass = new THREE.CanvasTexture(grassCanvas);
  grass.colorSpace = THREE.SRGBColorSpace;
  grass.wrapS = THREE.RepeatWrapping;
  grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(36, 36);
  grass.anisotropy = maxAnisotropy;

  // 2. Realistic dark asphalt road with white dashed center line & kerbs
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rCtx = roadCanvas.getContext('2d')!;
  rCtx.fillStyle = '#2b2f35';
  rCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const b = 32 + Math.floor(Math.random() * 26);
    rCtx.fillStyle = `rgba(${b}, ${b + 4}, ${b + 8}, 0.28)`;
    rCtx.fillRect(x, y, 2, 2);
  }

  const stripeH = 64;
  for (let y = 0; y < 512; y += stripeH) {
    const even = (y / stripeH) % 2 === 0;
    rCtx.fillStyle = even ? '#B84E42' : '#D1CBC1';
    rCtx.fillRect(0, y, 24, stripeH);
    rCtx.fillRect(512 - 24, y, 24, stripeH);
  }
  rCtx.fillStyle = '#E2E8F0';
  rCtx.fillRect(30, 0, 6, 512);
  rCtx.fillRect(512 - 36, 0, 6, 512);

  // Crisp white dashed center line
  rCtx.fillStyle = '#F8FAFC';
  for (let y = 16; y < 512; y += 96) {
    rCtx.fillRect(256 - 6, y, 12, 48);
  }

  const road = new THREE.CanvasTexture(roadCanvas);
  road.colorSpace = THREE.SRGBColorSpace;
  road.wrapS = THREE.ClampToEdgeWrapping;
  road.wrapT = THREE.RepeatWrapping;
  road.anisotropy = maxAnisotropy;

  // 3. Muted warm earth-orange & sage ramp chevrons
  const rampCanvas = document.createElement('canvas');
  rampCanvas.width = 256;
  rampCanvas.height = 512;
  const rpCtx = rampCanvas.getContext('2d')!;
  const grad = rpCtx.createLinearGradient(0, 512, 0, 0);
  grad.addColorStop(0, '#B96824');
  grad.addColorStop(0.5, '#C49A30');
  grad.addColorStop(1, '#BA4D4D');
  rpCtx.fillStyle = grad;
  rpCtx.fillRect(0, 0, 256, 512);

  rpCtx.strokeStyle = '#D9E0E6';
  rpCtx.lineWidth = 22;
  rpCtx.lineCap = 'round';
  rpCtx.lineJoin = 'round';
  for (let y = 90; y <= 450; y += 110) {
    rpCtx.beginPath();
    rpCtx.moveTo(46, y + 40);
    rpCtx.lineTo(128, y - 20);
    rpCtx.lineTo(210, y + 40);
    rpCtx.stroke();
  }
  rpCtx.fillStyle = '#CBD5E1';
  rpCtx.fillRect(0, 0, 14, 512);
  rpCtx.fillRect(242, 0, 14, 512);

  const ramp = new THREE.CanvasTexture(rampCanvas);
  ramp.colorSpace = THREE.SRGBColorSpace;
  ramp.anisotropy = maxAnisotropy;

  // 4. Calm overcast-sage sky dome (Pradera)
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 64;
  skyCanvas.height = 512;
  const sCtx = skyCanvas.getContext('2d')!;
  const skyGrad = sCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0, '#3C6E91');
  skyGrad.addColorStop(0.36, '#5D8FA8');
  skyGrad.addColorStop(0.52, '#7AA595');
  skyGrad.addColorStop(0.62, '#5F8C60');
  skyGrad.addColorStop(1, '#366835');
  sCtx.fillStyle = skyGrad;
  sCtx.fillRect(0, 0, 64, 512);

  const sky = new THREE.CanvasTexture(skyCanvas);
  sky.colorSpace = THREE.SRGBColorSpace;

  // 5. Matte checkered banner
  const checkerCanvas = document.createElement('canvas');
  checkerCanvas.width = 512;
  checkerCanvas.height = 128;
  const cCtx = checkerCanvas.getContext('2d')!;
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      cCtx.fillStyle = (x / sq + y / sq) % 2 === 0 ? '#CFD5DC' : '#1E293B';
      cCtx.fillRect(x, y, sq, sq);
    }
  }
  const checker = new THREE.CanvasTexture(checkerCanvas);
  checker.colorSpace = THREE.SRGBColorSpace;
  checker.anisotropy = maxAnisotropy;

  // 6. Rich crisp contact shadow
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shCtx = shadowCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 10, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(8, 16, 10, 0.86)');
  shGrad.addColorStop(0.58, 'rgba(8, 16, 10, 0.44)');
  shGrad.addColorStop(1, 'rgba(8, 16, 10, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // 7. La Guajira Warm Matte Desert Sand & Clay Texture (zero glare)
  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = 512;
  sandCanvas.height = 512;
  const sdCtx = sandCanvas.getContext('2d')!;
  sdCtx.fillStyle = '#B88752';
  sdCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) {
    sdCtx.fillStyle = Math.random() > 0.5 ? 'rgba(198, 148, 92, 0.34)' : 'rgba(154, 104, 58, 0.28)';
    sdCtx.beginPath();
    sdCtx.arc(Math.random() * 512, Math.random() * 512, 16 + Math.random() * 44, 0, Math.PI * 2);
    sdCtx.fill();
  }
  sdCtx.strokeStyle = 'rgba(136, 90, 48, 0.22)';
  sdCtx.lineWidth = 3;
  for (let y = 14; y < 512; y += 28) {
    sdCtx.beginPath();
    sdCtx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 64) {
      sdCtx.lineTo(x, y + Math.sin(x * 0.03 + y) * 5);
    }
    sdCtx.stroke();
  }
  for (let i = 0; i < 420; i++) {
    sdCtx.fillStyle = Math.random() > 0.5 ? 'rgba(120, 74, 42, 0.35)' : 'rgba(218, 182, 134, 0.35)';
    sdCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }
  const desertSand = new THREE.CanvasTexture(sandCanvas);
  desertSand.colorSpace = THREE.SRGBColorSpace;
  desertSand.wrapS = THREE.RepeatWrapping;
  desertSand.wrapT = THREE.RepeatWrapping;
  desertSand.repeat.set(34, 34);
  desertSand.anisotropy = maxAnisotropy;

  // 8. La Guajira Sandstone Road with Wayuu Kanasü Geometric Borders
  const gRoadCanvas = document.createElement('canvas');
  gRoadCanvas.width = 512;
  gRoadCanvas.height = 512;
  const grCtx = gRoadCanvas.getContext('2d')!;
  grCtx.fillStyle = '#6B4938';
  grCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1800; i++) {
    const v = 78 + Math.floor(Math.random() * 34);
    grCtx.fillStyle = `rgba(${v + 24}, ${v}, ${v - 16}, 0.26)`;
    grCtx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }
  const wayuuEdgeColors = ['#B83B3B', '#D69E2E', '#2A8C82', '#DFD6C5'];
  for (let y = 0; y < 512; y += 32) {
    const col = wayuuEdgeColors[(y / 32) % wayuuEdgeColors.length];
    grCtx.fillStyle = col;
    grCtx.fillRect(0, y, 28, 32);
    grCtx.fillRect(512 - 28, y, 28, 32);
  }
  grCtx.fillStyle = '#DFD6C5';
  grCtx.fillRect(32, 0, 6, 512);
  grCtx.fillRect(512 - 38, 0, 6, 512);
  grCtx.fillStyle = '#D9A74A';
  for (let y = 24; y < 512; y += 128) {
    grCtx.fillRect(256 - 7, y, 14, 72);
  }
  const guajiraRoad = new THREE.CanvasTexture(gRoadCanvas);
  guajiraRoad.colorSpace = THREE.SRGBColorSpace;
  guajiraRoad.wrapS = THREE.ClampToEdgeWrapping;
  guajiraRoad.wrapT = THREE.RepeatWrapping;
  guajiraRoad.anisotropy = maxAnisotropy;

  // 9. La Guajira Sky Dome (Vibrant Caribbean Azure to Warm Golden Hour Sunset)
  const gSkyCanvas = document.createElement('canvas');
  gSkyCanvas.width = 64;
  gSkyCanvas.height = 512;
  const gsCtx = gSkyCanvas.getContext('2d')!;
  const gsGrad = gsCtx.createLinearGradient(0, 0, 0, 512);
  gsGrad.addColorStop(0, '#1d7da8');
  gsGrad.addColorStop(0.32, '#48a4c2');
  gsGrad.addColorStop(0.5, '#e8b059');
  gsGrad.addColorStop(0.64, '#f28c38');
  gsGrad.addColorStop(1, '#a65328');
  gsCtx.fillStyle = gsGrad;
  gsCtx.fillRect(0, 0, 64, 512);
  const guajiraSky = new THREE.CanvasTexture(gSkyCanvas);
  guajiraSky.colorSpace = THREE.SRGBColorSpace;

  // 10. Authentic Woven Wayuu Kanasü Pattern (for mochilas, chinchorros & arches)
  const wayuuCanvas = document.createElement('canvas');
  wayuuCanvas.width = 256;
  wayuuCanvas.height = 256;
  const wCtx = wayuuCanvas.getContext('2d')!;
  wCtx.fillStyle = '#E0D6C4';
  wCtx.fillRect(0, 0, 256, 256);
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
    wCtx.fillStyle = st.c;
    wCtx.fillRect(0, st.y, 256, st.h);
  }
  wCtx.fillStyle = '#1E293B';
  for (let y = 18; y < 256; y += 64) {
    for (let x = 16; x < 256; x += 32) {
      wCtx.beginPath();
      wCtx.moveTo(x, y - 10);
      wCtx.lineTo(x + 12, y);
      wCtx.lineTo(x, y + 10);
      wCtx.lineTo(x - 12, y);
      wCtx.closePath();
      wCtx.fill();
    }
  }
  const wayuuPattern = new THREE.CanvasTexture(wayuuCanvas);
  wayuuPattern.colorSpace = THREE.SRGBColorSpace;
  wayuuPattern.wrapS = THREE.RepeatWrapping;
  wayuuPattern.wrapT = THREE.RepeatWrapping;
  wayuuPattern.anisotropy = maxAnisotropy;

  // 11. Costa Palmeras Textures (Warm Beach Sand, Coastal Road, Ocean Sky)
  const cSandCanvas = document.createElement('canvas');
  cSandCanvas.width = 512;
  cSandCanvas.height = 512;
  const csCtx = cSandCanvas.getContext('2d')!;
  csCtx.fillStyle = '#C4AD74';
  csCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) {
    csCtx.fillStyle = Math.random() > 0.5 ? 'rgba(212, 190, 134, 0.35)' : 'rgba(170, 148, 96, 0.28)';
    csCtx.beginPath();
    csCtx.arc(Math.random() * 512, Math.random() * 512, 18 + Math.random() * 40, 0, Math.PI * 2);
    csCtx.fill();
  }
  const coastalSand = new THREE.CanvasTexture(cSandCanvas);
  coastalSand.colorSpace = THREE.SRGBColorSpace;
  coastalSand.wrapS = THREE.RepeatWrapping;
  coastalSand.wrapT = THREE.RepeatWrapping;
  coastalSand.repeat.set(34, 34);
  coastalSand.anisotropy = maxAnisotropy;

  const cRoadCanvas = document.createElement('canvas');
  cRoadCanvas.width = 512;
  cRoadCanvas.height = 512;
  const crCtx = cRoadCanvas.getContext('2d')!;
  crCtx.fillStyle = '#404D59';
  crCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    crCtx.fillStyle = (y / 64) % 2 === 0 ? '#248A88' : '#DCD5C2';
    crCtx.fillRect(0, y, 26, 64);
    crCtx.fillRect(512 - 26, y, 26, 64);
  }
  crCtx.fillStyle = '#D6DFDF';
  crCtx.fillRect(34, 0, 8, 512);
  crCtx.fillRect(512 - 42, 0, 8, 512);
  crCtx.fillStyle = '#E0B548';
  for (let y = 24; y < 512; y += 128) {
    crCtx.fillRect(256 - 7, y, 14, 72);
  }
  const coastalRoad = new THREE.CanvasTexture(cRoadCanvas);
  coastalRoad.colorSpace = THREE.SRGBColorSpace;
  coastalRoad.wrapS = THREE.ClampToEdgeWrapping;
  coastalRoad.wrapT = THREE.RepeatWrapping;
  coastalRoad.anisotropy = maxAnisotropy;

  const cSkyCanvas = document.createElement('canvas');
  cSkyCanvas.width = 64;
  cSkyCanvas.height = 512;
  const cSkyCtx = cSkyCanvas.getContext('2d')!;
  const cSkyGrad = cSkyCtx.createLinearGradient(0, 0, 0, 512);
  cSkyGrad.addColorStop(0, '#2E7294');
  cSkyGrad.addColorStop(0.38, '#5CA2B8');
  cSkyGrad.addColorStop(0.54, '#7FB2AA');
  cSkyGrad.addColorStop(0.65, '#3A7C88');
  cSkyGrad.addColorStop(1, '#265E6B');
  cSkyCtx.fillStyle = cSkyGrad;
  cSkyCtx.fillRect(0, 0, 64, 512);
  const coastalSky = new THREE.CanvasTexture(cSkyCanvas);
  coastalSky.colorSpace = THREE.SRGBColorSpace;

  return {
    grass,
    road,
    ramp,
    sky,
    checker,
    contactShadow,
    desertSand,
    guajiraRoad,
    guajiraSky,
    wayuuPattern,
    coastalSand,
    coastalRoad,
    coastalSky,
    dispose: () => {
      grass.dispose();
      road.dispose();
      ramp.dispose();
      sky.dispose();
      checker.dispose();
      contactShadow.dispose();
      desertSand.dispose();
      guajiraRoad.dispose();
      guajiraSky.dispose();
      wayuuPattern.dispose();
      coastalSand.dispose();
      coastalRoad.dispose();
      coastalSky.dispose();
    },
  };
}
