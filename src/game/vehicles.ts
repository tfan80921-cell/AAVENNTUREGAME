import * as THREE from 'three';

export interface VehicleVisual {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  spinWheels: THREE.Object3D[];
  steerPivots: THREE.Object3D[];
  walkPivots?: THREE.Group[];
  brakeLightMat: THREE.MeshStandardMaterial;
  shadowMesh: THREE.Mesh;
  riderPivot?: THREE.Group;
  leftKneePivot?: THREE.Group;
  rightKneePivot?: THREE.Group;
}

interface WheelParts {
  spinGroup: THREE.Group;
  caliperGroup: THREE.Group;
}

function makeWheel(
  radius: number,
  width: number,
  rimColor: number,
  outboardSign: number,
  isMoto = false
): WheelParts {
  const spinGroup = new THREE.Group();
  const caliperGroup = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1e232c,
    roughness: 0.9,
    metalness: 0.04,
  });
  const treadMat = new THREE.MeshStandardMaterial({
    color: 0x333c4a,
    roughness: 0.88,
    metalness: 0.04,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.38,
    metalness: 0.44,
  });
  const rimDarkMat = new THREE.MeshStandardMaterial({
    color: 0x26303f,
    roughness: 0.52,
    metalness: 0.35,
  });
  const accentLipMat = new THREE.MeshStandardMaterial({
    color: 0xf5c542,
    roughness: 0.48,
    metalness: 0.15,
  });
  const sidewallMarkMat = new THREE.MeshStandardMaterial({
    color: 0xd9e2ec,
    roughness: 0.65,
    metalness: 0.05,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0xd0dae5,
    roughness: 0.36,
    metalness: 0.6,
  });
  const slotMat = new THREE.MeshStandardMaterial({
    color: 0x2a3545,
    roughness: 0.72,
    metalness: 0.12,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xe83838,
    roughness: 0.44,
    metalness: 0.18,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf5,
    roughness: 0.36,
    metalness: 0.55,
  });

  // 1. Main rubber tire barrel + rounded shoulders
  const tireGeo = new THREE.CylinderGeometry(radius - 0.02, radius - 0.02, width * 0.92, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinGroup.add(tire);

  const shoulderOffset = width * 0.33;
  for (const s of [-1, 1]) {
    const sidewall = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.79, width * 0.18, 12, 28),
      tireMat
    );
    sidewall.rotation.y = Math.PI / 2;
    sidewall.position.x = s * shoulderOffset;
    spinGroup.add(sidewall);
  }

  // 2. Angled V-chevron sport tread blocks + crisp racing tire lettering arcs
  const treadCount = 14;
  const lugGeo = new THREE.BoxGeometry(width * 0.36, 0.045, 0.095);
  for (let i = 0; i < treadCount; i++) {
    const a = (i / treadCount) * Math.PI * 2;
    const ny = Math.sin(a) * (radius - 0.004);
    const nz = Math.cos(a) * (radius - 0.004);
    for (const s of [-1, 1]) {
      const lug = new THREE.Mesh(lugGeo, treadMat);
      lug.position.set(s * width * 0.22, ny, nz);
      lug.rotation.x = -a;
      lug.rotation.z = s * 0.28;
      spinGroup.add(lug);
    }
  }

  for (const arcAngle of [0.2, Math.PI + 0.2]) {
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.81, 0.022, 6, 10, Math.PI * 0.26),
      sidewallMarkMat
    );
    stripe.rotation.y = Math.PI / 2;
    stripe.rotation.z = arcAngle;
    stripe.position.x = outboardSign * (width * 0.45);
    spinGroup.add(stripe);
  }

  // 3. Machined outer rim lip + contrasting yellow time-attack stripe
  const rimRadius = radius * 0.63;
  for (const s of [-1, 1]) {
    const rimLip = new THREE.Mesh(
      new THREE.TorusGeometry(rimRadius, 0.036, 10, 28),
      rimMat
    );
    rimLip.rotation.y = Math.PI / 2;
    rimLip.position.x = s * (width * 0.43);
    spinGroup.add(rimLip);
  }

  for (const arcOffset of [0, Math.PI]) {
    const spinArc = new THREE.Mesh(
      new THREE.TorusGeometry(rimRadius + 0.022, 0.028, 8, 12, Math.PI * 0.42),
      accentLipMat
    );
    spinArc.rotation.y = Math.PI / 2;
    spinArc.rotation.z = arcOffset;
    spinArc.position.x = outboardSign * (width * 0.455);
    spinGroup.add(spinArc);
  }

  const innerBarrelGeo = new THREE.CylinderGeometry(rimRadius * 0.96, rimRadius * 0.96, width * 0.8, 24, 1, true);
  innerBarrelGeo.rotateZ(Math.PI / 2);
  const innerBarrel = new THREE.Mesh(
    innerBarrelGeo,
    new THREE.MeshStandardMaterial({ color: 0x181f29, roughness: 0.72, side: THREE.DoubleSide })
  );
  spinGroup.add(innerBarrel);

  // 4. Oversized Slotted & Cross-Drilled Performance Brake Rotor
  const rotorRadius = radius * 0.54;
  const rotorOffset = isMoto ? outboardSign * (width * 0.35) : outboardSign * (width * 0.2);
  const rotorGeo = new THREE.CylinderGeometry(rotorRadius, rotorRadius, 0.034, 28);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  rotor.position.x = rotorOffset;
  spinGroup.add(rotor);

  const rotorBellGeo = new THREE.CylinderGeometry(rotorRadius * 0.46, rotorRadius * 0.46, 0.048, 18);
  rotorBellGeo.rotateZ(Math.PI / 2);
  const rotorBell = new THREE.Mesh(rotorBellGeo, rimDarkMat);
  rotorBell.position.x = rotorOffset;
  spinGroup.add(rotorBell);

  const slotGeo = new THREE.BoxGeometry(0.042, rotorRadius * 0.44, 0.032);
  const drillGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.042, 8);
  drillGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const slot = new THREE.Mesh(slotGeo, slotMat);
    slot.position.set(rotorOffset, Math.sin(a) * rotorRadius * 0.68, Math.cos(a) * rotorRadius * 0.68);
    slot.rotation.x = -a + 0.4;
    spinGroup.add(slot);

    const drill = new THREE.Mesh(drillGeo, slotMat);
    drill.position.set(
      rotorOffset,
      Math.sin(a + 0.22) * rotorRadius * 0.74,
      Math.cos(a + 0.22) * rotorRadius * 0.74
    );
    spinGroup.add(drill);
  }

  // 5. Crisp Y-Spoke Motorsport Alloy Wheel + Lug Bolts + Center Lock Nut
  const hubGeo = new THREE.CylinderGeometry(radius * 0.21, radius * 0.21, width * 0.92, 16);
  hubGeo.rotateZ(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(hubGeo, rimDarkMat));

  const centerCapGeo = new THREE.CylinderGeometry(radius * 0.11, radius * 0.11, width * 0.99, 14);
  centerCapGeo.rotateZ(Math.PI / 2);
  spinGroup.add(new THREE.Mesh(centerCapGeo, caliperMat));

  const lugBoltGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.05, 8);
  lugBoltGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const lug = new THREE.Mesh(lugBoltGeo, steelMat);
    lug.position.set(
      outboardSign * (width * 0.44),
      Math.sin(a) * (radius * 0.155),
      Math.cos(a) * (radius * 0.155)
    );
    spinGroup.add(lug);
  }

  const spokeX = isMoto ? 0 : outboardSign * (width * 0.35);
  const spokeLen = rimRadius * 0.89;
  const spokeGeo = new THREE.BoxGeometry(isMoto ? 0.095 : 0.06, spokeLen, radius * 0.088);
  for (let i = 0; i < 5; i++) {
    const baseAngle = (i / 5) * Math.PI * 2;
    for (const fork of [-0.14, 0.14]) {
      const a = baseAngle + fork;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.set(
        spokeX,
        Math.sin(a) * (spokeLen * 0.5),
        Math.cos(a) * (spokeLen * 0.5)
      );
      spoke.rotation.x = -a + Math.PI / 2;
      spinGroup.add(spoke);
    }
  }

  // 6. Stationary Multi-Piston Red Performance Brake Caliper
  const calX = isMoto ? outboardSign * (width * 0.4) : outboardSign * (width * 0.25);
  const caliperBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.115, radius * 0.4, radius * 0.26),
    caliperMat
  );
  caliperBody.position.set(calX, rotorRadius * 0.66, -rotorRadius * 0.52);
  caliperBody.rotation.x = 0.6;
  caliperGroup.add(caliperBody);

  const caliperBridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, radius * 0.22, radius * 0.15),
    steelMat
  );
  caliperBridge.position.copy(caliperBody.position);
  caliperBridge.rotation.copy(caliperBody.rotation);
  caliperGroup.add(caliperBridge);

  return { spinGroup, caliperGroup };
}

export function buildCarModel(shadowTex: THREE.Texture): VehicleVisual {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  // Calm satin-matte GT supercar palette
  const bodyPaint = new THREE.MeshStandardMaterial({
    color: 0xe63e3e,
    roughness: 0.48,
    metalness: 0.12,
  });
  const bodyAccentDark = new THREE.MeshStandardMaterial({
    color: 0xb62525,
    roughness: 0.52,
    metalness: 0.1,
  });
  const carbonTrim = new THREE.MeshStandardMaterial({
    color: 0x202733,
    roughness: 0.76,
    metalness: 0.08,
  });
  const wheelWellMat = new THREE.MeshStandardMaterial({
    color: 0x131820,
    roughness: 0.94,
    metalness: 0,
  });
  const stripePaint = new THREE.MeshStandardMaterial({
    color: 0xf4f5ef,
    roughness: 0.58,
    metalness: 0.04,
  });
  const accentYellow = new THREE.MeshStandardMaterial({
    color: 0xf4c23d,
    roughness: 0.5,
    metalness: 0.1,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xd4dde8,
    roughness: 0.36,
    metalness: 0.48,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x3b7196,
    roughness: 0.26,
    metalness: 0.18,
    transparent: true,
    opacity: 0.76,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfbf2c0,
    roughness: 0.32,
    metalness: 0.06,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xeaf6ff,
    emissive: 0x99d6ff,
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xb82424,
    emissive: 0xff1c1c,
    emissiveIntensity: 0.14,
    roughness: 0.38,
    metalness: 0.05,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xeaf2f8,
    roughness: 0.42,
    metalness: 0.06,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0xf5c542,
    roughness: 0.42,
    metalness: 0.1,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x17202e,
    roughness: 0.28,
    metalness: 0.2,
  });

  // 1. Sculpted GT Super-Coupe lower body
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-1.86, 0.38);
  hullShape.lineTo(1.78, 0.38);
  hullShape.quadraticCurveTo(2.14, 0.44, 2.08, 0.72);
  hullShape.quadraticCurveTo(1.94, 1.04, 1.32, 1.12);
  hullShape.lineTo(0.74, 1.17);
  hullShape.lineTo(-1.66, 1.18);
  hullShape.quadraticCurveTo(-2.02, 1.12, -2.02, 0.72);
  hullShape.quadraticCurveTo(-2.0, 0.42, -1.86, 0.38);

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.12,
    bevelSegments: 5,
  });
  hullGeo.center();
  hullGeo.rotateY(Math.PI / 2);
  const hullMesh = new THREE.Mesh(hullGeo, bodyPaint);
  hullMesh.position.set(0, 0.8, 0);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bodyTilt.add(hullMesh);

  // Hood aero power bulge + dual carbon hood extractor vents
  const hoodBulge = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 1.16), bodyAccentDark);
  hoodBulge.position.set(0, 1.18, 1.24);
  hoodBulge.rotation.x = 0.08;
  bodyTilt.add(hoodBulge);

  for (const side of [-1, 1]) {
    const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.34), carbonTrim);
    hoodVent.position.set(side * 0.46, 1.21, 1.12);
    hoodVent.rotation.x = 0.08;
    bodyTilt.add(hoodVent);
  }

  // Dark inner wheel wells + wide-body sculpted fender arches over every wheel
  const wheelCoords = [
    { x: 1.12, z: 1.28 },
    { x: -1.12, z: 1.28 },
    { x: 1.12, z: -1.26 },
    { x: -1.12, z: -1.26 },
  ];
  const archGeo = new THREE.TorusGeometry(0.58, 0.09, 8, 18, Math.PI * 1.05);
  archGeo.rotateY(Math.PI / 2);
  const wellGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.34, 16, 1, false, 0, Math.PI);
  wellGeo.rotateZ(Math.PI / 2);

  for (const wc of wheelCoords) {
    const arch = new THREE.Mesh(archGeo, bodyPaint);
    arch.position.set(wc.x * 0.94, 0.52, wc.z);
    arch.rotation.x = -Math.PI * 0.02;
    arch.castShadow = true;
    bodyTilt.add(arch);

    const archTrim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.03, 6, 16, Math.PI), carbonTrim);
    archTrim.rotation.y = Math.PI / 2;
    archTrim.position.set(wc.x * 1.01, 0.52, wc.z);
    bodyTilt.add(archTrim);

    const well = new THREE.Mesh(wellGeo, wheelWellMat);
    well.position.set(wc.x * 0.86, 0.5, wc.z);
    bodyTilt.add(well);
  }

  // Side aero skirts, side intake scoops & door crease details
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 1.62), carbonTrim);
    skirt.position.set(side * 1.02, 0.39, 0.01);
    skirt.castShadow = true;
    bodyTilt.add(skirt);

    const skirtLip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 1.54), accentYellow);
    skirtLip.position.set(side * 1.04, 0.35, 0.01);
    bodyTilt.add(skirtLip);

    // Side air intake scoop ahead of rear wheels
    const sideScoop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.52), carbonTrim);
    sideScoop.position.set(side * 0.98, 0.82, -0.52);
    bodyTilt.add(sideScoop);

    const scoopBlade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.44), bodyAccentDark);
    scoopBlade.position.set(side * 0.99, 0.82, -0.5);
    bodyTilt.add(scoopBlade);

    // Crisp recessed door handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.22), alloyMat);
    handle.position.set(side * 1.01, 1.06, -0.18);
    bodyTilt.add(handle);
  }

  // 2. Sculpted Fastback Cabin, Roof Scoop & Pillars
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-1.26, 0);
  cabinShape.lineTo(0.88, 0);
  cabinShape.quadraticCurveTo(0.62, 0.68, 0.14, 0.74);
  cabinShape.lineTo(-0.68, 0.74);
  cabinShape.quadraticCurveTo(-1.1, 0.66, -1.26, 0);

  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: 1.4,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.1,
    bevelSegments: 4,
  });
  cabinGeo.center();
  cabinGeo.rotateY(Math.PI / 2);
  const cabinMesh = new THREE.Mesh(cabinGeo, bodyPaint);
  cabinMesh.position.set(0, 1.46, -0.26);
  cabinMesh.castShadow = true;
  cabinMesh.receiveShadow = true;
  bodyTilt.add(cabinMesh);

  // Carbon roof scoop & shark-fin antenna
  const roofScoop = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.52), carbonTrim);
  roofScoop.position.set(0, 1.94, -0.44);
  roofScoop.castShadow = true;
  bodyTilt.add(roofScoop);

  const sharkFin = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), carbonTrim);
  sharkFin.position.set(0, 1.97, -0.82);
  sharkFin.rotation.x = -0.35;
  bodyTilt.add(sharkFin);

  // Twin Racing Stripes (Hood -> Roof -> Rear Deck)
  for (const sx of [-0.17, 0.17]) {
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.035, 1.32), stripePaint);
    hoodStripe.position.set(sx, 1.24, 1.32);
    hoodStripe.rotation.x = 0.06;
    bodyTilt.add(hoodStripe);

    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 1.05), stripePaint);
    roofStripe.position.set(sx, 1.91, -0.34);
    bodyTilt.add(roofStripe);

    const trunkStripe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.62), stripePaint);
    trunkStripe.position.set(sx, 1.24, -1.7);
    bodyTilt.add(trunkStripe);
  }

  // Tinted Glasshouse + A-Pillars + Roll Cage + Interior + Driver
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.54, 0.1), glassMat);
  frontGlass.position.set(0, 1.5, 0.56);
  frontGlass.rotation.x = -0.52;
  bodyTilt.add(frontGlass);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.52, 0.1), glassMat);
  rearGlass.position.set(0, 1.5, -1.24);
  rearGlass.rotation.x = 0.48;
  bodyTilt.add(rearGlass);

  // Rear fastback louvers over engine bay!
  for (let i = 0; i < 3; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 0.16), carbonTrim);
    louver.position.set(0, 1.62 - i * 0.11, -1.12 - i * 0.14);
    louver.rotation.x = 0.25;
    bodyTilt.add(louver);
  }

  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.4, 1.26), glassMat);
  sideGlass.position.set(0, 1.5, -0.3);
  bodyTilt.add(sideGlass);

  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.09), carbonTrim);
    aPillar.position.set(side * 0.72, 1.52, 0.54);
    aPillar.rotation.x = -0.52;
    bodyTilt.add(aPillar);

    // Racing roll-cage diagonals visible inside!
    const cageBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 8), accentYellow);
    cageBar.position.set(side * 0.48, 1.48, -0.68);
    cageBar.rotation.x = 0.46;
    bodyTilt.add(cageBar);
  }

  // Bucket seat + Steering wheel + Helmeted GT Driver
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.12), carbonTrim);
  seatBack.position.set(0, 1.46, -0.44);
  seatBack.rotation.x = -0.15;
  bodyTilt.add(seatBack);

  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 8, 16), carbonTrim);
  steeringWheel.position.set(0, 1.38, 0.22);
  steeringWheel.rotation.x = 0.35;
  bodyTilt.add(steeringWheel);

  const driverHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), helmetMat);
  driverHelmet.position.set(0, 1.57, -0.2);
  bodyTilt.add(driverHelmet);

  const driverVisor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.16), visorMat);
  driverVisor.position.set(0, 1.57, -0.02);
  bodyTilt.add(driverVisor);

  // 3. Aggressive Front Aero: Chin Splitter, Canards, Honeycomb Grille, LED Headlights
  const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.09, 0.46), carbonTrim);
  frontSplitter.position.set(0, 0.38, 2.08);
  frontSplitter.castShadow = true;
  bodyTilt.add(frontSplitter);

  const splitterLip = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.04, 0.14), accentYellow);
  splitterLip.position.set(0, 0.36, 2.28);
  bodyTilt.add(splitterLip);

  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.28, 0.16), carbonTrim);
  frontGrille.position.set(0, 0.64, 2.1);
  bodyTilt.add(frontGrille);

  const grilleBadge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.06), accentYellow);
  grilleBadge.position.set(0, 0.66, 2.17);
  bodyTilt.add(grilleBadge);

  for (const side of [-1, 1]) {
    // Front corner aero canard winglets
    const canard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.34), carbonTrim);
    canard.position.set(side * 1.02, 0.56, 2.02);
    canard.rotation.z = side * 0.28;
    bodyTilt.add(canard);

    // Sculpted Headlight Housing + Projector + LED DRL Brow
    const hlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.18), carbonTrim);
    hlHousing.position.set(side * 0.72, 0.88, 2.04);
    hlHousing.rotation.y = -side * 0.16;
    bodyTilt.add(hlHousing);

    const projector = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 14), headlightMat);
    projector.rotation.x = Math.PI / 2;
    projector.position.set(side * 0.74, 0.86, 2.11);
    bodyTilt.add(projector);

    const drlBrow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.08), drlMat);
    drlBrow.position.set(side * 0.72, 0.96, 2.12);
    drlBrow.rotation.y = -side * 0.16;
    bodyTilt.add(drlBrow);

    // Aero Side Mirrors on angled stalks
    const mirrorStalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.07), carbonTrim);
    mirrorStalk.position.set(side * 0.96, 1.24, 0.42);
    bodyTilt.add(mirrorStalk);

    const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.18), accentYellow);
    mirrorHead.position.set(side * 1.07, 1.28, 0.42);
    mirrorHead.rotation.y = side * 0.2;
    mirrorHead.castShadow = true;
    bodyTilt.add(mirrorHead);
  }

  // 4. Badass Rear End: 4-Fin Diffuser, Quad Exhausts, Wide LED Taillights, Swan-Neck GT Wing
  const rearDiffuser = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.28, 0.36), carbonTrim);
  rearDiffuser.position.set(0, 0.43, -2.02);
  rearDiffuser.castShadow = true;
  bodyTilt.add(rearDiffuser);

  // 4 vertical aero diffuser strakes
  for (const fx of [-0.58, -0.2, 0.2, 0.58]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.32), carbonTrim);
    fin.position.set(fx, 0.38, -2.14);
    bodyTilt.add(fin);
  }

  // Center F1-style rain/brake light in the rear diffuser
  const f1RainLight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.08), brakeLightMat);
  f1RainLight.position.set(0, 0.42, -2.21);
  bodyTilt.add(f1RainLight);

  // Rear license plate + bumper trim
  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.06), stripePaint);
  rearPlate.position.set(0, 0.74, -2.12);
  bodyTilt.add(rearPlate);

  const rearPlateAccent = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.068), accentYellow);
  rearPlateAccent.position.set(-0.22, 0.74, -2.12);
  bodyTilt.add(rearPlateAccent);

  for (const side of [-1, 1]) {
    // Dual exhaust pipes per side (Quad Exhausts!) with dark inner bore
    for (const exOff of [0.56, 0.76]) {
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.28, 14), alloyMat);
      exhaust.rotation.x = Math.PI / 2;
      exhaust.position.set(side * exOff, 0.42, -2.16);
      bodyTilt.add(exhaust);

      const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 12), wheelWellMat);
      bore.rotation.x = Math.PI / 2;
      bore.position.set(side * exOff, 0.42, -2.28);
      bodyTilt.add(bore);
    }

    // Wrap-around dark rear taillight bar + glowing red LED brake segments + reverse lamp
    const tailHousing = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.24, 0.12), carbonTrim);
    tailHousing.position.set(side * 0.68, 0.94, -2.09);
    bodyTilt.add(tailHousing);

    const tailBrake = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.12), brakeLightMat);
    tailBrake.position.set(side * 0.73, 0.95, -2.12);
    bodyTilt.add(tailBrake);

    const reverseLamp = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.12), reverseLightMat);
    reverseLamp.position.set(side * 0.48, 0.93, -2.12);
    bodyTilt.add(reverseLamp);

    // Swan-neck GT wing uprights + endplates
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.42, 0.24), carbonTrim);
    strut.position.set(side * 0.58, 1.38, -1.78);
    strut.rotation.x = 0.18;
    bodyTilt.add(strut);

    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.48), accentYellow);
    endplate.position.set(side * 1.04, 1.56, -1.86);
    endplate.castShadow = true;
    bodyTilt.add(endplate);
  }

  // Wide GT Carbon/Yellow Rear Wing + High-Mount Brake Light Strip
  const wingMain = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.09, 0.42), carbonTrim);
  wingMain.position.set(0, 1.57, -1.86);
  wingMain.rotation.x = 0.08;
  wingMain.castShadow = true;
  bodyTilt.add(wingMain);

  const wingFlap = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.045, 0.14), accentYellow);
  wingFlap.position.set(0, 1.61, -2.03);
  wingFlap.rotation.x = 0.18;
  bodyTilt.add(wingFlap);

  const centerBrakeBar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.08), brakeLightMat);
  centerBrakeBar.position.set(0, 1.56, -2.07);
  bodyTilt.add(centerBrakeBar);

  // 5. Four Wheels with visible treads, Y-spokes, slotted brake rotors, and red calipers
  const wheelRadius = 0.5;
  const wheelWidth = 0.42;
  const spinWheels: THREE.Object3D[] = [];
  const steerPivots: THREE.Object3D[] = [];

  const wheelPositions: Array<{ x: number; z: number; front: boolean }> = [
    { x: 1.16, z: 1.28, front: true },
    { x: -1.16, z: 1.28, front: true },
    { x: 1.16, z: -1.26, front: false },
    { x: -1.16, z: -1.26, front: false },
  ];

  for (const wp of wheelPositions) {
    const outboardSign = wp.x > 0 ? 1 : -1;
    const { spinGroup, caliperGroup } = makeWheel(wheelRadius, wheelWidth, 0xd4dde8, outboardSign, false);
    if (wp.front) {
      const pivot = new THREE.Group();
      pivot.position.set(wp.x, wheelRadius, wp.z);
      pivot.add(spinGroup, caliperGroup);
      root.add(pivot);
      steerPivots.push(pivot);
    } else {
      const rearCarrier = new THREE.Group();
      rearCarrier.position.set(wp.x, wheelRadius, wp.z);
      rearCarrier.add(spinGroup, caliperGroup);
      root.add(rearCarrier);
    }
    spinWheels.push(spinGroup);
  }

  // 6. Crisp Ground Contact Shadow
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.88,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 5.6), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.06;
  root.add(shadowMesh);

  return {
    root,
    bodyTilt,
    spinWheels,
    steerPivots,
    brakeLightMat,
    shadowMesh,
  };
}

export function buildMotoModel(shadowTex: THREE.Texture): VehicleVisual {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  // MotoGP / Superbike racing palette (Turquoise + White + Carbon + Gold USD forks)
  const primaryTurquoise = new THREE.MeshStandardMaterial({
    color: 0x16b5d8,
    roughness: 0.44,
    metalness: 0.14,
  });
  const crispWhite = new THREE.MeshStandardMaterial({
    color: 0xf4f4ef,
    roughness: 0.54,
    metalness: 0.05,
  });
  const accentYellow = new THREE.MeshStandardMaterial({
    color: 0xf4c23d,
    roughness: 0.48,
    metalness: 0.12,
  });
  const carbonTrim = new THREE.MeshStandardMaterial({
    color: 0x1d2530,
    roughness: 0.74,
    metalness: 0.1,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x1d242e,
    roughness: 0.88,
    metalness: 0.03,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xd4dde8,
    roughness: 0.36,
    metalness: 0.52,
  });
  const goldForkMat = new THREE.MeshStandardMaterial({
    color: 0xd8a634,
    roughness: 0.36,
    metalness: 0.5,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x9aa6b4,
    roughness: 0.38,
    metalness: 0.55,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x132036,
    roughness: 0.24,
    metalness: 0.28,
  });
  const suitMat = new THREE.MeshStandardMaterial({
    color: 0xe6622c,
    roughness: 0.62,
    metalness: 0.04,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1f334f,
    roughness: 0.74,
    metalness: 0.04,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfbf2c0,
    roughness: 0.32,
    metalness: 0.06,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xeaf6ff,
    emissive: 0x99d6ff,
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xb82424,
    emissive: 0xff1c1c,
    emissiveIntensity: 0.14,
    roughness: 0.38,
    metalness: 0.05,
  });

  // 1. Engine Crankcase, Cylinder Head Fins, Belly Pan & Twin-Spar Frame
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.78), alloyMat);
  engineBlock.position.set(0, 0.66, 0.04);
  engineBlock.castShadow = true;
  bodyTilt.add(engineBlock);

  const bellyPan = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 1.02), carbonTrim);
  bellyPan.position.set(0, 0.42, 0.12);
  bellyPan.rotation.x = -0.08;
  bellyPan.castShadow = true;
  bodyTilt.add(bellyPan);

  const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.1), carbonTrim);
  radiator.position.set(0, 0.74, 0.56);
  radiator.rotation.x = 0.28;
  bodyTilt.add(radiator);

  // Sculpted aerodynamic main fairing hull
  const fairingShape = new THREE.Shape();
  fairingShape.moveTo(-0.92, 0.58);
  fairingShape.lineTo(0.84, 0.58);
  fairingShape.quadraticCurveTo(1.26, 0.96, 1.04, 1.38);
  fairingShape.quadraticCurveTo(0.54, 1.48, 0.18, 1.24);
  fairingShape.lineTo(-0.98, 1.18);
  fairingShape.quadraticCurveTo(-1.26, 1.02, -0.92, 0.58);

  const fairingGeo = new THREE.ExtrudeGeometry(fairingShape, {
    depth: 0.5,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 4,
  });
  fairingGeo.center();
  fairingGeo.rotateY(Math.PI / 2);
  const fairing = new THREE.Mesh(fairingGeo, primaryTurquoise);
  fairing.position.set(0, 0.98, 0.08);
  fairing.castShadow = true;
  fairing.receiveShadow = true;
  bodyTilt.add(fairing);

  // Sculpted Fuel Tank + Filler Cap + Side Knee Grips
  const tankMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.42, 8, 14), crispWhite);
  tankMain.rotation.x = Math.PI / 2 + 0.14;
  tankMain.scale.set(1.2, 0.85, 1.0);
  tankMain.position.set(0, 1.34, 0.38);
  tankMain.castShadow = true;
  bodyTilt.add(tankMain);

  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 12), alloyMat);
  fuelCap.position.set(0, 1.53, 0.46);
  bodyTilt.add(fuelCap);

  // Stepped Superbike Saddle + Tail Cowl + MotoGP Side Number Plates
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.72), seatMat);
  seat.position.set(0, 1.24, -0.28);
  seat.rotation.x = 0.06;
  bodyTilt.add(seat);

  const passengerPad = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.36), seatMat);
  passengerPad.position.set(0, 1.33, -0.76);
  passengerPad.rotation.x = -0.14;
  bodyTilt.add(passengerPad);

  const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.68), crispWhite);
  tailCowl.position.set(0, 1.28, -0.84);
  tailCowl.rotation.x = -0.18;
  tailCowl.castShadow = true;
  bodyTilt.add(tailCowl);

  // Yellow rear coil monoshock
  const shockSpring = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.54, 12), accentYellow);
  shockSpring.position.set(0, 0.92, -0.62);
  shockSpring.rotation.x = 0.56;
  bodyTilt.add(shockSpring);

  // Twin-spar frame rails, rear swingarm, chain & sprocket, MotoGP side winglets, swept exhausts
  for (const side of [-1, 1]) {
    // Aluminum perimeter frame beam
    const frameBeam = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.14, 1.06), alloyMat);
    frameBeam.position.set(side * 0.28, 1.02, 0.08);
    frameBeam.rotation.x = -0.22;
    bodyTilt.add(frameBeam);

    // Side fairing gill panel + yellow racing graphic
    const sideAccent = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.96), accentYellow);
    sideAccent.position.set(side * 0.34, 0.98, 0.2);
    sideAccent.rotation.x = -0.16;
    bodyTilt.add(sideAccent);

    // Front fairing MotoGP aerodynamic downforce winglets!
    const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.24), carbonTrim);
    winglet.position.set(side * 0.42, 1.14, 0.86);
    winglet.rotation.z = -side * 0.18;
    winglet.rotation.y = side * 0.22;
    bodyTilt.add(winglet);

    // Sculpted rear swingarm
    const swingarm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.13, 0.98), alloyMat);
    swingarm.position.set(side * 0.24, 0.56, -0.62);
    swingarm.rotation.x = 0.1;
    bodyTilt.add(swingarm);

    // Rearset footpeg bracket
    const footpeg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 8), alloyMat);
    footpeg.rotation.z = Math.PI / 2;
    footpeg.position.set(side * 0.36, 0.72, -0.28);
    bodyTilt.add(footpeg);
  }

  // Swept Titanium/Carbon Muffler Canister on right side + drive chain & rear sprocket on left side
  const headerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.76, 10), titaniumMat);
  headerPipe.rotation.x = Math.PI / 2 - 0.1;
  headerPipe.position.set(0.28, 0.48, -0.28);
  bodyTilt.add(headerPipe);

  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.74, 14), carbonTrim);
  muffler.rotation.x = Math.PI / 2 - 0.32;
  muffler.position.set(0.32, 0.72, -0.82);
  muffler.castShadow = true;
  bodyTilt.add(muffler);

  const mufflerTip = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.12, 12), titaniumMat);
  mufflerTip.rotation.x = Math.PI / 2 - 0.32;
  mufflerTip.position.set(0.32, 0.83, -1.16);
  bodyTilt.add(mufflerTip);

  const sprocket = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 18), alloyMat);
  sprocket.rotation.z = Math.PI / 2;
  sprocket.position.set(-0.22, 0.5, -1.06);
  bodyTilt.add(sprocket);

  const chainBar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.05, 0.92), carbonTrim);
  chainBar.position.set(-0.22, 0.58, -0.62);
  chainBar.rotation.x = 0.14;
  bodyTilt.add(chainBar);

  // Rear tire hugger + sharp LED tail light + fender plate
  const tireHugger = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 6, 12, Math.PI * 0.45), carbonTrim);
  tireHugger.rotation.y = Math.PI / 2;
  tireHugger.rotation.z = 0.7;
  tireHugger.scale.set(1.0, 1.0, 2.2);
  tireHugger.position.set(0, 0.5, -1.06);
  bodyTilt.add(tireHugger);

  const tailHousing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.12), carbonTrim);
  tailHousing.position.set(0, 1.27, -1.17);
  bodyTilt.add(tailHousing);

  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.12), brakeLightMat);
  tailLight.position.set(0, 1.27, -1.21);
  bodyTilt.add(tailLight);

  const plateStalk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.06), carbonTrim);
  plateStalk.position.set(0, 1.08, -1.22);
  plateStalk.rotation.x = 0.32;
  bodyTilt.add(plateStalk);

  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.05), crispWhite);
  rearPlate.position.set(0, 0.98, -1.28);
  rearPlate.rotation.x = 0.25;
  bodyTilt.add(rearPlate);

  // 2. Steerable Front End: Gold USD Forks, Twin Headlights + LED Brow, Clip-ons, Mirrors, TFT Dash
  const frontSteerGroup = new THREE.Group();
  frontSteerGroup.position.set(0, 0, 1.16);
  bodyTilt.add(frontSteerGroup);

  for (const side of [-1, 1]) {
    // Gold Upside-Down (USD) upper fork outer tube + silver inner stanchion
    const forkUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.66, 12), goldForkMat);
    forkUpper.position.set(side * 0.22, 1.06, -0.2);
    forkUpper.rotation.x = -0.34;
    forkUpper.castShadow = true;
    frontSteerGroup.add(forkUpper);

    const forkLower = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.56, 12), alloyMat);
    forkLower.position.set(side * 0.22, 0.66, -0.06);
    forkLower.rotation.x = -0.34;
    frontSteerGroup.add(forkLower);

    // Clip-on racing handlebar + colored grip + brake/clutch lever + bar mirror
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.26, 12), accentYellow);
    grip.rotation.z = Math.PI / 2;
    grip.rotation.y = side * 0.14;
    grip.position.set(side * 0.52, 1.44, -0.3);
    frontSteerGroup.add(grip);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.032, 0.05), alloyMat);
    lever.position.set(side * 0.48, 1.43, -0.21);
    frontSteerGroup.add(lever);

    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.05), carbonTrim);
    mirrorArm.position.set(side * 0.36, 1.56, -0.14);
    mirrorArm.rotation.z = -side * 0.4;
    frontSteerGroup.add(mirrorArm);

    const mirrorPod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.11), carbonTrim);
    mirrorPod.position.set(side * 0.44, 1.63, -0.12);
    frontSteerGroup.add(mirrorPod);

    // Twin aggressive projector headlights + LED brow
    const hlPod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.18, 14), carbonTrim);
    hlPod.rotation.x = Math.PI / 2;
    hlPod.position.set(side * 0.15, 1.28, 0.08);
    frontSteerGroup.add(hlPod);

    const hlBulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), headlightMat);
    hlBulb.position.set(side * 0.15, 1.28, 0.14);
    frontSteerGroup.add(hlBulb);

    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.035, 0.06), drlMat);
    drl.position.set(side * 0.16, 1.37, 0.13);
    drl.rotation.z = -side * 0.18;
    frontSteerGroup.add(drl);
  }

  // Front nose cowl + sculpted front mudguard fender + TFT dash + racing bubble windscreen
  const noseCowl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.42), primaryTurquoise);
  noseCowl.position.set(0, 1.32, -0.02);
  noseCowl.rotation.x = 0.24;
  noseCowl.castShadow = true;
  frontSteerGroup.add(noseCowl);

  const handlebarBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.04, 12), alloyMat);
  handlebarBridge.rotation.z = Math.PI / 2;
  handlebarBridge.position.set(0, 1.45, -0.32);
  frontSteerGroup.add(handlebarBridge);

  const tftScreen = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.04), drlMat);
  tftScreen.position.set(0, 1.47, -0.2);
  tftScreen.rotation.x = -0.5;
  frontSteerGroup.add(tftScreen);

  const fender = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.64), crispWhite);
  fender.position.set(0, 0.99, 0.02);
  fender.rotation.x = 0.24;
  frontSteerGroup.add(fender);

  const windscreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.34, 0.05),
    new THREE.MeshStandardMaterial({
      color: 0x3b7196,
      roughness: 0.24,
      transparent: true,
      opacity: 0.72,
    })
  );
  windscreen.position.set(0, 1.56, -0.04);
  windscreen.rotation.x = -0.56;
  frontSteerGroup.add(windscreen);

  // 3. Tucked MotoGP Rider with Hang-Off Cornering Pivot & Knee-Out Pivots
  const riderPivot = new THREE.Group();
  riderPivot.position.set(0, 1.24, -0.18);
  bodyTilt.add(riderPivot);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.4, 8, 14), suitMat);
  torso.position.set(0, 0.4, 0);
  torso.rotation.x = 0.44;
  torso.castShadow = true;
  riderPivot.add(torso);

  const aeroHump = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.26, 6, 10), crispWhite);
  aeroHump.position.set(0, 0.54, -0.16);
  aeroHump.rotation.x = 0.48;
  riderPivot.add(aeroHump);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.31, 18, 18), crispWhite);
  helmet.position.set(0, 0.88, 0.2);
  helmet.castShadow = true;
  riderPivot.add(helmet);

  const helmetStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.64, 0.44), primaryTurquoise);
  helmetStripe.position.set(0, 0.92, 0.16);
  riderPivot.add(helmetStripe);

  const helmetSpoiler = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.18), accentYellow);
  helmetSpoiler.position.set(0, 1.0, -0.1);
  helmetSpoiler.rotation.x = 0.22;
  riderPivot.add(helmetSpoiler);

  const visorShield = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.24), visorMat);
  visorShield.position.set(0, 0.88, 0.4);
  riderPivot.add(visorShield);

  let leftKneePivot!: THREE.Group;
  let rightKneePivot!: THREE.Group;

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.48, 6, 10), suitMat);
    arm.position.set(side * 0.34, 0.39, 0.44);
    arm.rotation.x = Math.PI / 2 + 0.36;
    arm.rotation.z = -side * 0.28;
    arm.castShadow = true;
    riderPivot.add(arm);

    const shoulderSlider = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), carbonTrim);
    shoulderSlider.position.set(side * 0.28, 0.54, 0.2);
    riderPivot.add(shoulderSlider);

    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), carbonTrim);
    glove.position.set(side * 0.5, 0.22, 1.02);
    riderPivot.add(glove);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(side * 0.24, 0.02, -0.02);

    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.44, 6, 10), pantsMat);
    leg.position.set(side * 0.08, -0.22, 0.06);
    leg.rotation.x = -0.44;
    leg.castShadow = true;
    kneePivot.add(leg);

    const kneeSlider = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.14, 0.13), accentYellow);
    kneeSlider.position.set(side * 0.16, -0.22, 0.26);
    kneePivot.add(kneeSlider);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.26), carbonTrim);
    boot.position.set(side * 0.09, -0.5, -0.06);
    kneePivot.add(boot);

    riderPivot.add(kneePivot);
    if (side === 1) leftKneePivot = kneePivot;
    else rightKneePivot = kneePivot;
  }

  // 4. Front & Rear Wheels with visible treads, Y-spokes, slotted brake rotors, and red calipers
  const wheelRadius = 0.5;
  const wheelWidth = 0.3;

  const frontWheelParts = makeWheel(wheelRadius, wheelWidth, 0xd4dde8, 1, true);
  frontWheelParts.spinGroup.position.set(0, wheelRadius, 0);
  frontWheelParts.caliperGroup.position.set(0, wheelRadius, 0);
  frontSteerGroup.add(frontWheelParts.spinGroup, frontWheelParts.caliperGroup);

  const rearWheelParts = makeWheel(wheelRadius, wheelWidth + 0.09, 0xd4dde8, -1, true);
  rearWheelParts.spinGroup.position.set(0, wheelRadius, -1.06);
  rearWheelParts.caliperGroup.position.set(0, wheelRadius, -1.06);
  bodyTilt.add(rearWheelParts.spinGroup, rearWheelParts.caliperGroup);

  // 5. Crisp Ground Contact Shadow
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.84,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 4.3), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.06;
  root.add(shadowMesh);

  return {
    root,
    bodyTilt,
    spinWheels: [frontWheelParts.spinGroup, rearWheelParts.spinGroup],
    steerPivots: [frontSteerGroup],
    brakeLightMat,
    shadowMesh,
    riderPivot,
    leftKneePivot,
    rightKneePivot,
  };
}

export function buildDonkeyModel(shadowTex: THREE.Texture): VehicleVisual {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const coatMat = new THREE.MeshStandardMaterial({ color: 0x80552f, roughness: 0.86 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x39291f, roughness: 0.8 });
  const muzzleMat = new THREE.MeshStandardMaterial({ color: 0xb77b70, roughness: 0.78 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x211a16, roughness: 0.9 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0xd79c3c, roughness: 0.82 });
  const saddleMat = new THREE.MeshStandardMaterial({ color: 0x402b20, roughness: 0.76 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x17120f, roughness: 0.45 });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xb82424,
    emissive: 0xff1c1c,
    emissiveIntensity: 0.12,
    roughness: 0.38,
  });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.78, 8, 12), coatMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.98, 0);
  body.castShadow = true;
  bodyTilt.add(body);

  const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.48, 7, 10), coatMat);
  neck.position.set(0, 1.15, 0.43);
  neck.rotation.x = 0.72;
  neck.castShadow = true;
  bodyTilt.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.36, 0.66);
  bodyTilt.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 12), coatMat);
  head.scale.set(0.92, 1.08, 1.1);
  head.position.set(0, 0.16, 0.08);
  head.castShadow = true;
  headPivot.add(head);

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), muzzleMat);
  muzzle.scale.set(0.95, 0.72, 1.12);
  muzzle.position.set(0, 0.04, 0.36);
  headPivot.add(muzzle);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.34, 5, 8), darkMat);
    ear.position.set(side * 0.17, 0.52, -0.02);
    ear.rotation.z = side * -0.14;
    ear.castShadow = true;
    headPivot.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    eye.position.set(side * 0.24, 0.22, 0.2);
    headPivot.add(eye);
  }

  const walkPivots: THREE.Group[] = [];
  const legPositions: [number, number][] = [
    [-0.28, 0.54],
    [0.28, 0.54],
    [-0.28, -0.54],
    [0.28, -0.54],
  ];
  for (const [x, z] of legPositions) {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, 0.78, z);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.43, 6, 8), coatMat);
    leg.position.y = -0.25;
    leg.castShadow = true;
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.13, 8), hoofMat);
    hoof.position.y = -0.54;
    hoof.castShadow = true;
    legPivot.add(leg, hoof);
    bodyTilt.add(legPivot);
    walkPivots.push(legPivot);
  }

  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.12, 0.78), blanketMat);
  blanket.position.set(0, 1.42, -0.04);
  blanket.castShadow = true;
  bodyTilt.add(blanket);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.56), saddleMat);
  saddle.position.set(0, 1.54, -0.04);
  saddle.castShadow = true;
  bodyTilt.add(saddle);

  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.32, 5, 7), coatMat);
  tail.position.set(0, 0.88, -0.62);
  tail.rotation.x = -0.28;
  bodyTilt.add(tail);

  const brakeLight = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), brakeLightMat);
  brakeLight.position.set(0, 1.03, -0.58);
  bodyTilt.add(brakeLight);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.86,
  });
  const shadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 4.2), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.06;
  root.add(shadowMesh);

  return {
    root,
    bodyTilt,
    spinWheels: [],
    steerPivots: [headPivot],
    walkPivots,
    brakeLightMat,
    shadowMesh,
  };
}
