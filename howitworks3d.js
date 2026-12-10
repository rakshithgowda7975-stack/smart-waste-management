import * as THREE from "./vendor/three/three.module.min.js";
import { OrbitControls } from "./vendor/three/OrbitControls.js";

const EMPTY_CM = 29.5;
const FULL_CM = 4.0;
const SPAN_CM = EMPTY_CM - FULL_CM; // 25.5 cm
const ALERT_THRESHOLD_PCT = 85;
const SPEED_OF_SOUND_CM_PER_US = 0.0343;
const CM_TO_UNIT = 0.1;
const BIN_TOP_Y = EMPTY_CM * CM_TO_UNIT; // 2.95 units (sensor face)

const DEFAULT_CAM_POS = new THREE.Vector3(4.35, 3.65, 5.75);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 1.85, 0);

const PART_INFO = {
  hcsr04: {
    title: "HC-SR04 Ultrasonic Sensor",
    label: "HC-SR04 Sensor",
    desc: "Mounted under the lid facing straight down. One transducer sends a 40 kHz sound pulse and the second listens for the echo bouncing off the waste."
  },
  esp32: {
    title: "ESP32 Wi-Fi Microcontroller",
    label: "ESP32 Board",
    desc: "Triggers the sensor, measures the echo pulse in microseconds, converts it into distance and fill %, and sends the live reading + GPS over Wi-Fi to Firebase."
  },
  gps: {
    title: "NEO-6M GPS Module & Antenna",
    label: "NEO-6M GPS",
    desc: "Locks onto GPS satellites through its ceramic patch antenna so the dashboard map always plots the real location of BIN-101."
  },
  divider: {
    title: "1K + 2.2K Voltage Divider",
    label: "1K + 2.2K Divider",
    desc: "The HC-SR04 ECHO pin outputs 5 V, which is too high for an ESP32 pin (3.3 V max). The 1K and 2.2K resistors safely step 5 V down to ~3.4 V."
  }
};

const STEPS = [
  {
    num: 1,
    title: "Trigger pulse (10 µs)",
    desc: "The ESP32 sends a tiny 10 microsecond HIGH pulse on the TRIG pin to tell the HC-SR04 to fire.",
    parts: ["esp32", "hcsr04"]
  },
  {
    num: 2,
    title: "Sound travels at 343 m/s",
    desc: "An inaudible 40 kHz ultrasonic burst leaves the sensor and travels downward at 343 m/s (0.0343 cm/µs).",
    parts: ["hcsr04"]
  },
  {
    num: 3,
    title: "Echo returns via 1K + 2.2K divider",
    desc: "Sound bounces off the waste back to the receiver. The 1K + 2.2K divider steps the 5 V ECHO pulse down to safe ~3.4 V for the ESP32.",
    parts: ["hcsr04", "divider"]
  },
  {
    num: 4,
    title: "Time becomes distance",
    desc: "The ESP32 times the round trip in microseconds and divides by 2: distance = (echoTime × 0.0343) / 2.",
    parts: ["esp32", "hcsr04"]
  },
  {
    num: 5,
    title: "Distance becomes fill %",
    desc: "Using bin calibration (29.5 cm = empty, 4 cm = full), Fill % = (29.5 − distance) / (29.5 − 4) × 100.",
    parts: ["hcsr04"]
  },
  {
    num: 6,
    title: "ESP32 sends over Wi-Fi & alerts at 85%",
    desc: "The ESP32 combines fill % with NEO-6M GPS coordinates and uploads to Firebase. The dashboard raises a pickup alert at 85%.",
    parts: ["esp32", "gps"]
  }
];

function isReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function createRoundedRectShape(width, depth, radius) {
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw * 0.45, hd * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return shape;
}

function createHollowRoundedWallGeometry(outerW, outerD, thickness, height, radius) {
  const outer = createRoundedRectShape(outerW, outerD, radius);
  const inner = createRoundedRectShape(
    outerW - thickness * 2,
    outerD - thickness * 2,
    Math.max(0.02, radius - thickness)
  );
  outer.holes.push(inner);
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 10
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

class HowItWorks3DController {
  constructor() {
    this.initialized = false;
    this.webglFailed = false;
    this.isTabActive = false;
    this.isPageHidden = typeof document !== "undefined" ? document.hidden : false;
    this.rafId = null;
    this.clock = new THREE.Clock();

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.resizeObserver = null;
    this.disposables = [];

    this.wasteMesh = null;
    this.wasteMaterial = null;
    this.wasteCapMaterial = null;
    this.wasteCapMesh = null;
    this.measureShaft = null;
    this.measureTopTick = null;
    this.measureBottomTick = null;
    this.measureBadgeEl = null;

    this.downWaveRings = [];
    this.upWaveRings = [];
    this.wifiPulseRing = null;
    this.wifiPulseMat = null;
    this.trigWireMat = null;
    this.echoWireMat = null;
    this.alertBandMat = null;

    this.partEntries = new Map();
    this.hitMeshes = [];
    this.selectedPartId = null;

    this.demoFillPct = 35;
    this.targetFillPct = 35;
    this.displayedFillPct = 35;
    this.liveSnapshot = {
      isLiveOnline: false,
      distanceCm: 20.6,
      fillPercent: 35
    };
    this.useLive = false;
    this.userTouchedLiveSwitch = false;

    this.activeStep = null;
    this.isPlayingSteps = false;
    this.stepTimerId = null;
    this.waveClock = 0;
    this.pointerDownPos = null;
    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2();
    this.needsSingleRender = true;

    this.bindDOM();
    this.updateMathPanel();
  }

  bindDOM() {
    this.viewportEl = document.getElementById("hiwViewport");
    this.canvasHostEl = document.getElementById("hiwCanvasHost");
    this.labelsLayerEl = document.getElementById("hiwLabelsLayer");
    this.fallbackEl = document.getElementById("hiwFallback");

    this.btnPlaySteps = document.getElementById("btnHiwPlaySteps");
    this.btnResetView = document.getElementById("btnHiwResetView");
    this.chkUseLive = document.getElementById("chkHiwUseLive");
    this.liveStatusPill = document.getElementById("hiwLiveStatusPill");

    this.fillSlider = document.getElementById("hiwFillSlider");
    this.sliderBadge = document.getElementById("hiwSliderFillBadge");

    this.valDistance = document.getElementById("hiwValDistance");
    this.valEchoTime = document.getElementById("hiwValEchoTime");
    this.valFillPct = document.getElementById("hiwValFillPct");
    this.valStatusText = document.getElementById("hiwValStatusText");
    this.formulaLive = document.getElementById("hiwFormulaLive");

    this.stepBanner = document.getElementById("hiwStepBanner");
    this.stepBannerTag = document.getElementById("hiwStepBannerTag");
    this.stepBannerTitle = document.getElementById("hiwStepBannerTitle");
    this.stepBannerDesc = document.getElementById("hiwStepBannerDesc");

    this.partCard = document.getElementById("hiwPartCard");
    this.partCardTitle = document.getElementById("hiwPartCardTitle");
    this.partCardDesc = document.getElementById("hiwPartCardDesc");
    this.btnClosePart = document.getElementById("btnHiwClosePart");
    this.stepItems = document.querySelectorAll("[data-hiw-step]");

    if (this.fillSlider) {
      this.fillSlider.addEventListener("input", (e) => {
        const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
        this.demoFillPct = val;
        if (this.useLive) {
          this.useLive = false;
          this.userTouchedLiveSwitch = true;
          this.syncLiveSwitchUI();
        }
        this.applyTargetFill(val);
      });
    }

    if (this.chkUseLive) {
      this.chkUseLive.addEventListener("change", (e) => {
        this.userTouchedLiveSwitch = true;
        this.useLive = Boolean(e.target.checked);
        this.syncLiveSwitchUI();
        this.applyCurrentDataSource();
      });
    }

    if (this.btnPlaySteps) {
      this.btnPlaySteps.addEventListener("click", () => {
        if (this.isPlayingSteps) {
          this.stopStepPlayback();
        } else {
          this.startStepPlayback();
        }
      });
    }

    if (this.btnResetView) {
      this.btnResetView.addEventListener("click", () => this.resetView());
    }

    if (this.btnClosePart) {
      this.btnClosePart.addEventListener("click", () => this.selectPart(null));
    }

    this.stepItems.forEach((item) => {
      const btn = item.querySelector("button");
      if (!btn) return;
      btn.addEventListener("click", () => {
        const stepNum = Number(item.getAttribute("data-hiw-step"));
        if (this.isPlayingSteps) {
          this.stopStepPlayback(false);
        }
        if (this.activeStep === stepNum) {
          this.setActiveStep(null);
        } else {
          this.setActiveStep(stepNum);
        }
      });
    });

    this.onVisibilityChange = () => {
      this.isPageHidden = document.hidden;
      this.updateLoopState();
    };
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  track(resource) {
    this.disposables.push(resource);
    return resource;
  }

  setTabActive(active, snapshot) {
    this.isTabActive = Boolean(active);
    if (snapshot) {
      this.syncData(snapshot);
    }
    if (this.isTabActive && !this.initialized && !this.webglFailed) {
      this.initScene();
    }
    if (this.isTabActive && this.initialized) {
      this.handleResize();
      this.needsSingleRender = true;
    }
    if (!this.isTabActive && this.isPlayingSteps) {
      this.stopStepPlayback(false);
    }
    this.updateLoopState();
  }

  syncData(snapshot) {
    if (!snapshot) return;
    this.liveSnapshot = {
      isLiveOnline: Boolean(snapshot.isLiveOnline),
      distanceCm: typeof snapshot.distanceCm === "number" ? snapshot.distanceCm : EMPTY_CM,
      fillPercent: typeof snapshot.fillPercent === "number" ? snapshot.fillPercent : 0
    };

    if (!this.userTouchedLiveSwitch) {
      this.useLive = this.liveSnapshot.isLiveOnline;
    }

    this.syncLiveSwitchUI();
    this.applyCurrentDataSource();
  }

  syncLiveSwitchUI() {
    const isOnline = this.liveSnapshot.isLiveOnline;
    if (this.chkUseLive) {
      this.chkUseLive.checked = this.useLive;
    }
    if (this.liveStatusPill) {
      if (this.useLive && isOnline) {
        this.liveStatusPill.textContent = "Live BIN-101";
        this.liveStatusPill.className = "hiw-live-pill online";
      } else if (this.useLive && !isOnline) {
        this.liveStatusPill.textContent = "Offline — Demo";
        this.liveStatusPill.className = "hiw-live-pill offline";
      } else {
        this.liveStatusPill.textContent = isOnline ? "Demo slider" : "Demo";
        this.liveStatusPill.className = "hiw-live-pill offline";
      }
    }
  }

  applyCurrentDataSource() {
    if (this.useLive && this.liveSnapshot.isLiveOnline) {
      const liveDist = Math.max(FULL_CM, Math.min(EMPTY_CM, this.liveSnapshot.distanceCm));
      const fill = Math.max(0, Math.min(100, Math.round(((EMPTY_CM - liveDist) / SPAN_CM) * 100)));
      this.applyTargetFill(fill, liveDist);
    } else {
      this.applyTargetFill(this.demoFillPct);
    }
  }

  fillToDistance(fillPct) {
    const clamped = Math.max(0, Math.min(100, fillPct));
    return Math.round((EMPTY_CM - (clamped / 100) * SPAN_CM) * 10) / 10;
  }

  applyTargetFill(fillPct, exactDistanceCm = null) {
    const clampedFill = Math.max(0, Math.min(100, Math.round(fillPct)));
    this.targetFillPct = clampedFill;
    if (isReducedMotion() || !this.initialized) {
      this.displayedFillPct = clampedFill;
    }
    if (this.fillSlider && Number(this.fillSlider.value) !== clampedFill) {
      this.fillSlider.value = clampedFill;
    }
    if (this.sliderBadge) {
      this.sliderBadge.textContent = `${clampedFill}%`;
    }
    this.updateMathPanel(clampedFill, exactDistanceCm);
    this.needsSingleRender = true;
  }

  updateMathPanel(fillOverride = null, exactDistanceOverride = null) {
    const fill = fillOverride !== null ? fillOverride : this.targetFillPct;
    const distanceCm =
      exactDistanceOverride !== null
        ? Math.max(0, Math.round(exactDistanceOverride * 10) / 10)
        : this.fillToDistance(fill);
    const echoUs = Math.round((distanceCm * 2) / SPEED_OF_SOUND_CM_PER_US);

    let colorVar = "var(--primary)";
    let statusLabel = "OK (< 60%)";
    if (fill >= ALERT_THRESHOLD_PCT) {
      colorVar = "var(--danger)";
      statusLabel = "Alert! (>= 85%)";
    } else if (fill >= 60) {
      colorVar = "var(--warning)";
      statusLabel = "Getting full (60–84%)";
    }

    if (this.valDistance) this.valDistance.textContent = `${distanceCm.toFixed(1)} cm`;
    if (this.valEchoTime) this.valEchoTime.textContent = `${echoUs} µs`;
    if (this.valFillPct) {
      this.valFillPct.textContent = `${fill}%`;
      this.valFillPct.style.color = colorVar;
    }
    if (this.valStatusText) {
      this.valStatusText.textContent = statusLabel;
      this.valStatusText.style.color = colorVar;
    }
    if (this.formulaLive) {
      this.formulaLive.innerHTML = `(29.5 &minus; ${distanceCm.toFixed(1)}) / (29.5 &minus; 4) &times; 100 = <strong>${fill}%</strong>`;
    }
    if (this.measureBadgeEl) {
      this.measureBadgeEl.textContent = `${distanceCm.toFixed(1)} cm`;
    }
  }

  initScene() {
    if (this.initialized || !this.canvasHostEl || !this.viewportEl) return;

    try {
      const testCanvas = document.createElement("canvas");
      const gl = testCanvas.getContext("webgl2") || testCanvas.getContext("webgl") || testCanvas.getContext("experimental-webgl");
      if (!gl) {
        this.showWebGLFallback();
        return;
      }

      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance"
      });
    } catch (err) {
      console.warn("WebGL initialization failed:", err);
      this.showWebGLFallback();
      return;
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvasHostEl.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const width = Math.max(1, this.viewportEl.clientWidth);
    const height = Math.max(1, this.viewportEl.clientHeight);
    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 45);
    const camScale = aspect < 0.95 ? 1.24 : 1.0;
    this.camera.position.copy(DEFAULT_CAM_POS).multiplyScalar(camScale);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(DEFAULT_CAM_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 10.5;
    this.controls.minPolarAngle = 0.28;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.autoRotate = !isReducedMotion();
    this.controls.autoRotateSpeed = 0.55;
    this.controls.update();

    this.controls.addEventListener("start", () => {
      if (this.controls) this.controls.autoRotate = false;
      this.needsSingleRender = true;
    });
    this.controls.addEventListener("change", () => {
      this.needsSingleRender = true;
    });

    this.buildLights();
    this.buildPedestalAndBin();
    this.buildElectronics();
    this.buildWasteAndMeasurements();
    this.createPartLabels();
    this.bindCanvasPointers();

    this.handleResize();
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.viewportEl);
    }

    this.initialized = true;
    this.applyCurrentDataSource();
    this.needsSingleRender = true;
  }

  showWebGLFallback() {
    this.webglFailed = true;
    if (this.fallbackEl) this.fallbackEl.hidden = false;
  }

  buildLights() {
    const hemi = new THREE.HemisphereLight(0xffffff, 0xbbe8cc, 1.15);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffef7, 1.3);
    key.position.set(4.5, 7.2, 4.8);
    key.castShadow = true;
    key.shadow.mapSize.width = 1024;
    key.shadow.mapSize.height = 1024;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 16;
    key.shadow.camera.left = -3.2;
    key.shadow.camera.right = 3.2;
    key.shadow.camera.top = 4.5;
    key.shadow.camera.bottom = -1.5;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x99f6e4, 0.5);
    rim.position.set(-4.2, 3.8, -3.5);
    this.scene.add(rim);
  }

  buildPedestalAndBin() {
    // Soft studio pedestal
    const pedGeo = this.track(new THREE.CylinderGeometry(2.15, 2.3, 0.14, 48));
    const pedMat = this.track(new THREE.MeshStandardMaterial({
      color: 0xdcfce7,
      roughness: 0.75,
      metalness: 0.04
    }));
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.15;
    ped.receiveShadow = true;
    this.scene.add(ped);

    const ringGeo = this.track(new THREE.RingGeometry(2.08, 2.15, 48));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.track(new THREE.MeshBasicMaterial({
      color: 0x15803d,
      transparent: true,
      opacity: 0.25
    }));
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = -0.078;
    this.scene.add(ring);

    // Bin Base Tray
    const baseShape = createRoundedRectShape(1.94, 1.54, 0.16);
    const baseGeo = this.track(new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 10
    }));
    baseGeo.rotateX(-Math.PI / 2);
    const frameMat = this.track(new THREE.MeshStandardMaterial({
      color: 0x166534,
      roughness: 0.45,
      metalness: 0.15
    }));
    const baseMesh = new THREE.Mesh(baseGeo, frameMat);
    baseMesh.position.y = -0.08;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.scene.add(baseMesh);

    // 4 Corner Pillars for clean silhouette
    const pillarGeo = this.track(new THREE.CylinderGeometry(0.036, 0.036, BIN_TOP_Y + 0.06, 12));
    const pillarMat = this.track(new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.35,
      metalness: 0.3
    }));
    const corners = [
      [-0.86, -0.66],
      [0.86, -0.66],
      [-0.86, 0.66],
      [0.86, 0.66]
    ];
    corners.forEach(([cx, cz]) => {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(cx, (BIN_TOP_Y + 0.06) / 2, cz);
      this.scene.add(p);
    });

    // Semi-transparent dustbin wall (height = 2.95 units = 29.5 cm)
    const wallGeo = this.track(createHollowRoundedWallGeometry(1.84, 1.44, 0.03, BIN_TOP_Y, 0.14));
    const wallMat = this.track(new THREE.MeshPhysicalMaterial({
      color: 0xdcfce7,
      transparent: true,
      opacity: 0.24,
      roughness: 0.12,
      metalness: 0.0,
      transmission: 0.15,
      depthWrite: false,
      side: THREE.DoubleSide
    }));
    const wallMesh = new THREE.Mesh(wallGeo, wallMat);
    wallMesh.position.y = 0.0;
    wallMesh.renderOrder = 3;
    this.scene.add(wallMesh);

    // 85% Alert Threshold Band around bin perimeter
    // 85% full => distance = 29.5 - 0.85 * 25.5 = 7.825 cm => y = 2.95 - 0.7825 = 2.1675
    const alertY = BIN_TOP_Y - (EMPTY_CM - 0.85 * SPAN_CM) * CM_TO_UNIT;
    const bandGeo = this.track(createHollowRoundedWallGeometry(1.86, 1.46, 0.015, 0.025, 0.145));
    this.alertBandMat = this.track(new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.55
    }));
    const alertBand = new THREE.Mesh(bandGeo, this.alertBandMat);
    alertBand.position.y = alertY;
    this.scene.add(alertBand);

    // Top Collar Rim
    const rimGeo = this.track(createHollowRoundedWallGeometry(1.96, 1.56, 0.12, 0.1, 0.16));
    const rimMesh = new THREE.Mesh(rimGeo, frameMat);
    rimMesh.position.y = BIN_TOP_Y;
    rimMesh.castShadow = true;
    this.scene.add(rimMesh);

    // Raised Cutaway Lid (elevated cleanly on rear hinge struts so under-lid electronics are visible)
    const strutGeo = this.track(new THREE.BoxGeometry(0.08, 0.58, 0.08));
    const strutMat = this.track(new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.4,
      metalness: 0.5
    }));
    [-0.68, 0.68].forEach((sx) => {
      const strut = new THREE.Mesh(strutGeo, strutMat);
      strut.position.set(sx, BIN_TOP_Y + 0.32, -0.68);
      strut.rotation.x = -0.15;
      this.scene.add(strut);
    });

    // Under-lid electronics mounting plate (at y = 3.22, tilted slightly toward front viewer or flat)
    const plateShape = createRoundedRectShape(1.78, 1.38, 0.12);
    const plateGeo = this.track(new THREE.ExtrudeGeometry(plateShape, {
      depth: 0.04,
      bevelEnabled: false,
      curveSegments: 8
    }));
    plateGeo.rotateX(-Math.PI / 2);
    const plateMat = this.track(new THREE.MeshStandardMaterial({
      color: 0xecfdf5,
      transparent: true,
      opacity: 0.35,
      roughness: 0.3,
      depthWrite: false
    }));
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.y = BIN_TOP_Y + 0.38;
    this.scene.add(plate);

    // Outer Lid Canopy Cap (high enough at y = 3.56 so all parts under it are unobstructed)
    const lidGeo = this.track(new THREE.ExtrudeGeometry(createRoundedRectShape(2.0, 1.6, 0.18), {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 3,
      curveSegments: 10
    }));
    lidGeo.rotateX(-Math.PI / 2);
    const lidMat = this.track(new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.35,
      metalness: 0.12
    }));
    const lid = new THREE.Mesh(lidGeo, lidMat);
    lid.position.set(0, BIN_TOP_Y + 0.62, -0.06);
    lid.rotation.x = -0.14;
    lid.castShadow = true;
    this.scene.add(lid);

    // Lid handle on top
    const handleGeo = this.track(new THREE.BoxGeometry(0.46, 0.06, 0.09));
    const handleMat = this.track(new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.35,
      metalness: 0.25
    }));
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(0, BIN_TOP_Y + 0.81, -0.08);
    handle.rotation.x = -0.14;
    this.scene.add(handle);
  }

  registerPart(id, group, hitSize, labelLocalPos) {
    const hitGeo = this.track(new THREE.BoxGeometry(hitSize[0], hitSize[1], hitSize[2]));
    const hitMat = this.track(new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false
    }));
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData.partId = id;
    group.add(hitMesh);
    this.hitMeshes.push(hitMesh);

    const ringGeo = this.track(new THREE.RingGeometry(0.24, 0.28, 28));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.track(new THREE.MeshBasicMaterial({
      color: 0x0d9488,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide
    }));
    const highlightRing = new THREE.Mesh(ringGeo, ringMat);
    highlightRing.position.y = -0.06;
    group.add(highlightRing);

    const anchor = new THREE.Object3D();
    anchor.position.set(labelLocalPos[0], labelLocalPos[1], labelLocalPos[2]);
    group.add(anchor);

    this.partEntries.set(id, {
      id,
      group,
      hitMesh,
      highlightRing,
      ringMat,
      anchor,
      labelEl: null
    });
  }

  buildElectronics() {
    const pcbBlue = this.track(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.1 }));
    const pcbDark = this.track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.15 }));
    const pcbGreen = this.track(new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55, metalness: 0.08 }));
    const silverMetal = this.track(new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.25, metalness: 0.85 }));
    const darkMesh = this.track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, metalness: 0.2 }));
    const goldPin = this.track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.8 }));

    // 1. HC-SR04 Ultrasonic Sensor (centered at lid underside, y = 2.95..3.03)
    const hcsrGroup = new THREE.Group();
    hcsrGroup.position.set(0, BIN_TOP_Y + 0.08, 0.02);

    const hcBoard = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.56, 0.03, 0.26)), pcbBlue);
    hcsrGroup.add(hcBoard);

    const barrelGeo = this.track(new THREE.CylinderGeometry(0.085, 0.085, 0.11, 20));
    const innerConeGeo = this.track(new THREE.CylinderGeometry(0.062, 0.062, 0.02, 16));
    [-0.145, 0.145].forEach((tx) => {
      const barrel = new THREE.Mesh(barrelGeo, silverMetal);
      barrel.position.set(tx, -0.065, 0);
      hcsrGroup.add(barrel);

      const meshCap = new THREE.Mesh(innerConeGeo, darkMesh);
      meshCap.position.set(tx, -0.115, 0);
      hcsrGroup.add(meshCap);
    });

    const crystal = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.11, 0.03, 0.045)), silverMetal);
    crystal.position.set(0, 0.03, 0.04);
    hcsrGroup.add(crystal);

    // 4 HC-SR04 pins
    const pinGeo = this.track(new THREE.CylinderGeometry(0.009, 0.009, 0.06, 8));
    [-0.06, -0.02, 0.02, 0.06].forEach((px) => {
      const pin = new THREE.Mesh(pinGeo, goldPin);
      pin.rotation.x = Math.PI / 2;
      pin.position.set(px, 0, 0.155);
      hcsrGroup.add(pin);
    });

    this.scene.add(hcsrGroup);
    this.registerPart("hcsr04", hcsrGroup, [0.68, 0.34, 0.42], [0, -0.26, 0.22]);

    // 2. ESP32 Board
    const espGroup = new THREE.Group();
    espGroup.position.set(-0.56, BIN_TOP_Y + 0.24, -0.04);

    const espBoard = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.58, 0.03, 0.32)), pcbDark);
    espGroup.add(espBoard);

    const rfShield = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.24, 0.045, 0.22)), silverMetal);
    rfShield.position.set(-0.08, 0.036, 0);
    espGroup.add(rfShield);

    const antennaTrace = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.12, 0.008, 0.22)), goldPin);
    antennaTrace.position.set(-0.23, 0.018, 0);
    espGroup.add(antennaTrace);

    const usbPort = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.08, 0.04, 0.1)), silverMetal);
    usbPort.position.set(0.26, 0.03, 0);
    espGroup.add(usbPort);

    const espLedMat = this.track(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
    const espLed = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.025, 0.02, 0.025)), espLedMat);
    espLed.position.set(0.16, 0.024, 0.09);
    espGroup.add(espLed);

    // Wi-Fi pulse ring above ESP32 (visible especially on step 6)
    const wifiGeo = this.track(new THREE.RingGeometry(0.14, 0.18, 28));
    wifiGeo.rotateX(-Math.PI / 2);
    this.wifiPulseMat = this.track(new THREE.MeshBasicMaterial({
      color: 0x0d9488,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide
    }));
    this.wifiPulseRing = new THREE.Mesh(wifiGeo, this.wifiPulseMat);
    this.wifiPulseRing.position.set(-0.14, 0.12, 0);
    espGroup.add(this.wifiPulseRing);

    this.scene.add(espGroup);
    this.registerPart("esp32", espGroup, [0.7, 0.32, 0.44], [-0.42, 0.32, -0.06]);

    // 3. NEO-6M GPS Module + Ceramic Patch Antenna
    const gpsGroup = new THREE.Group();
    gpsGroup.position.set(0.56, BIN_TOP_Y + 0.24, -0.06);

    const gpsBoard = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.4, 0.03, 0.3)), pcbBlue);
    gpsGroup.add(gpsBoard);

    const ublox = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.18, 0.032, 0.18)), silverMetal);
    ublox.position.set(-0.04, 0.03, 0);
    gpsGroup.add(ublox);

    // Coax cable + ceramic patch antenna sitting slightly higher
    const coaxCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.14, 0.02, -0.04),
      new THREE.Vector3(0.24, 0.12, -0.08),
      new THREE.Vector3(0.12, 0.22, -0.14)
    ]);
    const coaxGeo = this.track(new THREE.TubeGeometry(coaxCurve, 14, 0.012, 8, false));
    const coaxMesh = new THREE.Mesh(coaxGeo, darkMesh);
    gpsGroup.add(coaxMesh);

    const antPlate = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.28, 0.018, 0.28)), pcbGreen);
    antPlate.position.set(0.08, 0.22, -0.14);
    gpsGroup.add(antPlate);

    const ceramicMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4, metalness: 0.05 }));
    const antCeramic = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.22, 0.045, 0.22)), ceramicMat);
    antCeramic.position.set(0.08, 0.25, -0.14);
    gpsGroup.add(antCeramic);

    const antDot = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 12)), silverMetal);
    antDot.position.set(0.08, 0.275, -0.14);
    gpsGroup.add(antDot);

    this.scene.add(gpsGroup);
    this.registerPart("gps", gpsGroup, [0.62, 0.44, 0.48], [0.28, 0.42, -0.1]);

    // 4. 1K + 2.2K Voltage Divider on ECHO line
    const divGroup = new THREE.Group();
    divGroup.position.set(-0.14, BIN_TOP_Y + 0.22, 0.38);

    const perfMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd9f99d, roughness: 0.6 }));
    const perfBoard = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.46, 0.024, 0.2)), perfMat);
    divGroup.add(perfBoard);

    const buildResistor = (xPos, zPos, bandColors) => {
      const rGroup = new THREE.Group();
      rGroup.position.set(xPos, 0.032, zPos);
      const bodyMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe7d3a7, roughness: 0.5 }));
      const body = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 12)), bodyMat);
      body.rotation.z = Math.PI / 2;
      rGroup.add(body);

      bandColors.forEach((hex, idx) => {
        const bMat = this.track(new THREE.MeshBasicMaterial({ color: hex }));
        const band = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.0235, 0.0235, 0.014, 12)), bMat);
        band.rotation.z = Math.PI / 2;
        band.position.x = -0.036 + idx * 0.024;
        rGroup.add(band);
      });

      const lead = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.005, 0.005, 0.18, 6)), silverMetal);
      lead.rotation.z = Math.PI / 2;
      rGroup.add(lead);
      return rGroup;
    };

    // 1K resistor (Brown, Black, Red, Gold)
    divGroup.add(buildResistor(-0.1, -0.035, [0x78350f, 0x111827, 0xdc2626, 0xfacc15]));
    // 2.2K resistor (Red, Red, Red, Gold)
    divGroup.add(buildResistor(0.1, 0.035, [0xdc2626, 0xdc2626, 0xdc2626, 0xfacc15]));

    // Jumper wires connecting HC-SR04 <-> Divider <-> ESP32
    this.trigWireMat = this.track(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }));
    const trigCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.02, -0.14, -0.2),
      new THREE.Vector3(-0.24, -0.04, -0.16),
      new THREE.Vector3(-0.42, 0.02, -0.3)
    ]);
    divGroup.add(new THREE.Mesh(this.track(new THREE.TubeGeometry(trigCurve, 12, 0.009, 6, false)), this.trigWireMat));

    this.echoWireMat = this.track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 }));
    const echoInCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, -0.14, -0.2),
      new THREE.Vector3(-0.02, -0.02, -0.08),
      new THREE.Vector3(-0.18, 0.02, -0.035)
    ]);
    divGroup.add(new THREE.Mesh(this.track(new THREE.TubeGeometry(echoInCurve, 12, 0.009, 6, false)), this.echoWireMat));

    const echoOutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.03, 0.0),
      new THREE.Vector3(-0.22, 0.06, -0.08),
      new THREE.Vector3(-0.36, 0.03, -0.28)
    ]);
    divGroup.add(new THREE.Mesh(this.track(new THREE.TubeGeometry(echoOutCurve, 12, 0.009, 6, false)), this.echoWireMat));

    this.scene.add(divGroup);
    this.registerPart("divider", divGroup, [0.58, 0.28, 0.34], [0.05, 0.04, 0.3]);
  }

  buildWasteAndMeasurements() {
    // Waste Level Mesh (rounded column rising from y = 0.02 up to wasteTopY)
    const wasteShape = createRoundedRectShape(1.66, 1.26, 0.11);
    const wasteGeo = this.track(new THREE.ExtrudeGeometry(wasteShape, {
      depth: 1.0,
      bevelEnabled: false,
      curveSegments: 10
    }));
    wasteGeo.rotateX(-Math.PI / 2);

    this.wasteMaterial = this.track(new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      roughness: 0.6,
      metalness: 0.05,
      transparent: true,
      opacity: 0.88
    }));
    this.wasteMesh = new THREE.Mesh(wasteGeo, this.wasteMaterial);
    this.wasteMesh.position.y = 0.02;
    this.wasteMesh.castShadow = true;
    this.wasteMesh.receiveShadow = true;
    this.scene.add(this.wasteMesh);

    // Waste top surface highlight plate
    const capGeo = this.track(new THREE.ShapeGeometry(wasteShape, 10));
    capGeo.rotateX(-Math.PI / 2);
    this.wasteCapMaterial = this.track(new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide
    }));
    this.wasteCapMesh = new THREE.Mesh(capGeo, this.wasteCapMaterial);
    this.scene.add(this.wasteCapMesh);

    // Measuring Line (sensor face y=2.95 down to wasteTopY) at x=0.48, z=0.38
    const lineMat = this.track(new THREE.MeshBasicMaterial({ color: 0x0f766e }));
    const shaftGeo = this.track(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 8));
    this.measureShaft = new THREE.Mesh(shaftGeo, lineMat);
    this.measureShaft.position.set(0.48, 1.5, 0.38);
    this.scene.add(this.measureShaft);

    const tickGeo = this.track(new THREE.BoxGeometry(0.18, 0.018, 0.02));
    this.measureTopTick = new THREE.Mesh(tickGeo, lineMat);
    this.measureTopTick.position.set(0.48, BIN_TOP_Y, 0.38);
    this.scene.add(this.measureTopTick);

    this.measureBottomTick = new THREE.Mesh(tickGeo, lineMat);
    this.measureBottomTick.position.set(0.48, 1.0, 0.38);
    this.scene.add(this.measureBottomTick);

    // Animated Ultrasonic Sound Wave Rings (downward teal, upward amber/emerald echo)
    const ringGeo = this.track(new THREE.TorusGeometry(0.24, 0.016, 10, 32));
    ringGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < 3; i++) {
      const downMat = this.track(new THREE.MeshBasicMaterial({
        color: 0x0d9488,
        transparent: true,
        opacity: 0
      }));
      const downMesh = new THREE.Mesh(ringGeo, downMat);
      this.scene.add(downMesh);
      this.downWaveRings.push({ mesh: downMesh, mat: downMat, phaseOffset: i * 0.14 });

      const upMat = this.track(new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0
      }));
      const upMesh = new THREE.Mesh(ringGeo, upMat);
      this.scene.add(upMesh);
      this.upWaveRings.push({ mesh: upMesh, mat: upMat, phaseOffset: i * 0.14 });
    }
  }

  createPartLabels() {
    if (!this.labelsLayerEl) return;
    this.labelsLayerEl.innerHTML = "";

    this.partEntries.forEach((entry, id) => {
      const info = PART_INFO[id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hiw-part-label";
      btn.innerHTML = `<span class="hiw-part-dot"></span><span>${info.label}</span>`;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.selectPart(this.selectedPartId === id ? null : id);
      });
      this.labelsLayerEl.appendChild(btn);
      entry.labelEl = btn;
    });

    this.measureBadgeEl = document.createElement("div");
    this.measureBadgeEl.className = "hiw-measure-badge";
    this.measureBadgeEl.textContent = `${this.fillToDistance(this.displayedFillPct).toFixed(1)} cm`;
    this.labelsLayerEl.appendChild(this.measureBadgeEl);
  }

  bindCanvasPointers() {
    if (!this.renderer) return;
    const dom = this.renderer.domElement;

    dom.addEventListener("pointerdown", (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener("pointerup", (e) => {
      if (!this.pointerDownPos) return;
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      this.pointerDownPos = null;
      if (Math.hypot(dx, dy) > 7) return;

      const rect = dom.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
      if (hits.length > 0) {
        const partId = hits[0].object.userData.partId;
        this.selectPart(this.selectedPartId === partId ? null : partId);
      } else if (this.selectedPartId) {
        this.selectPart(null);
      }
    });
  }

  selectPart(partId) {
    this.selectedPartId = partId && PART_INFO[partId] ? partId : null;

    if (this.partCard && this.partCardTitle && this.partCardDesc) {
      if (this.selectedPartId) {
        const info = PART_INFO[this.selectedPartId];
        this.partCardTitle.textContent = info.title;
        this.partCardDesc.textContent = info.desc;
        this.partCard.hidden = false;
      } else {
        this.partCard.hidden = true;
      }
    }

    this.partEntries.forEach((entry, id) => {
      if (entry.labelEl) {
        entry.labelEl.classList.toggle("is-active", id === this.selectedPartId);
      }
    });
    this.needsSingleRender = true;
  }

  startStepPlayback() {
    this.isPlayingSteps = true;
    this.updatePlayButtonUI();
    let idx = this.activeStep ? this.activeStep - 1 : 0;
    this.setActiveStep(STEPS[idx].num);

    if (this.stepTimerId) clearInterval(this.stepTimerId);
    this.stepTimerId = setInterval(() => {
      idx += 1;
      if (idx >= STEPS.length) {
        this.stopStepPlayback(false);
        return;
      }
      this.setActiveStep(STEPS[idx].num);
    }, 3200);
  }

  stopStepPlayback(clearStep = false) {
    this.isPlayingSteps = false;
    if (this.stepTimerId) {
      clearInterval(this.stepTimerId);
      this.stepTimerId = null;
    }
    if (clearStep) {
      this.setActiveStep(null);
    }
    this.updatePlayButtonUI();
  }

  updatePlayButtonUI() {
    if (!this.btnPlaySteps) return;
    const span = this.btnPlaySteps.querySelector("span");
    this.btnPlaySteps.setAttribute("aria-pressed", this.isPlayingSteps ? "true" : "false");
    if (span) {
      span.textContent = this.isPlayingSteps ? "Pause steps" : "Play step-by-step";
    }
  }

  setActiveStep(stepNum) {
    this.activeStep = stepNum;
    const step = STEPS.find((s) => s.num === stepNum) || null;

    this.stepItems.forEach((el) => {
      const n = Number(el.getAttribute("data-hiw-step"));
      el.classList.toggle("is-active", step !== null && n === step.num);
    });

    if (this.stepBanner) {
      if (step) {
        this.stepBannerTag.textContent = `Step ${step.num} of ${STEPS.length}`;
        this.stepBannerTitle.textContent = step.title;
        this.stepBannerDesc.textContent = step.desc;
        this.stepBanner.hidden = false;
      } else {
        this.stepBanner.hidden = true;
      }
    }
    this.needsSingleRender = true;
  }

  resetView() {
    if (!this.camera || !this.controls) return;
    const w = this.viewportEl ? Math.max(1, this.viewportEl.clientWidth) : 800;
    const h = this.viewportEl ? Math.max(1, this.viewportEl.clientHeight) : 520;
    const camScale = w / h < 0.95 ? 1.24 : 1.0;
    this.camera.position.copy(DEFAULT_CAM_POS).multiplyScalar(camScale);
    this.controls.target.copy(DEFAULT_CAM_TARGET);
    this.controls.autoRotate = !isReducedMotion();
    this.controls.update();
    this.needsSingleRender = true;
  }

  handleResize() {
    if (!this.initialized || !this.renderer || !this.camera || !this.viewportEl) return;
    const w = Math.max(1, this.viewportEl.clientWidth);
    const h = Math.max(1, this.viewportEl.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.needsSingleRender = true;
  }

  updateLoopState() {
    const shouldRun = this.initialized && this.isTabActive && !this.isPageHidden && !this.webglFailed;
    if (shouldRun && this.rafId === null) {
      this.clock.getDelta();
      const tick = () => {
        this.rafId = requestAnimationFrame(tick);
        this.renderFrame();
      };
      this.rafId = requestAnimationFrame(tick);
    } else if (!shouldRun && this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  getWasteColors(fillPct) {
    if (fillPct >= ALERT_THRESHOLD_PCT) {
      return { body: 0xdc2626, cap: 0xf87171 };
    }
    if (fillPct >= 60) {
      return { body: 0xd97706, cap: 0xfbbf24 };
    }
    return { body: 0x16a34a, cap: 0x4ade80 };
  }

  renderFrame() {
    if (!this.renderer || !this.scene || !this.camera) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const reduced = isReducedMotion();

    if (!reduced) {
      this.displayedFillPct += (this.targetFillPct - this.displayedFillPct) * Math.min(1, dt * 8);
      this.waveClock = (this.waveClock + dt * 0.65) % 1;
    } else {
      this.displayedFillPct = this.targetFillPct;
      if (!this.needsSingleRender) return;
      this.needsSingleRender = false;
    }

    if (this.controls) {
      this.controls.update();
    }

    // Update waste mesh height & color
    const distCm = this.fillToDistance(this.displayedFillPct);
    const wasteTopY = Math.max(0.03, BIN_TOP_Y - distCm * CM_TO_UNIT);
    const wasteHeight = Math.max(0.015, wasteTopY - 0.02);
    this.wasteMesh.scale.y = wasteHeight;
    this.wasteCapMesh.position.y = wasteTopY + 0.002;

    const { body, cap } = this.getWasteColors(this.displayedFillPct);
    this.wasteMaterial.color.setHex(body);
    this.wasteCapMaterial.color.setHex(cap);

    // Update measuring line from sensor face (y=BIN_TOP_Y) to wasteTopY
    const spanY = Math.max(0.05, BIN_TOP_Y - wasteTopY);
    this.measureShaft.scale.y = spanY;
    this.measureShaft.position.y = wasteTopY + spanY / 2;
    this.measureBottomTick.position.y = wasteTopY;

    // Update sound wave rings (downward 0..0.48, upward echo 0.48..0.96)
    const sensorOriginY = BIN_TOP_Y - 0.08;
    const travelDist = Math.max(0.15, sensorOriginY - wasteTopY);

    if (reduced) {
      this.downWaveRings.forEach((ring, i) => {
        const f = (i + 1) / (this.downWaveRings.length + 1);
        ring.mesh.position.set(0, sensorOriginY - travelDist * f, 0);
        const s = 0.35 + f * 0.9;
        ring.mesh.scale.set(s, s, s);
        ring.mat.opacity = 0.45;
      });
      this.upWaveRings.forEach((ring) => {
        ring.mat.opacity = 0;
      });
    } else {
      const stepFocus = this.activeStep;
      this.downWaveRings.forEach((ring) => {
        const t = (this.waveClock - ring.phaseOffset + 1) % 1;
        if (t < 0.46) {
          const p = t / 0.46;
          ring.mesh.position.set(0, sensorOriginY - travelDist * p, 0);
          const s = 0.28 + p * 1.15;
          ring.mesh.scale.set(s, s, s);
          const boost = stepFocus === 2 ? 0.95 : 0.65;
          ring.mat.opacity = Math.sin(p * Math.PI) * boost;
        } else {
          ring.mat.opacity = 0;
        }
      });

      this.upWaveRings.forEach((ring) => {
        const t = (this.waveClock - ring.phaseOffset + 1) % 1;
        if (t >= 0.46 && t < 0.92) {
          const p = (t - 0.46) / 0.46;
          ring.mesh.position.set(0, wasteTopY + travelDist * p, 0);
          const s = 1.35 - p * 0.95;
          ring.mesh.scale.set(s, s, s);
          const boost = stepFocus === 3 ? 0.95 : 0.65;
          ring.mat.opacity = Math.sin(p * Math.PI) * boost;
        } else {
          ring.mat.opacity = 0;
        }
      });
    }

    // Step highlights & Wi-Fi pulse
    const activeStepObj = this.activeStep ? STEPS.find((s) => s.num === this.activeStep) : null;
    const stepParts = activeStepObj ? activeStepObj.parts : [];

    this.partEntries.forEach((entry, id) => {
      const isHighlighted = id === this.selectedPartId || stepParts.includes(id);
      entry.ringMat.opacity = isHighlighted ? 0.85 : 0;
      if (isHighlighted && !reduced) {
        const pulse = 1 + Math.sin(performance.now() * 0.006) * 0.1;
        entry.highlightRing.scale.set(pulse, pulse, pulse);
      } else {
        entry.highlightRing.scale.set(1, 1, 1);
      }
    });

    if (this.wifiPulseRing && this.wifiPulseMat) {
      if (this.activeStep === 6 && !reduced) {
        const wt = (performance.now() * 0.0012) % 1;
        const ws = 0.8 + wt * 2.2;
        this.wifiPulseRing.scale.set(ws, ws, ws);
        this.wifiPulseMat.opacity = (1 - wt) * 0.8;
      } else {
        this.wifiPulseMat.opacity = 0;
      }
    }

    if (this.trigWireMat && this.echoWireMat) {
      this.trigWireMat.emissive.setHex(this.activeStep === 1 ? 0xfacc15 : 0x000000);
      this.trigWireMat.emissiveIntensity = this.activeStep === 1 ? 0.65 : 0;
      this.echoWireMat.emissive.setHex(this.activeStep === 3 ? 0xf97316 : 0x000000);
      this.echoWireMat.emissiveIntensity = this.activeStep === 3 ? 0.65 : 0;
    }

    this.renderer.render(this.scene, this.camera);
    this.updateProjectedLabels(wasteTopY);
  }

  updateProjectedLabels(wasteTopY) {
    if (!this.viewportEl || !this.camera) return;
    const w = this.viewportEl.clientWidth;
    const h = this.viewportEl.clientHeight;
    if (w <= 0 || h <= 0) return;

    const projVec = new THREE.Vector3();
    const padX = 56;
    const padY = 22;

    this.partEntries.forEach((entry) => {
      if (!entry.labelEl) return;
      entry.anchor.getWorldPosition(projVec);
      projVec.project(this.camera);

      if (projVec.z > 1) {
        entry.labelEl.style.display = "none";
        return;
      }
      const x = Math.max(padX, Math.min(w - padX, (projVec.x * 0.5 + 0.5) * w));
      const y = Math.max(padY, Math.min(h - 44, (-projVec.y * 0.5 + 0.5) * h));
      entry.labelEl.style.display = "inline-flex";
      entry.labelEl.style.left = `${x}px`;
      entry.labelEl.style.top = `${y}px`;
    });

    if (this.measureBadgeEl) {
      projVec.set(0.56, (BIN_TOP_Y + wasteTopY) / 2, 0.42);
      projVec.project(this.camera);
      if (projVec.z > 1) {
        this.measureBadgeEl.style.display = "none";
      } else {
        const mx = Math.max(44, Math.min(w - 44, (projVec.x * 0.5 + 0.5) * w));
        const my = Math.max(padY, Math.min(h - 44, (-projVec.y * 0.5 + 0.5) * h));
        this.measureBadgeEl.style.display = "block";
        this.measureBadgeEl.style.left = `${mx}px`;
        this.measureBadgeEl.style.top = `${my}px`;
      }
    }
  }

  dispose() {
    this.stopStepPlayback(false);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.onVisibilityChange) {
      document.removeEventListener("visibilitychange", this.onVisibilityChange);
    }
    if (this.controls) {
      this.controls.dispose();
      this.controls = null;
    }
    this.disposables.forEach((item) => {
      if (item && typeof item.dispose === "function") {
        item.dispose();
      }
    });
    this.disposables = [];
    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement && this.renderer.domElement.parentElement) {
        this.renderer.domElement.remove();
      }
      this.renderer = null;
    }
    this.initialized = false;
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.ecoHowItWorks3d = new HowItWorks3DController();
  if (window.app && typeof window.app.getHowItWorksSnapshot === "function") {
    window.ecoHowItWorks3d.syncData(window.app.getHowItWorksSnapshot());
  }
});
