// EcoPulse Operations - Smart Waste Telemetry & Fleet Dispatch Console
// Autonomous IoT Ultrasonic Monitoring, Debounce Controller & Route Optimization

const LIVE_BIN_ID = "BIN-101";
const LIVE_URL = "https://smart-dustbin-demo-default-rtdb.firebaseio.com/bins/bin1.json";
const LIVE_BIN_HEIGHT_CM = 29.5;
const POLL_MS = 3000;

const DEFAULT_BINS = [
  {
    id: "BIN-101",
    nodeId: "ESP32 Prototype",
    name: "North Academic Wing - Level 1",
    location: "Building A, North Lobby Corridor",
    lat: 12.90815,
    lng: 77.56582,
    heightCm: LIVE_BIN_HEIGHT_CM,
    currentDistanceCm: LIVE_BIN_HEIGHT_CM,
    alertThresholdPct: 80,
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
    this.liveState = this.createInitialLiveState();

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
      satellites: 0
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
            bin.nodeId = "ESP32 Prototype";
            if (typeof bin.currentDistanceCm !== "number" || bin.currentDistanceCm < 0 || bin.currentDistanceCm > LIVE_BIN_HEIGHT_CM) {
              bin.currentDistanceCm = LIVE_BIN_HEIGHT_CM;
            }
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
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioCtx();
    } catch (e) {}
  }

  playAlertSound() {
    if (!this.soundEnabled || !this.audioCtx) return;
    try {
      if (this.audioCtx.state === "suspended") {
        this.audioCtx.resume();
      }
      const t = this.audioCtx.currentTime;

      // Professional dual-tone chime (587Hz -> 880Hz)
      const osc1 = this.audioCtx.createOscillator();
      const gain1 = this.audioCtx.createGain();
      osc1.type = "sine";
      osc1.frequency.setValueAtTime(587.33, t);
      gain1.gain.setValueAtTime(0.12, t);
      gain1.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc1.connect(gain1);
      gain1.connect(this.audioCtx.destination);
      osc1.start(t);
      osc1.stop(t + 0.25);

      const osc2 = this.audioCtx.createOscillator();
      const gain2 = this.audioCtx.createGain();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(880.0, t + 0.12);
      gain2.gain.setValueAtTime(0.15, t + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc2.connect(gain2);
      gain2.connect(this.audioCtx.destination);
      osc2.start(t + 0.12);
      osc2.stop(t + 0.45);
    } catch (e) {}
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
    this.gpsPulseDot = document.getElementById("gpsPulseDot");
    this.gpsCoordText = document.getElementById("gpsCoordText");
    this.gpsSubText = document.getElementById("gpsSubText");

    this.canvas = document.getElementById("campusMapCanvas");
    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;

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

    if (this.btnSoundToggle) {
      this.btnSoundToggle.addEventListener("click", () => {
        this.soundEnabled = !this.soundEnabled;
        this.btnSoundToggle.querySelector("span").textContent = this.soundEnabled ? "Audio: On" : "Audio: Muted";
        this.btnSoundToggle.classList.toggle("btn-secondary", true);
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

    if (this.btnResetDemo) {
      this.btnResetDemo.addEventListener("click", () => {
        if (confirm("Reset all sensor nodes, logs, and telemetry to factory default state?")) {
          localStorage.removeItem("ecopulse_bins_v2");
          localStorage.removeItem("ecopulse_logs_v2");
          this.bins = JSON.parse(JSON.stringify(DEFAULT_BINS));
          this.logs = [];
          this.liveState = this.createInitialLiveState();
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
      const criticalBins = this.bins.filter(b => {
        const fill = Math.round(((b.heightCm - b.currentDistanceCm) / b.heightCm) * 100);
        return fill >= b.alertThresholdPct;
      });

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
      this.drawCampusRouteMap();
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

    const fillPercent = ((bin.heightCm - correctedDistance) / bin.heightCm) * 100;
    const roundedFill = Math.max(0, Math.min(100, Math.round(fillPercent)));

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
      this.calcFormulaResult.innerHTML = `(${bin.heightCm} - ${result.correctedDistance}) / ${bin.heightCm} &times; 100 = <strong>${result.fillPercent}%</strong>`;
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

  processSensorReading(binId, rawDistance) {
    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;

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
    } else {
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
      this.renderBinsGrid();
    }
  }

  startLivePolling() {
    this.pollLiveBin();
    this.livePollInterval = setInterval(() => this.pollLiveBin(), POLL_MS);
  }

  async pollLiveBin() {
    if (this.isPollingLive) return;
    this.isPollingLive = true;
    try {
      const response = await fetch(LIVE_URL, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      if (!data || typeof data !== "object") {
        this.liveState.fetchFailed = true;
        this.checkLiveStatusTimeout();
        return;
      }

      this.liveState.fetchFailed = false;
      const liveBin = this.bins.find(b => b.id === LIVE_BIN_ID);
      if (!liveBin) return;

      const updatedAt = data.updatedAt;
      if (updatedAt !== undefined && updatedAt !== null && updatedAt !== this.liveState.lastUpdatedAt) {
        this.liveState.lastUpdatedAt = updatedAt;
        this.liveState.lastSeenLocalMs = Date.now();

        const hasValidFix =
          Boolean(data.gpsFix) &&
          typeof data.lat === "number" &&
          typeof data.lng === "number" &&
          data.lat !== 0 &&
          data.lng !== 0;

        this.liveState.gpsFix = hasValidFix;
        this.liveState.satellites = typeof data.satellites === "number" ? data.satellites : 0;

        if (hasValidFix) {
          liveBin.lat = data.lat;
          liveBin.lng = data.lng;
        }

        if (typeof data.distanceCm === "number" && !Number.isNaN(data.distanceCm)) {
          this.processSensorReading(LIVE_BIN_ID, data.distanceCm);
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
      const fill = Math.round(((bin.heightCm - bin.currentDistanceCm) / bin.heightCm) * 100);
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
    const filter = this.filterStatus ? this.filterStatus.value : "all";

    const filtered = this.bins.filter(bin => {
      const fill = Math.round(((bin.heightCm - bin.currentDistanceCm) / bin.heightCm) * 100);
      if (filter === "critical") return fill >= bin.alertThresholdPct;
      if (filter === "warning") return fill >= 60 && fill < bin.alertThresholdPct;
      if (filter === "normal") return fill < 60;
      return true;
    });

    this.binsGrid.innerHTML = filtered.map(bin => {
      const fill = Math.max(0, Math.min(100, Math.round(((bin.heightCm - bin.currentDistanceCm) / bin.heightCm) * 100)));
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
        const isOnline = this.isLiveNodeOnline();
        this.liveState.lastRenderedIsLive = isOnline;
        if (isOnline) {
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
                <span class="data-value">${bin.heightCm} cm</span>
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
            <button class="btn btn-primary btn-xs" onclick="window.app.emptyBin('${bin.id}')">Mark Serviced</button>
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
      <option value="${b.id}" ${b.id === current ? 'selected' : ''}>${b.id} &mdash; ${b.name}</option>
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
    const criticalBins = this.bins.filter(b => {
      const fill = Math.round(((b.heightCm - b.currentDistanceCm) / b.heightCm) * 100);
      return fill >= b.alertThresholdPct;
    });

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
      const fill = Math.round(((bin.heightCm - bin.currentDistanceCm) / bin.heightCm) * 100);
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
              <h3 style="font-size: 1rem; color: #fff; margin-top: 0.45rem;">${bin.name} (${bin.id})</h3>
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
            <button class="btn btn-primary btn-xs" onclick="window.app.emptyBin('${bin.id}')">Confirm Serviced</button>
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

  // Realistic Campus / District Map Rendering
  drawCampusRouteMap() {
    if (!this.canvas || !this.ctx) return;
    const ctx = this.ctx;
    const w = (this.canvas.width = this.canvas.parentElement.clientWidth);
    const h = (this.canvas.height = this.canvas.parentElement.clientHeight || 480);

    // Map background
    ctx.fillStyle = "#080c14";
    ctx.fillRect(0, 0, w, h);

    // Grid lines / roadways
    ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Realistic building footprints
    const buildings = [
      { x: 90, y: 70, w: 90, h: 70, name: "Block A" },
      { x: 250, y: 60, w: 90, h: 65, name: "Block B" },
      { x: 400, y: 130, w: 100, h: 75, name: "Library" },
      { x: 170, y: 210, w: 95, h: 75, name: "Dining Hall" },
      { x: 430, y: 270, w: 95, h: 75, name: "Pavilion" },
      { x: 90, y: 340, w: 90, h: 70, name: "Transit Bay" }
    ];

    buildings.forEach(b => {
      ctx.fillStyle = "rgba(30, 41, 59, 0.4)";
      ctx.strokeStyle = "rgba(71, 85, 105, 0.4)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(148, 163, 184, 0.6)";
      ctx.font = "10px sans-serif";
      ctx.fillText(b.name, b.x + 8, b.y + 16);
    });

    const defaultDepot = { x: 100, y: 390, name: "Fleet Station" };
    let startPoint = defaultDepot;

    let userCanvasPos = null;
    if (this.userLocation) {
      const minLat = 12.9065, maxLat = 12.9095;
      const minLng = 77.5650, maxLng = 77.5678;

      const normX = Math.max(0, Math.min(1, (this.userLocation.lng - minLng) / (maxLng - minLng)));
      const normY = Math.max(0, Math.min(1, (maxLat - this.userLocation.lat) / (maxLat - minLat)));

      userCanvasPos = {
        x: Math.round(90 + normX * (Math.min(w - 140, 480) - 20)),
        y: Math.round(80 + normY * 320)
      };
      startPoint = userCanvasPos;
    }

    const criticalBins = this.bins.filter(b => {
      const fill = Math.round(((b.heightCm - b.currentDistanceCm) / b.heightCm) * 100);
      return fill >= b.alertThresholdPct;
    });

    let totalPathDistance = 0;
    if (criticalBins.length > 0) {
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);

      ctx.beginPath();
      ctx.moveTo(startPoint.x, startPoint.y);

      let prevPoint = startPoint;
      criticalBins.forEach((bin, idx) => {
        ctx.lineTo(bin.x, bin.y);
        const dist = Math.hypot(bin.x - prevPoint.x, bin.y - prevPoint.y);
        totalPathDistance += Math.round(dist * 1.5);
        prevPoint = bin;
      });

      ctx.lineTo(startPoint.x, startPoint.y);
      totalPathDistance += Math.round(Math.hypot(startPoint.x - prevPoint.x, startPoint.y - prevPoint.y) * 1.5);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draw Bins / Receptacles
    this.bins.forEach(bin => {
      const fill = Math.round(((bin.heightCm - bin.currentDistanceCm) / bin.heightCm) * 100);
      const isCritical = fill >= bin.alertThresholdPct;

      ctx.fillStyle = isCritical ? "#ef4444" : fill >= 60 ? "#f59e0b" : "#10b981";
      ctx.beginPath();
      ctx.arc(bin.x, bin.y, isCritical ? 11 : 7, 0, Math.PI * 2);
      ctx.fill();

      if (isCritical) {
        ctx.strokeStyle = "rgba(239, 68, 68, 0.35)";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(bin.x, bin.y, 17, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = "#fff";
      ctx.font = "bold 10px monospace";
      ctx.fillText(`${bin.id}: ${fill}%`, bin.x + 14, bin.y - 1);
    });

    // Draw Fleet Base Station
    if (!this.userLocation) {
      ctx.fillStyle = "#0284c7";
      ctx.beginPath();
      ctx.arc(defaultDepot.x, defaultDepot.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#94a3b8";
      ctx.font = "10px sans-serif";
      ctx.fillText("Fleet Depot", defaultDepot.x + 14, defaultDepot.y + 4);
    }

    // Draw Live GPS Vehicle
    if (userCanvasPos && this.userLocation) {
      ctx.fillStyle = "rgba(2, 132, 199, 0.25)";
      ctx.beginPath();
      ctx.arc(userCanvasPos.x, userCanvasPos.y, 20, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#0284c7";
      ctx.beginPath();
      ctx.arc(userCanvasPos.x, userCanvasPos.y, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(userCanvasPos.x, userCanvasPos.y, 3, 0, Math.PI * 2);
      ctx.fill();

      const tag = this.userLocation.simulated ? "Patrol Vehicle #1" : "Field Unit (GPS)";
      ctx.fillStyle = "#38bdf8";
      ctx.font = "bold 10px sans-serif";
      ctx.fillText(tag, userCanvasPos.x + 14, userCanvasPos.y + 4);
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
