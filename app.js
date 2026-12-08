// EcoPulse Operations - Smart Waste Telemetry & Fleet Dispatch Console
// Autonomous IoT Ultrasonic Monitoring, Debounce Controller & Route Optimization

const LIVE_BIN_ID = "BIN-101";
const LIVE_BIN_DISPLAY_NAME = "BIN-101 \u2013 CSE Building";
const LIVE_BIN_LOCATION = "CSE Building";
const LIVE_URL = "https://smart-dustbin-demo-default-rtdb.firebaseio.com/bins/bin1.json";
const LIVE_BIN_HEIGHT_CM = 29.5;
const LIVE_BIN_FULL_DISTANCE_CM = 4;
const LIVE_BIN_ALERT_THRESHOLD_PCT = 85;
const EMPTY_THRESHOLD_PCT = 20;
const POLL_MS = 3000;
const CLEARANCE_WAIT_MS = 8000;
const CLEARANCE_POLL_MS = 1500;

const DEFAULT_BINS = [
  {
    id: "BIN-101",
    nodeId: "ESP32 Prototype",
    name: LIVE_BIN_DISPLAY_NAME,
    location: LIVE_BIN_LOCATION,
    lat: 12.90815,
    lng: 77.56582,
    heightCm: LIVE_BIN_HEIGHT_CM,
    fullDistanceCm: LIVE_BIN_FULL_DISTANCE_CM,
    currentDistanceCm: LIVE_BIN_HEIGHT_CM,
    alertThresholdPct: LIVE_BIN_ALERT_THRESHOLD_PCT,
    lastAlertTime: null,
    cooldownSecondsRemaining: 0,
    cleanerAssigned: "Ramesh Kumar (+91 98451 23411)",
    battery: "94% (3.82V)",
    rssi: "-64 dBm",
    lastService: "Today, 07:45 AM",
    x: 130,
    y: 110,
    status: "normal"
  },
  {
    id: "BIN-102",
    nodeId: "NODE-ESP32-02",
    name: "Computing Laboratories - 3rd Floor",
    location: "Building B, East Lab Concourse",
    lat: 12.90872,
    lng: 77.56645,
    heightCm: 100,
    currentDistanceCm: 15, // 85% full
    alertThresholdPct: 80,
    lastAlertTime: Date.now() - 15 * 60 * 1000,
    cooldownSecondsRemaining: 2700,
    cleanerAssigned: "Suresh Gowda (+91 99802 67432)",
    battery: "88% (3.78V)",
    rssi: "-69 dBm",
    lastService: "Yesterday, 06:15 PM",
    x: 290,
    y: 95,
    status: "critical"
  },
  {
    id: "BIN-103",
    nodeId: "NODE-ESP32-03",
    name: "Central Library Atrium",
    location: "Main Quadrangle - Gate 2 Entry",
    lat: 12.90920,
    lng: 77.56710,
    heightCm: 120,
    currentDistanceCm: 85, // ~29% full
    alertThresholdPct: 80,
    lastAlertTime: null,
    cooldownSecondsRemaining: 0,
    cleanerAssigned: "Mahesh N (+91 97412 88901)",
    battery: "97% (3.86V)",
    rssi: "-58 dBm",
    lastService: "Today, 06:30 AM",
    x: 440,
    y: 170,
    status: "normal"
  },
  {
    id: "BIN-104",
    nodeId: "NODE-ESP32-04",
    name: "Student Amenity Center - Cafeteria",
    location: "South Food Court & Dining Concourse",
    lat: 12.90760,
    lng: 77.56615,
    heightCm: 100,
    currentDistanceCm: 8, // 92% full
    alertThresholdPct: 80,
    lastAlertTime: null,
    cooldownSecondsRemaining: 0,
    cleanerAssigned: "Ramesh Kumar (+91 98451 23411)",
    battery: "82% (3.72V)",
    rssi: "-72 dBm",
    lastService: "Yesterday, 09:00 PM",
    x: 210,
    y: 250,
    status: "critical"
  },
  {
    id: "BIN-105",
    nodeId: "NODE-ESP32-05",
    name: "Athletics & Gymnasium Pavilion",
    location: "Sports Arena - Ground Level Arcade",
    lat: 12.90730,
    lng: 77.56740,
    heightCm: 100,
    currentDistanceCm: 55, // 45% full
    alertThresholdPct: 75,
    lastAlertTime: null,
    cooldownSecondsRemaining: 0,
    cleanerAssigned: "Praveen K (+91 98860 12456)",
    battery: "91% (3.80V)",
    rssi: "-65 dBm",
    lastService: "Today, 08:00 AM",
    x: 480,
    y: 310,
    status: "normal"
  },
  {
    id: "BIN-106",
    nodeId: "NODE-ESP32-06",
    name: "Transit Terminal & Perimeter Bay",
    location: "South Entrance Transit Plaza",
    lat: 12.90675,
    lng: 77.56540,
    heightCm: 150,
    currentDistanceCm: 45, // 70% full
    alertThresholdPct: 80,
    lastAlertTime: null,
    cooldownSecondsRemaining: 0,
    cleanerAssigned: "Suresh Gowda (+91 99802 67432)",
    battery: "79% (3.69V)",
    rssi: "-74 dBm",
    lastService: "Today, 05:30 AM",
    x: 130,
    y: 380,
    status: "warning"
  }
];

class SmartWasteApp {
  constructor() {
    this.bins = this.loadBins();
    this.logs = this.loadLogs();
    this.alerts = [];
    this.soundEnabled = true;
    this.autoSimulate = false;
    this.fastCooldownMode = false;
    this.cooldownDuration = 3600; // 1-hour debounce standard

    this.userLocation = null;
    this.gpsWatchId = null;
    this.simulatedGPSInterval = null;
    this.isPollingLive = false;
    this.isVerifyingClearance = false;
    this.liveState = this.createInitialLiveState();
    this.routeMap = null;
    this.binMapMarkers = {};
    this.binMapMarkerKeys = {};
    this.vehicleMapMarker = null;
    this.routePolyline = null;
    this.mapViewMode = "auto";
    this.hasInitialMapFit = false;

    this.initAudio();
    this.initElements();
    this.bindEvents();
    this.startCooldownInterval();
    this.render();
    this.startLivePolling();
  }

  createInitialLiveState() {
    return {
      lastUpdatedAt: null,
      lastSeenLocalMs: null,
      fetchFailed: false,
      lastRenderedIsLive: null,
      lastLogTimeMs: 0,
      lastLoggedFillPct: null,
      gpsFix: false,
      satellites: 0,
      lastLiveLat: null,
      lastLiveLng: null,
      pendingLiveCenter: false
    };
  }

  loadBins() {
    try {
      const saved = localStorage.getItem("ecopulse_bins_v2");
      if (saved) {
        const parsed = JSON.parse(saved);
        parsed.forEach(bin => {
          const def = DEFAULT_BINS.find(d => d.id === bin.id);
          if (def) {
            if (!bin.lat || !bin.lng) { bin.lat = def.lat; bin.lng = def.lng; }
            if (!bin.nodeId) { bin.nodeId = def.nodeId; }
            if (!bin.battery) { bin.battery = def.battery; }
            if (!bin.rssi) { bin.rssi = def.rssi; }
            if (!bin.lastService) { bin.lastService = def.lastService; }
          }
          if (bin.id === LIVE_BIN_ID) {
            bin.heightCm = LIVE_BIN_HEIGHT_CM;
            bin.fullDistanceCm = LIVE_BIN_FULL_DISTANCE_CM;
            bin.alertThresholdPct = LIVE_BIN_ALERT_THRESHOLD_PCT;
            bin.nodeId = "ESP32 Prototype";
            bin.name = LIVE_BIN_DISPLAY_NAME;
            bin.location = LIVE_BIN_LOCATION;
            if (typeof bin.currentDistanceCm !== "number" || bin.currentDistanceCm < 0 || bin.currentDistanceCm > LIVE_BIN_HEIGHT_CM) {
              bin.currentDistanceCm = LIVE_BIN_HEIGHT_CM;
            }
            bin.status = this.validateAndCalculate(bin, bin.currentDistanceCm).status;
          }
        });
        localStorage.setItem("ecopulse_bins_v2", JSON.stringify(parsed));
        return parsed;
      }
    } catch (e) {
      console.warn("Storage read error", e);
    }
    return JSON.parse(JSON.stringify(DEFAULT_BINS));
  }

  saveBins() {
    try {
      localStorage.setItem("ecopulse_bins_v2", JSON.stringify(this.bins));
    } catch (e) {}
  }

  loadLogs() {
    try {
      const saved = localStorage.getItem("ecopulse_logs_v2");
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [
      {
        id: "TX-9011",
        timestamp: new Date(Date.now() - 32 * 60 * 1000).toLocaleTimeString(),
        binId: "BIN-102",
        type: "TELEMETRY",
        message: "Acoustic ping: 15 cm. Volumetric fill computed at 85%."
      },
      {
        id: "TX-9012",
        timestamp: new Date(Date.now() - 32 * 60 * 1000).toLocaleTimeString(),
        binId: "BIN-102",
        type: "DISPATCH",
        message: "SETPOINT BREACH (>=80%): Automated dispatch ticket created for Suresh Gowda. 60-min hysteresis initiated."
      },
      {
        id: "TX-9013",
        timestamp: new Date(Date.now() - 14 * 60 * 1000).toLocaleTimeString(),
        binId: "BIN-102",
        type: "HYSTERESIS",
        message: "Successive ping 14 cm (86%). Redundant dispatch suppressed by 60-minute hysteresis controller."
      }
    ];
  }

  saveLogs() {
    try {
      localStorage.setItem("ecopulse_logs_v2", JSON.stringify(this.logs.slice(0, 200)));
    } catch (e) {}
  }

  initAudio() {
    this.ensureAudioContext();
  }

  ensureAudioContext() {
    if (this.audioCtx) return this.audioCtx;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.audioCtx = new AudioCtx();
      return this.audioCtx;
    } catch (e) {
      return null;
    }
  }

  async unlockAudio() {
    const ctx = this.ensureAudioContext();
    if (!ctx) return false;
    try {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      return ctx.state === "running";
    } catch (e) {
      return false;
    }
  }

  async playChimeNotes(notes) {
    if (!this.soundEnabled) return false;
    const isRunning = await this.unlockAudio();
    if (!isRunning || !this.audioCtx || this.audioCtx.state !== "running") {
      return false;
    }
    try {
      const baseTime = this.audioCtx.currentTime;
      notes.forEach(({ freq, offset, duration, gain }) => {
        const osc = this.audioCtx.createOscillator();
        const gainNode = this.audioCtx.createGain();
        const startAt = baseTime + offset;
        const endAt = startAt + duration;

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, startAt);
        gainNode.gain.setValueAtTime(gain, startAt);
        gainNode.gain.exponentialRampToValueAtTime(0.001, endAt);
        osc.connect(gainNode);
        gainNode.connect(this.audioCtx.destination);
        osc.start(startAt);
        osc.stop(endAt);
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  async playTestChime() {
    return this.playChimeNotes([
      { freq: 783.99, offset: 0, duration: 0.16, gain: 0.2 }
    ]);
  }

  async playAlertSound() {
    return this.playChimeNotes([
      { freq: 587.33, offset: 0, duration: 0.28, gain: 0.26 },
      { freq: 880.0, offset: 0.13, duration: 0.35, gain: 0.3 }
    ]);
  }

  initElements() {
    this.tabButtons = document.querySelectorAll(".nav-item");
    this.tabPanes = document.querySelectorAll(".tab-pane");

    this.binsGrid = document.getElementById("binsGrid");
    this.statTotalBins = document.getElementById("statTotalBins");
    this.statCriticalBins = document.getElementById("statCriticalBins");
    this.statAverageFill = document.getElementById("statAverageFill");
    this.statAlertsToday = document.getElementById("statAlertsToday");
    this.filterStatus = document.getElementById("filterStatus");

    this.simBinSelect = document.getElementById("simBinSelect");
    this.simDistanceSlider = document.getElementById("simDistanceSlider");
    this.simDistanceInput = document.getElementById("simDistanceInput");
    this.simDistanceVal = document.getElementById("simDistanceVal");
    this.simHeightDisplay = document.getElementById("simHeightDisplay");
    this.simLiveNotice = document.getElementById("simLiveNotice");
    this.calcInputEcho = document.getElementById("calcInputEcho");
    this.calcValidationStatus = document.getElementById("calcValidationStatus");
    this.calcCorrectedDistance = document.getElementById("calcCorrectedDistance");
    this.calcFormulaResult = document.getElementById("calcFormulaResult");
    this.calcAlertDecision = document.getElementById("calcAlertDecision");
    this.calcCooldownStatus = document.getElementById("calcCooldownStatus");

    this.btnSendReading = document.getElementById("btnSendReading");
    this.btnSimNegative = document.getElementById("btnSimNegative");
    this.btnSimOverflowDistance = document.getElementById("btnSimOverflowDistance");
    this.btnSimFull = document.getElementById("btnSimFull");
    this.btnSimEmpty = document.getElementById("btnSimEmpty");
    this.btnToggleSimulate = document.getElementById("btnToggleSimulate");
    this.chkFastCooldown = document.getElementById("chkFastCooldown");
    this.btnSoundToggle = document.getElementById("btnSoundToggle");
    this.btnResetDemo = document.getElementById("btnResetDemo");

    this.btnToggleGPS = document.getElementById("btnToggleGPS");
    this.btnAcquireGPS = document.getElementById("btnAcquireGPS");
    this.btnSimulateGPS = document.getElementById("btnSimulateGPS");
    this.btnCenterLiveBin = document.getElementById("btnCenterLiveBin");
    this.btnFitAllBins = document.getElementById("btnFitAllBins");
    this.gpsPulseDot = document.getElementById("gpsPulseDot");
    this.gpsCoordText = document.getElementById("gpsCoordText");
    this.gpsSubText = document.getElementById("gpsSubText");

    this.mapContainer = document.getElementById("campusRouteMap");

    this.logTableBody = document.getElementById("logTableBody");
    this.btnExportLogs = document.getElementById("btnExportLogs");
    this.btnClearLogs = document.getElementById("btnClearLogs");

    this.cleanerAlertsList = document.getElementById("cleanerAlertsList");
    this.notificationContainer = document.getElementById("notificationContainer");
  }

  bindEvents() {
    this.tabButtons.forEach(btn => {
      btn.addEventListener("click", () => {
        const targetTab = btn.getAttribute("data-tab");
        this.switchTab(targetTab);
      });
    });

    const unlockOnGesture = () => {
      this.unlockAudio().then((running) => {
        if (running) {
          window.removeEventListener("pointerdown", unlockOnGesture);
          window.removeEventListener("keydown", unlockOnGesture);
        }
      });
    };
    window.addEventListener("pointerdown", unlockOnGesture, { passive: true });
    window.addEventListener("keydown", unlockOnGesture, { passive: true });

    if (this.btnSoundToggle) {
      this.btnSoundToggle.addEventListener("click", async () => {
        this.soundEnabled = !this.soundEnabled;
        this.btnSoundToggle.querySelector("span").textContent = this.soundEnabled ? "Audio: On" : "Audio: Muted";
        this.btnSoundToggle.classList.toggle("btn-secondary", true);
        if (this.soundEnabled) {
          await this.unlockAudio();
          await this.playTestChime();
        }
      });
    }

    if (this.btnToggleGPS) {
      this.btnToggleGPS.addEventListener("click", () => this.toggleGPS());
    }
    if (this.btnAcquireGPS) {
      this.btnAcquireGPS.addEventListener("click", () => this.startGPS());
    }
    if (this.btnSimulateGPS) {
      this.btnSimulateGPS.addEventListener("click", () => this.startSimulatedGPS());
    }
    if (this.btnCenterLiveBin) {
      this.btnCenterLiveBin.addEventListener("click", () => this.focusLiveBinOnMap());
    }
    if (this.btnFitAllBins) {
      this.btnFitAllBins.addEventListener("click", () => this.fitAllBinsOnMap());
    }
    window.addEventListener("resize", () => {
      if (this.routeMap) this.routeMap.invalidateSize();
    });

    if (this.btnResetDemo) {
      this.btnResetDemo.addEventListener("click", () => {
        if (confirm("Reset all sensor nodes, logs, and telemetry to factory default state?")) {
          localStorage.removeItem("ecopulse_bins_v2");
          localStorage.removeItem("ecopulse_logs_v2");
          this.bins = JSON.parse(JSON.stringify(DEFAULT_BINS));
          this.logs = [];
          this.liveState = this.createInitialLiveState();
          this.hasInitialMapFit = false;
          this.mapViewMode = "auto";
          this.addLog("SYSTEM", "SYS-00", "Gateway restored to factory baseline state.");
          this.render();
          this.showToast("System Reinitialized", "All receptacles and calibration registers restored.", "info");
        }
      });
    }

    if (this.filterStatus) {
      this.filterStatus.addEventListener("change", () => this.renderBinsGrid());
    }

    if (this.simBinSelect) {
      this.simBinSelect.addEventListener("change", () => this.syncSimulatorWithSelectedBin());
    }

    if (this.simDistanceSlider) {
      this.simDistanceSlider.addEventListener("input", (e) => {
        const val = parseFloat(e.target.value);
        this.simDistanceInput.value = val;
        this.simDistanceVal.textContent = `${val} cm`;
        this.previewCalculation(val);
      });
    }

    if (this.simDistanceInput) {
      this.simDistanceInput.addEventListener("input", (e) => {
        const val = parseFloat(e.target.value) || 0;
        this.simDistanceSlider.value = Math.max(0, Math.min(200, val));
        this.simDistanceVal.textContent = `${val} cm`;
        this.previewCalculation(val);
      });
    }

    if (this.btnSimNegative) {
      this.btnSimNegative.addEventListener("click", () => {
        this.simDistanceInput.value = -12;
        this.simDistanceSlider.value = 0;
        this.simDistanceVal.textContent = `-12 cm`;
        this.previewCalculation(-12);
      });
    }

    if (this.btnSimOverflowDistance) {
      this.btnSimOverflowDistance.addEventListener("click", () => {
        const bin = this.getSelectedBin();
        const badVal = bin.heightCm + 45;
        this.simDistanceInput.value = badVal;
        this.simDistanceSlider.value = Math.min(200, badVal);
        this.simDistanceVal.textContent = `${badVal} cm`;
        this.previewCalculation(badVal);
      });
    }

    if (this.btnSimFull) {
      this.btnSimFull.addEventListener("click", () => {
        const bin = this.getSelectedBin();
        const dist = Math.round(bin.heightCm * 0.1);
        this.simDistanceInput.value = dist;
        this.simDistanceSlider.value = dist;
        this.simDistanceVal.textContent = `${dist} cm`;
        this.previewCalculation(dist);
      });
    }

    if (this.btnSimEmpty) {
      this.btnSimEmpty.addEventListener("click", () => {
        const bin = this.getSelectedBin();
        const dist = bin.heightCm;
        this.simDistanceInput.value = dist;
        this.simDistanceSlider.value = dist;
        this.simDistanceVal.textContent = `${dist} cm`;
        this.previewCalculation(dist);
      });
    }

    if (this.btnSendReading) {
      this.btnSendReading.addEventListener("click", () => {
        if (this.simBinSelect && this.simBinSelect.value === LIVE_BIN_ID) return;
        const rawDistance = parseFloat(this.simDistanceInput.value);
        this.processSensorReading(this.simBinSelect.value, rawDistance);
      });
    }

    if (this.chkFastCooldown) {
      this.chkFastCooldown.addEventListener("change", (e) => {
        this.fastCooldownMode = e.target.checked;
        this.cooldownDuration = this.fastCooldownMode ? 30 : 3600;
        this.showToast(
          "Debounce Parameter Updated",
          this.fastCooldownMode ? "Test mode active: Hysteresis period shortened to 30s." : "Production mode: Standard 60-minute debounce active.",
          "info"
        );
      });
    }

    if (this.btnToggleSimulate) {
      this.btnToggleSimulate.addEventListener("click", () => {
        this.autoSimulate = !this.autoSimulate;
        if (this.autoSimulate) {
          this.btnToggleSimulate.textContent = "Pause Telemetry Stream";
          this.btnToggleSimulate.classList.add("btn-danger");
          this.startAutoSimulation();
        } else {
          this.btnToggleSimulate.textContent = "Live Telemetry Feed";
          this.btnToggleSimulate.classList.remove("btn-danger");
          clearInterval(this.autoSimInterval);
        }
      });
    }

    if (this.btnExportLogs) {
      this.btnExportLogs.addEventListener("click", () => this.exportLogs());
    }

    if (this.btnClearLogs) {
      this.btnClearLogs.addEventListener("click", () => {
        this.logs = [];
        this.saveLogs();
        this.renderLogs();
      });
    }
  }

  toggleGPS() {
    if (this.gpsWatchId !== null || this.simulatedGPSInterval !== null) {
      this.stopGPS();
    } else {
      this.startGPS();
    }
  }

  startGPS() {
    if (!navigator.geolocation) {
      this.showToast("GPS Unavailable", "Browser does not support geolocation. Initializing simulated telemetry.", "warning");
      this.startSimulatedGPS();
      return;
    }

    this.showToast("Acquiring GPS", "Requesting hardware coordinate stream...", "info");

    const onLocationSuccess = (pos) => {
      this.userLocation = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: Math.round(pos.coords.accuracy || 10),
        simulated: false,
        timestamp: new Date(pos.timestamp).toLocaleTimeString()
      };
      this.onGPSLocationUpdated();
    };

    const onLocationError = (err) => {
      console.warn("GPS acquire error", err);
      this.showToast("GPS Inaccessible", "Defaulting to simulated fleet patrol telemetry.", "warning");
      this.startSimulatedGPS();
    };

    if (this.simulatedGPSInterval) {
      clearInterval(this.simulatedGPSInterval);
      this.simulatedGPSInterval = null;
    }

    this.gpsWatchId = navigator.geolocation.watchPosition(onLocationSuccess, onLocationError, {
      enableHighAccuracy: true,
      maximumAge: 3000,
      timeout: 10000
    });

    this.updateGPSButtonState(true, false);
  }

  startSimulatedGPS() {
    if (this.gpsWatchId !== null) {
      navigator.geolocation.clearWatch(this.gpsWatchId);
      this.gpsWatchId = null;
    }

    if (this.simulatedGPSInterval) return;

    this.userLocation = {
      lat: 12.90680,
      lng: 77.56545,
      accuracy: 5,
      simulated: true,
      timestamp: new Date().toLocaleTimeString()
    };
    this.onGPSLocationUpdated();

    let step = 0;
    this.simulatedGPSInterval = setInterval(() => {
      step += 0.08;
      this.userLocation.lat = 12.90800 + Math.sin(step) * 0.0012;
      this.userLocation.lng = 77.56640 + Math.cos(step) * 0.0010;
      this.userLocation.timestamp = new Date().toLocaleTimeString();
      this.onGPSLocationUpdated();
    }, 2000);

    this.updateGPSButtonState(true, true);
    this.showToast("Patrol Simulation Active", "Collection vehicle telemetry streaming across sector.", "info");
  }

  stopGPS() {
    if (this.gpsWatchId !== null) {
      navigator.geolocation.clearWatch(this.gpsWatchId);
      this.gpsWatchId = null;
    }
    if (this.simulatedGPSInterval) {
      clearInterval(this.simulatedGPSInterval);
      this.simulatedGPSInterval = null;
    }
    this.userLocation = null;
    this.updateGPSButtonState(false, false);
    this.render();
    this.showToast("GPS Suspended", "Fleet coordinate stream deactivated.", "info");
  }

  updateGPSButtonState(active, simulated = false) {
    if (this.btnToggleGPS) {
      const label = active ? (simulated ? "GPS: Sim Active" : "GPS: Live Active") : "GPS: Offline";
      this.btnToggleGPS.querySelector("span").textContent = label;
      this.btnToggleGPS.classList.toggle("btn-primary", active);
      this.btnToggleGPS.classList.toggle("btn-secondary", !active);
    }

    if (this.gpsPulseDot) {
      this.gpsPulseDot.style.background = active ? "#38bdf8" : "#64748b";
      this.gpsPulseDot.style.boxShadow = active ? "0 0 8px #38bdf8" : "none";
    }

    if (!active) {
      if (this.gpsCoordText) this.gpsCoordText.textContent = "GPS Status: Inactive";
      if (this.gpsSubText) this.gpsSubText.textContent = "Vehicle tracking available via browser geolocation or simulated telemetry";
    }
  }

  onGPSLocationUpdated() {
    if (!this.userLocation) return;

    if (this.gpsCoordText) {
      const mode = this.userLocation.simulated ? "Simulated Patrol" : "Live Device";
      this.gpsCoordText.innerHTML = `${mode}: <strong>${this.userLocation.lat.toFixed(5)}° N, ${this.userLocation.lng.toFixed(5)}° E</strong> (±${this.userLocation.accuracy}m)`;
    }

    if (this.gpsSubText) {
      const criticalBins = this.bins.filter(b => this.getBinFillPercent(b) >= b.alertThresholdPct);

      if (criticalBins.length > 0) {
        let closestBin = null;
        let minDistance = Infinity;

        criticalBins.forEach(b => {
          const d = this.calculateDistanceMeters(this.userLocation.lat, this.userLocation.lng, b.lat, b.lng);
          if (d < minDistance) {
            minDistance = d;
            closestBin = b;
          }
        });

        this.gpsSubText.innerHTML = `Nearest Priority Target: <strong>${closestBin.name}</strong> (${minDistance < 1000 ? minDistance + ' m' : (minDistance / 1000).toFixed(2) + ' km'} away)`;
      } else {
        this.gpsSubText.textContent = "All receptacles within normal operational thresholds.";
      }
    }

    this.renderBinsGrid();
    this.drawCampusRouteMap();
  }

  calculateDistanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371e3;
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
    const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return Math.round(R * c);
  }

  tagBinWithUserGPS(binId) {
    if (!this.userLocation) {
      this.showToast("GPS Inactive", "Activate GPS via the top navigation bar to capture coordinates.", "warning");
      return;
    }
    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;

    bin.lat = parseFloat(this.userLocation.lat.toFixed(5));
    bin.lng = parseFloat(this.userLocation.lng.toFixed(5));
    this.saveBins();
    this.render();
    this.showToast("Coordinate Tagged", `${bin.id} registered at ${bin.lat}° N, ${bin.lng}° E`, "success");
    this.addLog("CALIBRATION", bin.id, `Site coordinates recalibrated to ${bin.lat}, ${bin.lng}.`);
  }

  openNavigation(lat, lng) {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
    window.open(url, "_blank");
  }

  switchTab(tabId) {
    this.tabButtons.forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tabId);
    });
    this.tabPanes.forEach(pane => {
      pane.classList.toggle("active", pane.id === tabId);
    });

    if (tabId === "tabRoute") {
      requestAnimationFrame(() => {
        if (this.ensureRouteMap()) {
          this.routeMap.invalidateSize();
        }
        this.drawCampusRouteMap();
      });
    }
  }

  getSelectedBin() {
    const id = this.simBinSelect ? this.simBinSelect.value : this.bins[0].id;
    return this.bins.find(b => b.id === id) || this.bins[0];
  }

  syncSimulatorWithSelectedBin() {
    const bin = this.getSelectedBin();
    if (!bin) return;
    const isLiveBin = bin.id === LIVE_BIN_ID;
    const simControls = [
      this.simDistanceSlider,
      this.simDistanceInput,
      this.btnSimNegative,
      this.btnSimOverflowDistance,
      this.btnSimFull,
      this.btnSimEmpty,
      this.btnSendReading
    ];
    simControls.forEach(ctrl => {
      if (ctrl) ctrl.disabled = isLiveBin;
    });
    if (this.simLiveNotice) {
      this.simLiveNotice.style.display = isLiveBin ? "block" : "none";
    }

    this.simHeightDisplay.textContent = `${bin.heightCm} cm`;
    this.simDistanceSlider.max = Math.max(160, bin.heightCm + 40);
    this.simDistanceSlider.value = bin.currentDistanceCm;
    this.simDistanceInput.value = bin.currentDistanceCm;
    this.simDistanceVal.textContent = `${bin.currentDistanceCm} cm`;
    this.previewCalculation(bin.currentDistanceCm);
  }

  computeFillPercent(bin, distanceCm) {
    const emptyDist = bin.heightCm;
    const fullDist = typeof bin.fullDistanceCm === "number" ? bin.fullDistanceCm : 0;
    const span = emptyDist - fullDist;
    if (span <= 0) return 0;
    const rawPct = ((emptyDist - distanceCm) / span) * 100;
    return Math.max(0, Math.min(100, Math.round(rawPct)));
  }

  getBinFillPercent(bin) {
    return this.computeFillPercent(bin, bin.currentDistanceCm);
  }

  validateAndCalculate(bin, rawDistance) {
    let correctedDistance = rawDistance;
    let isValid = true;
    let correctionReason = "";

    if (rawDistance < 0) {
      isValid = false;
      correctedDistance = 0;
      correctionReason = "Negative time-of-flight echo detected. Clamped to transducer zero (100% capacity).";
    } else if (rawDistance > bin.heightCm) {
      isValid = false;
      correctedDistance = bin.heightCm;
      correctionReason = `Reading (${rawDistance} cm) exceeds maximum chamber depth (${bin.heightCm} cm). Clamped to empty baseline.`;
    }

    const roundedFill = this.computeFillPercent(bin, correctedDistance);

    let status = "normal";
    if (roundedFill >= bin.alertThresholdPct) {
      status = "critical";
    } else if (roundedFill >= 60) {
      status = "warning";
    }

    return {
      rawDistance,
      correctedDistance,
      isValid,
      correctionReason,
      fillPercent: roundedFill,
      status
    };
  }

  previewCalculation(distance) {
    const bin = this.getSelectedBin();
    const result = this.validateAndCalculate(bin, distance);

    if (this.calcInputEcho) {
      this.calcInputEcho.textContent = `${bin.name} (Height: ${bin.heightCm} cm) • Raw ping: ${distance} cm`;
    }

    if (this.calcValidationStatus) {
      if (result.isValid) {
        this.calcValidationStatus.innerHTML = `<span style="color:#34d399">Valid acoustic measurement (0 &le; ${distance} cm &le; ${bin.heightCm} cm)</span>`;
      } else {
        this.calcValidationStatus.innerHTML = `<span style="color:#f87171">Acoustic Boundary Filter: ${result.correctionReason}</span>`;
      }
    }

    if (this.calcCorrectedDistance) {
      this.calcCorrectedDistance.textContent = `${result.correctedDistance} cm`;
    }

    if (this.calcFormulaResult) {
      const fullDist = typeof bin.fullDistanceCm === "number" ? bin.fullDistanceCm : 0;
      this.calcFormulaResult.innerHTML = fullDist > 0
        ? `(${bin.heightCm} - ${result.correctedDistance}) / (${bin.heightCm} - ${fullDist}) &times; 100 = <strong>${result.fillPercent}%</strong>`
        : `(${bin.heightCm} - ${result.correctedDistance}) / ${bin.heightCm} &times; 100 = <strong>${result.fillPercent}%</strong>`;
    }

    const isThresholdHit = result.fillPercent >= bin.alertThresholdPct;
    if (this.calcAlertDecision) {
      if (isThresholdHit) {
        this.calcAlertDecision.innerHTML = `<strong style="color:#f87171">TRIGGER ACTIVE (Fill: ${result.fillPercent}% &ge; Setpoint: ${bin.alertThresholdPct}%)</strong>`;
      } else {
        this.calcAlertDecision.innerHTML = `<span style="color:#94a3b8">Sub-threshold (Fill: ${result.fillPercent}% &lt; Setpoint: ${bin.alertThresholdPct}%)</span>`;
      }
    }

    if (this.calcCooldownStatus) {
      if (!isThresholdHit) {
        this.calcCooldownStatus.textContent = "Hysteresis inactive (fill below trigger setpoint). Resets timer.";
      } else if (bin.cooldownSecondsRemaining > 0) {
        this.calcCooldownStatus.innerHTML = `<span style="color:#fbbf24">Active Hysteresis Window: ${this.formatTime(bin.cooldownSecondsRemaining)} remaining. Duplicate SMS suppressed.</span>`;
      } else {
        this.calcCooldownStatus.innerHTML = `<span style="color:#34d399">Hysteresis Cleared: High-priority dispatch will trigger.</span>`;
      }
    }
  }

  processSensorReading(binId, rawDistance, options = {}) {
    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;
    const { suppressAlertNotification = false } = options;

    const calc = this.validateAndCalculate(bin, rawDistance);
    bin.currentDistanceCm = calc.correctedDistance;
    bin.status = calc.status;

    if (!calc.isValid) {
      this.addLog(
        "FILTER",
        bin.id,
        `Echo boundary correction: raw ${rawDistance} cm adjusted to ${calc.correctedDistance} cm.`
      );
    } else if (bin.id === LIVE_BIN_ID) {
      const nowMs = Date.now();
      const fillDelta =
        this.liveState.lastLoggedFillPct === null
          ? Infinity
          : Math.abs(calc.fillPercent - this.liveState.lastLoggedFillPct);
      const timeElapsed = nowMs - this.liveState.lastLogTimeMs >= 60000;
      if (fillDelta >= 5 || timeElapsed) {
        this.liveState.lastLogTimeMs = nowMs;
        this.liveState.lastLoggedFillPct = calc.fillPercent;
        this.addLog(
          "TELEMETRY",
          bin.id,
          `Live ESP32 ping: ${calc.correctedDistance} cm distance, volumetric capacity ${calc.fillPercent}%.`
        );
      }
    } else {
      this.addLog(
        "TELEMETRY",
        bin.id,
        `Ping registered: ${calc.correctedDistance} cm distance, volumetric capacity ${calc.fillPercent}%.`
      );
    }

    if (calc.fillPercent < bin.alertThresholdPct) {
      if (bin.cooldownSecondsRemaining > 0) {
        bin.cooldownSecondsRemaining = 0;
        bin.lastAlertTime = null;
        this.addLog(
          "RESET",
          bin.id,
          `Capacity normalized (${calc.fillPercent}% < ${bin.alertThresholdPct}%). Hysteresis timer reset to zero.`
        );
      }
    } else if (!suppressAlertNotification) {
      if (bin.cooldownSecondsRemaining > 0) {
        this.addLog(
          "HYSTERESIS",
          bin.id,
          `Notification suppressed for ${bin.id} (${this.formatTime(bin.cooldownSecondsRemaining)} remaining on debounce).`
        );
        this.showToast(
          "Notification Suppressed",
          `${bin.id} breached setpoint (${calc.fillPercent}%), but secondary alert is suppressed by 60-minute hysteresis.`,
          "warning"
        );
      } else {
        bin.cooldownSecondsRemaining = this.cooldownDuration;
        bin.lastAlertTime = Date.now();
        this.playAlertSound();

        const alertPayload = {
          id: "DISP-" + Date.now().toString().slice(-4),
          binId: bin.id,
          binName: bin.name,
          location: bin.location,
          fillLevel: calc.fillPercent,
          cleaner: bin.cleanerAssigned,
          timestamp: new Date().toLocaleTimeString()
        };

        this.alerts.unshift(alertPayload);
        this.addLog(
          "DISPATCH",
          bin.id,
          `DISPATCH ISSUED: ${bin.name} breached ${bin.alertThresholdPct}% setpoint (Current: ${calc.fillPercent}%). Assigned to ${bin.cleanerAssigned}.`
        );

        this.showToast(
          `Priority Dispatch: ${bin.id}`,
          `${bin.name} reached ${calc.fillPercent}% capacity. SMS ticket issued to ${bin.cleanerAssigned.split(' ')[0]}.`,
          "danger"
        );
      }
    }

    this.saveBins();
    this.render();
    this.previewCalculation(calc.correctedDistance);
  }

  emptyBin(binId) {
    if (binId === LIVE_BIN_ID) {
      return this.verifyBinClearance(binId);
    }
    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;

    bin.currentDistanceCm = bin.heightCm;
    bin.status = "normal";
    bin.cooldownSecondsRemaining = 0;
    bin.lastAlertTime = null;
    bin.lastService = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    this.addLog(
      "SERVICE",
      bin.id,
      `Service event logged. Receptacle cleared to baseline depth (${bin.heightCm} cm). Hysteresis timer cleared.`
    );

    this.showToast("Service Confirmed", `${bin.id} has been emptied and reset to baseline capacity.`, "success");
    this.saveBins();
    this.render();
    this.syncSimulatorWithSelectedBin();
  }

  evaluateUpdatedAt(updatedAt, previousUpdatedAt, nowMs = Date.now()) {
    const isValid = typeof updatedAt === "number" && Number.isFinite(updatedAt) && updatedAt > 0;
    if (!isValid) {
      return {
        isValid: false,
        isNewer: false,
        isEpochMs: false,
        isFreshReading: false,
        lastSeenLocalMs: null
      };
    }

    const isNewer = updatedAt !== previousUpdatedAt;
    const isEpochMs = updatedAt > 1700000000000;
    const isInitialReading = previousUpdatedAt === null;
    let lastSeenLocalMs = this.liveState.lastSeenLocalMs;
    let isFreshReading = false;

    if (isEpochMs) {
      const ageMs = nowMs - updatedAt;
      if (ageMs >= -60000 && ageMs <= 20000) {
        lastSeenLocalMs = Math.min(nowMs, updatedAt);
        isFreshReading = true;
      } else if (ageMs > 20000) {
        lastSeenLocalMs = updatedAt;
      } else {
        lastSeenLocalMs = null;
      }
    } else if (isInitialReading) {
      lastSeenLocalMs = null;
    } else if (isNewer) {
      lastSeenLocalMs = nowMs;
      isFreshReading = true;
    }

    return { isValid, isNewer, isEpochMs, isFreshReading, lastSeenLocalMs };
  }

  applyLiveGpsData(liveBin, data) {
    const hasValidFix =
      Boolean(data.gpsFix) &&
      typeof data.lat === "number" &&
      typeof data.lng === "number" &&
      data.lat !== 0 &&
      data.lng !== 0;

    this.liveState.gpsFix = hasValidFix;
    this.liveState.satellites = typeof data.satellites === "number" ? data.satellites : 0;

    if (hasValidFix) {
      const coordsChanged =
        this.liveState.lastLiveLat !== data.lat ||
        this.liveState.lastLiveLng !== data.lng;
      liveBin.lat = data.lat;
      liveBin.lng = data.lng;
      this.liveState.lastLiveLat = data.lat;
      this.liveState.lastLiveLng = data.lng;
      if (coordsChanged) {
        this.liveState.pendingLiveCenter = true;
      }
    }
  }

  async fetchLiveFirebasePayload() {
    const response = await fetch(LIVE_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data || typeof data !== "object") {
      return null;
    }
    return data;
  }

  async verifyBinClearance(binId) {
    if (binId !== LIVE_BIN_ID) {
      return this.emptyBin(binId);
    }
    if (this.isVerifyingClearance) return;

    const liveBin = this.bins.find(b => b.id === LIVE_BIN_ID);
    if (!liveBin) return;

    liveBin.heightCm = LIVE_BIN_HEIGHT_CM;
    liveBin.fullDistanceCm = LIVE_BIN_FULL_DISTANCE_CM;
    liveBin.alertThresholdPct = LIVE_BIN_ALERT_THRESHOLD_PCT;
    this.isVerifyingClearance = true;
    this.renderBinsGrid();
    this.renderCleanerAlerts();

    const requestStartMs = Date.now();
    let referenceUpdatedAt = null;
    let hasAnchoredReference = false;
    const deadlineMs = requestStartMs + CLEARANCE_WAIT_MS;
    let lastRejectionReason = "Sensor reading is stale or BIN-101 is offline. Waiting for a fresh ESP32 reading failed.";

    try {
      while (true) {
        let data = null;
        try {
          data = await this.fetchLiveFirebasePayload();
        } catch (err) {
          this.liveState.fetchFailed = true;
          lastRejectionReason = "Unable to reach Firebase to verify BIN-101 sensor reading.";
          if (Date.now() < deadlineMs) {
            await new Promise(resolve => setTimeout(resolve, Math.min(CLEARANCE_POLL_MS, deadlineMs - Date.now())));
            continue;
          }
          break;
        }

        if (!data) {
          this.liveState.fetchFailed = true;
          lastRejectionReason = "Invalid telemetry payload received from Firebase.";
          if (Date.now() < deadlineMs) {
            await new Promise(resolve => setTimeout(resolve, Math.min(CLEARANCE_POLL_MS, deadlineMs - Date.now())));
            continue;
          }
          break;
        }

        this.liveState.fetchFailed = false;
        const nowMs = Date.now();
        const tsEval = this.evaluateUpdatedAt(
          data.updatedAt,
          hasAnchoredReference ? referenceUpdatedAt : this.liveState.lastUpdatedAt,
          nowMs
        );
        const hasValidDistance = typeof data.distanceCm === "number" && Number.isFinite(data.distanceCm);

        if (!tsEval.isValid || !hasValidDistance) {
          lastRejectionReason = "Firebase telemetry is missing a valid distance or timestamp.";
          if (nowMs < deadlineMs) {
            await new Promise(resolve => setTimeout(resolve, Math.min(CLEARANCE_POLL_MS, deadlineMs - Date.now())));
            continue;
          }
          break;
        }

        // Update displayed reading only when valid and newer than what is currently stored
        if (data.updatedAt !== this.liveState.lastUpdatedAt) {
          const storeEval = this.evaluateUpdatedAt(data.updatedAt, this.liveState.lastUpdatedAt, nowMs);
          this.liveState.lastUpdatedAt = data.updatedAt;
          this.liveState.lastSeenLocalMs = storeEval.lastSeenLocalMs;
          this.applyLiveGpsData(liveBin, data);

          const updatedCalc = this.validateAndCalculate(liveBin, data.distanceCm);
          liveBin.currentDistanceCm = updatedCalc.correctedDistance;
          liveBin.status = updatedCalc.status;
          this.saveBins();
        }

        let isAcceptedFreshUpdate = false;
        if (!hasAnchoredReference) {
          if (tsEval.isEpochMs && tsEval.isFreshReading && data.updatedAt > requestStartMs) {
            isAcceptedFreshUpdate = true;
          } else {
            referenceUpdatedAt = data.updatedAt;
            hasAnchoredReference = true;
          }
        } else if (tsEval.isFreshReading && data.updatedAt > referenceUpdatedAt) {
          isAcceptedFreshUpdate = true;
        }

        if (isAcceptedFreshUpdate) {
          const calc = this.validateAndCalculate(liveBin, data.distanceCm);
          if (calc.fillPercent <= EMPTY_THRESHOLD_PCT) {
            liveBin.currentDistanceCm = calc.correctedDistance;
            liveBin.status = calc.status;
            liveBin.cooldownSecondsRemaining = 0;
            liveBin.lastAlertTime = null;
            liveBin.lastService = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            this.addLog(
              "SERVICE",
              liveBin.id,
              `Clearance confirmed by live sensor (${calc.correctedDistance} cm, ${calc.fillPercent}% fill). Hysteresis timer cleared.`
            );
            this.showToast(
              "Clearance Confirmed",
              `${liveBin.id} verified empty by live sensor (${calc.fillPercent}% fill).`,
              "success"
            );
            this.saveBins();
          } else {
            this.showToast(
              "Not cleared yet",
              `${liveBin.id} still reads ${calc.fillPercent}% full (${calc.correctedDistance} cm). Empty below ${EMPTY_THRESHOLD_PCT}% and retry.`,
              "warning"
            );
          }
          return;
        }

        lastRejectionReason = "No fresh post-service reading received from BIN-101 (sensor offline or reading is stale).";
        if (nowMs >= deadlineMs) {
          break;
        }
        await new Promise(resolve => setTimeout(resolve, Math.min(CLEARANCE_POLL_MS, deadlineMs - Date.now())));
      }

      this.showToast("Not cleared yet", lastRejectionReason, "warning");
    } finally {
      this.isVerifyingClearance = false;
      this.render();
      this.syncSimulatorWithSelectedBin();
    }
  }

  startCooldownInterval() {
    setInterval(() => {
      let changed = false;
      this.bins.forEach(bin => {
        if (bin.cooldownSecondsRemaining > 0) {
          bin.cooldownSecondsRemaining -= 1;
          changed = true;
          if (bin.cooldownSecondsRemaining <= 0) {
            bin.cooldownSecondsRemaining = 0;
            this.addLog("HYSTERESIS", bin.id, `Hysteresis window expired. Node armed for subsequent alerts if threshold remains breached.`);
          }
        }
      });

      if (changed) {
        this.updateCooldownDisplaysOnly();
      }
      this.checkLiveStatusTimeout();
    }, 1000);
  }

  isLiveNodeOnline() {
    if (this.liveState.fetchFailed || this.liveState.lastSeenLocalMs === null) {
      return false;
    }
    return Date.now() - this.liveState.lastSeenLocalMs <= 20000;
  }

  checkLiveStatusTimeout() {
    const currentlyLive = this.isLiveNodeOnline();
    if (this.liveState.lastRenderedIsLive !== currentlyLive) {
      this.liveState.lastRenderedIsLive = currentlyLive;
      this.renderBinsGrid();
      this.drawCampusRouteMap();
    }
  }

  startLivePolling() {
    this.pollLiveBin();
    this.livePollInterval = setInterval(() => this.pollLiveBin(), POLL_MS);
  }

  async pollLiveBin() {
    if (this.isPollingLive || this.isVerifyingClearance) return;
    this.isPollingLive = true;
    try {
      const data = await this.fetchLiveFirebasePayload();
      if (!data) {
        this.liveState.fetchFailed = true;
        this.checkLiveStatusTimeout();
        return;
      }

      this.liveState.fetchFailed = false;
      const liveBin = this.bins.find(b => b.id === LIVE_BIN_ID);
      if (!liveBin) return;
      liveBin.heightCm = LIVE_BIN_HEIGHT_CM;
      liveBin.fullDistanceCm = LIVE_BIN_FULL_DISTANCE_CM;
      liveBin.alertThresholdPct = LIVE_BIN_ALERT_THRESHOLD_PCT;

      const updatedAt = data.updatedAt;
      const tsEval = this.evaluateUpdatedAt(updatedAt, this.liveState.lastUpdatedAt, Date.now());
      if (tsEval.isValid && tsEval.isNewer) {
        this.liveState.lastUpdatedAt = updatedAt;
        this.liveState.lastSeenLocalMs = tsEval.lastSeenLocalMs;
        this.applyLiveGpsData(liveBin, data);

        if (typeof data.distanceCm === "number" && !Number.isNaN(data.distanceCm)) {
          this.processSensorReading(LIVE_BIN_ID, data.distanceCm, {
            suppressAlertNotification: !tsEval.isFreshReading
          });
        } else {
          this.saveBins();
          this.render();
        }
      } else {
        this.checkLiveStatusTimeout();
      }
    } catch (e) {
      this.liveState.fetchFailed = true;
      this.checkLiveStatusTimeout();
    } finally {
      this.isPollingLive = false;
    }
  }

  startAutoSimulation() {
    this.autoSimInterval = setInterval(() => {
      const simBins = this.bins.filter(b => b.id !== LIVE_BIN_ID);
      if (simBins.length === 0) return;
      const randomBin = simBins[Math.floor(Math.random() * simBins.length)];
      let delta = -(Math.floor(Math.random() * 8) + 2);
      if (Math.random() < 0.15 && randomBin.currentDistanceCm < 30) {
        this.emptyBin(randomBin.id);
        return;
      }

      let newDistance = Math.max(5, randomBin.currentDistanceCm + delta);
      this.processSensorReading(randomBin.id, newDistance);
    }, 4000);
  }

  addLog(type, binId, message) {
    const item = {
      id: "TX-" + Date.now().toString().slice(-4),
      timestamp: new Date().toLocaleTimeString(),
      binId,
      type,
      message
    };
    this.logs.unshift(item);
    if (this.logs.length > 250) this.logs.pop();
    this.saveLogs();
    this.renderLogs();
  }

  formatTime(totalSeconds) {
    if (totalSeconds <= 0) return "Ready";
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}m ${secs < 10 ? '0' : ''}${secs}s`;
  }

  showToast(title, message, type = "info") {
    if (!this.notificationContainer) return;
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;

    toast.innerHTML = `
      <div class="toast-body">
        <h4>${title}</h4>
        <p>${message}</p>
      </div>
      <button class="toast-dismiss">&times;</button>
    `;

    toast.querySelector(".toast-dismiss").addEventListener("click", () => toast.remove());
    this.notificationContainer.appendChild(toast);

    setTimeout(() => {
      if (toast.parentElement) toast.remove();
    }, 5000);
  }

  render() {
    this.renderStats();
    this.renderBinsGrid();
    this.populateSimulatorSelect();
    this.renderCleanerAlerts();
    this.renderLogs();
    this.drawCampusRouteMap();
  }

  renderStats() {
    const total = this.bins.length;
    let criticalCount = 0;
    let totalFill = 0;

    this.bins.forEach(bin => {
      const fill = this.getBinFillPercent(bin);
      totalFill += fill;
      if (fill >= bin.alertThresholdPct) criticalCount++;
    });

    const avgFill = Math.round(totalFill / total);

    if (this.statTotalBins) this.statTotalBins.textContent = total;
    if (this.statCriticalBins) {
      this.statCriticalBins.textContent = criticalCount;
      this.statCriticalBins.style.color = criticalCount > 0 ? "#f87171" : "#34d399";
    }
    if (this.statAverageFill) this.statAverageFill.textContent = `${avgFill}%`;
    if (this.statAlertsToday) {
      const alertLogsCount = this.logs.filter(l => l.type === "DISPATCH").length;
      this.statAlertsToday.textContent = alertLogsCount;
    }

    const badge = document.getElementById("criticalCountBadge");
    if (badge) {
      badge.textContent = criticalCount;
      badge.style.display = criticalCount > 0 ? "inline-block" : "none";
    }
  }

  renderBinsGrid() {
    if (!this.binsGrid) return;
    const isLiveOnline = this.isLiveNodeOnline();
    this.liveState.lastRenderedIsLive = isLiveOnline;
    const filter = this.filterStatus ? this.filterStatus.value : "all";

    const filtered = this.bins.filter(bin => {
      const fill = this.getBinFillPercent(bin);
      if (filter === "critical") return fill >= bin.alertThresholdPct;
      if (filter === "warning") return fill >= 60 && fill < bin.alertThresholdPct;
      if (filter === "normal") return fill < 60;
      return true;
    });

    this.binsGrid.innerHTML = filtered.map(bin => {
      const fill = this.getBinFillPercent(bin);
      let statusColor = "#10b981";
      let badgeClass = "green";
      let statusLabel = "Nominal";

      if (fill >= bin.alertThresholdPct) {
        statusColor = "#ef4444";
        badgeClass = "red";
        statusLabel = "Critical Dispatch";
      } else if (fill >= 60) {
        statusColor = "#f59e0b";
        badgeClass = "amber";
        statusLabel = "Attention Required";
      }

      const inCooldown = bin.cooldownSecondsRemaining > 0;
      const cooldownBadge = inCooldown
        ? `<div class="cooldown-indicator active">Hysteresis Active: ${this.formatTime(bin.cooldownSecondsRemaining)} debounce</div>`
        : fill >= bin.alertThresholdPct
        ? `<div class="cooldown-indicator">Dispatch Alert Armed</div>`
        : ``;

      let distanceBadge = "";
      if (this.userLocation) {
        const dMeters = this.calculateDistanceMeters(this.userLocation.lat, this.userLocation.lng, bin.lat, bin.lng);
        distanceBadge = `<span class="chip chip-dist">${dMeters < 1000 ? dMeters + ' m' : (dMeters / 1000).toFixed(2) + ' km'}</span>`;
      }

      const isLiveBin = bin.id === LIVE_BIN_ID;
      let liveStatusBadge = "";
      let gpsStatusChip = "";
      if (isLiveBin) {
        if (isLiveOnline) {
          liveStatusBadge = `<span class="status-pill green live-badge"><span class="live-dot"></span>LIVE</span>`;
        } else {
          const lastSeenText = this.liveState.lastSeenLocalMs
            ? new Date(this.liveState.lastSeenLocalMs).toLocaleTimeString()
            : "never";
          liveStatusBadge = `<span class="status-pill grey live-badge">OFFLINE - last seen ${lastSeenText}</span>`;
        }

        if (this.liveState.gpsFix) {
          gpsStatusChip = `<span class="chip chip-gps-live">GPS: live fix (${this.liveState.satellites} satellites)</span>`;
        } else {
          gpsStatusChip = `<span class="chip chip-gps-nofix">GPS: no fix</span>`;
        }
      }

      const coordPrecision = isLiveBin && this.liveState.gpsFix ? 5 : 4;

      return `
        <div class="bin-item ${fill >= bin.alertThresholdPct ? 'critical' : ''}">
          <div class="bin-top">
            <div>
              <div class="bin-id">${bin.id} &bull; ${bin.nodeId}</div>
              <div class="bin-name">${bin.name}</div>
              <div class="bin-loc">${bin.location}</div>
              <div class="meta-chips">
                <span class="chip chip-gps">${bin.lat.toFixed(coordPrecision)}°N, ${bin.lng.toFixed(coordPrecision)}°E</span>
                ${gpsStatusChip}
                ${distanceBadge}
              </div>
            </div>
            <div class="status-pill-stack">
              ${liveStatusBadge}
              <span class="status-pill ${badgeClass}">${statusLabel}</span>
            </div>
          </div>

          <div class="bin-middle">
            <div class="tank-shell">
              <div class="tank-cap"></div>
              <div class="sensor-node"></div>
              <div class="ultrasonic-beam" style="height: ${(100 - fill)}%"></div>
              <div class="tank-fluid" style="height: ${fill}%; background: ${statusColor}"></div>
              <div class="tank-graduation">
                <span>100</span>
                <span>75</span>
                <span>50</span>
                <span>25</span>
                <span>0</span>
              </div>
            </div>

            <div class="bin-data">
              <div class="fill-headline" style="color: ${statusColor}">${fill}%</div>
              <div class="data-row">
                <span class="data-label">Sonar Distance</span>
                <span class="data-value">${bin.currentDistanceCm} cm</span>
              </div>
              <div class="data-row">
                <span class="data-label">Internal Depth</span>
                <span class="data-value">${bin.fullDistanceCm ? `${bin.heightCm} cm (Full: ${bin.fullDistanceCm} cm)` : `${bin.heightCm} cm`}</span>
              </div>
              <div class="data-row">
                <span class="data-label">Trigger Setpoint</span>
                <span class="data-value">&ge; ${bin.alertThresholdPct}%</span>
              </div>
              <div class="data-row">
                <span class="data-label">Node Battery</span>
                <span class="data-value">${bin.battery}</span>
              </div>
              <div class="data-row">
                <span class="data-label">Assigned Operator</span>
                <span class="data-value" style="font-size:0.75rem">${bin.cleanerAssigned.split(' ')[0]}</span>
              </div>
            </div>
          </div>

          ${cooldownBadge}

          <div class="bin-actions">
            <button class="btn btn-secondary btn-xs" onclick="window.app.quickTestBin('${bin.id}')" title="Open calibration bench">Diagnose</button>
            <button class="btn btn-secondary btn-xs" onclick="window.app.openNavigation(${bin.lat}, ${bin.lng})" title="Open Google Maps turn-by-turn">Directions</button>
            <button class="btn btn-secondary btn-xs" onclick="window.app.tagBinWithUserGPS('${bin.id}')" title="Recalibrate site GPS coordinates">Set GPS</button>
            <button class="btn btn-primary btn-xs" ${isLiveBin && this.isVerifyingClearance ? "disabled" : ""} onclick="window.app.${isLiveBin ? "verifyBinClearance" : "emptyBin"}('${bin.id}')">${isLiveBin && this.isVerifyingClearance ? "Verifying..." : "Mark Serviced"}</button>
          </div>
        </div>
      `;
    }).join("");
  }

  updateCooldownDisplaysOnly() {
    this.bins.forEach(bin => {
      if (bin.cooldownSecondsRemaining > 0) {
        if (this.simBinSelect && this.simBinSelect.value === bin.id) {
          if (this.calcCooldownStatus) {
            this.calcCooldownStatus.innerHTML = `<span style="color:#fbbf24">Active Hysteresis Window: ${this.formatTime(bin.cooldownSecondsRemaining)} remaining. Duplicate SMS suppressed.</span>`;
          }
        }
      }
    });
  }

  populateSimulatorSelect() {
    if (!this.simBinSelect) return;
    const current = this.simBinSelect.value;
    this.simBinSelect.innerHTML = this.bins.map(b => `
      <option value="${b.id}" ${b.id === current ? 'selected' : ''}>${b.id === LIVE_BIN_ID ? b.name : `${b.id} &mdash; ${b.name}`}</option>
    `).join("");

    if (!current && this.bins.length > 0) {
      this.syncSimulatorWithSelectedBin();
    }
  }

  quickTestBin(binId) {
    this.switchTab("tabSimulator");
    this.simBinSelect.value = binId;
    this.syncSimulatorWithSelectedBin();
  }

  renderCleanerAlerts() {
    if (!this.cleanerAlertsList) return;
    const criticalBins = this.bins.filter(b => this.getBinFillPercent(b) >= b.alertThresholdPct);

    if (criticalBins.length === 0) {
      this.cleanerAlertsList.innerHTML = `
        <div style="padding: 2.5rem; text-align: center; color: var(--text-muted); background: var(--bg-card); border-radius: var(--radius-md); border: 1px dashed var(--border-subtle);">
          <h3 style="color: #34d399; font-size: 1.05rem;">All Receptacles Operating Within Capacity</h3>
          <p style="font-size: 0.8rem; margin-top: 0.35rem; color: var(--text-secondary);">No active dispatch tickets currently queued for field personnel.</p>
        </div>
      `;
      return;
    }

    this.cleanerAlertsList.innerHTML = criticalBins.map(bin => {
      const fill = this.getBinFillPercent(bin);
      let distanceText = "";
      if (this.userLocation) {
        const d = this.calculateDistanceMeters(this.userLocation.lat, this.userLocation.lng, bin.lat, bin.lng);
        distanceText = ` &bull; <strong>Range: ${d < 1000 ? d + ' m' : (d / 1000).toFixed(2) + ' km'}</strong>`;
      }

      return `
        <div class="dispatch-ticket">
          <div class="ticket-header">
            <div>
              <span class="status-pill red">HIGH PRIORITY DISPATCH</span>
              <h3 style="font-size: 1rem; color: #fff; margin-top: 0.45rem;">${bin.id === LIVE_BIN_ID ? bin.name : `${bin.name} (${bin.id})`}</h3>
              <p style="font-size: 0.775rem; color: var(--text-secondary); margin-top: 0.15rem;">Site: ${bin.location} &bull; Coordinates: ${bin.lat.toFixed(4)}°N, ${bin.lng.toFixed(4)}°E ${distanceText}</p>
            </div>
            <div style="text-align: right">
              <div style="font-size: 1.5rem; font-weight: 800; color: #ef4444">${fill}% FULL</div>
              <div style="font-size: 0.72rem; color: #fbbf24">Debounce: ${this.formatTime(bin.cooldownSecondsRemaining)}</div>
            </div>
          </div>

          <div class="ticket-payload">
            <strong>SMS Dispatch Payload:</strong><br>
            <code>"[DISPATCH ALERT] Receptacle ${bin.id} at ${bin.location} has reached ${fill}% capacity. Assigned operator: ${bin.cleanerAssigned}. Please service immediately."</code>
          </div>

          <div style="display: flex; gap: 0.6rem; justify-content: flex-end; flex-wrap: wrap;">
            <button class="btn btn-secondary btn-xs" onclick="window.app.openNavigation(${bin.lat}, ${bin.lng})">Directions</button>
            <button class="btn btn-secondary btn-xs" onclick="window.app.playAlertSound()">Sound Alert</button>
            <button class="btn btn-primary btn-xs" ${bin.id === LIVE_BIN_ID && this.isVerifyingClearance ? "disabled" : ""} onclick="window.app.${bin.id === LIVE_BIN_ID ? "verifyBinClearance" : "emptyBin"}('${bin.id}')">${bin.id === LIVE_BIN_ID && this.isVerifyingClearance ? "Verifying..." : "Confirm Serviced"}</button>
          </div>
        </div>
      `;
    }).join("");
  }

  renderLogs() {
    if (!this.logTableBody) return;
    this.logTableBody.innerHTML = this.logs.slice(0, 50).map(log => {
      let badge = `<span class="status-pill green">INFO</span>`;
      if (log.type === "DISPATCH") badge = `<span class="status-pill red">DISPATCH</span>`;
      else if (log.type === "HYSTERESIS") badge = `<span class="status-pill amber">DEBOUNCE</span>`;
      else if (log.type === "FILTER") badge = `<span class="status-pill" style="background:rgba(139,92,246,0.15);color:#c084fc;border:1px solid rgba(139,92,246,0.3)">FILTER</span>`;
      else if (log.type === "SERVICE") badge = `<span class="status-pill green">SERVICED</span>`;
      else if (log.type === "CALIBRATION") badge = `<span class="status-pill" style="background:rgba(2,132,199,0.15);color:#38bdf8;border:1px solid rgba(2,132,199,0.3)">CALIBRATE</span>`;

      return `
        <tr>
          <td style="color: var(--text-muted); font-family: var(--font-mono);">${log.timestamp}</td>
          <td><strong style="font-family: var(--font-mono);">${log.binId}</strong></td>
          <td>${badge}</td>
          <td style="color: #cbd5e1;">${log.message}</td>
        </tr>
      `;
    }).join("");
  }

  ensureRouteMap() {
    if (!this.mapContainer) return false;
    if (typeof L === "undefined") {
      if (!this.mapContainer.querySelector(".map-offline-fallback")) {
        this.mapContainer.innerHTML = `<div class="map-offline-fallback">Map tiles unavailable (Leaflet could not load). Route calculations remain active below.</div>`;
      }
      return false;
    }
    if (this.routeMap) return true;
    if (!this.isRouteTabVisible()) return false;
    if (this.mapContainer.clientWidth <= 0 || this.mapContainer.clientHeight <= 0) return false;

    const liveBin = this.bins.find(b => b.id === LIVE_BIN_ID) || this.bins[0];
    this.routeMap = L.map(this.mapContainer, {
      zoomControl: true,
      attributionControl: true
    }).setView([liveBin.lat, liveBin.lng], 16);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors"
    }).addTo(this.routeMap);

    this.routeMap.on("dragstart", () => {
      this.mapViewMode = "manual";
    });

    return true;
  }

  isRouteTabVisible() {
    const tabRoute = document.getElementById("tabRoute");
    return Boolean(tabRoute && tabRoute.classList.contains("active"));
  }

  focusLiveBinOnMap() {
    const liveBin = this.bins.find(b => b.id === LIVE_BIN_ID);
    if (!liveBin || !this.ensureRouteMap()) return;
    this.mapViewMode = "live";
    this.liveState.pendingLiveCenter = false;
    this.routeMap.setView([liveBin.lat, liveBin.lng], Math.max(this.routeMap.getZoom() || 16, 16), { animate: true });
    const marker = this.binMapMarkers[liveBin.id];
    if (marker) marker.openPopup();
  }

  fitAllBinsOnMap() {
    if (!this.ensureRouteMap()) return;
    this.mapViewMode = "all";
    const points = this.bins.map(b => [b.lat, b.lng]);
    if (this.userLocation) {
      points.push([this.userLocation.lat, this.userLocation.lng]);
    } else {
      points.push([12.90680, 77.56545]);
    }
    this.routeMap.fitBounds(L.latLngBounds(points), { padding: [45, 45], maxZoom: 17 });
  }

  applyMapAutoView() {
    if (!this.routeMap || !this.isRouteTabVisible()) return;
    this.routeMap.invalidateSize(false);
    const size = this.routeMap.getSize();
    if (!size || size.x <= 0 || size.y <= 0) return;

    const liveBin = this.bins.find(b => b.id === LIVE_BIN_ID);

    if (!this.hasInitialMapFit) {
      if (liveBin && this.liveState.gpsFix) {
        const refBin = this.bins.find(b => b.id !== LIVE_BIN_ID);
        const farFromCampus = refBin
          ? this.calculateDistanceMeters(liveBin.lat, liveBin.lng, refBin.lat, refBin.lng) > 1500
          : false;
        if (farFromCampus) {
          this.liveState.pendingLiveCenter = false;
          this.routeMap.setView([liveBin.lat, liveBin.lng], 16);
          this.hasInitialMapFit = true;
          return;
        }
      }
      this.fitAllBinsOnMap();
      this.mapViewMode = "auto";
      this.hasInitialMapFit = true;
      return;
    }

    if (this.liveState.pendingLiveCenter && liveBin && this.mapViewMode !== "all" && this.mapViewMode !== "manual") {
      this.liveState.pendingLiveCenter = false;
      const targetZoom = Math.max(this.routeMap.getZoom() || 16, 16);
      this.routeMap.setView([liveBin.lat, liveBin.lng], targetZoom, { animate: true });
    }
  }

  createBinMapIcon(color, size, pinClasses) {
    return L.divIcon({
      className: "bin-map-marker-wrap",
      html: `<div class="${pinClasses}" style="background:${color};"></div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2]
    });
  }

  buildBinPopupHtml(bin, fill, isLiveBin) {
    const coordPrecision = isLiveBin && this.liveState.gpsFix ? 5 : 4;
    const gpsMeta = isLiveBin
      ? this.liveState.gpsFix
        ? `Live GPS Fix (${this.liveState.satellites} sats)`
        : "No GPS Fix (last/default coords)"
      : "Static Campus Node";
    const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${bin.lat},${bin.lng}`;

    const popupTitle = isLiveBin ? `${bin.name} &bull; ${fill}% Full` : `${bin.id} &bull; ${fill}% Full`;
    const popupMeta = isLiveBin ? `${bin.location}<br>${gpsMeta}` : `${bin.name}<br>${bin.location}<br>${gpsMeta}`;

    return `
      <div class="map-popup">
        <div class="map-popup-title">${popupTitle}</div>
        <div class="map-popup-meta">${popupMeta}</div>
        <div class="map-popup-coords">${bin.lat.toFixed(coordPrecision)}&deg;N, ${bin.lng.toFixed(coordPrecision)}&deg;E</div>
        <a href="${navUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-xs" style="text-decoration:none;">Directions</a>
      </div>
    `;
  }

  // Real Geographical Map Rendering (Leaflet + OpenStreetMap)
  drawCampusRouteMap() {
    const defaultDepot = { lat: 12.90680, lng: 77.56545, name: "Fleet Depot" };
    const startLatLng = this.userLocation
      ? [this.userLocation.lat, this.userLocation.lng]
      : [defaultDepot.lat, defaultDepot.lng];

    const criticalBins = this.bins.filter(b => this.getBinFillPercent(b) >= b.alertThresholdPct);

    let totalPathDistance = 0;
    const routeLatLngs = [];
    if (criticalBins.length > 0) {
      routeLatLngs.push(startLatLng);
      let prevLatLng = startLatLng;
      criticalBins.forEach(bin => {
        const nextLatLng = [bin.lat, bin.lng];
        routeLatLngs.push(nextLatLng);
        totalPathDistance += this.calculateDistanceMeters(prevLatLng[0], prevLatLng[1], nextLatLng[0], nextLatLng[1]);
        prevLatLng = nextLatLng;
      });
      routeLatLngs.push(startLatLng);
      totalPathDistance += this.calculateDistanceMeters(prevLatLng[0], prevLatLng[1], startLatLng[0], startLatLng[1]);
    }

    const routeBinsCountElem = document.getElementById("routeBinsCount");
    const routeTotalDistElem = document.getElementById("routeTotalDist");
    const routeSavingsElem = document.getElementById("routeSavings");

    if (routeBinsCountElem) routeBinsCountElem.textContent = `${criticalBins.length} Stops`;
    if (routeTotalDistElem) routeTotalDistElem.textContent = criticalBins.length > 0 ? `${totalPathDistance} meters` : `0 meters (Base)`;
    if (routeSavingsElem) {
      const benchmark = 1800;
      const saved = criticalBins.length === 0 ? 100 : Math.max(0, Math.round(((benchmark - totalPathDistance) / benchmark) * 100));
      routeSavingsElem.textContent = `${saved}% Efficiency Gain`;
    }

    if (!this.ensureRouteMap()) return;

    // Update or create route polyline
    if (this.routePolyline) {
      this.routePolyline.setLatLngs(routeLatLngs);
    } else {
      this.routePolyline = L.polyline(routeLatLngs, {
        color: "#ef4444",
        weight: 3,
        dashArray: "6 6",
        opacity: 0.9
      }).addTo(this.routeMap);
    }

    // Update or create bin markers using real lat/lng
    this.bins.forEach(bin => {
      const fill = this.getBinFillPercent(bin);
      const isCritical = fill >= bin.alertThresholdPct;
      const isLiveBin = bin.id === LIVE_BIN_ID;
      const color = isCritical ? "#ef4444" : fill >= 60 ? "#f59e0b" : "#10b981";
      const size = isCritical ? 22 : 18;
      const pinClasses = [
        "bin-map-pin",
        isCritical ? "is-critical" : "",
        isLiveBin && this.isLiveNodeOnline() ? "is-live-bin" : ""
      ].filter(Boolean).join(" ");

      const iconKey = `${color}|${size}|${pinClasses}`;
      const labelText = isLiveBin
        ? (this.liveState.gpsFix ? `${bin.name}: ${fill}% (LIVE GPS)` : `${bin.name}: ${fill}%`)
        : `${bin.id}: ${fill}%`;
      const popupHtml = this.buildBinPopupHtml(bin, fill, isLiveBin);

      let marker = this.binMapMarkers[bin.id];
      if (!marker) {
        const icon = this.createBinMapIcon(color, size, pinClasses);
        marker = L.marker([bin.lat, bin.lng], { icon })
          .addTo(this.routeMap)
          .bindTooltip(labelText, {
            permanent: true,
            direction: "right",
            offset: [12, 0],
            className: "bin-map-label"
          })
          .bindPopup(popupHtml);
        this.binMapMarkers[bin.id] = marker;
        this.binMapMarkerKeys[bin.id] = iconKey;
      } else {
        marker.setLatLng([bin.lat, bin.lng]);
        if (this.binMapMarkerKeys[bin.id] !== iconKey) {
          marker.setIcon(this.createBinMapIcon(color, size, pinClasses));
          this.binMapMarkerKeys[bin.id] = iconKey;
        }
        if (!marker.getTooltip() || marker.getTooltip().getContent() !== labelText) {
          marker.setTooltipContent(labelText);
        }
        if (!marker.getPopup() || marker.getPopup().getContent() !== popupHtml) {
          marker.setPopupContent(popupHtml);
        }
      }
    });

    // Update or create vehicle / depot marker
    const vehicleLabel = this.userLocation
      ? (this.userLocation.simulated ? "Patrol Vehicle #1" : "Field Unit (GPS)")
      : defaultDepot.name;
    const vehicleIcon = L.divIcon({
      className: "bin-map-marker-wrap",
      html: `<div class="vehicle-map-pin"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9]
    });

    if (!this.vehicleMapMarker) {
      this.vehicleMapMarker = L.marker(startLatLng, { icon: vehicleIcon })
        .addTo(this.routeMap)
        .bindTooltip(vehicleLabel, {
          permanent: true,
          direction: "right",
          offset: [12, 0],
          className: "bin-map-label"
        });
    } else {
      this.vehicleMapMarker.setLatLng(startLatLng);
      this.vehicleMapMarker.setTooltipContent(vehicleLabel);
    }

    this.applyMapAutoView();
  }

  exportLogs() {
    const csvRows = [["Timestamp", "Node ID", "Event Category", "Transaction Record"]];
    this.logs.forEach(l => {
      csvRows.push([`"${l.timestamp}"`, `"${l.binId}"`, `"${l.type}"`, `"${l.message.replace(/"/g, '""')}"`]);
    });
    const csvContent = "data:text/csv;charset=utf-8," + csvRows.map(e => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `ecopulse_audit_trail_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.app = new SmartWasteApp();
});
