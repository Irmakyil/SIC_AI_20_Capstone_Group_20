import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * Custom architectural studio HDRI softbox environment map for PMREM.
 * Produces rich, realistic metallic reflections on brushed aluminum, copper,
 * dark anodized titanium racks, and architectural glass (far superior to flat lighting).
 */
export function createStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  isDark: boolean
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(isDark ? 0x0b0f16 : 0xc8cec6);

  // Subtle architectural studio dome gradient via hemisphere boxes
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshBasicMaterial({ color: isDark ? 0x161f2e : 0x5c625b })
  );
  floorBounce.rotation.x = -Math.PI / 2;
  floorBounce.position.y = -6;
  envScene.add(floorBounce);

  // Warm Overhead Main Softbox Strip (gives crisp specular lines along metallic edges!)
  const mainSoftbox = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 5.2),
    new THREE.MeshBasicMaterial({ color: isDark ? 0xeef6ff : 0xfff8ee })
  );
  mainSoftbox.position.set(2, 9.5, 4.5);
  mainSoftbox.rotation.x = Math.PI / 2.4;
  envScene.add(mainSoftbox);

  // Secondary Linear Architectural Ceiling Strips (reflect cleanly off glass & brushed steel!)
  [-6, 0, 6].forEach((x) => {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 0.8),
      new THREE.MeshBasicMaterial({ color: isDark ? 0xcbd5e1 : 0xffffff })
    );
    strip.position.set(x, 8.8, -2);
    strip.rotation.x = Math.PI / 2;
    envScene.add(strip);
  });

  // Cool Sky Fill Panel (Left)
  const coolFill = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 9),
    new THREE.MeshBasicMaterial({ color: isDark ? 0x3b6ea5 : 0xc7dcf2 })
  );
  coolFill.position.set(-14, 3, 2.5);
  coolFill.rotation.y = Math.PI / 2;
  envScene.add(coolFill);

  // Warm Rim Key Panel (Right)
  const warmRim = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 9),
    new THREE.MeshBasicMaterial({ color: isDark ? 0x475e78 : 0xfde8d0 })
  );
  warmRim.position.set(14, 3.5, 3);
  warmRim.rotation.y = -Math.PI / 2;
  envScene.add(warmRim);

  // Front Fill Softbox for Dark Mode Metallic Readability
  if (isDark) {
    const frontFill = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 6),
      new THREE.MeshBasicMaterial({ color: 0x334155 })
    );
    frontFill.position.set(0, 4, 15);
    frontFill.rotation.y = Math.PI;
    envScene.add(frontFill);
  }

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  return rt;
}

/** Soft radial Contact Ambient Occlusion shadow texture to anchor heavy 3D equipment to floors. */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, "rgba(8, 12, 18, 0.58)");
  grad.addColorStop(0.55, "rgba(8, 12, 18, 0.28)");
  grad.addColorStop(0.85, "rgba(8, 12, 18, 0.06)");
  grad.addColorStop(1, "rgba(8, 12, 18, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

/** Procedural 512x512 anti-static raised access-floor tiles (color + bump + roughness). */
export function createRaisedFloorTextures(isDark: boolean): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cColor = document.createElement("canvas");
  const cBump = document.createElement("canvas");
  const cRough = document.createElement("canvas");
  cColor.width = cBump.width = cRough.width = size;
  cColor.height = cBump.height = cRough.height = size;

  const ctx = cColor.getContext("2d")!;
  const btx = cBump.getContext("2d")!;
  const rtx = cRough.getContext("2d")!;

  ctx.fillStyle = isDark ? "#1a202a" : "#e3e5df";
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = "#d8d8d8";
  btx.fillRect(0, 0, size, size);
  rtx.fillStyle = isDark ? "#888888" : "#787878";
  rtx.fillRect(0, 0, size, size);

  const step = size / 4;
  // Subtle per-tile tonal variation (real raised floor panels vary slightly!)
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const shade = ((gx * 7 + gy * 13) % 5) - 2;
      ctx.fillStyle =
        shade > 0
          ? `rgba(255,255,255,${Math.abs(shade) * 0.012})`
          : `rgba(0,0,0,${Math.abs(shade) * 0.014})`;
      ctx.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
    }
  }

  // Fine anti-static speckle
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = Math.random() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},0.032)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Machined aluminum tile joints
  ctx.strokeStyle = isDark ? "#0a0e14" : "#adb2a8";
  ctx.lineWidth = 3;
  btx.strokeStyle = "#262626";
  btx.lineWidth = 4;
  rtx.strokeStyle = "#d0d0d0";
  rtx.lineWidth = 3;

  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    for (const target of [ctx, btx, rtx]) {
      target.beginPath();
      target.moveTo(p, 0);
      target.lineTo(p, size);
      target.moveTo(0, p);
      target.lineTo(size, p);
      target.stroke();
    }
  }

  // Corner pedestal hex-lock screws
  ctx.fillStyle = isDark ? "#2f3846" : "#b8bdb3";
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const ox = gx * step;
      const oy = gy * step;
      for (const [dx, dy] of [
        [9, 9],
        [step - 9, 9],
        [9, step - 9],
        [step - 9, step - 9],
      ]) {
        ctx.beginPath();
        ctx.arc(ox + dx, oy + dy, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const map = new THREE.CanvasTexture(cColor);
  const bumpMap = new THREE.CanvasTexture(cBump);
  const roughnessMap = new THREE.CanvasTexture(cRough);
  [map, bumpMap, roughnessMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(5, 3);
    t.anisotropy = 8;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap, roughnessMap };
}

/** Perforated Cold-Aisle floor airflow grate strip texture. */
export function createColdAisleGrateTexture(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 128;
  const c = document.createElement("canvas");
  const b = document.createElement("canvas");
  c.width = b.width = w;
  c.height = b.height = h;
  const ctx = c.getContext("2d")!;
  const btx = b.getContext("2d")!;

  ctx.fillStyle = "#b8c0c9";
  ctx.fillRect(0, 0, w, h);
  btx.fillStyle = "#e8e8e8";
  btx.fillRect(0, 0, w, h);

  // Dark ventilated louver slots
  for (let x = 10; x < w - 10; x += 12) {
    for (let y = 14; y < h - 14; y += 26) {
      ctx.fillStyle = "#18202b";
      ctx.fillRect(x, y, 7, 18);
      btx.fillStyle = "#141414";
      btx.fillRect(x, y, 7, 18);
    }
  }
  // Brushed aluminum tile divider rails
  ctx.strokeStyle = "#8a94a0";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  for (let x = 128; x < w; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  const bumpMap = new THREE.CanvasTexture(b);
  map.wrapS = bumpMap.wrapS = THREE.RepeatWrapping;
  map.repeat.set(4, 1);
  bumpMap.repeat.set(4, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return { map, bumpMap };
}

/** Outdoor weathered concrete/gravel pad + safety yellow hazard stripe border. */
export function createOutdoorPadTexture(isDark: boolean): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = isDark ? "#20252d" : "#b9beb5";
  ctx.fillRect(0, 0, size, size);

  // Expansion joint cross
  ctx.strokeStyle = isDark ? "#12161c" : "#969c92";
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, size - 24, size - 24);
  ctx.beginPath();
  ctx.moveTo(size / 2, 12);
  ctx.lineTo(size / 2, size - 12);
  ctx.moveTo(12, size / 2);
  ctx.lineTo(size - 12, size / 2);
  ctx.stroke();

  // Mineral aggregate noise
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = Math.random() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},0.045)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle industrial yellow-black safety hazard frame around edge
  ctx.save();
  ctx.strokeStyle = "#d97706";
  ctx.lineWidth = 10;
  ctx.setLineDash([18, 14]);
  ctx.strokeRect(22, 22, size - 44, size - 44);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** High-Detail Architectural Board-Formed Concrete Wall Texture. */
export function createConcreteWallTexture(isDark: boolean): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement("canvas");
  const b = document.createElement("canvas");
  c.width = b.width = size;
  c.height = b.height = size;
  const ctx = c.getContext("2d")!;
  const btx = b.getContext("2d")!;

  ctx.fillStyle = isDark ? "#1b212c" : "#c5c9c1";
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = "#b8b8b8";
  btx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 128) {
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.028)";
    ctx.fillRect(0, y, size, 64);
    ctx.strokeStyle = isDark ? "#0e131a" : "#9fa59b";
    ctx.lineWidth = 2.5;
    btx.strokeStyle = "#404040";
    btx.lineWidth = 3;

    for (const target of [ctx, btx]) {
      target.beginPath();
      target.moveTo(0, y);
      target.lineTo(size, y);
      for (let x = 0; x < size; x += 256) {
        target.moveTo(x, y);
        target.lineTo(x, y + 128);
      }
      target.stroke();
    }

    for (let x = 0; x < size; x += 256) {
      ctx.fillStyle = isDark ? "#0d1117" : "#8b9187";
      btx.fillStyle = "#202020";
      for (const tx of [x + 44, x + 212]) {
        ctx.beginPath();
        ctx.arc(tx, y + 64, 4, 0, Math.PI * 2);
        ctx.fill();
        btx.beginPath();
        btx.arc(tx, y + 64, 4.5, 0, Math.PI * 2);
        btx.fill();
      }
    }
  }

  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = Math.random() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},0.035)`;
    ctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(c);
  const bumpMap = new THREE.CanvasTexture(b);
  [map, bumpMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3.5, 1.4);
    t.anisotropy = 8;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap };
}

/**
 * PHOTOREALISTIC 512x1024 PROCEDURAL SERVER RACK FACEPLATE TEXTURES!
 * Draws real compute trays, micro-perforated hex vents, silver eject latches,
 * QSFP fiber transceiver cages, center copper NVLink 5.0 switch spine (for NVL72),
 * bottom titanium PSU shelves, and crisp chassis stencil labels!
 */
export function createRackFaceplateTextures(variant: "nvl72" | "hgx" | "batch"): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 1024;
  const c = document.createElement("canvas");
  const b = document.createElement("canvas");
  const r = document.createElement("canvas");
  c.width = b.width = r.width = w;
  c.height = b.height = r.height = h;
  const ctx = c.getContext("2d")!;
  const btx = b.getContext("2d")!;
  const rtx = r.getContext("2d")!;

  // Matte dark titanium cabinet interior
  ctx.fillStyle = "#161b24";
  ctx.fillRect(0, 0, w, h);
  btx.fillStyle = "#505050";
  btx.fillRect(0, 0, w, h);
  rtx.fillStyle = "#909090";
  rtx.fillRect(0, 0, w, h);

  // Left & Right brushed anodized mounting rail posts with U-hole slots
  const railW = 30;
  ctx.fillStyle = "#333c4a";
  ctx.fillRect(0, 0, railW, h);
  ctx.fillRect(w - railW, 0, railW, h);
  rtx.fillStyle = "#484848"; // shinier metallic rails
  rtx.fillRect(0, 0, railW, h);
  rtx.fillRect(w - railW, 0, railW, h);

  // Square cage-nut mounting holes along rails
  ctx.fillStyle = "#0b0e14";
  for (let y = 18; y < h - 18; y += 22) {
    ctx.fillRect(10, y, 8, 8);
    ctx.fillRect(w - 18, y, 8, 8);
  }

  // Top Header Bezel Plate (Brushed Titanium + Embossed Model Designation)
  ctx.fillStyle = "#222a36";
  ctx.fillRect(railW + 4, 12, w - railW * 2 - 8, 56);
  ctx.strokeStyle = "#4b5563";
  ctx.lineWidth = 2;
  ctx.strokeRect(railW + 4, 12, w - railW * 2 - 8, 56);
  ctx.fillStyle = variant === "nvl72" ? "#d6e2d9" : "#cbd5e1";
  ctx.font = "bold 20px monospace";
  ctx.fillText(
    variant === "nvl72" ? "NVIDIA GB200 NVL72 · 120kW" : variant === "hgx" ? "HGX H100 INFERENCE · 80kW" : "A100 BATCH NODE · 60kW",
    railW + 22,
    46
  );

  // Top-of-Rack 400G Fiber Switch (high-density QSFP-DD port cages)
  const drawSwitch = (y: number, height: number, accentHex: string, label: string) => {
    ctx.fillStyle = "#1f2733";
    ctx.fillRect(railW + 6, y, w - railW * 2 - 12, height);
    ctx.fillStyle = accentHex;
    ctx.fillRect(railW + 6, y, 10, height);
    // 16 QSFP optical cages in 2 rows
    for (let col = 0; col < 14; col++) {
      const px = railW + 28 + col * 26;
      ctx.fillStyle = "#0a0d12";
      ctx.fillRect(px, y + 10, 20, 14);
      ctx.fillRect(px, y + 30, 20, 14);
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 1;
      ctx.strokeRect(px, y + 10, 20, 14);
      ctx.strokeRect(px, y + 30, 20, 14);
      btx.fillStyle = "#181818";
      btx.fillRect(px, y + 10, 20, 14);
      btx.fillRect(px, y + 30, 20, 14);
    }
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 11px monospace";
    ctx.fillText(label, railW + 28, y + height - 6);
  };

  drawSwitch(78, 62, "#38bdf8", "TOR-SW 400G INFINIBAND / QUANTUM-2");

  // Compute Sled Blade Drawer
  const drawComputeTray = (y: number, th: number, idx: number, isLiquid: boolean) => {
    // Recessed aluminum faceplate
    ctx.fillStyle = "#262f3d";
    ctx.fillRect(railW + 6, y, w - railW * 2 - 12, th - 4);
    btx.fillStyle = "#d0d0d0";
    btx.fillRect(railW + 6, y, w - railW * 2 - 12, th - 4);
    rtx.fillStyle = "#525252";
    rtx.fillRect(railW + 6, y, w - railW * 2 - 12, th - 4);

    // Top brushed specular highlight line
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(railW + 8, y + 1, w - railW * 2 - 16, 2);

    // Left & Right Silver Quick-Release Eject Latches
    ctx.fillStyle = "#9ca3af";
    ctx.fillRect(railW + 10, y + 5, 14, th - 14);
    ctx.fillRect(w - railW - 24, y + 5, 14, th - 14);
    rtx.fillStyle = "#222222"; // shiny aluminum latch
    rtx.fillRect(railW + 10, y + 5, 14, th - 14);
    rtx.fillRect(w - railW - 24, y + 5, 14, th - 14);

    // Honeycomb Ventilation Perforations across middle
    const ventX = railW + 34;
    const ventW = w - railW * 2 - 124;
    ctx.fillStyle = "#0e1218";
    ctx.fillRect(ventX, y + 6, ventW, th - 16);
    btx.fillStyle = "#1c1c1c";
    btx.fillRect(ventX, y + 6, ventW, th - 16);

    ctx.fillStyle = "#333e4f";
    for (let vx = ventX + 6; vx < ventX + ventW - 4; vx += 10) {
      ctx.fillRect(vx, y + 8, 4, th - 20);
    }

    // Blue & Red Quick-Disconnect Liquid Cooling Couplings on Right Side (NVL72!)
    if (isLiquid) {
      ctx.fillStyle = "#0284c7";
      ctx.beginPath();
      ctx.arc(w - railW - 64, y + (th - 4) / 2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.arc(w - railW - 46, y + (th - 4) / 2, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Hot-swap NVMe sled dividers
      ctx.strokeStyle = "#4b5563";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(w - railW - 82, y + 7, 50, th - 18);
    }

    // Tray Index Stencil
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 10px monospace";
    ctx.fillText(`S${String(idx).padStart(2, "0")}`, railW + 38, y + th / 2 + 2);
  };

  if (variant === "nvl72") {
    // 6 Upper Compute Trays
    for (let i = 0; i < 6; i++) {
      drawComputeTray(152 + i * 44, 42, i + 1, true);
    }

    // ICONIC CENTER NVLINK 5.0 SWITCH CARTRIDGE BAY (Brushed Copper & Gold Spine!)
    const nvY = 420;
    const nvH = 148;
    const grad = ctx.createLinearGradient(railW, nvY, w - railW, nvY);
    grad.addColorStop(0, "#7c4a26");
    grad.addColorStop(0.5, "#c9854a");
    grad.addColorStop(1, "#7c4a26");
    ctx.fillStyle = grad;
    ctx.fillRect(railW + 6, nvY, w - railW * 2 - 12, nvH);
    rtx.fillStyle = "#262626"; // rich specular metallic sheen
    rtx.fillRect(railW + 6, nvY, w - railW * 2 - 12, nvH);

    // 9 Horizontal NVLink Switch Blades inside Copper Cartridge
    for (let k = 0; k < 6; k++) {
      const sy = nvY + 12 + k * 21;
      ctx.fillStyle = "#261810";
      ctx.fillRect(railW + 18, sy, w - railW * 2 - 36, 15);
      ctx.fillStyle = "#e09f63";
      for (let bx = railW + 28; bx < w - railW - 36; bx += 22) {
        ctx.fillRect(bx, sy + 3, 14, 9);
      }
    }
    ctx.fillStyle = "#fffbeb";
    ctx.font = "bold 13px monospace";
    ctx.fillText("NVLINK 5.0 SWITCH · 5000+ COPPER BUS", railW + 66, nvY + nvH - 6);

    // 6 Lower Compute Trays
    for (let i = 0; i < 6; i++) {
      drawComputeTray(580 + i * 44, 42, i + 7, true);
    }
  } else {
    // 11 2U/3U Compute Blades for HGX Inference / Batch
    for (let i = 0; i < 11; i++) {
      drawComputeTray(152 + i * 62, 59, i + 1, false);
    }
  }

  // Bottom 33kW Titanium Power Shelves (PSU Array)
  const psuY = 856;
  ctx.fillStyle = "#1c232e";
  ctx.fillRect(railW + 6, psuY, w - railW * 2 - 12, 148);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 6; col++) {
      const px = railW + 14 + col * 72;
      const py = psuY + 14 + row * 64;
      ctx.fillStyle = "#2f3847";
      ctx.fillRect(px, py, 64, 54);
      ctx.strokeStyle = "#4b5563";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px, py, 64, 54);
      // PSU intake fan circle
      ctx.fillStyle = "#0e131a";
      ctx.beginPath();
      ctx.arc(px + 32, py + 27, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#64748b";
      ctx.beginPath();
      ctx.arc(px + 32, py + 27, 11, 0, Math.PI * 2);
      ctx.stroke();
      // PSU green power handle
      ctx.fillStyle = "#059669";
      ctx.fillRect(px + 5, py + 6, 8, 42);
    }
  }

  const map = new THREE.CanvasTexture(c);
  const bumpMap = new THREE.CanvasTexture(b);
  const roughnessMap = new THREE.CanvasTexture(r);
  [map, bumpMap, roughnessMap].forEach((t) => {
    t.anisotropy = 8;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap, roughnessMap };
}

/** Procedural Louvered Aluminum Condenser Coil Fin Texture for V-Bank Dry Cooler. */
export function createRadiatorCoilTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const c = document.createElement("canvas");
  const b = document.createElement("canvas");
  c.width = b.width = size;
  c.height = b.height = size;
  const ctx = c.getContext("2d")!;
  const btx = b.getContext("2d")!;

  ctx.fillStyle = "#9da7b3";
  ctx.fillRect(0, 0, size, size);
  btx.fillStyle = "#c0c0c0";
  btx.fillRect(0, 0, size, size);

  // Fine horizontal aluminum micro-fins
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? "#d2dae3" : "#4b5563";
    ctx.fillRect(0, y, size, 2);
    btx.fillStyle = y % 8 === 0 ? "#ffffff" : "#222222";
    btx.fillRect(0, y, size, 2);
  }
  // Vertical copper collector tubes behind fins
  ctx.fillStyle = "rgba(180, 100, 48, 0.35)";
  for (let x = 24; x < size; x += 48) {
    ctx.fillRect(x, 0, 8, size);
  }

  const map = new THREE.CanvasTexture(c);
  const bumpMap = new THREE.CanvasTexture(b);
  [map, bumpMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 2);
    t.anisotropy = 8;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bumpMap };
}

/** Realistic Live LCD HMI Screen Texture mounted on the CDU Front Door. */
export function createCduHmiTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#0b1220";
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = "#1e3a5f";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 120);

  ctx.fillStyle = "#38bdf8";
  ctx.font = "bold 15px monospace";
  ctx.fillText("CDU-01 · CLOSED LOOP", 16, 28);

  ctx.fillStyle = "#0ea5e9";
  ctx.font = "bold 24px monospace";
  ctx.fillText("45.0°C", 16, 66);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "11px monospace";
  ctx.fillText("SUPPLY", 16, 82);

  ctx.fillStyle = "#f59e0b";
  ctx.font = "bold 24px monospace";
  ctx.fillText("65.0°C", 132, 66);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "11px monospace";
  ctx.fillText("RETURN", 132, 82);

  ctx.fillStyle = "#10b981";
  ctx.font = "bold 12px monospace";
  ctx.fillText("FLOW 420 L/m · 3.4 BAR · NET-0 H2O", 16, 110);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Build a smooth curved 3D stainless/insulated pipe with machined bolted flanges at ends. */
export function buildCurvedPipe(
  points: THREE.Vector3[],
  radius: number,
  material: THREE.Material,
  tubularSegments = 40,
  addFlanges = false
): { mesh: THREE.Mesh; group: THREE.Group; curve: THREE.CatmullRomCurve3 } {
  const curve = new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.12);
  const geom = new THREE.TubeGeometry(curve, tubularSegments, radius, 14, false);
  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.add(mesh);

  if (addFlanges) {
    const flangeMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.88,
    });
    for (const u of [0.06, 0.5, 0.94]) {
      const pt = curve.getPointAt(u);
      const tan = curve.getTangentAt(u).normalize();
      const flange = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.55, radius * 1.55, 0.045, 16),
        flangeMat
      );
      flange.position.copy(pt);
      flange.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      flange.castShadow = true;
      group.add(flange);
    }
  }
  return { mesh, group, curve };
}

/** Industrial yellow steel safety bollard for outdoor substation / cooling yard corners. */
export function buildSafetyBollard(): THREE.Group {
  const g = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35, metalness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.5 });

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.78, 12), yellowMat);
  post.position.y = 0.39;
  post.castShadow = true;
  g.add(post);

  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.14, 12), darkMat);
  stripe.position.y = 0.62;
  g.add(stripe);

  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), yellowMat);
  cap.position.y = 0.78;
  g.add(cap);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.04, 12), darkMat);
  base.position.y = 0.02;
  g.add(base);
  return g;
}

/** Realistic glazed brown porcelain high-voltage insulator via LatheGeometry. */
export function buildPorcelainInsulator(height = 0.65, radius = 0.095): THREE.Mesh {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0.01, 0), new THREE.Vector2(radius * 0.95, 0)];
  const sheds = 6;
  for (let i = 0; i < sheds; i++) {
    const y0 = (i / sheds) * height * 0.86 + 0.04;
    const yMid = y0 + (height * 0.86) / (sheds * 2);
    const y1 = y0 + (height * 0.86) / sheds;
    const taper = 1 - i * 0.07;
    pts.push(new THREE.Vector2(radius * 0.52 * taper, y0));
    pts.push(new THREE.Vector2(radius * taper, yMid));
    pts.push(new THREE.Vector2(radius * 0.52 * taper, y1));
  }
  pts.push(new THREE.Vector2(radius * 0.34, height));
  pts.push(new THREE.Vector2(0.01, height));

  const mesh = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 20),
    new THREE.MeshStandardMaterial({ color: 0x8f4024, roughness: 0.18, metalness: 0.18 })
  );
  mesh.castShadow = true;
  return mesh;
}

/** Detailed galvanized steel TEİAŞ 34.5 kV lattice gantry pylon. */
export function buildTransmissionPylon(): THREE.Group {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x7c8796, roughness: 0.38, metalness: 0.82 });

  const baseHalf = 0.44;
  const topHalf = 0.14;
  const h = 4.15;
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

  const addStrut = (a: THREE.Vector3, b: THREE.Vector3, r = 0.022) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), steelMat);
    cyl.position.copy(a).addScaledVector(dir, 0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    cyl.castShadow = true;
    group.add(cyl);
  };

  for (const [cx, cz] of corners) {
    addStrut(legVec(cx, cz, 0), legVec(cx, cz, 1), 0.03);
  }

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
      addStrut(a0, b0, 0.015);
      addStrut(a0, b1, 0.013);
      addStrut(b0, a1, 0.013);
    }
  }

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 2.1), steelMat);
  arm.position.set(0, 3.6, 0);
  arm.castShadow = true;
  group.add(arm);

  [-0.8, 0, 0.8].forEach((z) => {
    const ins = buildPorcelainInsulator(0.36, 0.052);
    ins.rotation.x = Math.PI;
    ins.position.set(0, 3.58, z);
    group.add(ins);
  });

  const pad = new THREE.Mesh(
    new RoundedBoxGeometry(1.18, 0.16, 1.18, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xa4aaa0, roughness: 0.9 })
  );
  pad.position.y = 0.08;
  pad.receiveShadow = true;
  group.add(pad);

  return group;
}

/** Industrial red FM-200 / Novec 1230 Clean-Agent Fire Suppression Cylinder Bank for Tier-3 Hall. */
export function buildFireSuppressionBank(): THREE.Group {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.28, metalness: 0.35 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a036, roughness: 0.25, metalness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.8 });

  [-0.22, 0.22].forEach((x) => {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.32, 16), redMat);
    cyl.position.set(x, 0.66, 0);
    cyl.castShadow = true;
    g.add(cyl);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), redMat);
    dome.position.set(x, 1.32, 0);
    g.add(dome);

    const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.16, 12), brassMat);
    valve.position.set(x, 1.5, 0);
    g.add(valve);

    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.04, 16), steelMat);
    strap.position.set(x, 0.88, 0);
    g.add(strap);
  });

  // Overhead manifold pipe connecting cylinders to ceiling suppression loop
  const header = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.56, 10), steelMat);
  header.rotation.z = Math.PI / 2;
  header.position.set(0, 1.56, 0);
  g.add(header);

  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 2.4, 10), redMat);
  riser.position.set(0, 2.75, 0);
  g.add(riser);

  return g;
}

/** Galvanized Steel Perimeter Safety Guardrail around Outdoor High-Voltage Substation Yard. */
export function buildSubstationGuardrail(): THREE.Group {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x7a8696, roughness: 0.38, metalness: 0.78 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa5b4, roughness: 0.34, metalness: 0.82 });

  // Back fence rail along Z = -3.62 from X = -9.4 to -5.0
  for (let x = -9.35; x <= -5.05; x += 1.075) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.25, 8), postMat);
    post.position.set(x, 0.625, -3.62);
    post.castShadow = true;
    g.add(post);
  }
  [0.52, 1.08].forEach((ry) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 4.35, 8), railMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(-7.2, ry, -3.62);
    g.add(rail);
  });

  // Left side rail along X = -9.38 from Z = -3.62 to +1.8
  for (let z = -2.5; z <= 1.8; z += 1.42) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.25, 8), postMat);
    post.position.set(-9.38, 0.625, z);
    post.castShadow = true;
    g.add(post);
  }
  [0.52, 1.08].forEach((ry) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 5.42, 8), railMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(-9.38, ry, -0.91);
    g.add(rail);
  });

  return g;
}

/** Detailed oil-cooled 34.5kV/400V substation transformer with radiator fins, oil drum & switchgear. */
export function buildSubstationTransformer(): {
  group: THREE.Group;
  loadFill: THREE.Mesh;
  loadFillMat: THREE.MeshStandardMaterial;
  bushingTips: THREE.Vector3[];
  warningTex: THREE.CanvasTexture;
} {
  const group = new THREE.Group();
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x4b5667, roughness: 0.36, metalness: 0.65 });
  const finMat = new THREE.MeshStandardMaterial({ color: 0x394352, roughness: 0.32, metalness: 0.78 });
  const aluMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.88 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xc97b3e, roughness: 0.22, metalness: 0.92 });

  // Oil containment concrete bund
  const bund = new THREE.Mesh(
    new RoundedBoxGeometry(2.3, 0.14, 2.25, 2, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x8f968c, roughness: 0.88 })
  );
  bund.position.y = 0.07;
  bund.receiveShadow = true;
  group.add(bund);

  // Main oil tank
  const tank = new THREE.Mesh(new RoundedBoxGeometry(1.48, 1.82, 1.5, 3, 0.06), housingMat);
  tank.position.set(-0.14, 1.04, 0);
  tank.castShadow = true;
  tank.receiveShadow = true;
  group.add(tank);

  // High-Voltage Safety Nameplate Plaque mounted on front right of Transformer Tank
  const wc = document.createElement("canvas");
  wc.width = 256;
  wc.height = 128;
  const wctx = wc.getContext("2d")!;
  wctx.fillStyle = "#facc15";
  wctx.fillRect(0, 0, 256, 128);
  wctx.strokeStyle = "#111827";
  wctx.lineWidth = 8;
  wctx.strokeRect(6, 6, 244, 116);
  wctx.fillStyle = "#111827";
  wctx.font = "bold 28px monospace";
  wctx.fillText("34.5 kV", 64, 52);
  wctx.font = "bold 18px monospace";
  wctx.fillText("DİKKAT · TEİAŞ", 48, 86);
  wctx.font = "bold 13px monospace";
  wctx.fillText("1600 kVA ONAN/ONAF", 48, 108);
  const warningTex = new THREE.CanvasTexture(wc);
  warningTex.colorSpace = THREE.SRGBColorSpace;
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.21),
    new THREE.MeshStandardMaterial({ map: warningTex, roughness: 0.35, metalness: 0.1 })
  );
  plaque.position.set(-0.14, 1.83, 0.758);
  group.add(plaque);

  // Side radiator fin banks + horizontal header manifolds
  for (const side of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.038, 1.38, 0.3), finMat);
      fin.position.set(-0.14 + i * 0.17, 1.04, side * 0.9);
      fin.castShadow = true;
      group.add(fin);
    }
    const headerTop = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.15, 10), finMat);
    headerTop.rotation.z = Math.PI / 2;
    headerTop.position.set(-0.14, 1.66, side * 0.9);
    group.add(headerTop);
  }

  // Top Oil Conservator Drum + Buchholz pipe + dial gauge
  const conservator = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 1.2, 22), aluMat);
  conservator.rotation.x = Math.PI / 2;
  conservator.position.set(-0.52, 2.28, 0);
  conservator.castShadow = true;
  group.add(conservator);

  const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 16), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 }));
  gauge.rotation.x = Math.PI / 2;
  gauge.position.set(-0.52, 2.28, 0.62);
  group.add(gauge);

  [-0.36, 0.36].forEach((z) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.36, 8), finMat);
    leg.position.set(-0.52, 2.02, z);
    group.add(leg);
  });

  // 3 Glazed Porcelain HV Bushings
  const bushingTips: THREE.Vector3[] = [];
  [-0.48, 0, 0.48].forEach((z) => {
    const b = buildPorcelainInsulator(0.66, 0.085);
    b.position.set(0.2, 1.92, z);
    group.add(b);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), copperMat);
    cap.position.set(0.2, 2.6, z);
    group.add(cap);
    bushingTips.push(new THREE.Vector3(0.2, 2.6, z));
  });

  // Switchgear & UPS Meter Cabinet
  const switchCabinet = new THREE.Mesh(
    new RoundedBoxGeometry(0.62, 2.04, 1.48, 3, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x313c4b, roughness: 0.34, metalness: 0.72 })
  );
  switchCabinet.position.set(0.88, 1.12, 0);
  switchCabinet.castShadow = true;
  switchCabinet.receiveShadow = true;
  group.add(switchCabinet);

  const meterFrame = new THREE.Mesh(
    new RoundedBoxGeometry(0.26, 1.48, 0.08, 2, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x0d121a, roughness: 0.45 })
  );
  meterFrame.position.set(0.88, 1.12, 0.74);
  group.add(meterFrame);

  const loadFillMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const loadFill = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.32, 0.09), loadFillMat);
  loadFill.position.set(0.88, 0.46, 0.75);
  group.add(loadFill);

  return { group, loadFill, loadFillMat, bushingTips, warningTex };
}

/** Detailed Stainless Steel CDU with Plate Heat Exchanger, Live LCD HMI, Valves & Dual Pumps. */
export function buildCDUUnit(): { group: THREE.Group; hmiTex: THREE.CanvasTexture } {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd8dfe8, roughness: 0.22, metalness: 0.86 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x344052, roughness: 0.34, metalness: 0.72 });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.22, metalness: 0.7 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.22, metalness: 0.7 });
  const valveRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.4 });

  const body = new THREE.Mesh(new RoundedBoxGeometry(1.36, 2.28, 1.62, 3, 0.05), frameMat);
  body.position.y = 1.14;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Brushed Stainless Vertical Corner Trim Rails (adds crisp industrial edge definition!)
  [
    [-0.66, 0.79],
    [0.66, 0.79],
    [-0.66, -0.79],
    [0.66, -0.79],
  ].forEach(([cx, cz]) => {
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.055, 2.24, 0.055), steelMat);
    corner.position.set(cx, 1.14, cz);
    group.add(corner);
  });

  // Top Brushed Stainless Crown + Analog Pressure Gauge Dial
  const topCap = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.1, 1.68, 2, 0.03), steelMat);
  topCap.position.y = 2.3;
  topCap.castShadow = true;
  group.add(topCap);

  const dialStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 10), steelMat);
  dialStem.position.set(0.35, 2.41, 0.45);
  group.add(dialStem);
  const dialFace = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.032, 16),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 })
  );
  dialFace.rotation.x = Math.PI / 2;
  dialFace.position.set(0.35, 2.48, 0.45);
  group.add(dialFace);

  // Live LCD HMI Telemetry Touchscreen (Upper Front)
  const hmiTex = createCduHmiTexture();
  const hmiScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.96, 0.46),
    new THREE.MeshBasicMaterial({ map: hmiTex })
  );
  hmiScreen.position.set(0, 1.88, 0.825);
  group.add(hmiScreen);

  // Recessed Brazed Stainless Plate Heat-Exchanger Bay (Center)
  const recess = new THREE.Mesh(
    new THREE.BoxGeometry(1.02, 0.88, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x0e131b, roughness: 0.65 })
  );
  recess.position.set(0, 1.12, 0.76);
  group.add(recess);

  for (let i = 0; i < 8; i++) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.038, 0.16), steelMat);
    plate.position.set(0, 0.78 + i * 0.095, 0.79);
    group.add(plate);
  }

  // Translucent inspection glass over heat exchanger
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.92, 0.025),
    new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.22, roughness: 0.05 })
  );
  glass.position.set(0, 1.12, 0.86);
  group.add(glass);

  // Dual Variable-Speed Circulation Pumps + Flanged Manifolds + Quarter-Turn Isolation Valves
  [-0.34, 0.34].forEach((px, idx) => {
    const pMat = idx === 0 ? blueMat : orangeMat;
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.34, 20), pMat);
    pump.rotation.x = Math.PI / 2;
    pump.position.set(px, 0.38, 0.84);
    pump.castShadow = true;
    group.add(pump);

    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 16), steelMat);
    flange.rotation.x = Math.PI / 2;
    flange.position.set(px, 0.38, 0.98);
    group.add(flange);

    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 12), pMat);
    riser.position.set(px * 1.5, 1.05, 0.84);
    group.add(riser);

    // Quarter-turn red valve lever
    const valve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.04), valveRedMat);
    valve.position.set(px * 1.5, 1.48, 0.92);
    group.add(valve);
  });

  return { group, hmiTex };
}

/** Realistic Industrial V-Bank Closed-Loop Dry-Cooler with Louvered Coils & 4 Airfoil Fans. */
export function buildDryCoolerUnit(): {
  group: THREE.Group;
  fanRotors: THREE.Group[];
  coilTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
} {
  const group = new THREE.Group();
  const fanRotors: THREE.Group[] = [];
  const coilTex = createRadiatorCoilTextures();

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x465365, roughness: 0.36, metalness: 0.74 });
  const coilMat = new THREE.MeshStandardMaterial({
    map: coilTex.map,
    bumpMap: coilTex.bumpMap,
    bumpScale: 0.025,
    roughness: 0.32,
    metalness: 0.82,
  });
  const shroudMat = new THREE.MeshStandardMaterial({ color: 0x26303d, roughness: 0.4, metalness: 0.7 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xdce3ec, roughness: 0.24, metalness: 0.78 });
  const guardMat = new THREE.MeshStandardMaterial({ color: 0xa0aec0, roughness: 0.32, metalness: 0.82 });

  // Heavy Steel Support Legs + Horizontal Tie-Beam Cross-Braces
  for (const [lx, lz] of [
    [-0.9, -0.88],
    [0.9, -0.88],
    [-0.9, 0.88],
    [0.9, 0.88],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.12), frameMat);
    leg.position.set(lx, 0.36, lz);
    leg.castShadow = true;
    group.add(leg);
  }
  const crossFront = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.06, 0.06), frameMat);
  crossFront.position.set(0, 0.32, 0.88);
  group.add(crossFront);
  const crossBack = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.06, 0.06), frameMat);
  crossBack.position.set(0, 0.32, -0.88);
  group.add(crossBack);

  // V-Bank Louvered Aluminum Radiator Coils
  const coilL = new THREE.Mesh(new RoundedBoxGeometry(1.88, 1.15, 0.16, 2, 0.02), coilMat);
  coilL.position.set(0, 1.24, -0.5);
  coilL.rotation.x = 0.42;
  coilL.castShadow = true;
  group.add(coilL);

  const coilR = new THREE.Mesh(new RoundedBoxGeometry(1.88, 1.15, 0.16, 2, 0.02), coilMat);
  coilR.position.set(0, 1.24, 0.5);
  coilR.rotation.x = -0.42;
  coilR.castShadow = true;
  group.add(coilR);

  // End Structural Louver Walls
  [-0.98, 0.98].forEach((sx) => {
    const wall = new THREE.Mesh(new RoundedBoxGeometry(0.08, 1.44, 1.98, 2, 0.02), frameMat);
    wall.position.set(sx, 1.38, 0);
    wall.castShadow = true;
    group.add(wall);
  });

  // Top Fan Plenum Deck
  const deck = new THREE.Mesh(new RoundedBoxGeometry(2.08, 0.28, 2.04, 3, 0.04), frameMat);
  deck.position.y = 2.04;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  // Swept Airfoil Fan Blade Shape (realistic curved composite fan profile!)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.025);
  bladeShape.quadraticCurveTo(0.16, -0.06, 0.33, -0.03);
  bladeShape.quadraticCurveTo(0.36, 0.01, 0.33, 0.045);
  bladeShape.quadraticCurveTo(0.15, 0.055, 0, 0.025);
  bladeShape.closePath();
  const bladeGeom = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 });
  bladeGeom.rotateX(Math.PI / 2);

  // 4 Shrouded 7-Blade Axial Fans + Concentric Wire Finger Guards
  for (const [fx, fz] of [
    [-0.48, -0.48],
    [0.48, -0.48],
    [-0.48, 0.48],
    [0.48, 0.48],
  ]) {
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.45, 0.24, 24, 1, true), shroudMat);
    shroud.position.set(fx, 2.28, fz);
    group.add(shroud);

    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.03, 10, 24), shroudMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.set(fx, 2.39, fz);
    group.add(lip);

    // Concentric protective steel wire guard rings + crossbars
    for (const gr of [0.16, 0.28, 0.37]) {
      const guardRing = new THREE.Mesh(new THREE.TorusGeometry(gr, 0.008, 6, 24), guardMat);
      guardRing.rotation.x = Math.PI / 2;
      guardRing.position.set(fx, 2.41, fz);
      group.add(guardRing);
    }
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.012, 0.014), guardMat);
    bar1.position.set(fx, 2.41, fz);
    group.add(bar1);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.82), guardMat);
    bar2.position.set(fx, 2.41, fz);
    group.add(bar2);

    const rotor = new THREE.Group();
    rotor.position.set(fx, 2.29, fz);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.09, 16), frameMat);
    rotor.add(hub);
    for (let b = 0; b < 7; b++) {
      const ang = (b / 7) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.y = ang;
      const blade = new THREE.Mesh(bladeGeom, bladeMat);
      blade.position.x = 0.06;
      blade.rotation.x = 0.38;
      pivot.add(blade);
      rotor.add(pivot);
    }
    group.add(rotor);
    fanRotors.push(rotor);
  }

  return { group, fanRotors, coilTex };
}
