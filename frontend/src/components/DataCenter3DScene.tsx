import * as React from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { AnimatePresence, motion } from "motion/react";
import { Box, Camera, Eye, EyeOff, MousePointerClick, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  buildCDUUnit,
  buildCurvedPipe,
  buildDryCoolerUnit,
  buildSubstationTransformer,
  buildTransmissionPylon,
  createConcreteWallTexture,
  createPerforatedMetalTexture,
  createRaisedFloorTextures,
} from "@/lib/datacenter3dAssets";
import type { RackState, SimulatedRack } from "./DataCenterFloor";

export type CameraPresetId = "overview" | "racks" | "aisle" | "substation" | "cooling";

export const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { label: "Genel Kampüs", pos: [0.1, 6.8, 17.6], target: [0.1, 1.35, -0.35] },
  racks: { label: "NVL72 Salonu", pos: [0.9, 3.3, 6.8], target: [0.85, 1.45, -0.2] },
  aisle: { label: "Soğuk Koridor", pos: [-4.4, 2.2, 4.4], target: [1.3, 1.35, -0.1] },
  substation: { label: "Trafo & Şebeke", pos: [-8.6, 4.2, 8.6], target: [-6.8, 1.4, -0.3] },
  cooling: { label: "CDU & Fanlar", pos: [10.0, 4.4, 8.0], target: [7.0, 1.4, -0.3] },
};

interface DataCenter3DSceneProps {
  racks: SimulatedRack[];
  selectedRackId: string;
  onSelectRack: (id: string) => void;
  activeHour: number;
  timestamp: string | null;
  ciValue: number;
  ptfTry: number;
  transformerLoadPct: number;
  ankaraTempC: number;
  theme: "light" | "dark";
  onSwitchTo2D: () => void;
  className?: string;
}

interface Rack3DHandle {
  id: string;
  group: THREE.Group;
  trayLedMats: THREE.MeshStandardMaterial[];
  beaconMat: THREE.MeshStandardMaterial;
  dropMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial;
  coldPipeMat: THREE.MeshStandardMaterial;
  hotPipeMat: THREE.MeshStandardMaterial;
}

function stateVisuals(state: RackState) {
  switch (state) {
    case "active":
      return { color: 0x10b981, emissive: 0x10b981, ledIntensity: 1.45, activeFrac: 1.0, label: "AKTİF" };
    case "checkpoint":
      return { color: 0xf59e0b, emissive: 0xf59e0b, ledIntensity: 1.35, activeFrac: 0.28, label: "CHECKPOINT" };
    case "overload":
      return { color: 0xef4444, emissive: 0xef4444, ledIntensity: 1.85, activeFrac: 1.0, label: "PİK YÜK!" };
    default:
      return { color: 0x64748b, emissive: 0x334155, ledIntensity: 0.12, activeFrac: 0.1, label: "BEKLEMEDE" };
  }
}

function createPinElement(title: string, subtitle: string, onClick: () => void): {
  root: HTMLButtonElement;
  subEl: HTMLSpanElement;
  dotEl: HTMLSpanElement;
} {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "dc3d-pin";
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });

  const dot = document.createElement("span");
  dot.className = "dc3d-pin-dot";
  btn.appendChild(dot);

  const textWrap = document.createElement("span");
  textWrap.className = "dc3d-pin-text";
  const t = document.createElement("span");
  t.className = "dc3d-pin-title";
  t.textContent = title;
  const s = document.createElement("span");
  s.className = "dc3d-pin-sub";
  s.textContent = subtitle;
  textWrap.appendChild(t);
  textWrap.appendChild(s);
  btn.appendChild(textWrap);

  return { root: btn, subEl: s, dotEl: dot };
}

export function DataCenter3DScene({
  racks,
  selectedRackId,
  onSelectRack,
  activeHour,
  timestamp,
  ciValue,
  ptfTry,
  transformerLoadPct,
  ankaraTempC,
  theme,
  onSwitchTo2D,
  className,
}: DataCenter3DSceneProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [cameraPreset, setCameraPreset] = React.useState<CameraPresetId>("overview");
  const [showPins, setShowPins] = React.useState<boolean>(true);
  const [hoveredRackId, setHoveredRackId] = React.useState<string | null>(null);
  const [webglError, setWebglError] = React.useState<boolean>(false);

  const totalItKw = racks.reduce((s, r) => s + r.currentKw, 0);
  const hourOfDay = timestamp ? new Date(timestamp).getHours() : activeHour % 24;
  const diurnalTempOffset = Math.sin(((hourOfDay - 9) / 24) * Math.PI * 2) * 4.5;
  const effectiveAmbient = Math.round((ankaraTempC + diurnalTempOffset) * 10) / 10;
  const coolingHeatKw = Math.round(totalItKw * 0.96);

  const liveRef = React.useRef({
    racks,
    selectedRackId,
    ciValue,
    ptfTry,
    transformerLoadPct,
    coolingHeatKw,
    effectiveAmbient,
    hourOfDay,
    theme,
    showPins,
  });
  liveRef.current = {
    racks,
    selectedRackId,
    ciValue,
    ptfTry,
    transformerLoadPct,
    coolingHeatKw,
    effectiveAmbient,
    hourOfDay,
    theme,
    showPins,
  };

  const targetCamRef = React.useRef({
    pos: new THREE.Vector3(...CAMERA_PRESETS.overview.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.overview.target),
    lerping: false,
  });

  const onSelectRackRef = React.useRef(onSelectRack);
  onSelectRackRef.current = onSelectRack;

  const applyCameraPreset = React.useCallback((id: CameraPresetId) => {
    setCameraPreset(id);
    const p = CAMERA_PRESETS[id];
    targetCamRef.current = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
      lerping: true,
    };
  }, []);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglError(true);
      return;
    }

    const initW = container.clientWidth || 1200;
    const initH = Math.max(container.clientHeight || 640, 1);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initW, initH);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // 3D Spatial Label Overlay Renderer (CSS2DRenderer)
    const labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(initW, initH);
    labelRenderer.domElement.style.position = "absolute";
    labelRenderer.domElement.style.top = "0";
    labelRenderer.domElement.style.left = "0";
    labelRenderer.domElement.style.pointerEvents = "none";
    container.appendChild(labelRenderer.domElement);

    const scene = new THREE.Scene();
    const isInitDark = liveRef.current.theme === "dark";
    scene.background = new THREE.Color(isInitDark ? 0x0d1117 : 0xdbe0d8);
    scene.fog = new THREE.Fog(isInitDark ? 0x0d1117 : 0xdbe0d8, 44, 96);

    // REALISTIC IBL ENVIRONMENT MAP (makes brushed steel, copper & glass shine!)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = isInitDark ? 0.55 : 0.72;

    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.1, 140);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.minDistance = 4.0;
    controls.maxDistance = 28;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.addEventListener("start", () => {
      targetCamRef.current.lerping = false;
    });

    // =========================================================================
    // LIGHTING: Crisp Studio Hemisphere + Moving Diurnal Sun + Rim (Zero Washout)
    // =========================================================================
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x8d959e, 0.52);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff5e4, 1.38);
    sunLight.position.set(8, 14, 11);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 46;
    sunLight.shadow.camera.left = -15;
    sunLight.shadow.camera.right = 15;
    sunLight.shadow.camera.top = 11;
    sunLight.shadow.camera.bottom = -11;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xbfdbfe, 0.38);
    fillLight.position.set(-12, 8, 6);
    scene.add(fillLight);

    // =========================================================================
    // 1. ARCHITECTURAL STUDIO FLOOR, CONCRETE CUTAWAY WALL & ROOF TRUSSES
    // =========================================================================
    const floorTexLight = createRaisedFloorTextures(false);
    const floorTexDark = createRaisedFloorTextures(true);
    const wallTexLight = createConcreteWallTexture(false);
    const wallTexDark = createConcreteWallTexture(true);
    const perfTex = createPerforatedMetalTexture();

    // Infinite seamless studio ground (darker warm stone so the facility pops!)
    const studioGroundMat = new THREE.MeshStandardMaterial({
      color: isInitDark ? 0x0f141c : 0xcbd0c8,
      roughness: 0.92,
      metalness: 0.0,
    });
    const studioGround = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), studioGroundMat);
    studioGround.rotation.x = -Math.PI / 2;
    studioGround.position.y = -0.52;
    studioGround.receiveShadow = true;
    scene.add(studioGround);

    // Heavy Structural Concrete Foundation Slab
    const slabMat = new THREE.MeshStandardMaterial({
      color: isInitDark ? 0x1a202b : 0xaeb3aa,
      roughness: 0.88,
      metalness: 0.05,
    });
    const baseSlab = new THREE.Mesh(new RoundedBoxGeometry(20.6, 0.16, 7.6, 2, 0.03), slabMat);
    baseSlab.position.set(0.2, -0.44, -0.2);
    baseSlab.receiveShadow = true;
    scene.add(baseSlab);

    // Anti-Static Raised Access-Floor Deck (recessed at front Z to expose liquid plenum!)
    const raisedFloorMat = new THREE.MeshStandardMaterial({
      map: isInitDark ? floorTexDark.map : floorTexLight.map,
      bumpMap: isInitDark ? floorTexDark.bumpMap : floorTexLight.bumpMap,
      bumpScale: 0.015,
      roughness: 0.52,
      metalness: 0.12,
    });
    const raisedDeck = new THREE.Mesh(new RoundedBoxGeometry(20.4, 0.09, 6.4, 2, 0.02), raisedFloorMat);
    raisedDeck.position.set(0.2, -0.045, -0.65);
    raisedDeck.receiveShadow = true;
    raisedDeck.castShadow = true;
    scene.add(raisedDeck);

    // Underfloor Pedestal Support Posts visible in Front Cutaway Plenum
    const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.8 });
    for (let px = -9.2; px <= 9.6; px += 2.35) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 8), pedestalMat);
      post.position.set(px, -0.22, 2.48);
      scene.add(post);
    }

    // Architectural Cutaway Glass Front Skirt along Raised-Floor Plenum
    const plenumGlass = new THREE.Mesh(
      new THREE.BoxGeometry(20.4, 0.38, 0.04),
      new THREE.MeshPhysicalMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.18,
        roughness: 0.06,
        metalness: 0.08,
        transmission: 0.25,
      })
    );
    plenumGlass.position.set(0.2, -0.19, 3.15);
    scene.add(plenumGlass);

    // Architectural Board-Formed Concrete Back Cutaway Wall (behind Server Hall)
    const backWallMat = new THREE.MeshStandardMaterial({
      map: isInitDark ? wallTexDark : wallTexLight,
      roughness: 0.85,
      metalness: 0.05,
    });
    const backWall = new THREE.Mesh(new RoundedBoxGeometry(11.6, 4.35, 0.26, 2, 0.03), backWallMat);
    backWall.position.set(0.5, 2.15, -3.55);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    scene.add(backWall);

    // Architectural Structural Steel I-Beam Columns & Overhead Roof Trusses
    const steelBeamMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.35,
      metalness: 0.78,
    });
    [-4.8, -1.2, 2.6, 5.7].forEach((bx) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.3, 0.22), steelBeamMat);
      col.position.set(bx, 2.15, -3.32);
      col.castShadow = true;
      scene.add(col);

      // Cantilevered Cutaway Roof Beam extending forward over the racks
      const truss = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 5.2), steelBeamMat);
      truss.position.set(bx, 4.24, -0.82);
      truss.castShadow = true;
      scene.add(truss);
    });

    // Overhead Architectural Linear LED Light Fixtures suspended from trusses
    const ceilingLightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf8fafc,
      emissiveIntensity: 1.05,
      roughness: 0.2,
    });
    [-2.7, 0.9, 4.0].forEach((lx) => {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.14), steelBeamMat);
      housing.position.set(lx, 4.12, 0.65);
      scene.add(housing);
      const diffuser = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.03, 0.1), ceilingLightMat);
      diffuser.position.set(lx, 4.08, 0.65);
      scene.add(diffuser);
    });

    // Translucent Glass Cold-Aisle Containment Canopy & Side Partitions framing the Server Pods
    const containmentGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.14,
      roughness: 0.05,
      metalness: 0.1,
    });
    const aluFrameMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.26,
      metalness: 0.88,
    });
    const canopyGlass = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.04, 1.65), containmentGlassMat);
    canopyGlass.position.set(0.45, 2.92, 1.15);
    scene.add(canopyGlass);

    // Aluminum containment rails
    [-4.35, 5.25].forEach((cx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.92, 0.06), aluFrameMat);
      post.position.set(cx, 1.46, 1.95);
      scene.add(post);
      const sidePane = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.86, 1.6), containmentGlassMat);
      sidePane.position.set(cx, 1.45, 1.15);
      scene.add(sidePane);
    });
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(9.68, 0.06, 0.06), aluFrameMat);
    topRail.position.set(0.45, 2.92, 1.95);
    scene.add(topRail);

    // Subtle Pod Zone Accent Trim Bars flush with floor
    const addZoneTrim = (x: number, w: number, hex: number) => {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.015, 0.08),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.4, metalness: 0.3 })
      );
      trim.position.set(x, 0.008, 0.72);
      scene.add(trim);
    };
    addZoneTrim(-2.65, 3.15, 0x64748b); // Pod A
    addZoneTrim(0.85, 3.4, 0x059669);   // Pod B NVL72
    addZoneTrim(3.95, 2.05, 0x0284c7);  // Pod C

    // =========================================================================
    // 2. LEFT SUBSTATION YARD: LATTICE PYLON + CATENARY CABLES + TRANSFORMER
    // =========================================================================
    const pylon = buildTransmissionPylon();
    pylon.position.set(-9.0, 0, -0.35);
    scene.add(pylon);

    const substation = buildSubstationTransformer();
    substation.group.position.set(-6.5, 0, -0.35);
    scene.add(substation.group);

    // 3 Sagging Catenary High-Voltage Conductors from Pylon Insulators to Transformer Bushings
    const hvCableMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 });
    substation.bushingTips.forEach((tip, idx) => {
      const start = new THREE.Vector3(-9.0, 3.24, -0.35 + (idx - 1) * 0.85);
      const end = tip.clone().add(new THREE.Vector3(-6.5, 0, -0.35));
      const mid = start.clone().lerp(end, 0.5);
      mid.y -= 0.38;
      const { mesh } = buildCurvedPipe([start, mid, end], 0.022, hvCableMat, 20);
      scene.add(mesh);
    });

    // =========================================================================
    // 3. OVERHEAD 400V COPPER/ALUMINUM BUSWAY + LUMINOUS ENERGY FLOW BEADS
    // =========================================================================
    const buswayY = 3.45;
    const buswayMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.72,
    });
    const buswayPoints = [
      new THREE.Vector3(-5.55, 2.15, -0.35),
      new THREE.Vector3(-5.55, buswayY, -0.35),
      new THREE.Vector3(-4.5, buswayY, -0.35),
      new THREE.Vector3(4.5, buswayY, -0.35),
    ];
    const buswayPipe = buildCurvedPipe(buswayPoints, 0.075, buswayMat, 48);
    scene.add(buswayPipe.mesh);

    // Structural aluminum busway carrier rail above conductor
    const busCarrier = new THREE.Mesh(new THREE.BoxGeometry(10.1, 0.09, 0.22), aluFrameMat);
    busCarrier.position.set(-0.35, buswayY + 0.1, -0.35);
    busCarrier.castShadow = true;
    scene.add(busCarrier);

    // Flowing Glowing Energy Pulse Tracers along Overhead Busway Curve
    const powerBeadMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.8,
      roughness: 0.1,
    });
    const powerBeads: THREE.Mesh[] = [];
    for (let i = 0; i < 14; i++) {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), powerBeadMat);
      scene.add(bead);
      powerBeads.push(bead);
    }

    // =========================================================================
    // 4. 8 HIGH-DETAIL 3D 42U AI SERVER RACKS (PERFORATED STEEL + NVLINK SPINE)
    // =========================================================================
    const rackLayout: Record<string, { x: number; h: number; w: number; d: number; isNvl72: boolean }> = {
      "A-01": { x: -3.65, h: 2.38, w: 0.78, d: 1.32, isNvl72: false },
      "A-02": { x: -2.65, h: 2.38, w: 0.78, d: 1.32, isNvl72: false },
      "A-03": { x: -1.65, h: 2.38, w: 0.78, d: 1.32, isNvl72: false },
      "B-01": { x: -0.25, h: 2.72, w: 0.9, d: 1.44, isNvl72: true },
      "B-02": { x: 0.85, h: 2.72, w: 0.9, d: 1.44, isNvl72: true },
      "B-03": { x: 1.95, h: 2.72, w: 0.9, d: 1.44, isNvl72: true },
      "C-01": { x: 3.4, h: 2.38, w: 0.78, d: 1.32, isNvl72: false },
      "C-02": { x: 4.4, h: 2.38, w: 0.78, d: 1.32, isNvl72: false },
    };

    const rackBodyMat = new THREE.MeshStandardMaterial({
      color: 0x262e3a,
      map: perfTex.map,
      bumpMap: perfTex.bumpMap,
      bumpScale: 0.012,
      roughness: 0.38,
      metalness: 0.68,
    });
    const darkInteriorMat = new THREE.MeshStandardMaterial({ color: 0x10151e, roughness: 0.7, metalness: 0.35 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xc97d42, roughness: 0.24, metalness: 0.92 });
    const trayChassisMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.32, metalness: 0.78 });

    const rackHandles: Rack3DHandle[] = [];
    const hitMeshes: THREE.Mesh[] = [];

    Object.entries(rackLayout).forEach(([id, cfg]) => {
      const g = new THREE.Group();
      g.position.set(cfg.x, 0, -0.35);
      scene.add(g);

      // Chamfered 42U Brushed Steel Cabinet Shell
      const body = new THREE.Mesh(new RoundedBoxGeometry(cfg.w, cfg.h, cfg.d, 3, 0.035), rackBodyMat);
      body.position.y = cfg.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      // Brushed Aluminum Front Mounting Rails (Left & Right vertical trim)
      [-cfg.w / 2 + 0.035, cfg.w / 2 - 0.035].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, cfg.h - 0.14, 0.06), aluFrameMat);
        rail.position.set(rx, cfg.h / 2, cfg.d / 2 - 0.01);
        g.add(rail);
      });

      // Recessed Front Server Bay
      const bay = new THREE.Mesh(new THREE.BoxGeometry(cfg.w - 0.14, cfg.h - 0.26, 0.08), darkInteriorMat);
      bay.position.set(0, cfg.h / 2, cfg.d / 2 - 0.015);
      g.add(bay);

      // Individual 3D Compute Trays (14 on NVL72 with copper NVLink spine, 10 on A/C!)
      const traySlots = cfg.isNvl72 ? 14 : 10;
      const trayLedMats: THREE.MeshStandardMaterial[] = [];
      const usableH = cfg.h - 0.46;

      for (let t = 0; t < traySlots; t++) {
        const ty = 0.25 + (t / (traySlots - 1)) * usableH;

        // Center Brushed Copper NVLink 5.0 Spine on Pod B NVL72!
        if (cfg.isNvl72 && (t === 6 || t === 7)) {
          if (t === 6) {
            const spineBlock = new THREE.Mesh(new RoundedBoxGeometry(cfg.w - 0.16, 0.2, 0.08, 2, 0.015), copperMat);
            spineBlock.position.set(0, ty + 0.08, cfg.d / 2 + 0.02);
            g.add(spineBlock);
            // Micro copper cable loops flanking spine
            for (const sx of [-0.22, -0.08, 0.08, 0.22]) {
              const cableLoop = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.01, 6, 12, Math.PI), copperMat);
              cableLoop.position.set(sx, ty + 0.08, cfg.d / 2 + 0.055);
              cableLoop.rotation.y = Math.PI / 2;
              g.add(cableLoop);
            }
          }
          continue;
        }

        // Physical Steel Server Blade Faceplate
        const blade = new THREE.Mesh(new THREE.BoxGeometry(cfg.w - 0.18, 0.085, 0.05), trayChassisMat);
        blade.position.set(0, ty, cfg.d / 2 + 0.01);
        g.add(blade);

        // Silver Quick-Release Handle Ears
        [-cfg.w / 2 + 0.12, cfg.w / 2 - 0.12].forEach((ex) => {
          const ear = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.06, 0.03), aluFrameMat);
          ear.position.set(ex, ty, cfg.d / 2 + 0.035);
          g.add(ear);
        });

        // Pinpoint Luminous Status LED Bar (selectively blooms when > 1.0!)
        const ledMat = new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x10b981,
          emissiveIntensity: 1.4,
          roughness: 0.15,
        });
        const led = new THREE.Mesh(new THREE.BoxGeometry(cfg.w - 0.34, 0.022, 0.025), ledMat);
        led.position.set(0, ty, cfg.d / 2 + 0.036);
        g.add(led);
        trayLedMats.push(ledMat);
      }

      // Smoked Translucent Glass Front Door Frame + Vertical Stainless Handle
      const doorGlass = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w - 0.06, cfg.h - 0.1, 0.018),
        new THREE.MeshPhysicalMaterial({
          color: 0x1e293b,
          transparent: true,
          opacity: 0.22,
          roughness: 0.06,
          metalness: 0.15,
        })
      );
      doorGlass.position.set(0, cfg.h / 2, cfg.d / 2 + 0.055);
      g.add(doorGlass);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), aluFrameMat);
      handle.position.set(cfg.w / 2 - 0.07, cfg.h * 0.52, cfg.d / 2 + 0.085);
      g.add(handle);

      // Roof Status Beacon Bar + Busway Tap-Off Breaker Box
      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 1.5,
        roughness: 0.15,
      });
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(cfg.w - 0.14, 0.045, 0.06), beaconMat);
      beacon.position.set(0, cfg.h - 0.04, cfg.d / 2 + 0.02);
      g.add(beacon);

      const tapBox = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.14, 0.24, 2, 0.02), trayChassisMat);
      tapBox.position.set(0, buswayY - 0.08, 0);
      g.add(tapBox);

      // Overhead Busway Power Drop Cable
      const dropMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.55,
        roughness: 0.3,
        metalness: 0.6,
      });
      const dropLen = buswayY - 0.14 - cfg.h;
      const dropCable = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, dropLen, 10), dropMat);
      dropCable.position.set(0, cfg.h + dropLen / 2, 0);
      g.add(dropCable);

      // Rear Vertical Liquid Cooling Manifolds (Curving cleanly into Raised Floor!)
      const coldPipeMat = new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x0284c7,
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.65,
      });
      const hotPipeMat = new THREE.MeshStandardMaterial({
        color: 0xd97706,
        emissive: 0xd97706,
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.65,
      });

      const coldRiser = buildCurvedPipe(
        [
          new THREE.Vector3(-cfg.w * 0.28, cfg.h - 0.22, -cfg.d / 2 - 0.06),
          new THREE.Vector3(-cfg.w * 0.28, 0.15, -cfg.d / 2 - 0.06),
          new THREE.Vector3(-cfg.w * 0.28, -0.22, 0.2),
        ],
        0.026,
        coldPipeMat,
        16
      );
      g.add(coldRiser.mesh);

      const hotRiser = buildCurvedPipe(
        [
          new THREE.Vector3(cfg.w * 0.28, cfg.h - 0.22, -cfg.d / 2 - 0.06),
          new THREE.Vector3(cfg.w * 0.28, 0.15, -cfg.d / 2 - 0.06),
          new THREE.Vector3(cfg.w * 0.28, -0.22, 0.4),
        ],
        0.026,
        hotPipeMat,
        16
      );
      g.add(hotRiser.mesh);

      // Crisp Floor Selection Bracket Ring
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 4), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.rotation.z = Math.PI / 4;
      ring.position.y = 0.022;
      g.add(ring);

      // Invisible Raycast Hit Box
      const hitBox = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w + 0.14, cfg.h + 0.1, cfg.d + 0.16),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitBox.position.y = cfg.h / 2;
      hitBox.userData.rackId = id;
      g.add(hitBox);
      hitMeshes.push(hitBox);

      rackHandles.push({
        id,
        group: g,
        trayLedMats,
        beaconMat,
        dropMat,
        ringMat,
        coldPipeMat,
        hotPipeMat,
      });
    });

    // =========================================================================
    // 5. UNDERFLOOR CURVED LIQUID COOLING MANIFOLDS + FLOW TRACERS
    // =========================================================================
    const mainColdMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.22,
      metalness: 0.65,
      transparent: true,
      opacity: 0.85,
    });
    const mainHotMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.22,
      metalness: 0.65,
      transparent: true,
      opacity: 0.85,
    });

    const coldMainPipe = buildCurvedPipe(
      [
        new THREE.Vector3(6.0, 0.3, 0.4),
        new THREE.Vector3(6.0, -0.24, 2.7),
        new THREE.Vector3(-4.0, -0.24, 2.7),
      ],
      0.062,
      mainColdMat,
      36
    );
    scene.add(coldMainPipe.mesh);

    const hotMainPipe = buildCurvedPipe(
      [
        new THREE.Vector3(-4.0, -0.24, 2.95),
        new THREE.Vector3(6.35, -0.24, 2.95),
        new THREE.Vector3(6.35, 0.3, 0.4),
      ],
      0.062,
      mainHotMat,
      36
    );
    scene.add(hotMainPipe.mesh);

    const coldBeadMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.5,
    });
    const hotBeadMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
    });
    const coldBeads: THREE.Mesh[] = [];
    const hotBeads: THREE.Mesh[] = [];
    for (let i = 0; i < 12; i++) {
      const cb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), coldBeadMat);
      scene.add(cb);
      coldBeads.push(cb);
      const hb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), hotBeadMat);
      scene.add(hb);
      hotBeads.push(hb);
    }

    // =========================================================================
    // 6. RIGHT COOLING YARD: STAINLESS CDU + V-BANK 4-FAN DRY-COOLER
    // =========================================================================
    const cduUnit = buildCDUUnit();
    cduUnit.position.set(6.2, 0, -0.35);
    scene.add(cduUnit);

    const dryCooler = buildDryCoolerUnit();
    dryCooler.group.position.set(8.65, 0, -0.35);
    scene.add(dryCooler.group);

    // Overhead Pipe Bridges connecting CDU to V-Bank Dry-Cooler
    const bridgeHot = buildCurvedPipe(
      [
        new THREE.Vector3(6.65, 1.95, -0.7),
        new THREE.Vector3(7.45, 2.1, -0.7),
        new THREE.Vector3(7.8, 1.65, -0.7),
      ],
      0.055,
      mainHotMat,
      16
    );
    scene.add(bridgeHot.mesh);

    const bridgeCold = buildCurvedPipe(
      [
        new THREE.Vector3(7.8, 0.95, 0.05),
        new THREE.Vector3(7.3, 0.8, 0.05),
        new THREE.Vector3(6.65, 0.85, 0.05),
      ],
      0.055,
      mainColdMat,
      16
    );
    scene.add(bridgeCold.mesh);

    // =========================================================================
    // 7. 3D SPATIAL FLOATING CALLOUT PINS (CSS2DObject)
    // =========================================================================
    const pinsGroup = new THREE.Group();
    scene.add(pinsGroup);

    const txPin = createPinElement("TEİAŞ 34.5 kV · Trafo", "Yük %82", () => applyCameraPreset("substation"));
    const txPinObj = new CSS2DObject(txPin.root);
    txPinObj.position.set(-6.4, 3.15, -0.35);
    pinsGroup.add(txPinObj);

    const podAPin = createPinElement("POD A · Inference", "%40 Sabit · 214 kW", () => {
      onSelectRackRef.current("A-01");
      applyCameraPreset("aisle");
    });
    const podAPinObj = new CSS2DObject(podAPin.root);
    podAPinObj.position.set(-2.65, 3.12, -0.35);
    pinsGroup.add(podAPinObj);

    const podBPin = createPinElement("POD B · NVIDIA NVL72", "3×120 kW · AKTİF", () => {
      onSelectRackRef.current("B-01");
      applyCameraPreset("racks");
    });
    const podBPinObj = new CSS2DObject(podBPin.root);
    podBPinObj.position.set(0.85, 3.22, -0.35);
    pinsGroup.add(podBPinObj);

    const podCPin = createPinElement("POD C · Batch & ETL", "%25 · 24s Esnek", () => {
      onSelectRackRef.current("C-01");
      applyCameraPreset("racks");
    });
    const podCPinObj = new CSS2DObject(podCPin.root);
    podCPinObj.position.set(3.9, 3.12, -0.35);
    pinsGroup.add(podCPinObj);

    const coolPin = createPinElement("CDU & Kuru Soğutucu", "566 kW · Net-0 Su", () =>
      applyCameraPreset("cooling")
    );
    const coolPinObj = new CSS2DObject(coolPin.root);
    coolPinObj.position.set(7.55, 3.15, -0.35);
    pinsGroup.add(coolPinObj);

    // =========================================================================
    // 8. RAYCASTING (HOVER & CLICK ANY 3D CABINET)
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const getHitRackId = (ev: PointerEvent): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      return hits.length > 0 ? (hits[0].object.userData.rackId as string) : null;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const hit = getHitRackId(ev);
      renderer.domElement.style.cursor = hit ? "pointer" : "grab";
      setHoveredRackId(hit);
    };
    const onPointerDown = (ev: PointerEvent) => {
      downPos = { x: ev.clientX, y: ev.clientY };
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y) > 6) return;
      const hit = getHitRackId(ev);
      if (hit) onSelectRackRef.current(hit);
    };

    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const resizeObs = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      labelRenderer.setSize(w, h);
    });
    resizeObs.observe(container);

    // =========================================================================
    // 9. 60 FPS PHOTOREALISTIC ANIMATION LOOP (NATIVE MSAA + IBL, ZERO WASHOUT)
    // =========================================================================
    const clock = new THREE.Clock();
    let lastDark = isInitDark;
    let rafId = 0;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const st = liveRef.current;

      // Theme switching (swap floor/wall procedural textures & studio lighting cleanly)
      const isDark = st.theme === "dark";
      if (isDark !== lastDark) {
        lastDark = isDark;
        raisedFloorMat.map = isDark ? floorTexDark.map : floorTexLight.map;
        raisedFloorMat.bumpMap = isDark ? floorTexDark.bumpMap : floorTexLight.bumpMap;
        raisedFloorMat.needsUpdate = true;
        backWallMat.map = isDark ? wallTexDark : wallTexLight;
        backWallMat.needsUpdate = true;
        scene.environmentIntensity = isDark ? 0.55 : 0.72;
      }

      const bgTarget = new THREE.Color(isDark ? 0x0d1117 : 0xdbe0d8);
      (scene.background as THREE.Color).lerp(bgTarget, 0.1);
      if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(scene.background as THREE.Color);
      studioGroundMat.color.lerp(new THREE.Color(isDark ? 0x0f141c : 0xcbd0c8), 0.1);
      slabMat.color.lerp(new THREE.Color(isDark ? 0x1a202b : 0xaeb3aa), 0.1);

      // Diurnal Sunlight Angle & Warmth Tracking Real Hour of Day
      const isDay = st.hourOfDay >= 7 && st.hourOfDay <= 17;
      const sunProg = isDay ? (st.hourOfDay - 7) / 10 : 0.5;
      sunLight.position.lerp(
        new THREE.Vector3(isDay ? -12 + sunProg * 24 : -7, isDay ? 9 + Math.sin(sunProg * Math.PI) * 9 : 10, 11),
        0.05
      );
      sunLight.intensity += ((isDay ? 1.38 : 0.85) - sunLight.intensity) * 0.05;
      sunLight.color.lerp(new THREE.Color(isDay ? 0xfff5e4 : 0xa8c7f0), 0.05);

      // Damped Camera Preset Transitions
      if (targetCamRef.current.lerping) {
        camera.position.lerp(targetCamRef.current.pos, 0.075);
        controls.target.lerp(targetCamRef.current.target, 0.075);
        if (camera.position.distanceTo(targetCamRef.current.pos) < 0.05) {
          targetCamRef.current.lerping = false;
        }
      }
      controls.update();

      // Transformer Load & Busway Telemetry
      const overloaded = st.transformerLoadPct > 85;
      const expensive = st.ptfTry >= 2850;
      const clean = st.ciValue <= 415;
      const busHex = overloaded ? 0xef4444 : expensive ? 0xf59e0b : clean ? 0x10b981 : 0x0ea5e9;

      const txFrac = Math.min(1, Math.max(0.08, st.transformerLoadPct / 100));
      substation.loadFill.scale.y += (txFrac - substation.loadFill.scale.y) * 0.12;
      substation.loadFill.position.y = 0.45 + (substation.loadFill.scale.y * 1.34) / 2;
      substation.loadFillMat.color.setHex(busHex);
      substation.loadFillMat.emissive.setHex(busHex);
      substation.loadFillMat.emissiveIntensity = overloaded ? 1.4 + Math.sin(elapsed * 8) * 0.6 : 1.15;

      buswayMat.color.setHex(busHex);
      buswayMat.emissive.setHex(busHex);
      powerBeadMat.color.setHex(busHex);
      powerBeadMat.emissive.setHex(busHex);

      // Move Overhead Busway Energy Pulses along the curved Tube path
      const pSpeed = overloaded ? 0.36 : 0.18;
      powerBeads.forEach((b, i) => {
        const u = (elapsed * pSpeed + i / powerBeads.length) % 1;
        buswayPipe.curve.getPointAt(u, b.position);
      });

      // Move Underfloor Blue Cold & Amber Hot Coolant Tracers along Curved Manifolds
      const cSpeed = 0.11 + (st.coolingHeatKw / 800) * 0.16;
      coldBeads.forEach((b, i) => {
        const u = (elapsed * cSpeed + i / coldBeads.length) % 1;
        coldMainPipe.curve.getPointAt(u, b.position);
      });
      hotBeads.forEach((b, i) => {
        const u = (elapsed * cSpeed + i / hotBeads.length) % 1;
        hotMainPipe.curve.getPointAt(u, b.position);
      });

      // Spin 4 Multi-Blade Dry-Cooler Axial Fans proportional to Thermal Heat!
      const fanSpeed = 2.6 + (st.coolingHeatKw / 650) * 8.2;
      dryCooler.fanRotors.forEach((r, idx) => {
        r.rotation.y += fanSpeed * dt * (idx % 2 === 0 ? 1 : -1);
      });

      // Sync All 8 3D Cabinets & 3D Floating Spatial Pins
      const rackMap = new Map(st.racks.map((r) => [r.id, r]));
      rackHandles.forEach((h) => {
        const r = rackMap.get(h.id);
        if (!r) return;
        const vis = stateVisuals(r.state);
        const litCount = Math.max(1, Math.round(h.trayLedMats.length * vis.activeFrac));
        const isSel = h.id === st.selectedRackId;

        h.beaconMat.color.setHex(vis.color);
        h.beaconMat.emissive.setHex(vis.emissive);
        h.beaconMat.emissiveIntensity = r.state === "overload" ? 1.5 + Math.sin(elapsed * 9) * 0.7 : vis.ledIntensity;

        h.dropMat.color.setHex(vis.color);
        h.dropMat.emissive.setHex(vis.emissive);
        h.dropMat.emissiveIntensity = r.state === "standby" ? 0.05 : 0.6;

        h.trayLedMats.forEach((m, idx) => {
          if (idx < litCount) {
            m.color.setHex(vis.color);
            m.emissive.setHex(vis.emissive);
            const wave = r.state === "active" ? Math.sin(elapsed * 3.4 + idx * 0.55) * 0.28 : 0;
            m.emissiveIntensity = vis.ledIntensity + wave;
          } else {
            m.color.setHex(0x334155);
            m.emissive.setHex(0x0f172a);
            m.emissiveIntensity = 0.04;
          }
        });

        h.coldPipeMat.emissiveIntensity = r.state === "standby" ? 0.08 : 0.45;
        h.hotPipeMat.emissiveIntensity = r.state === "overload" ? 0.9 : r.state === "active" ? 0.48 : 0.08;

        h.ringMat.color.setHex(isDark ? 0xf8fafc : 0x0f172a);
        h.ringMat.opacity += ((isSel ? 0.9 : 0.0) - h.ringMat.opacity) * 0.18;
        h.group.position.y += ((isSel ? 0.05 : 0.0) - h.group.position.y) * 0.14;
      });

      // Live text updates on 3D Floating Spatial Pins
      pinsGroup.visible = st.showPins;
      labelRenderer.domElement.style.display = st.showPins ? "block" : "none";
      const podB0 = rackMap.get("B-01");
      const podBVis = stateVisuals(podB0?.state ?? "active");
      const podBKw = (rackMap.get("B-01")?.currentKw ?? 0) + (rackMap.get("B-02")?.currentKw ?? 0) + (rackMap.get("B-03")?.currentKw ?? 0);
      const podCKw = (rackMap.get("C-01")?.currentKw ?? 0) + (rackMap.get("C-02")?.currentKw ?? 0);

      txPin.subEl.textContent = `Yük %${Math.round(st.transformerLoadPct)} · ${Math.round(st.ptfTry).toLocaleString("tr-TR")} TL`;
      txPin.dotEl.style.backgroundColor = overloaded ? "#ef4444" : expensive ? "#f59e0b" : "#10b981";

      podBPin.subEl.textContent = `${podBKw} kW · ${podBVis.label}`;
      podBPin.dotEl.style.backgroundColor = `#${podBVis.color.toString(16).padStart(6, "0")}`;

      podCPin.subEl.textContent = `${podCKw} kW · 24s Esnek`;
      podCPin.dotEl.style.backgroundColor = podCKw > 30 ? "#0ea5e9" : "#64748b";

      coolPin.subEl.textContent = `${st.coolingHeatKw} kW Isı · ${st.effectiveAmbient.toFixed(1)}°C`;
      coolPin.dotEl.style.backgroundColor = "#0284c7";

      renderer.render(scene, camera);
      if (st.showPins) {
        labelRenderer.render(scene, camera);
      }
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      envRT.dispose();
      pmrem.dispose();
      floorTexLight.map.dispose();
      floorTexLight.bumpMap.dispose();
      floorTexDark.map.dispose();
      floorTexDark.bumpMap.dispose();
      wallTexLight.dispose();
      wallTexDark.dispose();
      perfTex.map.dispose();
      perfTex.bumpMap.dispose();
      renderer.dispose();
    };
  }, [applyCameraPreset]);

  const hoveredRack = hoveredRackId ? racks.find((r) => r.id === hoveredRackId) : null;

  return (
    <div className={cn("relative w-full h-full overflow-hidden", className)}>
      {webglError ? (
        <div className="h-full flex flex-col items-center justify-center gap-3 p-8 text-center bg-[var(--surface-subtle)]">
          <Box className="h-9 w-9 text-[var(--muted)]" />
          <p className="text-sm font-medium text-[var(--ink)]">Bu tarayıcıda 3D WebGL hızlandırma devre dışı.</p>
          <button
            type="button"
            onClick={onSwitchTo2D}
            className="rounded-lg bg-[var(--ink)] text-[var(--surface)] px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            2D Mimari Kesite Geç
          </button>
        </div>
      ) : (
        <div ref={containerRef} className="relative w-full h-full" />
      )}

      {/* Centered Horizontal Camera Angle Bar Above Bottom Dock (Zero Obstruction of Left Pylon/Transformer!) */}
      <div className="absolute left-1/2 -translate-x-1/2 bottom-[122px] z-20 hidden sm:flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur-md p-1 shadow-sm">
        <span className="px-2 text-[10px] font-mono-num font-bold uppercase tracking-wider text-[var(--muted)] inline-flex items-center gap-1">
          <Camera className="h-3 w-3" /> Açı
        </span>
        {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => applyCameraPreset(id)}
            className={cn(
              "px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap",
              cameraPreset === id
                ? "bg-[var(--ink)] text-[var(--surface)] shadow-xs"
                : "text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
            )}
          >
            {CAMERA_PRESETS[id].label}
          </button>
        ))}
        <div className="mx-0.5 h-4 w-px bg-[var(--border)]" />
        <button
          type="button"
          onClick={() => setShowPins((s) => !s)}
          title={showPins ? "3D etiketleri gizle" : "3D etiketleri göster"}
          className="px-2 py-1 rounded-lg text-[11px] font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
        >
          {showPins ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          <span className="hidden lg:inline">{showPins ? "Etiketler" : "Gizli"}</span>
        </button>
        <button
          type="button"
          onClick={() => applyCameraPreset("overview")}
          title="Kamerayı sıfırla"
          className="p-1 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Hover Tooltip Floating Above Camera Bar */}
      <AnimatePresence>
        {hoveredRack && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[168px] z-20 rounded-xl border border-[var(--ink)]/20 bg-[var(--surface)]/95 backdrop-blur-md px-3.5 py-2 shadow-md text-xs flex items-center gap-3"
          >
            <div>
              <div className="font-mono-num font-bold text-[var(--ink)]">
                Kabin {hoveredRack.id} · {hoveredRack.model}
              </div>
              <div className="text-[11px] text-[var(--muted)]">
                {hoveredRack.workloadName} · <strong className="font-mono-num text-[var(--ink)]">{hoveredRack.currentKw} kW</strong> · Tıklayıp 42U kesiti aç
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle Orbit Hint Badge (Bottom-Right above dock) */}
      <div className="pointer-events-none hidden xl:flex absolute right-4 bottom-[126px] z-10 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)]/85 backdrop-blur-sm px-2.5 py-1 text-[10px] font-mono-num text-[var(--muted)]">
        <MousePointerClick className="h-3 w-3 text-[var(--accent)]" />
        360° Sürükle · Tekerlek · Kabine Tıkla
      </div>
    </div>
  );
}
