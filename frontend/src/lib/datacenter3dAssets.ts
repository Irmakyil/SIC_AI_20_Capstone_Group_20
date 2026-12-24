import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/** Procedural 512x512 raised access-floor tile texture (color + bump + roughness). */
export function createRaisedFloorTextures(isDark: boolean): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cColor = document.createElement("canvas");
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext("2d")!;

  const cBump = document.createElement("canvas");
  cBump.width = size;
  cBump.height = size;
  const btx = cBump.getContext("2d")!;

  // Base anti-static vinyl/composite tile fill (rich mid-light architectural contrast)
  ctx.fillStyle = isDark ? "#1a212c" : "#e3e5de";
  ctx.fillRect(0, 0, size, size);

  btx.fillStyle = "#d8d8d8";
  btx.fillRect(0, 0, size, size);

  // Subtle architectural micro-speckle
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = Math.random() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${isDark ? 0.03 : 0.03})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // 4x4 600mm tile grid seams with brushed aluminum bevel
  const step = size / 4;
  ctx.strokeStyle = isDark ? "#0a0e14" : "#aeb3a8";
  ctx.lineWidth = 3.5;
  btx.strokeStyle = "#353535";
  btx.lineWidth = 4;

  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();

    btx.beginPath();
    btx.moveTo(p, 0);
    btx.lineTo(p, size);
    btx.moveTo(0, p);
    btx.lineTo(size, p);
    btx.stroke();
  }

  // Corner pedestal screw dimples on each access tile
  ctx.fillStyle = isDark ? "#2f3947" : "#d0d2ca";
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const ox = gx * step;
      const oy = gy * step;
      for (const [dx, dy] of [
        [10, 10],
        [step - 10, 10],
        [10, step - 10],
        [step - 10, step - 10],
      ]) {
        ctx.beginPath();
        ctx.arc(ox + dx, oy + dy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const map = new THREE.CanvasTexture(cColor);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(7, 3);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(7, 3);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

/** Procedural perforated steel ventilation mesh for realistic server cabinets. */
export function createPerforatedMetalTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  const b = document.createElement("canvas");
  b.width = size;
  b.height = size;
  const btx = b.getContext("2d")!;

  ctx.fillStyle = "#2b3340";
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = "#e0e0e0";
  btx.fillRect(0, 0, size, size);

  // Precision honeycomb micro-perforations
  const pitch = 8;
  for (let row = 0; row < size / pitch; row++) {
    for (let col = 0; col < size / pitch; col++) {
      const x = col * pitch + (row % 2 === 0 ? 0 : pitch / 2);
      const y = row * pitch;
      ctx.fillStyle = "#0b0e14";
      ctx.beginPath();
      ctx.arc(x, y, 2.1, 0, Math.PI * 2);
      ctx.fill();

      btx.fillStyle = "#181818";
      btx.beginPath();
      btx.arc(x, y, 2.3, 0, Math.PI * 2);
      btx.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 6);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 6);
  return { map, bumpMap };
}

/** Architectural board-formed concrete wall texture with tie-rod holes. */
export function createConcreteWallTexture(isDark: boolean): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = isDark ? "#181e28" : "#c8ccc3";
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal concrete pour panels
  for (let y = 0; y < size; y += 128) {
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.03)";
    ctx.fillRect(0, y, size, 64);
    ctx.strokeStyle = isDark ? "#0e131a" : "#a8ada3";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    // Vertical formwork seams + tie holes
    for (let x = 0; x < size; x += 256) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 128);
      ctx.stroke();
      ctx.fillStyle = isDark ? "#0d1117" : "#b9bcb3";
      ctx.beginPath();
      ctx.arc(x + 42, y + 64, 3.5, 0, Math.PI * 2);
      ctx.arc(x + 214, y + 64, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Fine mineral grain
  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.025)";
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Build a smooth curved 3D pipe with optional flange collars along waypoints. */
export function buildCurvedPipe(
  points: THREE.Vector3[],
  radius: number,
  material: THREE.Material,
  tubularSegments = 36
): { mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3 } {
  const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.12);
  const geom = new THREE.TubeGeometry(curve, tubularSegments, radius, 12, false);
  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, curve };
}

/** Build a realistic ribbed porcelain high-voltage insulator via LatheGeometry. */
export function buildPorcelainInsulator(height = 0.62, radius = 0.095): THREE.Mesh {
  const pts: THREE.Vector2[] = [];
  pts.push(new THREE.Vector2(0.01, 0));
  pts.push(new THREE.Vector2(radius * 0.95, 0));
  const sheds = 5;
  for (let i = 0; i < sheds; i++) {
    const y0 = (i / sheds) * height * 0.86 + 0.04;
    const yMid = y0 + (height * 0.86) / (sheds * 2);
    const y1 = y0 + (height * 0.86) / sheds;
    const taper = 1 - i * 0.08;
    pts.push(new THREE.Vector2(radius * 0.55 * taper, y0));
    pts.push(new THREE.Vector2(radius * taper, yMid));
    pts.push(new THREE.Vector2(radius * 0.55 * taper, y1));
  }
  pts.push(new THREE.Vector2(radius * 0.35, height));
  pts.push(new THREE.Vector2(0.01, height));

  const geom = new THREE.LatheGeometry(pts, 18);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x9a4a2e, // Authentic glazed brown porcelain
    roughness: 0.22,
    metalness: 0.15,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  return mesh;
}

/** Detailed galvanized steel TEİAŞ 34.5 kV lattice gantry pylon. */
export function buildTransmissionPylon(): THREE.Group {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x8b95a5,
    roughness: 0.42,
    metalness: 0.78,
  });

  // 4 tapered corner legs
  const baseHalf = 0.48;
  const topHalf = 0.14;
  const h = 4.2;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  const legVec = (cx: number, cz: number, frac: number) =>
    new THREE.Vector3(
      cx * THREE.MathUtils.lerp(baseHalf, topHalf, frac),
      frac * h,
      cz * THREE.MathUtils.lerp(baseHalf, topHalf, frac)
    );

  const addStrut = (a: THREE.Vector3, b: THREE.Vector3, r = 0.024) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), steelMat);
    cyl.position.copy(a).addScaledVector(dir, 0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    cyl.castShadow = true;
    group.add(cyl);
  };

  // Main corner legs
  for (const [cx, cz] of corners) {
    addStrut(legVec(cx, cz, 0), legVec(cx, cz, 1), 0.032);
  }

  // X-bracing bays
  const levels = [0.05, 0.28, 0.52, 0.76, 0.96];
  for (let lv = 0; lv < levels.length - 1; lv++) {
    const f0 = levels[lv];
    const f1 = levels[lv + 1];
    for (let side = 0; side < 4; side++) {
      const [c0x, c0z] = corners[side];
      const [c1x, c1z] = corners[(side + 1) % 4];
      const a0 = legVec(c0x, c0z, f0);
      const b0 = legVec(c1x, c1z, f0);
      const a1 = legVec(c0x, c0z, f1);
      const b1 = legVec(c1x, c1z, f1);
      addStrut(a0, b0, 0.016);
      addStrut(a0, b1, 0.014);
      addStrut(b0, a1, 0.014);
    }
  }

  // Top cross-arm with 3 hanging insulators
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 2.2), steelMat);
  arm.position.set(0, 3.65, 0);
  arm.castShadow = true;
  group.add(arm);

  [-0.85, 0, 0.85].forEach((z) => {
    const ins = buildPorcelainInsulator(0.36, 0.055);
    ins.rotation.x = Math.PI;
    ins.position.set(0, 3.62, z);
    group.add(ins);
  });

  // Concrete footing pad
  const pad = new THREE.Mesh(
    new RoundedBoxGeometry(1.3, 0.16, 1.3, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xbec2b9, roughness: 0.9 })
  );
  pad.position.y = 0.08;
  pad.receiveShadow = true;
  group.add(pad);

  return group;
}

/** Detailed oil-cooled 34.5kV/400V power transformer + oil conservator + switchgear. */
export function buildSubstationTransformer(): {
  group: THREE.Group;
  loadFill: THREE.Mesh;
  loadFillMat: THREE.MeshStandardMaterial;
  bushingTips: THREE.Vector3[];
} {
  const group = new THREE.Group();
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.42,
    metalness: 0.55,
  });
  const finMat = new THREE.MeshStandardMaterial({
    color: 0x374151,
    roughness: 0.38,
    metalness: 0.7,
  });
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.85,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xc2783e,
    roughness: 0.25,
    metalness: 0.9,
  });

  // Concrete containment bund
  const bund = new THREE.Mesh(
    new RoundedBoxGeometry(2.35, 0.14, 2.35, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.88 })
  );
  bund.position.y = 0.07;
  bund.receiveShadow = true;
  group.add(bund);

  // Main chamfered oil tank
  const tank = new THREE.Mesh(new RoundedBoxGeometry(1.55, 1.85, 1.55, 3, 0.06), housingMat);
  tank.position.set(-0.1, 1.04, 0);
  tank.castShadow = true;
  tank.receiveShadow = true;
  group.add(tank);

  // Side radiator cooling fin banks (front & back)
  for (let i = -3; i <= 3; i++) {
    const finF = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.38, 0.32), finMat);
    finF.position.set(-0.1 + i * 0.18, 1.04, 0.92);
    finF.castShadow = true;
    group.add(finF);

    const finB = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.38, 0.32), finMat);
    finB.position.set(-0.1 + i * 0.18, 1.04, -0.92);
    finB.castShadow = true;
    group.add(finB);
  }

  // Top cylindrical oil conservator tank on steel brackets
  const conservator = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.25, 20), aluminumMat);
  conservator.rotation.x = Math.PI / 2;
  conservator.position.set(-0.52, 2.32, 0);
  conservator.castShadow = true;
  group.add(conservator);

  [-0.36, 0.36].forEach((z) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), finMat);
    leg.position.set(-0.52, 2.04, z);
    group.add(leg);
  });

  // 3 Glazed Porcelain HV Bushings on Top
  const bushingTips: THREE.Vector3[] = [];
  [-0.5, 0, 0.5].forEach((z) => {
    const b = buildPorcelainInsulator(0.68, 0.088);
    b.position.set(0.26, 1.94, z);
    group.add(b);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), copperMat);
    cap.position.set(0.26, 2.64, z);
    group.add(cap);
    bushingTips.push(new THREE.Vector3(0.26, 2.64, z));
  });

  // Adjacent Switchgear / Load Monitor Cabinet
  const switchCabinet = new THREE.Mesh(
    new RoundedBoxGeometry(0.65, 2.05, 1.5, 3, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x2a323e, roughness: 0.4, metalness: 0.65 })
  );
  switchCabinet.position.set(0.95, 1.12, 0);
  switchCabinet.castShadow = true;
  switchCabinet.receiveShadow = true;
  group.add(switchCabinet);

  // Recessed illuminated vertical Load Meter on front of Switchgear
  const meterFrame = new THREE.Mesh(
    new RoundedBoxGeometry(0.28, 1.5, 0.08, 2, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x0f141c, roughness: 0.5 })
  );
  meterFrame.position.set(0.95, 1.12, 0.75);
  group.add(meterFrame);

  const loadFillMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });
  const loadFill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.34, 0.09), loadFillMat);
  loadFill.position.set(0.95, 0.45, 0.76);
  group.add(loadFill);

  return { group, loadFill, loadFillMat, bushingTips };
}

/** Detailed CDU (Coolant Distribution Unit) with plate heat exchanger & dual pumps. */
export function buildCDUUnit(): THREE.Group {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xd4dae2,
    roughness: 0.28,
    metalness: 0.82,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x262f3b,
    roughness: 0.4,
    metalness: 0.65,
  });
  const blueMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.22,
    roughness: 0.22,
    metalness: 0.65,
  });
  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xb45309,
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.65,
  });

  // Main CDU chassis
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.35, 2.25, 1.65, 3, 0.05), frameMat);
  body.position.y = 1.125;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Recessed brushed stainless interior bay showing heat exchanger plates
  const recess = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 1.25, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x11161f, roughness: 0.6 })
  );
  recess.position.set(0, 1.38, 0.79);
  group.add(recess);

  // Stacked Stainless Steel Plate Heat Exchanger Fins
  for (let i = 0; i < 9; i++) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.045, 0.18), steelMat);
    plate.position.set(0, 0.92 + i * 0.11, 0.82);
    plate.castShadow = true;
    group.add(plate);
  }

  // Translucent inspection window pane over heat exchanger
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(1.08, 1.28, 0.03),
    new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.22,
      roughness: 0.06,
      metalness: 0.1,
    })
  );
  glass.position.set(0, 1.38, 0.91);
  group.add(glass);

  // Dual Centrifugal Circulation Pumps at lower bay
  [-0.32, 0.32].forEach((px, idx) => {
    const pump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.34, 18),
      idx === 0 ? blueMat : orangeMat
    );
    pump.rotation.x = Math.PI / 2;
    pump.position.set(px, 0.42, 0.86);
    pump.castShadow = true;
    group.add(pump);

    // Vertical manifold riser into heat exchanger
    const riser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 1.45, 12),
      idx === 0 ? blueMat : orangeMat
    );
    riser.position.set(px * 1.45, 1.25, 0.86);
    group.add(riser);
  });

  // Top stainless manifold header
  const topCap = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.1, 1.7, 2, 0.03), steelMat);
  topCap.position.y = 2.28;
  group.add(topCap);

  return group;
}

/** Realistic Industrial Closed-Loop Dry-Cooler with V-bank condenser coils & 4 spinning 3D fans. */
export function buildDryCoolerUnit(): {
  group: THREE.Group;
  fanRotors: THREE.Group[];
} {
  const group = new THREE.Group();
  const fanRotors: THREE.Group[] = [];

  const steelFrameMat = new THREE.MeshStandardMaterial({
    color: 0x3b4452,
    roughness: 0.4,
    metalness: 0.72,
  });
  const coilFinMat = new THREE.MeshStandardMaterial({
    color: 0xbec8d4,
    roughness: 0.35,
    metalness: 0.82,
  });
  const shroudMat = new THREE.MeshStandardMaterial({
    color: 0x1e242e,
    roughness: 0.48,
    metalness: 0.6,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.75,
  });

  // 4 Heavy Steel Support Legs
  for (const [lx, lz] of [
    [-0.95, -0.9],
    [0.95, -0.9],
    [-0.95, 0.9],
    [0.95, 0.9],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.12), steelFrameMat);
    leg.position.set(lx, 0.35, lz);
    leg.castShadow = true;
    group.add(leg);
  }

  // Lower V-Bank Angled Condenser Coils (authentic industrial dry-cooler geometry!)
  const coilL = new THREE.Mesh(new RoundedBoxGeometry(1.95, 1.15, 0.14, 2, 0.02), coilFinMat);
  coilL.position.set(0, 1.25, -0.52);
  coilL.rotation.x = 0.42;
  coilL.castShadow = true;
  group.add(coilL);

  const coilR = new THREE.Mesh(new RoundedBoxGeometry(1.95, 1.15, 0.14, 2, 0.02), coilFinMat);
  coilR.position.set(0, 1.25, 0.52);
  coilR.rotation.x = -0.42;
  coilR.castShadow = true;
  group.add(coilR);

  // Side Louver End-Panels
  [-1.02, 1.02].forEach((sx) => {
    const panel = new THREE.Mesh(new RoundedBoxGeometry(0.08, 1.45, 2.05, 2, 0.02), steelFrameMat);
    panel.position.set(sx, 1.4, 0);
    panel.castShadow = true;
    group.add(panel);
  });

  // Top Fan Deck Plenum
  const deck = new THREE.Mesh(new RoundedBoxGeometry(2.14, 0.28, 2.12, 3, 0.04), steelFrameMat);
  deck.position.y = 2.08;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  // 4 Multi-Blade 3D Axial Fans (2×2 matrix on top deck!)
  for (const [fx, fz] of [
    [-0.5, -0.5],
    [0.5, -0.5],
    [-0.5, 0.5],
    [0.5, 0.5],
  ]) {
    // Aerodynamic Bellmouth Fan Shroud
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.22, 24, 1, true), shroudMat);
    shroud.position.set(fx, 2.31, fz);
    group.add(shroud);

    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.032, 10, 24), shroudMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.set(fx, 2.41, fz);
    group.add(lip);

    // Protective Wire Grille Crossbars
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.014, 0.018), steelFrameMat);
    bar1.position.set(fx, 2.42, fz);
    group.add(bar1);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.014, 0.84), steelFrameMat);
    bar2.position.set(fx, 2.42, fz);
    group.add(bar2);

    // 7-Blade Pitched Rotor
    const rotor = new THREE.Group();
    rotor.position.set(fx, 2.32, fz);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.09, 16), steelFrameMat);
    rotor.add(hub);
    for (let b = 0; b < 7; b++) {
      const ang = (b / 7) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.095), bladeMat);
      blade.position.set(Math.cos(ang) * 0.21, 0, Math.sin(ang) * 0.21);
      blade.rotation.y = -ang;
      blade.rotation.x = 0.34;
      rotor.add(blade);
    }
    group.add(rotor);
    fanRotors.push(rotor);
  }

  return { group, fanRotors };
}
