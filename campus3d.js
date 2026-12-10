import * as THREE from "./vendor/three/three.module.min.js";
import { OrbitControls } from "./vendor/three/OrbitControls.js";
import { mergeGeometries } from "./vendor/three/BufferGeometryUtils.js";

// Editable lookup of campus & neighborhood building names keyed by OpenStreetMap way ID.
// Edit or add entries here to label any currently unnamed DSCE buildings in the 3D view.
export const CAMPUS_BUILDING_NAMES = {
  // Named in OpenStreetMap:
  "way/442048031": "Sagar Hospital",
  "way/188433218": "Geological Survey of India",
  "way/347155114": "Gangothri Galaxy Apartments",
  "way/347225309": "Belagu"
  // Examples of unnamed DSCE campus buildings you can name here:
  // "way/347171763": "Academic Block",
  // "way/347599940": "CSE Building",
  // "way/1270560973": "Cafeteria Block",
};

const OSM_DATA_URL = "./campus-osm.json";
const METERS_PER_LAT = 111320;
const DEFAULT_CAM_POS = new THREE.Vector3(95, 118, 168);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0, 0);
const INTRO_START_POS = new THREE.Vector3(240, 215, 290);

function escapeText(value) {
  return String(value ?? "");
}

function isReducedMotion() {
  return typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

class Campus3DController {
  constructor() {
    this.initialized = false;
    this.initializing = false;
    this.webglFailed = false;
    this.isTabActive = false;
    this.rafId = null;
    this.clock = new THREE.Clock();

    this.latestSnapshot = null;
    this.osm = null;
    this.center = { lat: 12.907792, lng: 77.56674 };
    this.metersPerLng = METERS_PER_LAT * Math.cos((this.center.lat * Math.PI) / 180);

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.hemiLight = null;
    this.dirLight = null;

    this.campusBuildingsMesh = null;
    this.outerBuildingsMesh = null;
    this.campusFaceRanges = [];
    this.outerFaceRanges = [];
    this.buildingLabelEntries = [];
    this.buildingFootprints = []; // [{ minX, maxX, minZ, maxZ, polyXZ, height }]

    this.binEntries = new Map(); // id -> { group, fillMesh, hitMesh, ringMesh, labelEl, dropAnim, isLive }
    this.binHitMeshes = [];
    this.selectedBinId = null;

    this.isEvening = false;
    this.autoRotate = false;
    this.flyAnim = null;
    this.pointerDownPos = null;
    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2();
    this.disposables = [];

    this.viewportEl = document.getElementById("campus3dViewport");
    this.canvasHostEl = document.getElementById("campus3dCanvasHost");
    this.labelsLayerEl = document.getElementById("campus3dLabelsLayer");
    this.buildingTipEl = document.getElementById("campus3dBuildingTip");
    this.loadingEl = document.getElementById("campus3dLoading");
    this.fallbackEl = document.getElementById("campus3dFallback");

    this.binCardEl = document.getElementById("campus3dBinCard");
    this.cardIdEl = document.getElementById("campus3dCardId");
    this.cardNameEl = document.getElementById("campus3dCardName");
    this.cardLocEl = document.getElementById("campus3dCardLoc");
    this.cardFillEl = document.getElementById("campus3dCardFill");
    this.cardStatusEl = document.getElementById("campus3dCardStatus");
    this.btnCloseCardEl = document.getElementById("btn3dCloseCard");

    this.btnResetView = document.getElementById("btn3dResetView");
    this.btnAutoRotate = document.getElementById("btn3dAutoRotate");
    this.btnDayNight = document.getElementById("btn3dDayNight");
    this.flyButtonsEl = document.getElementById("campus3dFlyButtons");

    this.bindUiEvents();
  }

  bindUiEvents() {
    if (this.btnResetView) {
      this.btnResetView.addEventListener("click", () => {
        this.flyToCamera(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET, 1100);
      });
    }

    if (this.btnAutoRotate) {
      this.btnAutoRotate.addEventListener("click", () => {
        this.autoRotate = !this.autoRotate;
        if (this.controls) {
          this.controls.autoRotate = this.autoRotate;
        }
        this.btnAutoRotate.textContent = this.autoRotate ? "Auto-rotate: On" : "Auto-rotate: Off";
        this.btnAutoRotate.setAttribute("aria-pressed", this.autoRotate ? "true" : "false");
        this.btnAutoRotate.classList.toggle("btn-primary", this.autoRotate);
        this.btnAutoRotate.classList.toggle("btn-secondary", !this.autoRotate);
      });
    }

    if (this.btnDayNight) {
      this.btnDayNight.addEventListener("click", () => {
        this.isEvening = !this.isEvening;
        this.applyEnvironmentMood();
        this.btnDayNight.textContent = this.isEvening ? "Day" : "Evening";
        this.btnDayNight.setAttribute("aria-pressed", this.isEvening ? "true" : "false");
        this.btnDayNight.classList.toggle("btn-primary", this.isEvening);
        this.btnDayNight.classList.toggle("btn-secondary", !this.isEvening);
      });
    }

    if (this.btnCloseCardEl) {
      this.btnCloseCardEl.addEventListener("click", () => this.hideBinCard());
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.stopRenderLoop();
      } else if (this.isTabActive && this.initialized && !this.webglFailed) {
        this.startRenderLoop();
      }
    });

    window.addEventListener("beforeunload", () => this.dispose());
  }

  setTabActive(active, snapshot) {
    this.isTabActive = Boolean(active);
    if (snapshot) {
      this.latestSnapshot = snapshot;
    }

    if (this.isTabActive) {
      if (!this.initialized && !this.initializing && !this.webglFailed) {
        this.init();
      } else if (this.initialized && !this.webglFailed) {
        this.handleResize();
        if (this.latestSnapshot) {
          this.syncBinsFromSnapshot(this.latestSnapshot);
        }
        this.startRenderLoop();
      }
    } else {
      this.stopRenderLoop();
    }
  }

  syncData(snapshot) {
    this.latestSnapshot = snapshot;
    if (this.initialized && !this.webglFailed && snapshot) {
      this.syncBinsFromSnapshot(snapshot);
    }
  }

  latLngToXZ(lat, lng) {
    const x = (lng - this.center.lng) * this.metersPerLng;
    const z = -(lat - this.center.lat) * METERS_PER_LAT;
    return [x, z];
  }

  getBuildingDisplayName(building) {
    const override = CAMPUS_BUILDING_NAMES[building.id];
    if (override) return override;
    if (building.name) return building.name;
    return "";
  }

  async init() {
    if (this.initialized || this.initializing) return;
    this.initializing = true;

    try {
      if (!this.viewportEl || !this.canvasHostEl) return;

      // Test WebGL support gracefully
      let testCanvas = document.createElement("canvas");
      const gl = testCanvas.getContext("webgl2") || testCanvas.getContext("webgl") || testCanvas.getContext("experimental-webgl");
      testCanvas = null;
      if (!gl) {
        this.showWebglFallback();
        return;
      }

      const res = await fetch(OSM_DATA_URL);
      if (!res.ok) throw new Error(`Failed to load OSM data: HTTP ${res.status}`);
      this.osm = await res.json();
      if (this.osm && this.osm.center) {
        this.center = this.osm.center;
        this.metersPerLng = METERS_PER_LAT * Math.cos((this.center.lat * Math.PI) / 180);
      }

      this.setupThreeScene();
      this.buildCampusWorld();
      this.setupInteractionHandlers();

      if (this.latestSnapshot) {
        this.syncBinsFromSnapshot(this.latestSnapshot);
      } else if (window.app && typeof window.app.get3dSnapshot === "function") {
        this.syncBinsFromSnapshot(window.app.get3dSnapshot());
      }

      if (this.loadingEl) this.loadingEl.hidden = true;
      this.initialized = true;
      this.handleResize();

      if (!isReducedMotion()) {
        this.camera.position.copy(INTRO_START_POS);
        this.controls.target.set(0, 0, 0);
        this.controls.update();
        this.flyToCamera(DEFAULT_CAM_POS, DEFAULT_CAM_TARGET, 3200);
      } else {
        this.camera.position.copy(DEFAULT_CAM_POS);
        this.controls.target.copy(DEFAULT_CAM_TARGET);
        this.controls.update();
      }

      if (this.isTabActive && !document.hidden) {
        this.startRenderLoop();
      }
    } catch (err) {
      console.warn("3D Campus initialization error:", err);
      this.showWebglFallback();
    } finally {
      this.initializing = false;
    }
  }

  showWebglFallback() {
    this.webglFailed = true;
    if (this.loadingEl) this.loadingEl.hidden = true;
    if (this.fallbackEl) this.fallbackEl.hidden = false;
  }

  setupThreeScene() {
    const width = Math.max(this.viewportEl.clientWidth || 800, 320);
    const height = Math.max(this.viewportEl.clientHeight || 500, 320);

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(45, width / height, 1, 2200);
    this.camera.position.copy(DEFAULT_CAM_POS);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.canvasHostEl.innerHTML = "";
    this.canvasHostEl.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.47; // Prevent going below ground
    this.controls.minPolarAngle = 0.12;
    this.controls.minDistance = 24;
    this.controls.maxDistance = 680;
    this.controls.autoRotate = this.autoRotate;
    this.controls.autoRotateSpeed = 0.65;
    this.controls.target.copy(DEFAULT_CAM_TARGET);

    this.controls.addEventListener("start", () => {
      // Cancel cinematic fly-over / tween immediately when user interacts
      this.flyAnim = null;
    });

    this.hemiLight = new THREE.HemisphereLight(0xf0fdf4, 0x94a3b8, 0.95);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    this.dirLight.position.set(160, 230, 140);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 20;
    this.dirLight.shadow.camera.far = 750;
    const d = 260;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);

    this.applyEnvironmentMood();

    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.viewportEl);
    } else {
      window.addEventListener("resize", () => this.handleResize());
    }
  }

  applyEnvironmentMood() {
    if (!this.scene) return;
    if (this.isEvening) {
      const skyColor = new THREE.Color(0x1e293b);
      this.scene.background = skyColor;
      this.scene.fog = new THREE.FogExp2(0x1e293b, 0.00145);
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0x93c5fd);
        this.hemiLight.groundColor.setHex(0x1e293b);
        this.hemiLight.intensity = 0.7;
      }
      if (this.dirLight) {
        this.dirLight.color.setHex(0xfb923c);
        this.dirLight.intensity = 1.05;
        this.dirLight.position.set(-190, 95, 160);
      }
      if (this.viewportEl) {
        this.viewportEl.style.background = "linear-gradient(180deg, #0f172a 0%, #1e293b 100%)";
      }
    } else {
      const skyColor = new THREE.Color(0xdff2ea);
      this.scene.background = skyColor;
      this.scene.fog = new THREE.FogExp2(0xdff2ea, 0.00115);
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0xf0fdf4);
        this.hemiLight.groundColor.setHex(0x94a3b8);
        this.hemiLight.intensity = 0.95;
      }
      if (this.dirLight) {
        this.dirLight.color.setHex(0xfffbeb);
        this.dirLight.intensity = 1.35;
        this.dirLight.position.set(160, 230, 140);
      }
      if (this.viewportEl) {
        this.viewportEl.style.background = "linear-gradient(180deg, #dff2ea 0%, #eefaf4 100%)";
      }
    }
  }

  normalizeGeometryForMerge(geom) {
    const g = geom.index ? geom.toNonIndexed() : geom;
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute("position");
    const norm = g.getAttribute("normal");
    if (!pos || !norm || pos.count === 0) {
      g.dispose();
      return null;
    }
    // Strip extra attributes like uv so mergeGeometries never mismatches
    for (const key of Object.keys(g.attributes)) {
      if (key !== "position" && key !== "normal") {
        g.deleteAttribute(key);
      }
    }
    return g;
  }

  createFlatPolygonGeometry(latLngPts, yOffset, thickness = 0.04) {
    if (!latLngPts || latLngPts.length < 3) return null;
    const shape = new THREE.Shape();
    let area = 0;
    const pts2d = latLngPts.map(([la, ln]) => {
      const [x, z] = this.latLngToXZ(la, ln);
      return [x, -z];
    });
    for (let i = 0; i < pts2d.length; i++) {
      const [x1, y1] = pts2d[i];
      const [x2, y2] = pts2d[(i + 1) % pts2d.length];
      area += x1 * y2 - x2 * y1;
    }
    if (Math.abs(area) < 0.25) return null;

    shape.moveTo(pts2d[0][0], pts2d[0][1]);
    for (let i = 1; i < pts2d.length; i++) {
      shape.lineTo(pts2d[i][0], pts2d[i][1]);
    }
    shape.closePath();

    const geom = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 1 });
    geom.rotateX(-Math.PI / 2);
    geom.translate(0, yOffset, 0);
    return this.normalizeGeometryForMerge(geom);
  }

  createBuildingGeometry(building) {
    const pts = building.pts;
    if (!pts || pts.length < 3) return null;
    const pts2d = pts.map(([la, ln]) => {
      const [x, z] = this.latLngToXZ(la, ln);
      return [x, -z];
    });
    let area = 0;
    let cx = 0;
    let cz = 0;
    for (let i = 0; i < pts2d.length; i++) {
      const [x1, y1] = pts2d[i];
      const [x2, y2] = pts2d[(i + 1) % pts2d.length];
      area += x1 * y2 - x2 * y1;
      cx += x1;
      cz += -y1;
    }
    if (Math.abs(area) < 1.0) return null;

    const shape = new THREE.Shape();
    shape.moveTo(pts2d[0][0], pts2d[0][1]);
    for (let i = 1; i < pts2d.length; i++) {
      shape.lineTo(pts2d[i][0], pts2d[i][1]);
    }
    shape.closePath();

    const height = Math.max(3, Number(building.height) || 8);
    const geom = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 1 });
    geom.rotateX(-Math.PI / 2);
    const normGeom = this.normalizeGeometryForMerge(geom);
    if (!normGeom) return null;

    return {
      geom: normGeom,
      height,
      polyXZ: pts2d.map(([x, y]) => [x, -y]),
      center: new THREE.Vector3(cx / pts2d.length, height + 2.5, cz / pts2d.length)
    };
  }

  createRoadStripGeometry(latLngPts, width, yOffset) {
    if (!latLngPts || latLngPts.length < 2) return null;
    const positions = [];
    const normals = [];
    const halfW = width / 2;

    const xzPts = latLngPts.map(([la, ln]) => this.latLngToXZ(la, ln));
    for (let i = 0; i < xzPts.length - 1; i++) {
      const [x1, z1] = xzPts[i];
      const [x2, z2] = xzPts[i + 1];
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;

      const nx = (-dz / len) * halfW;
      const nz = (dx / len) * halfW;

      const ax = x1 + nx, az = z1 + nz;
      const bx = x1 - nx, bz = z1 - nz;
      const cx = x2 + nx, cz = z2 + nz;
      const dxp = x2 - nx, dzp = z2 - nz;

      // Two triangles facing +Y
      positions.push(
        ax, yOffset, az,
        bx, yOffset, bz,
        cx, yOffset, cz,
        bx, yOffset, bz,
        dxp, yOffset, dzp,
        cx, yOffset, cz
      );
      for (let k = 0; k < 6; k++) {
        normals.push(0, 1, 0);
      }
    }

    if (positions.length === 0) return null;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    return geom;
  }

  buildCampusWorld() {
    // Ground plane
    const groundGeom = new THREE.PlaneGeometry(1800, 1800);
    groundGeom.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0xeef5ef, roughness: 0.95, metalness: 0.0 });
    const ground = new THREE.Mesh(groundGeom, groundMat);
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.disposables.push(groundGeom, groundMat);

    // Subtle campus boundary surface
    if (this.osm.campusPoly && this.osm.campusPoly.length >= 3) {
      const campusGeom = this.createFlatPolygonGeometry(this.osm.campusPoly, 0.01, 0.04);
      if (campusGeom) {
        const campusMat = new THREE.MeshStandardMaterial({ color: 0xe2f3e8, roughness: 0.92 });
        const campusMesh = new THREE.Mesh(campusGeom, campusMat);
        campusMesh.receiveShadow = true;
        this.scene.add(campusMesh);
        this.disposables.push(campusGeom, campusMat);
      }
    }

    // Green areas
    const greenGeoms = [];
    for (const g of this.osm.green || []) {
      const geom = this.createFlatPolygonGeometry(g.pts, 0.03, 0.08);
      if (geom) greenGeoms.push(geom);
    }
    if (greenGeoms.length > 0) {
      const mergedGreen = mergeGeometries(greenGeoms, false);
      greenGeoms.forEach(g => g.dispose());
      if (mergedGreen) {
        const greenMat = new THREE.MeshStandardMaterial({ color: 0x9ae6b4, roughness: 0.9 });
        const greenMesh = new THREE.Mesh(mergedGreen, greenMat);
        greenMesh.receiveShadow = true;
        this.scene.add(greenMesh);
        this.disposables.push(mergedGreen, greenMat);
      }
    }

    // Water features
    const waterGeoms = [];
    for (const w of this.osm.water || []) {
      const geom = w.closed
        ? this.createFlatPolygonGeometry(w.pts, 0.02, 0.09)
        : this.createRoadStripGeometry(w.pts, 3.5, 0.07);
      if (geom) waterGeoms.push(geom);
    }
    if (waterGeoms.length > 0) {
      const mergedWater = mergeGeometries(waterGeoms, false);
      waterGeoms.forEach(g => g.dispose());
      if (mergedWater) {
        const waterMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.35, metalness: 0.1 });
        const waterMesh = new THREE.Mesh(mergedWater, waterMat);
        waterMesh.receiveShadow = true;
        this.scene.add(waterMesh);
        this.disposables.push(mergedWater, waterMat);
      }
    }

    // Roads & Footpaths
    const roadGeoms = [];
    for (const r of this.osm.roads || []) {
      const geom = this.createRoadStripGeometry(r.pts, r.width || 5, 0.09);
      if (geom) roadGeoms.push(geom);
    }
    if (roadGeoms.length > 0) {
      const mergedRoads = mergeGeometries(roadGeoms, false);
      roadGeoms.forEach(g => g.dispose());
      if (mergedRoads) {
        const roadMat = new THREE.MeshStandardMaterial({ color: 0xb8c5bd, roughness: 0.88 });
        const roadMesh = new THREE.Mesh(mergedRoads, roadMat);
        roadMesh.receiveShadow = true;
        this.scene.add(roadMesh);
        this.disposables.push(mergedRoads, roadMat);
      }
    }

    const footGeoms = [];
    for (const fp of this.osm.footpaths || []) {
      const geom = this.createRoadStripGeometry(fp.pts, 2.2, 0.12);
      if (geom) footGeoms.push(geom);
    }
    if (footGeoms.length > 0) {
      const mergedFoot = mergeGeometries(footGeoms, false);
      footGeoms.forEach(g => g.dispose());
      if (mergedFoot) {
        const footMat = new THREE.MeshStandardMaterial({ color: 0xd9d4c0, roughness: 0.92 });
        const footMesh = new THREE.Mesh(mergedFoot, footMat);
        footMesh.receiveShadow = true;
        this.scene.add(footMesh);
        this.disposables.push(mergedFoot, footMat);
      }
    }

    // Buildings: merged into 2 meshes (campus vs surrounding), with faceRanges for O(log N) hover/tap picking
    const campusGeoms = [];
    const outerGeoms = [];
    let campusFaceCursor = 0;
    let outerFaceCursor = 0;

    for (const b of this.osm.buildings || []) {
      const built = this.createBuildingGeometry(b);
      if (!built) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [px, pz] of built.polyXZ) {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (pz < minZ) minZ = pz;
        if (pz > maxZ) maxZ = pz;
      }
      this.buildingFootprints.push({ minX, maxX, minZ, maxZ, polyXZ: built.polyXZ, height: built.height });
      const faceCount = built.geom.getAttribute("position").count / 3;
      const displayName = this.getBuildingDisplayName(b);

      if (displayName) {
        const labelEl = document.createElement("div");
        labelEl.className = "campus3d-bldg-label";
        labelEl.textContent = displayName;
        if (this.labelsLayerEl) this.labelsLayerEl.appendChild(labelEl);
        this.buildingLabelEntries.push({ el: labelEl, worldPos: built.center });
      }

      if (b.inCampus) {
        campusGeoms.push(built.geom);
        this.campusFaceRanges.push({
          startFace: campusFaceCursor,
          endFace: campusFaceCursor + faceCount - 1,
          building: b
        });
        campusFaceCursor += faceCount;
      } else {
        outerGeoms.push(built.geom);
        this.outerFaceRanges.push({
          startFace: outerFaceCursor,
          endFace: outerFaceCursor + faceCount - 1,
          building: b
        });
        outerFaceCursor += faceCount;
      }
    }

    if (campusGeoms.length > 0) {
      const mergedCampus = mergeGeometries(campusGeoms, false);
      campusGeoms.forEach(g => g.dispose());
      if (mergedCampus) {
        const campusBldgMat = new THREE.MeshStandardMaterial({
          color: 0xf7faf6,
          roughness: 0.72,
          metalness: 0.04
        });
        this.campusBuildingsMesh = new THREE.Mesh(mergedCampus, campusBldgMat);
        this.campusBuildingsMesh.castShadow = true;
        this.campusBuildingsMesh.receiveShadow = true;
        this.scene.add(this.campusBuildingsMesh);
        this.disposables.push(mergedCampus, campusBldgMat);
      }
    }

    if (outerGeoms.length > 0) {
      const mergedOuter = mergeGeometries(outerGeoms, false);
      outerGeoms.forEach(g => g.dispose());
      if (mergedOuter) {
        const outerBldgMat = new THREE.MeshStandardMaterial({
          color: 0xdce4df,
          roughness: 0.85,
          metalness: 0.02
        });
        this.outerBuildingsMesh = new THREE.Mesh(mergedOuter, outerBldgMat);
        this.outerBuildingsMesh.castShadow = true;
        this.outerBuildingsMesh.receiveShadow = true;
        this.scene.add(this.outerBuildingsMesh);
        this.disposables.push(mergedOuter, outerBldgMat);
      }
    }
  }

  getSurfaceHeightAtXZ(x, z) {
    let maxH = 0;
    for (const fp of this.buildingFootprints) {
      if (x < fp.minX || x > fp.maxX || z < fp.minZ || z > fp.maxZ) continue;
      let inside = false;
      const poly = fp.polyXZ;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], zi = poly[i][1];
        const xj = poly[j][0], zj = poly[j][1];
        const intersect = ((zi > z) !== (zj > z)) &&
          (x < (xj - xi) * (z - zi) / ((zj - zi) || 1e-12) + xi);
        if (intersect) inside = !inside;
      }
      if (inside && fp.height > maxH) {
        maxH = fp.height;
      }
    }
    return maxH;
  }

  getFillColorHex(bin) {
    if (bin.fillPercent >= bin.alertThresholdPct) return 0xdc2626;
    if (bin.fillPercent >= 60) return 0xd97706;
    return 0x16a34a;
  }

  getStatusMeta(bin) {
    if (bin.fillPercent >= bin.alertThresholdPct) {
      return { text: "Needs pickup", pillClass: "red", labelClass: "status-red", dotColor: "#dc2626" };
    }
    if (bin.fillPercent >= 60) {
      return { text: "Getting full", pillClass: "amber", labelClass: "status-amber", dotColor: "#d97706" };
    }
    return { text: "OK", pillClass: "green", labelClass: "status-green", dotColor: "#16a34a" };
  }

  createBinEntry(bin) {
    const group = new THREE.Group();

    // Base pedestal ring
    const baseGeom = new THREE.CylinderGeometry(3.4, 3.8, 0.6, 20);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
    const baseMesh = new THREE.Mesh(baseGeom, baseMat);
    baseMesh.position.y = 0.3;
    baseMesh.castShadow = true;
    group.add(baseMesh);

    // Outer translucent bin shell
    const shellGeom = new THREE.CylinderGeometry(2.6, 2.2, 6.4, 20);
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.55,
      roughness: 0.25,
      metalness: 0.05
    });
    const shellMesh = new THREE.Mesh(shellGeom, shellMat);
    shellMesh.position.y = 3.8;
    shellMesh.castShadow = true;
    group.add(shellMesh);

    // Inner fill indicator cylinder (height scaled by fill %)
    const fillGeom = new THREE.CylinderGeometry(2.1, 1.85, 5.6, 18);
    fillGeom.translate(0, 2.8, 0); // pivot at bottom of fill
    const fillMat = new THREE.MeshStandardMaterial({
      color: this.getFillColorHex(bin),
      roughness: 0.45,
      emissive: 0x000000
    });
    const fillMesh = new THREE.Mesh(fillGeom, fillMat);
    fillMesh.position.y = 0.7;
    group.add(fillMesh);

    // Lid
    const lidGeom = new THREE.CylinderGeometry(2.8, 2.8, 0.7, 20);
    const lidMat = new THREE.MeshStandardMaterial({
      color: bin.isLiveBin ? 0x0d9488 : 0x15803d,
      roughness: 0.45
    });
    const lidMesh = new THREE.Mesh(lidGeom, lidMat);
    lidMesh.position.y = 7.3;
    lidMesh.castShadow = true;
    group.add(lidMesh);

    // Invisible slightly larger tap hitbox for easier phone tapping
    const hitGeom = new THREE.CylinderGeometry(4.5, 4.5, 9.5, 12);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeom, hitMat);
    hitMesh.position.y = 4.5;
    hitMesh.userData.binId = bin.id;
    group.add(hitMesh);

    // Pulsing ring for live BIN-101
    let ringMesh = null;
    const extras = [];
    if (bin.isLiveBin) {
      const ringGeom = new THREE.RingGeometry(4.2, 5.4, 32);
      ringGeom.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x0d9488,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide
      });
      ringMesh = new THREE.Mesh(ringGeom, ringMat);
      ringMesh.position.y = 0.25;
      group.add(ringMesh);
      extras.push(ringGeom, ringMat);
    }

    // Floating HTML label
    const labelEl = document.createElement("button");
    labelEl.type = "button";
    labelEl.className = "campus3d-bin-label";
    labelEl.addEventListener("click", (e) => {
      e.stopPropagation();
      this.selectBin(bin.id);
    });
    if (this.labelsLayerEl) {
      this.labelsLayerEl.appendChild(labelEl);
    }

    this.scene.add(group);
    this.binHitMeshes.push(hitMesh);

    const entry = {
      id: bin.id,
      group,
      fillMesh,
      hitMesh,
      ringMesh,
      labelEl,
      isLive: bin.isLiveBin,
      dropStartMs: bin.isLiveBin && !isReducedMotion() ? performance.now() : null,
      baseY: 0,
      geomsAndMats: [baseGeom, baseMat, shellGeom, shellMat, fillGeom, fillMat, lidGeom, lidMat, hitGeom, hitMat, ...extras],
      data: bin
    };

    this.binEntries.set(bin.id, entry);
    this.updateBinEntryVisual(entry, bin);
    return entry;
  }

  updateBinEntryVisual(entry, bin) {
    entry.data = bin;
    const [x, z] = this.latLngToXZ(bin.lat, bin.lng);
    const baseY = this.getSurfaceHeightAtXZ(x, z);
    entry.baseY = baseY;
    entry.group.position.x = x;
    entry.group.position.z = z;
    if (entry.dropStartMs === null) {
      entry.group.position.y = baseY;
    }

    const scaleY = Math.max(0.05, bin.fillPercent / 100);
    entry.fillMesh.scale.y = scaleY;
    const fillHex = this.getFillColorHex(bin);
    entry.fillMesh.material.color.setHex(fillHex);

    const meta = this.getStatusMeta(bin);
    entry.labelEl.className = `campus3d-bin-label ${meta.labelClass}`;
    entry.labelEl.innerHTML = `
      <span class="campus3d-bin-dot" style="background:${meta.dotColor}"></span>
      ${bin.isLiveBin ? `<span class="campus3d-live-pill">LIVE</span>` : ""}
      <span class="campus3d-bin-label-name">${escapeText(bin.name)}</span>
      <span>${bin.fillPercent}%</span>
    `;

    if (this.selectedBinId === bin.id && !this.binCardEl.hidden) {
      this.renderBinCard(bin);
    }
  }

  removeBinEntry(binId) {
    const entry = this.binEntries.get(binId);
    if (!entry) return;
    if (this.scene) this.scene.remove(entry.group);
    if (entry.labelEl && entry.labelEl.parentNode) entry.labelEl.remove();
    this.binHitMeshes = this.binHitMeshes.filter(m => m !== entry.hitMesh);
    entry.geomsAndMats.forEach(item => item.dispose());
    this.binEntries.delete(binId);

    if (this.selectedBinId === binId) {
      this.hideBinCard();
    }
  }

  syncBinsFromSnapshot(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.bins)) return;

    const visibleBins = snapshot.bins.filter(b => !b.isLiveBin || snapshot.liveBinVisible);
    const visibleIds = new Set(visibleBins.map(b => b.id));

    // Remove bins that should no longer be visible (e.g. BIN-101 went offline or away)
    for (const existingId of Array.from(this.binEntries.keys())) {
      if (!visibleIds.has(existingId)) {
        this.removeBinEntry(existingId);
      }
    }

    // Create or update visible bins
    for (const bin of visibleBins) {
      const existing = this.binEntries.get(bin.id);
      if (!existing) {
        this.createBinEntry(bin);
      } else {
        this.updateBinEntryVisual(existing, bin);
      }
    }

    this.renderFlyToButtons(visibleBins);
  }

  renderFlyToButtons(visibleBins) {
    if (!this.flyButtonsEl) return;
    this.flyButtonsEl.innerHTML = `<span class="campus3d-fly-label">Fly to:</span>` + visibleBins.map(b => `
      <button
        type="button"
        class="btn btn-secondary campus3d-fly-btn ${b.isLiveBin ? "is-live" : ""}"
        data-fly-bin="${escapeText(b.id)}"
      >${b.isLiveBin ? `Fly to ${b.id} (LIVE)` : escapeText(b.name)}</button>
    `).join("");

    this.flyButtonsEl.querySelectorAll("[data-fly-bin]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-fly-bin");
        this.flyToBin(id);
      });
    });
  }

  flyToBin(binId) {
    const entry = this.binEntries.get(binId);
    if (!entry) return;
    const pos = entry.group.position;
    const baseY = entry.baseY || 0;
    const target = new THREE.Vector3(pos.x, baseY + 4, pos.z);
    const camPos = new THREE.Vector3(pos.x + 32, baseY + 38, pos.z + 42);
    this.flyToCamera(camPos, target, 1000);
    this.selectBin(binId);
  }

  flyToCamera(endPos, endTarget, durationMs = 1100) {
    if (!this.camera || !this.controls) return;
    if (isReducedMotion()) {
      this.flyAnim = null;
      this.camera.position.copy(endPos);
      this.controls.target.copy(endTarget);
      this.controls.update();
      return;
    }
    this.flyAnim = {
      startMs: performance.now(),
      durationMs,
      startPos: this.camera.position.clone(),
      endPos: endPos.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: endTarget.clone()
    };
  }

  selectBin(binId) {
    const entry = this.binEntries.get(binId);
    if (!entry) return;
    this.selectedBinId = binId;
    this.renderBinCard(entry.data);
  }

  renderBinCard(bin) {
    if (!this.binCardEl) return;
    const meta = this.getStatusMeta(bin);
    this.cardIdEl.textContent = bin.isLiveBin ? `${bin.id} • LIVE ESP32` : bin.id;
    this.cardNameEl.textContent = bin.name;
    this.cardLocEl.textContent = bin.location;
    this.cardFillEl.textContent = `${bin.fillPercent}%`;
    this.cardFillEl.style.color = meta.dotColor;
    this.cardStatusEl.className = `status-pill ${meta.pillClass}`;
    this.cardStatusEl.textContent = meta.text;
    this.binCardEl.hidden = false;
  }

  hideBinCard() {
    this.selectedBinId = null;
    if (this.binCardEl) this.binCardEl.hidden = true;
  }

  findBuildingByFaceIndex(ranges, faceIndex) {
    let lo = 0;
    let hi = ranges.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const r = ranges[mid];
      if (faceIndex < r.startFace) hi = mid - 1;
      else if (faceIndex > r.endFace) lo = mid + 1;
      else return r.building;
    }
    return null;
  }

  pickAtClientCoords(clientX, clientY) {
    if (!this.renderer || !this.camera) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    this.pointerNdc.x = (localX / rect.width) * 2 - 1;
    this.pointerNdc.y = -(localY / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // Check bins first
    if (this.binHitMeshes.length > 0) {
      const binHits = this.raycaster.intersectObjects(this.binHitMeshes, false);
      if (binHits.length > 0) {
        return { type: "bin", binId: binHits[0].object.userData.binId, localX, localY };
      }
    }

    // Check buildings
    const targets = [];
    if (this.campusBuildingsMesh) targets.push(this.campusBuildingsMesh);
    if (this.outerBuildingsMesh) targets.push(this.outerBuildingsMesh);
    if (targets.length > 0) {
      const hits = this.raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const hit = hits[0];
        const b = hit.object === this.campusBuildingsMesh
          ? this.findBuildingByFaceIndex(this.campusFaceRanges, hit.faceIndex)
          : this.findBuildingByFaceIndex(this.outerFaceRanges, hit.faceIndex);
        if (b) {
          return { type: "building", building: b, localX, localY };
        }
      }
    }

    return null;
  }

  showBuildingTip(building, localX, localY) {
    if (!this.buildingTipEl) return;
    const customName = this.getBuildingDisplayName(building);
    const label = customName
      ? customName
      : building.inCampus
        ? `DSCE Campus Building (${building.id})`
        : `Building (${building.id})`;
    this.buildingTipEl.textContent = label;
    this.buildingTipEl.style.left = `${localX}px`;
    this.buildingTipEl.style.top = `${localY}px`;
    this.buildingTipEl.hidden = false;
  }

  hideBuildingTip() {
    if (this.buildingTipEl) this.buildingTipEl.hidden = true;
  }

  setupInteractionHandlers() {
    const dom = this.renderer.domElement;

    dom.addEventListener("pointerdown", (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener("pointermove", (e) => {
      if (e.buttons > 0) {
        this.hideBuildingTip();
        return;
      }
      const picked = this.pickAtClientCoords(e.clientX, e.clientY);
      if (picked && picked.type === "bin") {
        dom.style.cursor = "pointer";
        this.hideBuildingTip();
      } else if (picked && picked.type === "building") {
        dom.style.cursor = "pointer";
        this.showBuildingTip(picked.building, picked.localX, picked.localY);
      } else {
        dom.style.cursor = "grab";
        this.hideBuildingTip();
      }
    });

    dom.addEventListener("pointerleave", () => {
      this.hideBuildingTip();
    });

    dom.addEventListener("pointerup", (e) => {
      if (!this.pointerDownPos) return;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      this.pointerDownPos = null;
      if (dist > 6) return; // Dragged camera, not a tap/click

      const picked = this.pickAtClientCoords(e.clientX, e.clientY);
      if (picked && picked.type === "bin") {
        this.hideBuildingTip();
        this.selectBin(picked.binId);
      } else if (picked && picked.type === "building") {
        this.showBuildingTip(picked.building, picked.localX, picked.localY);
      } else {
        this.hideBuildingTip();
        this.hideBinCard();
      }
    });
  }

  handleResize() {
    if (!this.renderer || !this.camera || !this.viewportEl) return;
    const w = this.viewportEl.clientWidth;
    const h = this.viewportEl.clientHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  updateFloatingLabels() {
    if (!this.camera || !this.viewportEl) return;
    const w = this.viewportEl.clientWidth;
    const h = this.viewportEl.clientHeight;
    if (w <= 0 || h <= 0) return;

    const proj = new THREE.Vector3();

    // Update bin labels
    for (const entry of this.binEntries.values()) {
      proj.set(entry.group.position.x, entry.group.position.y + 9.2, entry.group.position.z);
      proj.project(this.camera);
      if (proj.z > 1 || proj.z < -1) {
        entry.labelEl.style.display = "none";
      } else {
        const sx = (proj.x * 0.5 + 0.5) * w;
        const sy = (-proj.y * 0.5 + 0.5) * h;
        entry.labelEl.style.display = "inline-flex";
        entry.labelEl.style.left = `${sx}px`;
        entry.labelEl.style.top = `${sy}px`;
      }
    }

    // Update named building labels
    for (const item of this.buildingLabelEntries) {
      const dist = this.camera.position.distanceTo(item.worldPos);
      if (dist > 520) {
        item.el.style.display = "none";
        continue;
      }
      proj.copy(item.worldPos);
      proj.project(this.camera);
      if (proj.z > 1 || proj.z < -1) {
        item.el.style.display = "none";
      } else {
        const sx = (proj.x * 0.5 + 0.5) * w;
        const sy = (-proj.y * 0.5 + 0.5) * h;
        item.el.style.display = "block";
        item.el.style.left = `${sx}px`;
        item.el.style.top = `${sy}px`;
      }
    }
  }

  startRenderLoop() {
    if (this.rafId !== null) return;
    const tick = (nowMs) => {
      if (!this.isTabActive || document.hidden) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);

      if (this.flyAnim) {
        const t = Math.min(1, (nowMs - this.flyAnim.startMs) / this.flyAnim.durationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        this.camera.position.lerpVectors(this.flyAnim.startPos, this.flyAnim.endPos, eased);
        this.controls.target.lerpVectors(this.flyAnim.startTarget, this.flyAnim.endTarget, eased);
        if (t >= 1) {
          this.flyAnim = null;
        }
      }

      // Animate BIN-101 drop-in & pulsing ring
      for (const entry of this.binEntries.values()) {
        if (entry.dropStartMs !== null) {
          const dt = Math.min(1, (nowMs - entry.dropStartMs) / 700);
          const baseY = entry.baseY || 0;
          const y = dt < 1 ? baseY + Math.pow(1 - dt, 2) * 32 : baseY;
          entry.group.position.y = y;
          if (dt >= 1) {
            entry.group.position.y = baseY;
            entry.dropStartMs = null;
          }
        }
        if (entry.ringMesh) {
          if (isReducedMotion()) {
            entry.ringMesh.scale.set(1, 1, 1);
            entry.ringMesh.material.opacity = 0.7;
          } else {
            const phase = (nowMs % 1800) / 1800;
            const scale = 1 + phase * 1.1;
            entry.ringMesh.scale.set(scale, scale, 1);
            entry.ringMesh.material.opacity = 0.8 * (1 - phase);
          }
        }
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.updateFloatingLabels();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stopRenderLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  dispose() {
    this.stopRenderLoop();
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    for (const id of Array.from(this.binEntries.keys())) {
      this.removeBinEntry(id);
    }
    this.disposables.forEach(item => {
      if (item && typeof item.dispose === "function") item.dispose();
    });
    this.disposables = [];
    if (this.controls) {
      this.controls.dispose();
      this.controls = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.ecoCampus3d = new Campus3DController();
});
