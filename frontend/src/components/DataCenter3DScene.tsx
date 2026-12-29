import * as React from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { AnimatePresence, motion } from "motion/react";
import { Box, Camera, Eye, EyeOff, MousePointerClick, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  buildCDUUnit,
  buildCurvedPipe,
  buildDryCoolerUnit,
  buildFireSuppressionBank,
  buildSafetyBollard,
  buildSubstationGuardrail,
  buildSubstationTransformer,
  buildTransmissionPylon,
  createColdAisleGrateTexture,
  createConcreteWallTexture,
  createContactShadowTexture,
  createOutdoorPadTexture,
  createRackFaceplateTextures,
  createRaisedFloorTextures,
  createStudioEnvironment,
} from "@/lib/datacenter3dAssets";
import type { RackState, SimulatedRack } from "./DataCenterFloor";

export type CameraPresetId = "overview" | "racks" | "aisle" | "substation" | "cooling";

export const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { label: "Genel Kampüs", pos: [-1.8, 6.5, 23.4], target: [-0.05, 1.35, -0.35] },
  racks: { label: "NVL72 Salonu", pos: [0.45, 2.55, 6.2], target: [0.45, 1.4, -0.35] },
  aisle: { label: "Soğuk Koridor", pos: [-4.2, 1.95, 4.1], target: [1.2, 1.35, -0.25] },
  substation: { label: "Trafo & Şebeke", pos: [-8.8, 3.8, 9.4], target: [-6.8, 1.45, -0.35] },
  cooling: { label: "CDU & Fanlar", pos: [9.2, 3.7, 8.3], target: [6.9, 1.35, -0.35] },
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
      return { color: 0x10b981, emissive: 0x059669, ledIntensity: 1.05, activeFrac: 1.0, label: "AKTİF" };
    case "checkpoint":
      return { color: 0xf59e0b, emissive: 0xd97706, ledIntensity: 0.95, activeFrac: 0.3, label: "CHECKPOINT" };
    case "overload":
      return { color: 0xef4444, emissive: 0xdc2626, ledIntensity: 1.4, activeFrac: 1.0, label: "PİK YÜK!" };
    default:
      return { color: 0x64748b, emissive: 0x1e293b, ledIntensity: 0.08, activeFrac: 0.1, label: "BEKLEMEDE" };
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
    renderer.toneMappingExposure = 1.02;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(initW, initH);
    labelRenderer.domElement.style.position = "absolute";
    labelRenderer.domElement.style.top = "0";
    labelRenderer.domElement.style.left = "0";
    labelRenderer.domElement.style.pointerEvents = "none";
    container.appendChild(labelRenderer.domElement);

    const scene = new THREE.Scene();
    const isInitDark = liveRef.current.theme === "dark";
    scene.background = new THREE.Color(isInitDark ? 0x0c1017 : 0xd8ddd6);
    scene.fog = new THREE.Fog(isInitDark ? 0x0c1017 : 0xd8ddd6, 48, 105);

    // Custom Architectural Studio Softbox HDRI Environment (Light + Dark cached)
    const envLight = createStudioEnvironment(renderer, false);
    const envDark = createStudioEnvironment(renderer, true);
    scene.environment = isInitDark ? envDark.texture : envLight.texture;
    scene.environmentIntensity = isInitDark ? 0.85 : 0.92;

    const camera = new THREE.PerspectiveCamera(32, initW / initH, 0.1, 160);
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.minDistance = 3.5;
    controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.addEventListener("start", () => {
      targetCamRef.current.lerping = false;
    });

    // =========================================================================
    // LIGHTING: Calibrated Architectural Studio 3-Point + Diurnal Sun Shadows
    // =========================================================================
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x7c848e, 0.48);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff5e4, 1.55);
    sunLight.position.set(9, 15, 11);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 48;
    sunLight.shadow.camera.left = -14;
    sunLight.shadow.camera.right = 14;
    sunLight.shadow.camera.top = 10;
    sunLight.shadow.camera.bottom = -10;
    sunLight.shadow.bias = -0.00035;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xc7e0ff, 0.42);
    rimLight.position.set(-12, 7, 5);
    scene.add(rimLight);

    // =========================================================================
    // PROCEDURAL PBR TEXTURES (ZERO EXTERNAL ASSETS, 100% OFFLINE)
    // =========================================================================
    const floorTexLight = createRaisedFloorTextures(false);
    const floorTexDark = createRaisedFloorTextures(true);
    const wallTexLight = createConcreteWallTexture(false);
    const wallTexDark = createConcreteWallTexture(true);
    const padTexLight = createOutdoorPadTexture(false);
    const padTexDark = createOutdoorPadTexture(true);
    const grateTex = createColdAisleGrateTexture();
    const contactTex = createContactShadowTexture();

    const nvl72Face = createRackFaceplateTextures("nvl72");
    const hgxFace = createRackFaceplateTextures("hgx");
    const batchFace = createRackFaceplateTextures("batch");

    const addContactShadow = (x: number, z: number, sx: number, sz: number, y = 0.006) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(sx, sz),
        new THREE.MeshBasicMaterial({
          map: contactTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.72,
        })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      scene.add(m);
    };

    // =========================================================================
    // 1. ARCHITECTURAL GROUND: OUTDOOR YARDS vs. INDOOR RAISED-FLOOR AI HALL
    // =========================================================================
    const studioGroundMat = new THREE.MeshStandardMaterial({
      color: isInitDark ? 0x0e131b : 0xc6cbc3,
      roughness: 0.92,
      metalness: 0.0,
    });
    const studioGround = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), studioGroundMat);
    studioGround.rotation.x = -Math.PI / 2;
    studioGround.position.y = -0.52;
    studioGround.receiveShadow = true;
    scene.add(studioGround);

    // Continuous Concrete Foundation Sub-Slab + Architectural Asphalt Apron Frame
    const asphaltMat = new THREE.MeshStandardMaterial({
      color: isInitDark ? 0x111722 : 0x8f968e,
      roughness: 0.94,
      metalness: 0.02,
    });
    const asphaltApron = new THREE.Mesh(new RoundedBoxGeometry(22.4, 0.08, 10.6, 2, 0.03), asphaltMat);
    asphaltApron.position.set(0.0, -0.49, -0.25);
    asphaltApron.receiveShadow = true;
    scene.add(asphaltApron);

    const slabMat = new THREE.MeshStandardMaterial({
      color: isInitDark ? 0x1a2230 : 0xa5aba2,
      roughness: 0.88,
      metalness: 0.04,
    });
    const baseSlab = new THREE.Mesh(new RoundedBoxGeometry(19.8, 0.16, 7.6, 2, 0.03), slabMat);
    baseSlab.position.set(0.0, -0.44, -0.2);
    baseSlab.receiveShadow = true;
    scene.add(baseSlab);

    // Recessed Dark Concrete Cutaway Pipe Service Trench along Front Plenum
    const trenchMat = new THREE.MeshStandardMaterial({
      color: isInitDark ? 0x0b0f17 : 0x4b535e,
      roughness: 0.9,
      metalness: 0.05,
    });
    const frontTrench = new THREE.Mesh(new THREE.BoxGeometry(11.1, 0.08, 0.72), trenchMat);
    frontTrench.position.set(0.85, -0.34, 2.78);
    frontTrench.receiveShadow = true;
    scene.add(frontTrench);

    // LEFT & RIGHT OUTDOOR CONCRETE EQUIPMENT PADS (Substation Yard & Cooling Yard)
    const outdoorPadMat = new THREE.MeshStandardMaterial({
      map: isInitDark ? padTexDark : padTexLight,
      roughness: 0.88,
      metalness: 0.05,
    });
    const leftPad = new THREE.Mesh(new RoundedBoxGeometry(4.7, 0.38, 6.3, 2, 0.03), outdoorPadMat);
    leftPad.position.set(-7.15, -0.19, -0.65);
    leftPad.receiveShadow = true;
    scene.add(leftPad);

    const rightPad = new THREE.Mesh(new RoundedBoxGeometry(4.7, 0.38, 6.3, 2, 0.03), outdoorPadMat);
    rightPad.position.set(7.15, -0.19, -0.65);
    rightPad.receiveShadow = true;
    scene.add(rightPad);

    // Yellow Steel Safety Bollards framing Outdoor Equipment Yards
    [
      [-9.2, 2.1],
      [-5.1, 2.1],
      [5.1, 2.1],
      [9.2, 2.1],
    ].forEach(([bx, bz]) => {
      const bollard = buildSafetyBollard();
      bollard.position.set(bx, 0, bz);
      scene.add(bollard);
      addContactShadow(bx, bz, 0.36, 0.36);
    });

    // CENTER INDOOR RAISED ACCESS-FLOOR DECK (Anti-Static 600mm Tiles)
    const raisedFloorMat = new THREE.MeshStandardMaterial({
      map: isInitDark ? floorTexDark.map : floorTexLight.map,
      bumpMap: isInitDark ? floorTexDark.bumpMap : floorTexLight.bumpMap,
      roughnessMap: isInitDark ? floorTexDark.roughnessMap : floorTexLight.roughnessMap,
      bumpScale: 0.018,
      roughness: 0.48,
      metalness: 0.16,
    });
    const raisedDeck = new THREE.Mesh(new RoundedBoxGeometry(9.65, 0.09, 6.3, 2, 0.02), raisedFloorMat);
    raisedDeck.position.set(0.0, -0.045, -0.65);
    raisedDeck.receiveShadow = true;
    raisedDeck.castShadow = true;
    scene.add(raisedDeck);

    // Perforated Cold-Aisle Floor Airflow Grate Strip right in front of the 8 Racks!
    const grateStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(8.9, 0.85),
      new THREE.MeshStandardMaterial({
        map: grateTex.map,
        bumpMap: grateTex.bumpMap,
        bumpScale: 0.02,
        roughness: 0.4,
        metalness: 0.65,
      })
    );
    grateStrip.rotation.x = -Math.PI / 2;
    grateStrip.position.set(0.0, 0.005, 0.92);
    grateStrip.receiveShadow = true;
    scene.add(grateStrip);

    // Steel Raised-Floor Support Pedestals + Translucent Cutaway Acrylic Front Edge
    const pedestalMat = new THREE.MeshStandardMaterial({ color: 0x8b95a5, roughness: 0.32, metalness: 0.82 });
    for (let px = -4.5; px <= 4.5; px += 1.5) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.36, 8), pedestalMat);
      post.position.set(px, -0.22, 2.42);
      scene.add(post);
    }

    const plenumGlass = new THREE.Mesh(
      new THREE.BoxGeometry(9.65, 0.38, 0.035),
      new THREE.MeshPhysicalMaterial({
        color: 0xcbd5e1,
        transparent: true,
        opacity: 0.16,
        roughness: 0.06,
        metalness: 0.1,
      })
    );
    plenumGlass.position.set(0.0, -0.19, 3.12);
    scene.add(plenumGlass);

    // Architectural Board-Formed Concrete Cutaway Shell (Back Wall + Left/Right Partition Walls!)
    const backWallMat = new THREE.MeshStandardMaterial({
      map: isInitDark ? wallTexDark.map : wallTexLight.map,
      bumpMap: isInitDark ? wallTexDark.bumpMap : wallTexLight.bumpMap,
      bumpScale: 0.02,
      roughness: 0.84,
      metalness: 0.05,
    });
    const backWall = new THREE.Mesh(new RoundedBoxGeometry(9.9, 4.35, 0.28, 2, 0.03), backWallMat);
    backWall.position.set(0.0, 2.15, -3.55);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    scene.add(backWall);

    // Partial Left & Right Architectural Cutaway Partition Walls (Separating Indoor Hall from Outdoor Yards!)
    const wallSleeveMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
    [-4.82, 4.82].forEach((wx) => {
      const sideWall = new THREE.Mesh(new RoundedBoxGeometry(0.24, 4.35, 3.8, 2, 0.03), backWallMat);
      sideWall.position.set(wx, 2.15, -1.78);
      sideWall.castShadow = true;
      sideWall.receiveShadow = true;
      scene.add(sideWall);
    });

    // Stainless Steel Wall Penetration Flange Collar where 400V Busway enters Hall
    const busWallCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.32, 18), wallSleeveMat);
    busWallCollar.rotation.z = Math.PI / 2;
    busWallCollar.position.set(-4.82, 3.42, -0.35);
    scene.add(busWallCollar);

    // Tier-3 Interior FM-200 Clean-Agent Fire Suppression Cylinder Bank + Wall EPO Panel
    const fireBank = buildFireSuppressionBank();
    fireBank.position.set(4.32, 0, -2.55);
    scene.add(fireBank);
    addContactShadow(4.32, -2.55, 0.9, 0.65);

    const epoBox = new THREE.Mesh(
      new RoundedBoxGeometry(0.42, 0.56, 0.14, 2, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.35, metalness: 0.6 })
    );
    epoBox.position.set(-4.0, 1.75, -3.35);
    scene.add(epoBox);
    const epoBtn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.05, 14),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 })
    );
    epoBtn.rotation.x = Math.PI / 2;
    epoBtn.position.set(-4.0, 1.75, -3.27);
    scene.add(epoBtn);

    // Structural Steel I-Beam Columns, Overhead Roof Trusses & Cutaway Roof Fascia
    const steelBeamMat = new THREE.MeshStandardMaterial({ color: 0x3b4452, roughness: 0.32, metalness: 0.8 });
    [-4.55, -1.5, 1.5, 4.55].forEach((bx) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.3, 0.22), steelBeamMat);
      col.position.set(bx, 2.15, -3.32);
      col.castShadow = true;
      scene.add(col);

      const truss = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 5.1), steelBeamMat);
      truss.position.set(bx, 4.24, -0.9);
      truss.castShadow = true;
      scene.add(truss);
    });

    // Partial Cutaway Architectural Roof Deck Overhang (back half only so top stays open to inspect!)
    const roofDeck = new THREE.Mesh(
      new RoundedBoxGeometry(9.9, 0.12, 2.5, 2, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x2f3744, roughness: 0.45, metalness: 0.7 })
    );
    roofDeck.position.set(0.0, 4.36, -2.42);
    roofDeck.castShadow = true;
    scene.add(roofDeck);

    // Overhead Linear Architectural Ceiling LED Light Bars
    const ceilingLightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf8fafc,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });
    [-2.8, 0.0, 2.8].forEach((lx) => {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.06, 0.12), steelBeamMat);
      housing.position.set(lx, 4.12, 0.6);
      scene.add(housing);
      const diffuser = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.025, 0.08), ceilingLightMat);
      diffuser.position.set(lx, 4.085, 0.6);
      scene.add(diffuser);
    });

    // Overhead Galvanized Fiber-Optic Cable Ladder Tray with Yellow & Aqua Fiber Bundles!
    const ladderY = 3.06;
    const ladderMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.82 });
    [-0.18, 0.18].forEach((dz) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.04, 0.03), ladderMat);
      rail.position.set(0.0, ladderY, 0.42 + dz);
      scene.add(rail);
    });
    for (let rx = -4.3; rx <= 4.3; rx += 0.45) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.36), ladderMat);
      rung.position.set(rx, ladderY, 0.42);
      scene.add(rung);
    }
    // Authentic Yellow (SMF) & Cyan (OM4) Optical Fiber Bundles resting in Cable Ladder!
    const smfFiber = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 8.7, 8),
      new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 })
    );
    smfFiber.rotation.z = Math.PI / 2;
    smfFiber.position.set(0.0, ladderY + 0.035, 0.34);
    scene.add(smfFiber);

    const om4Fiber = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 8.7, 8),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.45 })
    );
    om4Fiber.rotation.z = Math.PI / 2;
    om4Fiber.position.set(0.0, ladderY + 0.035, 0.49);
    scene.add(om4Fiber);

    // Glass Cold-Aisle Containment Enclosure (Brushed Aluminum Frame + Glass Side/Top Panes)
    const containmentGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.13,
      roughness: 0.04,
      metalness: 0.1,
    });
    const aluFrameMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.88 });
    const canopyGlass = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.035, 1.5), containmentGlassMat);
    canopyGlass.position.set(0.0, 2.9, 1.1);
    scene.add(canopyGlass);

    [-4.46, 4.46].forEach((cx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.9, 0.06), aluFrameMat);
      post.position.set(cx, 1.45, 1.84);
      scene.add(post);
      const sidePane = new THREE.Mesh(new THREE.BoxGeometry(0.025, 2.86, 1.48), containmentGlassMat);
      sidePane.position.set(cx, 1.44, 1.1);
      scene.add(sidePane);
    });
    const topFrontRail = new THREE.Mesh(new THREE.BoxGeometry(8.98, 0.06, 0.06), aluFrameMat);
    topFrontRail.position.set(0.0, 2.9, 1.84);
    scene.add(topFrontRail);

    // Subtle Flush Pod Floor Identification Trim Strips
    const addZoneTrim = (x: number, w: number, hex: number) => {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.014, 0.065),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.35, metalness: 0.35 })
      );
      trim.position.set(x, 0.008, 0.48);
      scene.add(trim);
    };
    addZoneTrim(-2.85, 2.7, 0x64748b); // Pod A
    addZoneTrim(0.45, 3.05, 0x059669); // Pod B NVL72
    addZoneTrim(3.35, 1.8, 0x0284c7);  // Pod C

    // =========================================================================
    // 2. LEFT OUTDOOR SUBSTATION: LATTICE PYLON + GUARDRAIL + TRANSFORMER
    // =========================================================================
    const substationFence = buildSubstationGuardrail();
    scene.add(substationFence);

    const pylon = buildTransmissionPylon();
    pylon.position.set(-8.6, 0, -0.35);
    scene.add(pylon);
    addContactShadow(-8.6, -0.35, 1.6, 1.6);

    const substation = buildSubstationTransformer();
    substation.group.position.set(-6.35, 0, -0.35);
    scene.add(substation.group);
    addContactShadow(-6.35, -0.35, 2.8, 2.6);

    const hvCableMat = new THREE.MeshStandardMaterial({ color: 0x2b3340, roughness: 0.38, metalness: 0.72 });
    substation.bushingTips.forEach((tip, idx) => {
      const start = new THREE.Vector3(-8.6, 3.22, -0.35 + (idx - 1) * 0.8);
      const end = tip.clone().add(new THREE.Vector3(-6.35, 0, -0.35));
      const mid = start.clone().lerp(end, 0.5);
      mid.y -= 0.35;
      const { group } = buildCurvedPipe([start, mid, end], 0.02, hvCableMat, 20, false);
      scene.add(group);
    });

    // =========================================================================
    // 3. OVERHEAD 400V FLANGED ALUMINUM/COPPER BUSWAY + SLEEK FLOW PULSES
    // =========================================================================
    const buswayY = 3.42;
    const buswayMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      emissive: 0x047857,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.75,
    });
    const buswayPipe = buildCurvedPipe(
      [
        new THREE.Vector3(-5.47, 2.15, -0.35),
        new THREE.Vector3(-5.47, buswayY, -0.35),
        new THREE.Vector3(-4.5, buswayY, -0.35),
        new THREE.Vector3(3.9, buswayY, -0.35),
      ],
      0.068,
      buswayMat,
      48,
      true
    );
    scene.add(buswayPipe.group);

    const busCarrier = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.08, 0.22), aluFrameMat);
    busCarrier.position.set(-0.2, buswayY + 0.1, -0.35);
    busCarrier.castShadow = true;
    scene.add(busCarrier);

    // Sleek Elongated Energy Pulse Capsules gliding cleanly along busway (NOT cartoon balls!)
    const powerPulseMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.35,
      roughness: 0.15,
    });
    const pulseGeom = new THREE.CapsuleGeometry(0.034, 0.26, 6, 10);
    pulseGeom.rotateZ(Math.PI / 2);
    const powerPulses: THREE.Mesh[] = [];
    for (let i = 0; i < 9; i++) {
      const p = new THREE.Mesh(pulseGeom, powerPulseMat);
      scene.add(p);
      powerPulses.push(p);
    }

    // =========================================================================
    // 4. 8 PHOTOREALISTIC 3D 42U RACKS WITH 512x1024 PBR FACEPLATES
    // =========================================================================
    const rackLayout: Record<
      string,
      { x: number; h: number; w: number; d: number; variant: "nvl72" | "hgx" | "batch" }
    > = {
      "A-01": { x: -3.72, h: 2.38, w: 0.76, d: 1.3, variant: "hgx" },
      "A-02": { x: -2.85, h: 2.38, w: 0.76, d: 1.3, variant: "hgx" },
      "A-03": { x: -1.98, h: 2.38, w: 0.76, d: 1.3, variant: "hgx" },
      "B-01": { x: -0.55, h: 2.72, w: 0.88, d: 1.44, variant: "nvl72" },
      "B-02": { x: 0.45, h: 2.72, w: 0.88, d: 1.44, variant: "nvl72" },
      "B-03": { x: 1.45, h: 2.72, w: 0.88, d: 1.44, variant: "nvl72" },
      "C-01": { x: 2.9, h: 2.38, w: 0.76, d: 1.3, variant: "batch" },
      "C-02": { x: 3.78, h: 2.38, w: 0.76, d: 1.3, variant: "batch" },
    };

    const chassisSideMat = new THREE.MeshStandardMaterial({
      color: 0x222934,
      roughness: 0.34,
      metalness: 0.74,
    });
    const faceMats = {
      nvl72: new THREE.MeshStandardMaterial({
        map: nvl72Face.map,
        bumpMap: nvl72Face.bumpMap,
        roughnessMap: nvl72Face.roughnessMap,
        bumpScale: 0.018,
        roughness: 0.55,
        metalness: 0.55,
      }),
      hgx: new THREE.MeshStandardMaterial({
        map: hgxFace.map,
        bumpMap: hgxFace.bumpMap,
        roughnessMap: hgxFace.roughnessMap,
        bumpScale: 0.016,
        roughness: 0.55,
        metalness: 0.55,
      }),
      batch: new THREE.MeshStandardMaterial({
        map: batchFace.map,
        bumpMap: batchFace.bumpMap,
        roughnessMap: batchFace.roughnessMap,
        bumpScale: 0.016,
        roughness: 0.55,
        metalness: 0.55,
      }),
    };

    const rackHandles: Rack3DHandle[] = [];
    const hitMeshes: THREE.Mesh[] = [];

    Object.entries(rackLayout).forEach(([id, cfg]) => {
      const g = new THREE.Group();
      g.position.set(cfg.x, 0, -0.35);
      scene.add(g);

      // Grounded Contact AO Shadow right under each 1.5-ton cabinet!
      addContactShadow(cfg.x, -0.35, cfg.w + 0.38, cfg.d + 0.38);

      // Chamfered 42U Brushed Titanium Cabinet Shell
      const body = new THREE.Mesh(new RoundedBoxGeometry(cfg.w, cfg.h, cfg.d, 3, 0.032), chassisSideMat);
      body.position.y = cfg.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      // High-Resolution 512x1024 Procedural CAD Front Faceplate!
      const faceplate = new THREE.Mesh(
        new THREE.PlaneGeometry(cfg.w - 0.05, cfg.h - 0.08),
        faceMats[cfg.variant]
      );
      faceplate.position.set(0, cfg.h / 2, cfg.d / 2 + 0.004);
      g.add(faceplate);

      // Sculpted Brushed-Silver Vertical Bezel Trim Pillars framing the Front Door
      [-cfg.w / 2 + 0.022, cfg.w / 2 - 0.022].forEach((rx) => {
        const trim = new THREE.Mesh(new RoundedBoxGeometry(0.036, cfg.h - 0.04, 0.055, 2, 0.008), aluFrameMat);
        trim.position.set(rx, cfg.h / 2, cfg.d / 2 + 0.012);
        g.add(trim);
      });

      // Pinpoint Dynamic Micro-LED Indicators aligned to each Server Sled!
      const ledCount = cfg.variant === "nvl72" ? 12 : 10;
      const trayLedMats: THREE.MeshStandardMaterial[] = [];
      for (let t = 0; t < ledCount; t++) {
        // Skip the middle NVLink copper bay on NVL72
        let yNorm = 0.19 + (t / (ledCount - 1)) * 0.65;
        if (cfg.variant === "nvl72") {
          yNorm = t < 6 ? 0.2 + (t / 5) * 0.22 : 0.61 + ((t - 6) / 5) * 0.22;
        }
        const lm = new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x059669,
          emissiveIntensity: 1.0,
          roughness: 0.15,
        });
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.018, 0.016), lm);
        led.position.set(-cfg.w / 2 + 0.11, yNorm * cfg.h, cfg.d / 2 + 0.014);
        g.add(led);
        trayLedMats.push(lm);
      }

      // Smoked Translucent Architectural Glass Front Door + Brushed Handle
      const doorGlass = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w - 0.07, cfg.h - 0.1, 0.014),
        new THREE.MeshPhysicalMaterial({
          color: 0x0f172a,
          transparent: true,
          opacity: 0.16,
          roughness: 0.05,
          metalness: 0.12,
        })
      );
      doorGlass.position.set(0, cfg.h / 2, cfg.d / 2 + 0.034);
      g.add(doorGlass);

      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.42, 10), aluFrameMat);
      handle.position.set(cfg.w / 2 - 0.068, cfg.h * 0.52, cfg.d / 2 + 0.058);
      g.add(handle);

      // Top Status Light Bar + Overhead Busway Breaker Tap-Off Box
      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 1.1,
        roughness: 0.15,
      });
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(cfg.w - 0.16, 0.038, 0.045), beaconMat);
      beacon.position.set(0, cfg.h - 0.03, cfg.d / 2 + 0.016);
      g.add(beacon);

      const tapBox = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.14, 0.24, 2, 0.02), chassisSideMat);
      tapBox.position.set(0, buswayY - 0.07, 0);
      g.add(tapBox);

      // Overhead Busway Power Drop Whip
      const dropMat = new THREE.MeshStandardMaterial({
        color: 0x059669,
        emissive: 0x047857,
        emissiveIntensity: 0.45,
        roughness: 0.28,
        metalness: 0.65,
      });
      const dropLen = buswayY - 0.13 - cfg.h;
      const dropCable = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, dropLen, 10), dropMat);
      dropCable.position.set(0, cfg.h + dropLen / 2, 0);
      g.add(dropCable);

      // Rear Vertical Stainless Liquid Cooling Risers curving smoothly into Underfloor Plenum
      const coldPipeMat = new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        roughness: 0.22,
        metalness: 0.75,
      });
      const hotPipeMat = new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.22,
        metalness: 0.75,
      });

      const coldRiser = buildCurvedPipe(
        [
          new THREE.Vector3(-cfg.w * 0.28, cfg.h - 0.2, -cfg.d / 2 - 0.05),
          new THREE.Vector3(-cfg.w * 0.28, 0.16, -cfg.d / 2 - 0.05),
          new THREE.Vector3(-cfg.w * 0.28, -0.22, 0.25),
        ],
        0.024,
        coldPipeMat,
        16,
        false
      );
      g.add(coldRiser.group);

      const hotRiser = buildCurvedPipe(
        [
          new THREE.Vector3(cfg.w * 0.28, cfg.h - 0.2, -cfg.d / 2 - 0.05),
          new THREE.Vector3(cfg.w * 0.28, 0.16, -cfg.d / 2 - 0.05),
          new THREE.Vector3(cfg.w * 0.28, -0.22, 0.45),
        ],
        0.024,
        hotPipeMat,
        16,
        false
      );
      g.add(hotRiser.group);

      // Selection Floor Halo Ring
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.65, 4), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.rotation.z = Math.PI / 4;
      ring.position.y = 0.02;
      g.add(ring);

      const hitBox = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w + 0.12, cfg.h + 0.1, cfg.d + 0.16),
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
    // 5. UNDERFLOOR FLANGED LIQUID COOLING HEADERS + SUBTLE SIGHT-GLASS FLOW
    // =========================================================================
    const mainColdMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.22,
      metalness: 0.72,
      transparent: true,
      opacity: 0.82,
    });
    const mainHotMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.22,
      metalness: 0.72,
      transparent: true,
      opacity: 0.82,
    });

    // Clean 90° Engineered Drop from CDU Flanged Pumps -> Deck Penetration Collars -> Underfloor Trench!
    const deckCollarMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
    [5.56, 6.24].forEach((cx) => {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.055, 18), deckCollarMat);
      collar.position.set(cx, 0.025, 0.96);
      scene.add(collar);
    });

    // Galvanized C-Channel Pipe-Support Saddles along Cutaway Plenum Trench
    for (let sx = -3.8; sx <= 5.2; sx += 1.8) {
      const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.52), pedestalMat);
      saddle.position.set(sx, -0.28, 2.78);
      scene.add(saddle);
    }

    const coldMainPipe = buildCurvedPipe(
      [
        new THREE.Vector3(5.56, 0.38, 0.65),
        new THREE.Vector3(5.56, 0.38, 0.96),
        new THREE.Vector3(5.56, -0.22, 0.96),
        new THREE.Vector3(5.56, -0.22, 2.66),
        new THREE.Vector3(-4.1, -0.22, 2.66),
      ],
      0.058,
      mainColdMat,
      54,
      true
    );
    scene.add(coldMainPipe.group);

    const hotMainPipe = buildCurvedPipe(
      [
        new THREE.Vector3(-4.1, -0.22, 2.91),
        new THREE.Vector3(6.24, -0.22, 2.91),
        new THREE.Vector3(6.24, -0.22, 0.96),
        new THREE.Vector3(6.24, 0.38, 0.96),
        new THREE.Vector3(6.24, 0.38, 0.65),
      ],
      0.058,
      mainHotMat,
      54,
      true
    );
    scene.add(hotMainPipe.group);

    // Sleek Elongated Internal Coolant Flow Tracers (gliding smoothly INSIDE pipes!)
    const coldPulseMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.1,
    });
    const hotPulseMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.1,
    });
    const fluidPulseGeom = new THREE.CapsuleGeometry(0.032, 0.34, 6, 8);
    fluidPulseGeom.rotateZ(Math.PI / 2);
    const coldPulses: THREE.Mesh[] = [];
    const hotPulses: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const cp = new THREE.Mesh(fluidPulseGeom, coldPulseMat);
      scene.add(cp);
      coldPulses.push(cp);
      const hp = new THREE.Mesh(fluidPulseGeom, hotPulseMat);
      scene.add(hp);
      hotPulses.push(hp);
    }

    // =========================================================================
    // 6. RIGHT OUTDOOR COOLING YARD: STAINLESS CDU + 4-FAN V-BANK DRY-COOLER
    // =========================================================================
    const cdu = buildCDUUnit();
    cdu.group.position.set(5.9, 0, -0.35);
    scene.add(cdu.group);
    addContactShadow(5.9, -0.35, 1.9, 2.2);

    const dryCooler = buildDryCoolerUnit();
    dryCooler.group.position.set(8.2, 0, -0.35);
    scene.add(dryCooler.group);
    addContactShadow(8.2, -0.35, 2.6, 2.5);

    const bridgeHot = buildCurvedPipe(
      [
        new THREE.Vector3(6.48, 1.88, -0.7),
        new THREE.Vector3(7.05, 2.02, -0.7),
        new THREE.Vector3(7.35, 1.58, -0.7),
      ],
      0.05,
      mainHotMat,
      18,
      true
    );
    scene.add(bridgeHot.group);

    const bridgeCold = buildCurvedPipe(
      [
        new THREE.Vector3(7.35, 0.92, 0.05),
        new THREE.Vector3(6.95, 0.78, 0.05),
        new THREE.Vector3(6.48, 0.84, 0.05),
      ],
      0.05,
      mainColdMat,
      18,
      true
    );
    scene.add(bridgeCold.group);

    // =========================================================================
    // 7. 3D SPATIAL FLOATING CALLOUT PINS
    // =========================================================================
    const pinsGroup = new THREE.Group();
    scene.add(pinsGroup);

    const txPin = createPinElement("TEİAŞ 34.5 kV · Trafo", "Yük %82", () => applyCameraPreset("substation"));
    const txPinObj = new CSS2DObject(txPin.root);
    txPinObj.position.set(-6.35, 3.12, -0.35);
    pinsGroup.add(txPinObj);

    const podAPin = createPinElement("POD A · Inference", "%40 Sabit · 214 kW", () => {
      onSelectRackRef.current("A-01");
      applyCameraPreset("aisle");
    });
    const podAPinObj = new CSS2DObject(podAPin.root);
    podAPinObj.position.set(-2.85, 3.05, -0.35);
    pinsGroup.add(podAPinObj);

    const podBPin = createPinElement("POD B · NVIDIA NVL72", "3×120 kW · AKTİF", () => {
      onSelectRackRef.current("B-01");
      applyCameraPreset("racks");
    });
    const podBPinObj = new CSS2DObject(podBPin.root);
    podBPinObj.position.set(0.45, 3.18, -0.35);
    pinsGroup.add(podBPinObj);

    const podCPin = createPinElement("POD C · Batch & ETL", "%25 · 24s Esnek", () => {
      onSelectRackRef.current("C-01");
      applyCameraPreset("racks");
    });
    const podCPinObj = new CSS2DObject(podCPin.root);
    podCPinObj.position.set(3.35, 3.05, -0.35);
    pinsGroup.add(podCPinObj);

    const coolPin = createPinElement("CDU & Kuru Soğutucu", "566 kW · Net-0 Su", () =>
      applyCameraPreset("cooling")
    );
    const coolPinObj = new CSS2DObject(coolPin.root);
    coolPinObj.position.set(7.15, 3.12, -0.35);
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
    // 9. 60 FPS PHOTOREALISTIC ANIMATION LOOP
    // =========================================================================
    const clock = new THREE.Clock();
    let lastDark = isInitDark;
    let rafId = 0;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const st = liveRef.current;

      const isDark = st.theme === "dark";
      if (isDark !== lastDark) {
        lastDark = isDark;
        scene.environment = isDark ? envDark.texture : envLight.texture;
        scene.environmentIntensity = isDark ? 1.15 : 0.92;
        raisedFloorMat.map = isDark ? floorTexDark.map : floorTexLight.map;
        raisedFloorMat.bumpMap = isDark ? floorTexDark.bumpMap : floorTexLight.bumpMap;
        raisedFloorMat.roughnessMap = isDark ? floorTexDark.roughnessMap : floorTexLight.roughnessMap;
        raisedFloorMat.needsUpdate = true;
        backWallMat.map = isDark ? wallTexDark.map : wallTexLight.map;
        backWallMat.bumpMap = isDark ? wallTexDark.bumpMap : wallTexLight.bumpMap;
        backWallMat.needsUpdate = true;
        outdoorPadMat.map = isDark ? padTexDark : padTexLight;
        outdoorPadMat.needsUpdate = true;
      }

      const bgTarget = new THREE.Color(isDark ? 0x0b1018 : 0xd8ddd6);
      (scene.background as THREE.Color).lerp(bgTarget, 0.22);
      if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(scene.background as THREE.Color);
      studioGroundMat.color.lerp(new THREE.Color(isDark ? 0x0b1018 : 0xc6cbc3), 0.22);
      asphaltMat.color.lerp(new THREE.Color(isDark ? 0x111722 : 0x8f968e), 0.22);
      slabMat.color.lerp(new THREE.Color(isDark ? 0x1a2230 : 0xa5aba2), 0.22);
      trenchMat.color.lerp(new THREE.Color(isDark ? 0x090d14 : 0x4b535e), 0.22);
      hemiLight.color.lerp(new THREE.Color(isDark ? 0x94b8e8 : 0xf8fafc), 0.2);
      hemiLight.groundColor.lerp(new THREE.Color(isDark ? 0x111827 : 0x7c848e), 0.2);
      hemiLight.intensity += ((isDark ? 0.58 : 0.48) - hemiLight.intensity) * 0.2;
      rimLight.intensity += ((isDark ? 0.85 : 0.42) - rimLight.intensity) * 0.2;

      // Diurnal Sun Tracking Real Hour of Day
      const isDay = st.hourOfDay >= 7 && st.hourOfDay <= 17;
      const sunProg = isDay ? (st.hourOfDay - 7) / 10 : 0.5;
      sunLight.position.lerp(
        new THREE.Vector3(isDay ? -12 + sunProg * 24 : -7, isDay ? 10 + Math.sin(sunProg * Math.PI) * 8 : 10, 11),
        0.05
      );
      sunLight.intensity += ((isDay ? 1.55 : 0.9) - sunLight.intensity) * 0.05;
      sunLight.color.lerp(new THREE.Color(isDay ? 0xfff5e4 : 0xa8c7f0), 0.05);

      if (targetCamRef.current.lerping) {
        camera.position.lerp(targetCamRef.current.pos, 0.075);
        controls.target.lerp(targetCamRef.current.target, 0.075);
        if (camera.position.distanceTo(targetCamRef.current.pos) < 0.05) {
          targetCamRef.current.lerping = false;
        }
      }
      controls.update();

      const overloaded = st.transformerLoadPct > 85;
      const expensive = st.ptfTry >= 2850;
      const clean = st.ciValue <= 415;
      const busHex = overloaded ? 0xef4444 : expensive ? 0xf59e0b : clean ? 0x059669 : 0x0284c7;

      const txFrac = Math.min(1, Math.max(0.08, st.transformerLoadPct / 100));
      substation.loadFill.scale.y += (txFrac - substation.loadFill.scale.y) * 0.12;
      substation.loadFill.position.y = 0.46 + (substation.loadFill.scale.y * 1.32) / 2;
      substation.loadFillMat.color.setHex(busHex);
      substation.loadFillMat.emissive.setHex(busHex);
      substation.loadFillMat.emissiveIntensity = overloaded ? 1.2 + Math.sin(elapsed * 8) * 0.5 : 0.9;

      buswayMat.color.setHex(busHex);
      buswayMat.emissive.setHex(busHex);
      powerPulseMat.color.setHex(busHex);
      powerPulseMat.emissive.setHex(busHex);

      // Glide slender optical energy pulses smoothly inside busway
      const pSpeed = overloaded ? 0.34 : 0.16;
      const tmpTan = new THREE.Vector3();
      powerPulses.forEach((p, i) => {
        const u = (elapsed * pSpeed + i / powerPulses.length) % 1;
        buswayPipe.curve.getPointAt(u, p.position);
        buswayPipe.curve.getTangentAt(u, tmpTan);
        p.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tmpTan.normalize());
      });

      // Glide slender internal coolant flow pulses inside blue/amber stainless manifolds
      const cSpeed = 0.1 + (st.coolingHeatKw / 850) * 0.15;
      coldPulses.forEach((p, i) => {
        const u = (elapsed * cSpeed + i / coldPulses.length) % 1;
        coldMainPipe.curve.getPointAt(u, p.position);
        coldMainPipe.curve.getTangentAt(u, tmpTan);
        p.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tmpTan.normalize());
      });
      hotPulses.forEach((p, i) => {
        const u = (elapsed * cSpeed + i / hotPulses.length) % 1;
        hotMainPipe.curve.getPointAt(u, p.position);
        hotMainPipe.curve.getTangentAt(u, tmpTan);
        p.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tmpTan.normalize());
      });

      // Spin 4 Swept-Airfoil Axial Fans proportional to real thermal heat load!
      const fanSpeed = 2.8 + (st.coolingHeatKw / 650) * 8.5;
      dryCooler.fanRotors.forEach((r, idx) => {
        r.rotation.y += fanSpeed * dt * (idx % 2 === 0 ? 1 : -1);
      });

      // Update All 8 High-Detail 42U Racks
      const rackMap = new Map(st.racks.map((r) => [r.id, r]));
      rackHandles.forEach((h) => {
        const r = rackMap.get(h.id);
        if (!r) return;
        const vis = stateVisuals(r.state);
        const litCount = Math.max(1, Math.round(h.trayLedMats.length * vis.activeFrac));
        const isSel = h.id === st.selectedRackId;

        h.beaconMat.color.setHex(vis.color);
        h.beaconMat.emissive.setHex(vis.emissive);
        h.beaconMat.emissiveIntensity = r.state === "overload" ? 1.2 + Math.sin(elapsed * 9) * 0.5 : vis.ledIntensity;

        h.dropMat.color.setHex(vis.color);
        h.dropMat.emissive.setHex(vis.emissive);
        h.dropMat.emissiveIntensity = r.state === "standby" ? 0.05 : 0.45;

        h.trayLedMats.forEach((m, idx) => {
          if (idx < litCount) {
            m.color.setHex(vis.color);
            m.emissive.setHex(vis.emissive);
            const wave = r.state === "active" ? Math.sin(elapsed * 3.4 + idx * 0.55) * 0.2 : 0;
            m.emissiveIntensity = vis.ledIntensity + wave;
          } else {
            m.color.setHex(0x334155);
            m.emissive.setHex(0x0f172a);
            m.emissiveIntensity = 0.04;
          }
        });

        h.ringMat.color.setHex(isDark ? 0xf8fafc : 0x0f172a);
        h.ringMat.opacity += ((isSel ? 0.85 : 0.0) - h.ringMat.opacity) * 0.18;
      });

      // Sync 3D Floating Spatial Callout Pins
      pinsGroup.visible = st.showPins;
      labelRenderer.domElement.style.display = st.showPins ? "block" : "none";
      const podB0 = rackMap.get("B-01");
      const podBVis = stateVisuals(podB0?.state ?? "active");
      const podBKw =
        (rackMap.get("B-01")?.currentKw ?? 0) +
        (rackMap.get("B-02")?.currentKw ?? 0) +
        (rackMap.get("B-03")?.currentKw ?? 0);
      const podCKw = (rackMap.get("C-01")?.currentKw ?? 0) + (rackMap.get("C-02")?.currentKw ?? 0);

      txPin.subEl.textContent = `Yük %${Math.round(st.transformerLoadPct)} · ${Math.round(st.ptfTry).toLocaleString("tr-TR")} TL`;
      txPin.dotEl.style.backgroundColor = overloaded ? "#ef4444" : expensive ? "#f59e0b" : "#10b981";

      podBPin.subEl.textContent = `${podBKw} kW · ${podBVis.label}`;
      podBPin.dotEl.style.backgroundColor = `#${podBVis.color.toString(16).padStart(6, "0")}`;

      podCPin.subEl.textContent = `${podCKw} kW · 24s Esnek`;
      podCPin.dotEl.style.backgroundColor = podCKw > 30 ? "#0ea5e9" : "#64748b";

      const tAmb = st.effectiveAmbient;
      const livePue = Math.min(
        1.32,
        Math.max(
          1.07,
          1.07 +
            0.0055 * Math.min(14, Math.max(0, tAmb - 18)) +
            0.0165 * Math.max(0, tAmb - 32) +
            0.0003 * Math.pow(Math.max(0, tAmb - 34), 2)
        )
      );
      coolPin.subEl.textContent = `PUE ${livePue.toFixed(2)} · ${tAmb.toFixed(1)}°C · Net-0 Su`;
      coolPin.dotEl.style.backgroundColor = "#0284c7";

      renderer.render(scene, camera);
      if (st.showPins) labelRenderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      controls.dispose();
      envLight.dispose();
      envDark.dispose();
      [
        floorTexLight.map,
        floorTexLight.bumpMap,
        floorTexLight.roughnessMap,
        floorTexDark.map,
        floorTexDark.bumpMap,
        floorTexDark.roughnessMap,
        wallTexLight.map,
        wallTexLight.bumpMap,
        wallTexDark.map,
        wallTexDark.bumpMap,
        padTexLight,
        padTexDark,
        grateTex.map,
        grateTex.bumpMap,
        contactTex,
        nvl72Face.map,
        nvl72Face.bumpMap,
        nvl72Face.roughnessMap,
        hgxFace.map,
        hgxFace.bumpMap,
        hgxFace.roughnessMap,
        batchFace.map,
        batchFace.bumpMap,
        batchFace.roughnessMap,
        cdu.hmiTex,
        substation.warningTex,
        dryCooler.coilTex.map,
        dryCooler.coilTex.bumpMap,
      ].forEach((t) => t.dispose());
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

      {/* Centered Horizontal Camera Angle Bar Above Bottom Dock */}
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

      {/* Subtle Orbit Hint Badge */}
      <div className="pointer-events-none hidden xl:flex absolute right-4 bottom-[126px] z-10 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)]/85 backdrop-blur-sm px-2.5 py-1 text-[10px] font-mono-num text-[var(--muted)]">
        <MousePointerClick className="h-3 w-3 text-[var(--accent)]" />
        360° Sürükle · Tekerlek · Kabine Tıkla
      </div>
    </div>
  );
}
