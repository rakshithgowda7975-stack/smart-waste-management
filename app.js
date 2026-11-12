// Smart Waste Management System - Core Logic with Live GPS Tracking
// IoT Ultrasonic Monitoring, Automated Cleaner Dispatch & Dynamic Routing

// State configuration with real GPS coordinates
const DEFAULT_BINS = [
  {
    id: "BIN-001",
    name: "Main Academic Block (Ground Floor)",
    location: "Block A - Near North Staircase",
    lat: 12.90815,
    lng: 77.56582,
    heightCm: 100,
    currentDistanceCm: 35,
    alertThresholdPct: 80,
    lastAlertTime: null,
    cooldownSecondsRemaining: 0,
    cleanerAssigned: "Ramesh Kumar (+91 98451 23411)",
    x: 130,
    y: 110,
    status: "normal"
  },
  {
    id: "BIN-002",
    name: "CSE Department (3rd Floor Labs)",
    location: "Block B - Lab Corridor",
    lat: 12.90872,
    lng: 77.56645,
    heightCm: 100,
    currentDistanceCm: 15, // 85% full -> Alert!
    alertThresholdPct: 80,
    lastAlertTime: Date.now() - 15 * 60 * 1000, // 15 mins ago
    cooldownSecondsRemaining: 2700, // in cooldown
    cleanerAssigned: "Suresh Gowda (+91 99802 67432)",
    x: 290,
    y: 95,
    status: "critical"
  },
  {
    id: "BIN-003",
    name: "Central Library Entrance",
    location: "Library Plaza - Gate 2",
    lat: 12.90920,
    lng: 77.56710,
    heightCm: 120,
    currentDistanceCm: 85, // ~29% full
    alertThresholdPct: 80,
    lastAlertTime: null,
    cooldownSecondsRemaining: 0,
    cleanerAssigned: "Mahesh N (+91 97412 88901)",
    x: 440,
    y: 170,
    status: "normal"
  },
  {
    id: "BIN-004",
    name: "Campus Cafeteria & Food Court",
    location: "Student Amenity Center - Dining Hall",
    lat: 12.90760,
    lng: 77.56615,
    heightCm: 100,
    currentDistanceCm: 8, // 92% full -> Alert!
    alertThresholdPct: 80,
    lastAlertTime: null,
    cooldownSecondsRemaining: 0,
    cleanerAssigned: "Ramesh Kumar (+91 98451 23411)",
    x: 210,
    y: 250,
    status: "critical"
  },
  {
    id: "BIN-005",
    name: "Indoor Sports Complex & Gym",
    location: "Ground Floor - Arena Corridor",
    lat: 12.90730,
    lng: 77.56740,
    heightCm: 100,
    currentDistanceCm: 55, // 45% full
    alertThresholdPct: 75,
    lastAlertTime: null,
    cooldownSecondsRemaining: 0,
    cleanerAssigned: "Praveen K (+91 98860 12456)",
    x: 480,
    y: 310,
    status: "normal"
  },
  {
    id: "BIN-006",
    name: "Bus Bay & Main Exit Gate",
    location: "Outer Perimeter - Transit Point",
    lat: 12.90675,
    lng: 77.56540,
    heightCm: 150,
    currentDistanceCm: 45, // 70% full
    alertThresholdPct: 80,
    lastAlertTime: null,
    cooldownSecondsRemaining: 0,
    cleanerAssigned: "Suresh Gowda (+91 99802 67432)",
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
    this.cooldownDuration = 3600; // 1 hour in seconds per specification

    // Live GPS state
    this.userLocation = null; // { lat, lng, accuracy, timestamp, simulated }
    this.gpsWatchId = null;
    this.simulatedGPSInterval = null;

    this.initAudio();
    this.initElements();
    this.bindEvents();
    this.startCooldownInterval();
    this.render();
  }

  loadBins() {
    try {
      const saved = localStorage.getItem("dsce_smart_bins");
      if (saved) {
        const parsed = JSON.parse(saved);
        // Ensure lat/lng exist on loaded bins
        parsed.forEach(bin => {
          const def = DEFAULT_BINS.find(d => d.id === bin.id);
          if (def && (!bin.lat || !bin.lng)) {
            bin.lat = def.lat;
            bin.lng = def.lng;
          }
        });
        return parsed;
      }
    } catch (e) {
      console.warn("Could not load from storage", e);
    }
    return JSON.parse(JSON.stringify(DEFAULT_BINS));
  }

  saveBins() {
    try {
      localStorage.setItem("dsce_smart_bins", JSON.stringify(this.bins));
    } catch (e) {}
  }

  loadLogs() {
    try {
      const saved = localStorage.getItem("dsce_waste_logs");
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [
      {
        id: "L1",
        timestamp: new Date(Date.now() - 30 * 60 * 1000).toLocaleTimeString(),
        binId: "BIN-002",
        type: "VALIDATION",
        message: "Reading accepted: distance 15 cm. Fill level calculated at 85%."
      },
      {
        id: "L2",
        timestamp: new Date(Date.now() - 30 * 60 * 1000).toLocaleTimeString(),
        binId: "BIN-002",
        type: "ALERT_SENT",
        message: "THRESHOLD TRIGGER (>=80%): Alert dispatched to Suresh Gowda. 1-hour cooldown started."
      },
      {
        id: "L3",
        timestamp: new Date(Date.now() - 15 * 60 * 1000).toLocaleTimeString(),
        binId: "BIN-002",
        type: "COOLDOWN_SKIP",
        message: "Subsequent reading 14 cm (86%). Alert skipped due to active 1-hour cooldown (preventing alert spam)."
      }
    ];
  }

  saveLogs() {
    try {
      localStorage.setItem("dsce_waste_logs", JSON.stringify(this.logs.slice(0, 200)));
    } catch (e) {}
  }

  initAudio() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioContext();
    } catch (e) {
      console.log("Web Audio not supported");
    }
  }

  playAlertSound() {
    if (!this.soundEnabled || !this.audioCtx) return;
    try {
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, this.audioCtx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(440, this.audioCtx.currentTime + 0.35);

      gain.gain.setValueAtTime(0.3, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.35);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.35);
    } catch (e) {}
  }

  initElements() {
    // Navigation
    this.tabButtons = document.querySelectorAll(".tab-btn");
    this.tabContents = document.querySelectorAll(".tab-content");

    // Dashboard
    this.binsGrid = document.getElementById("binsGrid");
    this.statTotalBins = document.getElementById("statTotalBins");
    this.statCriticalBins = document.getElementById("statCriticalBins");
    this.statAverageFill = document.getElementById("statAverageFill");
    this.statAlertsToday = document.getElementById("statAlertsToday");
    this.filterStatus = document.getElementById("filterStatus");

    // Simulator
    this.simBinSelect = document.getElementById("simBinSelect");
    this.simDistanceSlider = document.getElementById("simDistanceSlider");
    this.simDistanceInput = document.getElementById("simDistanceInput");
    this.simDistanceVal = document.getElementById("simDistanceVal");
    this.simHeightDisplay = document.getElementById("simHeightDisplay");
    this.calcInputEcho = document.getElementById("calcInputEcho");
    this.calcValidationStatus = document.getElementById("calcValidationStatus");
    this.calcCorrectedDistance = document.getElementById("calcCorrectedDistance");
    this.calcFormulaResult = document.getElementById("calcFormulaResult");
    this.calcAlertDecision = document.getElementById("calcAlertDecision");
    this.calcCooldownStatus = document.getElementById("calcCooldownStatus");

    // Controls
    this.btnSendReading = document.getElementById("btnSendReading");
    this.btnSimNegative = document.getElementById("btnSimNegative");
    this.btnSimOverflowDistance = document.getElementById("btnSimOverflowDistance");
    this.btnSimFull = document.getElementById("btnSimFull");
    this.btnSimEmpty = document.getElementById("btnSimEmpty");
    this.btnToggleSimulate = document.getElementById("btnToggleSimulate");
    this.chkFastCooldown = document.getElementById("chkFastCooldown");
    this.btnSoundToggle = document.getElementById("btnSoundToggle");
    this.btnResetDemo = document.getElementById("btnResetDemo");

    // GPS elements
    this.btnToggleGPS = document.getElementById("btnToggleGPS");
    this.btnAcquireGPS = document.getElementById("btnAcquireGPS");
    this.btnSimulateGPS = document.getElementById("btnSimulateGPS");
    this.gpsPulseDot = document.getElementById("gpsPulseDot");
    this.gpsCoordText = document.getElementById("gpsCoordText");
    this.gpsSubText = document.getElementById("gpsSubText");

    // Route Canvas
    this.canvas = document.getElementById("campusMapCanvas");
    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;

    // Logs
    this.logTableBody = document.getElementById("logTableBody");
    this.btnExportLogs = document.getElementById("btnExportLogs");
    this.btnClearLogs = document.getElementById("btnClearLogs");

    // Cleaner alert notifications list
    this.cleanerAlertsList = document.getElementById("cleanerAlertsList");
    this.notificationContainer = document.getElementById("notificationContainer");
  }

  bindEvents() {
    // Tab switching
    this.tabButtons.forEach(btn => {
      btn.addEventListener("click", () => {
        const targetTab = btn.getAttribute("data-tab");
        this.switchTab(targetTab);
      });
    });

    // Sound toggle
    if (this.btnSoundToggle) {
      this.btnSoundToggle.addEventListener("click", () => {
        this.soundEnabled = !this.soundEnabled;
        this.btnSoundToggle.innerHTML = this.soundEnabled ? "🔔 Sound: ON" : "🔕 Sound: OFF";
        this.btnSoundToggle.classList.toggle("btn-outline", !this.soundEnabled);
      });
    }

    // GPS Toggles
    if (this.btnToggleGPS) {
      this.btnToggleGPS.addEventListener("click", () => this.toggleGPS());
    }
    if (this.btnAcquireGPS) {
      this.btnAcquireGPS.addEventListener("click", () => this.startGPS());
    }
    if (this.btnSimulateGPS) {
      this.btnSimulateGPS.addEventListener("click", () => this.startSimulatedGPS());
    }

    // Reset demo
    if (this.btnResetDemo) {
      this.btnResetDemo.addEventListener("click", () => {
        if (confirm("Reset all bins, cooldowns and logs to baseline demonstration state?")) {
          localStorage.removeItem("dsce_smart_bins");
          localStorage.removeItem("dsce_waste_logs");
          this.bins = JSON.parse(JSON.stringify(DEFAULT_BINS));
          this.logs = [];
          this.addLog("SYSTEM", "SYS-ALL", "System reinitialized to baseline demonstration state.");
          this.render();
          this.showToast("System Reset", "All bins and sensor parameters restored.", "info");
        }
      });
    }

    // Filter
    if (this.filterStatus) {
      this.filterStatus.addEventListener("change", () => this.renderBinsGrid());
    }

    // Simulator Bin Selection
    if (this.simBinSelect) {
      this.simBinSelect.addEventListener("change", () => {
        this.syncSimulatorWithSelectedBin();
      });
    }

    // Slider
    if (this.simDistanceSlider) {
      this.simDistanceSlider.addEventListener("input", (e) => {
        const val = parseFloat(e.target.value);
        this.simDistanceInput.value = val;
        this.simDistanceVal.textContent = `${val} cm`;
        this.previewCalculation(val);
      });
    }

    // Direct input
    if (this.simDistanceInput) {
      this.simDistanceInput.addEventListener("input", (e) => {
        const val = parseFloat(e.target.value) || 0;
        this.simDistanceSlider.value = Math.max(0, Math.min(200, val));
        this.simDistanceVal.textContent = `${val} cm`;
        this.previewCalculation(val);
      });
    }

    // Quick bad reading injection buttons
    if (this.btnSimNegative) {
      this.btnSimNegative.addEventListener("click", () => {
        this.simDistanceInput.value = -12;
        this.simDistanceSlider.value = 0;
        this.simDistanceVal.textContent = `-12 cm (Invalid)`;
        this.previewCalculation(-12);
      });
    }

    if (this.btnSimOverflowDistance) {
      this.btnSimOverflowDistance.addEventListener("click", () => {
        const bin = this.getSelectedBin();
        const badVal = bin.heightCm + 45;
        this.simDistanceInput.value = badVal;
        this.simDistanceSlider.value = Math.min(200, badVal);
        this.simDistanceVal.textContent = `${badVal} cm (Exceeds Height)`;
        this.previewCalculation(badVal);
      });
    }

    if (this.btnSimFull) {
      this.btnSimFull.addEventListener("click", () => {
        const bin = this.getSelectedBin();
        const dist = Math.round(bin.heightCm * 0.1); // 90% full
        this.simDistanceInput.value = dist;
        this.simDistanceSlider.value = dist;
        this.simDistanceVal.textContent = `${dist} cm`;
        this.previewCalculation(dist);
      });
    }

    if (this.btnSimEmpty) {
      this.btnSimEmpty.addEventListener("click", () => {
        const bin = this.getSelectedBin();
        const dist = bin.heightCm; // 0% full
        this.simDistanceInput.value = dist;
        this.simDistanceSlider.value = dist;
        this.simDistanceVal.textContent = `${dist} cm`;
        this.previewCalculation(dist);
      });
    }

    // Submit Reading to App
    if (this.btnSendReading) {
      this.btnSendReading.addEventListener("click", () => {
        const rawDistance = parseFloat(this.simDistanceInput.value);
        this.processSensorReading(this.simBinSelect.value, rawDistance);
      });
    }

    // Fast Cooldown toggle
    if (this.chkFastCooldown) {
      this.chkFastCooldown.addEventListener("change", (e) => {
        this.fastCooldownMode = e.target.checked;
        this.cooldownDuration = this.fastCooldownMode ? 30 : 3600;
        this.showToast(
          "Cooldown Mode Updated",
          this.fastCooldownMode ? "Demo Mode Active: 1-hour simulated in 30 seconds." : "Standard Mode: Real 1-hour cooldown active.",
          "info"
        );
      });
    }

    // Auto Simulation toggle
    if (this.btnToggleSimulate) {
      this.btnToggleSimulate.addEventListener("click", () => {
        this.autoSimulate = !this.autoSimulate;
        if (this.autoSimulate) {
          this.btnToggleSimulate.textContent = "⏸️ Pause Live Stream";
          this.btnToggleSimulate.classList.add("btn-danger");
          this.startAutoSimulation();
        } else {
          this.btnToggleSimulate.textContent = "▶️ Start Live Stream";
          this.btnToggleSimulate.classList.remove("btn-danger");
          clearInterval(this.autoSimInterval);
        }
      });
    }

    // Export logs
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

  // =====================================================================
  // LIVE GPS POSITIONING & HAVERSINE DISTANCE
  // =====================================================================
  toggleGPS() {
    if (this.gpsWatchId !== null || this.simulatedGPSInterval !== null) {
      this.stopGPS();
    } else {
      this.startGPS();
    }
  }

  startGPS() {
    if (!navigator.geolocation) {
      this.showToast("GPS Not Supported", "Browser does not support Geolocation. Using simulation.", "warning");
      this.startSimulatedGPS();
      return;
    }

    this.showToast("Locating Device", "Requesting live GPS location permissions...", "info");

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
      console.warn("GPS error", err);
      this.showToast("GPS Access Unavailable", "Switched to simulated GPS vehicle tracking.", "warning");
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

    // Baseline near the smart bins cluster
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
    this.showToast("Simulated GPS Active", "Collection vehicle is moving dynamically across the grid.", "info");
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
    this.showToast("GPS Stopped", "Live device tracking disabled.", "info");
  }

  updateGPSButtonState(active, simulated = false) {
    if (this.btnToggleGPS) {
      this.btnToggleGPS.innerHTML = active
        ? (simulated ? "📡 GPS: Sim Active" : "📡 GPS: Live ON")
        : "📡 Live GPS: OFF";
      this.btnToggleGPS.classList.toggle("btn-primary", active);
      this.btnToggleGPS.classList.toggle("btn-outline", !active);
    }

    if (this.gpsPulseDot) {
      this.gpsPulseDot.classList.toggle("gps-pulse-active", active);
    }

    if (!active) {
      if (this.gpsCoordText) this.gpsCoordText.textContent = "GPS Status: Inactive (Click Acquire to Start)";
      if (this.gpsSubText) this.gpsSubText.textContent = "Real-time GPS tracking for collection vehicles and field staff";
    }
  }

  onGPSLocationUpdated() {
    if (!this.userLocation) return;

    if (this.gpsCoordText) {
      const modeLabel = this.userLocation.simulated ? "Simulated Vehicle" : "Live Device";
      this.gpsCoordText.innerHTML = `📍 <strong>${modeLabel} GPS:</strong> ${this.userLocation.lat.toFixed(5)}° N, ${this.userLocation.lng.toFixed(5)}° E &bull; Accuracy: &plusmn;${this.userLocation.accuracy}m`;
    }

    if (this.gpsSubText) {
      // Find closest critical bin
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

        this.gpsSubText.innerHTML = `🎯 Nearest Alert Bin: <strong>${closestBin.name}</strong> (${minDistance < 1000 ? minDistance + ' meters' : (minDistance/1000).toFixed(2) + ' km'} away)`;
      } else {
        this.gpsSubText.textContent = "All bins within acceptable levels. No urgent pickup required.";
      }
    }

    this.renderBinsGrid();
    this.drawCampusRouteMap();
  }

  calculateDistanceMeters(lat1, lon1, lat2, lon2) {
    const R = 6371e3; // Earth radius in metres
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
      this.showToast("GPS Inactive", "Please click 'Live GPS: OFF' in the header to activate location first.", "warning");
      return;
    }
    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;

    bin.lat = parseFloat(this.userLocation.lat.toFixed(5));
    bin.lng = parseFloat(this.userLocation.lng.toFixed(5));
    this.saveBins();
    this.render();
    this.showToast("GPS Coordinates Updated", `${bin.id} set to: ${bin.lat}° N, ${bin.lng}° E`, "success");
    this.addLog("GPS_UPDATE", bin.id, `Bin tagged at device GPS: ${bin.lat}, ${bin.lng}.`);
  }

  openNavigation(lat, lng) {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
    window.open(url, "_blank");
  }

  switchTab(tabId) {
    this.tabButtons.forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tabId);
    });
    this.tabContents.forEach(content => {
      content.classList.toggle("active", content.id === tabId);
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

    // Step 2: Validate reading
    if (rawDistance < 0) {
      isValid = false;
      correctedDistance = 0;
      correctionReason = "Negative distance detected (sensor reflection error). Clamped to 0 cm (100% full).";
    } else if (rawDistance > bin.heightCm) {
      isValid = false;
      correctedDistance = bin.heightCm;
      correctionReason = `Distance (${rawDistance} cm) exceeds bin height (${bin.heightCm} cm). Corrected to ${bin.heightCm} cm (empty).`;
    }

    // Step 3: Fill level calculation
    const fillPercent = ((bin.heightCm - correctedDistance) / bin.heightCm) * 100;
    const roundedFill = Math.max(0, Math.min(100, Math.round(fillPercent)));

    // Status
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
      this.calcInputEcho.textContent = `${bin.name} (Height: ${bin.heightCm} cm) | Raw: ${distance} cm`;
    }

    if (this.calcValidationStatus) {
      if (result.isValid) {
        this.calcValidationStatus.innerHTML = `<span style="color:#34d399">✅ Valid Reading</span> (0 cm <= ${distance} cm <= ${bin.heightCm} cm)`;
      } else {
        this.calcValidationStatus.innerHTML = `<span style="color:#f87171">⚠️ Error Corrected</span>: ${result.correctionReason}`;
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
        this.calcAlertDecision.innerHTML = `<strong style="color:#f87171">YES (Fill: ${result.fillPercent}% &ge; Limit: ${bin.alertThresholdPct}%)</strong>`;
      } else {
        this.calcAlertDecision.innerHTML = `<span style="color:#94a3b8">NO (Fill: ${result.fillPercent}% &lt; Limit: ${bin.alertThresholdPct}%)</span>`;
      }
    }

    if (this.calcCooldownStatus) {
      if (!isThresholdHit) {
        this.calcCooldownStatus.textContent = "Cooldown not applicable (Fill < Limit). Timer would reset.";
      } else if (bin.cooldownSecondsRemaining > 0) {
        this.calcCooldownStatus.innerHTML = `<span style="color:#fbbf24">In Cooldown: ${this.formatTime(bin.cooldownSecondsRemaining)} left. Repeated alert BLOCKED.</span>`;
      } else {
        this.calcCooldownStatus.innerHTML = `<span style="color:#34d399">Cooldown Inactive: Alert WILL BE DISPATCHED!</span>`;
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
        "VALIDATION",
        bin.id,
        `Sensor Anomaly: Raw reading ${rawDistance} cm corrected to ${calc.correctedDistance} cm. ${calc.correctionReason}`
      );
    } else {
      this.addLog(
        "SENSOR",
        bin.id,
        `HC-SR04 Reading: Distance ${calc.correctedDistance} cm. Fill: ${calc.fillPercent}%.`
      );
    }

    // Cooldown reset if below threshold
    if (calc.fillPercent < bin.alertThresholdPct) {
      if (bin.cooldownSecondsRemaining > 0) {
        bin.cooldownSecondsRemaining = 0;
        bin.lastAlertTime = null;
        this.addLog(
          "RESET",
          bin.id,
          `Bin fill dropped below limit (${calc.fillPercent}% < ${bin.alertThresholdPct}%). 1-hour cooldown timer reset.`
        );
      }
    } else {
      // Threshold reached or exceeded
      if (bin.cooldownSecondsRemaining > 0) {
        this.addLog(
          "COOLDOWN_SKIP",
          bin.id,
          `Alert skipped for ${bin.name}. 1-hour waiting period active (${this.formatTime(bin.cooldownSecondsRemaining)} remaining).`
        );
        this.showToast(
          "Alert Suppressed by Cooldown",
          `${bin.name} is at ${calc.fillPercent}%, but alert is on hold to prevent notification spam (${this.formatTime(bin.cooldownSecondsRemaining)} left).`,
          "warning"
        );
      } else {
        bin.cooldownSecondsRemaining = this.cooldownDuration;
        bin.lastAlertTime = Date.now();
        this.playAlertSound();

        const alertPayload = {
          id: "ALT-" + Date.now().toString().slice(-4),
          binId: bin.id,
          binName: bin.name,
          location: bin.location,
          fillLevel: calc.fillPercent,
          cleaner: bin.cleanerAssigned,
          timestamp: new Date().toLocaleTimeString()
        };

        this.alerts.unshift(alertPayload);
        this.addLog(
          "ALERT_SENT",
          bin.id,
          `CLEANER ALERT DISPATCHED: ${bin.name} at ${calc.fillPercent}% (Limit: ${bin.alertThresholdPct}%). Assigned to ${bin.cleanerAssigned}.`
        );

        this.showToast(
          `🚨 Critical Alert: ${bin.id}`,
          `${bin.name} fill level is ${calc.fillPercent}%. Alert dispatched to cleaner.`,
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

    this.addLog(
      "EMPTY_ACTION",
      bin.id,
      `Bin emptied by cleaning staff. Fill level reset to 0% (${bin.heightCm} cm distance). Cooldown timer cleared.`
    );

    this.showToast("Bin Emptied", `${bin.name} has been cleared and reset.`, "success");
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
            this.addLog("COOLDOWN_EXPIRED", bin.id, `1-hour cooldown window ended. Bin is eligible for subsequent alerts if still full.`);
          }
        }
      });

      if (changed) {
        this.updateCooldownDisplaysOnly();
      }
    }, 1000);
  }

  startAutoSimulation() {
    this.autoSimInterval = setInterval(() => {
      const randomBin = this.bins[Math.floor(Math.random() * this.bins.length)];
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
      id: "L" + Date.now().toString().slice(-6),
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
    toast.className = "notification-toast";

    let icon = "🔔";
    if (type === "danger") icon = "🚨";
    if (type === "warning") icon = "⚠️";
    if (type === "success") icon = "✅";

    toast.innerHTML = `
      <div class="toast-icon">${icon}</div>
      <div class="toast-content">
        <h4>${title}</h4>
        <p>${message}</p>
      </div>
      <button class="toast-close">&times;</button>
    `;

    toast.querySelector(".toast-close").addEventListener("click", () => toast.remove());
    this.notificationContainer.appendChild(toast);

    setTimeout(() => {
      if (toast.parentElement) toast.remove();
    }, 5500);
  }

  // =====================================================================
  // RENDERING LOGIC
  // =====================================================================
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
      const alertLogsCount = this.logs.filter(l => l.type === "ALERT_SENT").length;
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
      let badgeClass = "badge-green";
      let statusLabel = "Normal";

      if (fill >= bin.alertThresholdPct) {
        statusColor = "#ef4444";
        badgeClass = "badge-red";
        statusLabel = "CRITICAL ALERT";
      } else if (fill >= 60) {
        statusColor = "#f59e0b";
        badgeClass = "badge-amber";
        statusLabel = "Filling Up";
      }

      const inCooldown = bin.cooldownSecondsRemaining > 0;
      const cooldownBadge = inCooldown
        ? `<div class="cooldown-alert-box sent">⏱️ 1-Hr Cooldown Active (${this.formatTime(bin.cooldownSecondsRemaining)})</div>`
        : fill >= bin.alertThresholdPct
        ? `<div class="cooldown-alert-box">⚡ Alert Ready to Dispatch</div>`
        : ``;

      let distanceBadge = "";
      if (this.userLocation) {
        const dMeters = this.calculateDistanceMeters(this.userLocation.lat, this.userLocation.lng, bin.lat, bin.lng);
        distanceBadge = `<div class="bin-distance-badge">📏 ${dMeters < 1000 ? dMeters + ' m' : (dMeters / 1000).toFixed(2) + ' km'} from you</div>`;
      }

      const gpsCoordinatesTag = `<div class="gps-pill">📍 ${bin.lat.toFixed(5)}° N, ${bin.lng.toFixed(5)}° E</div>`;

      return `
        <div class="bin-card ${fill >= bin.alertThresholdPct ? 'critical' : ''}">
          <div class="bin-card-header">
            <div>
              <div class="bin-id-tag">${bin.id}</div>
              <div class="bin-name">${bin.name}</div>
              <div class="bin-location">🏢 ${bin.location}</div>
              <div style="display:flex; gap:0.4rem; flex-wrap:wrap; align-items:center;">
                ${gpsCoordinatesTag}
                ${distanceBadge}
              </div>
            </div>
            <span class="badge ${badgeClass}">${statusLabel}</span>
          </div>

          <div class="bin-visual-wrap">
            <div class="tank-container">
              <div class="tank-lid"></div>
              <div class="sensor-indicator" title="HC-SR04 Sensor"></div>
              <div class="sensor-beam" style="height: ${(100 - fill)}%"></div>
              <div class="tank-fill" style="height: ${fill}%; background: ${statusColor}"></div>
              <div class="tank-marks">
                <span>100</span>
                <span>75</span>
                <span>50</span>
                <span>25</span>
                <span>0</span>
              </div>
            </div>

            <div class="bin-telemetry">
              <div class="fill-percent-display" style="color: ${statusColor}">${fill}%</div>
              <div class="telemetry-row">
                <span class="telemetry-label">Ultrasonic Dist:</span>
                <span class="telemetry-val">${bin.currentDistanceCm} cm</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-label">Bin Height:</span>
                <span class="telemetry-val">${bin.heightCm} cm</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-label">Alert Threshold:</span>
                <span class="telemetry-val">&ge; ${bin.alertThresholdPct}%</span>
              </div>
              <div class="telemetry-row">
                <span class="telemetry-label">Staff Contact:</span>
                <span class="telemetry-val" style="font-size:0.7rem">${bin.cleanerAssigned.split(' ')[0]}</span>
              </div>
            </div>
          </div>

          ${cooldownBadge}

          <div class="bin-card-footer" style="flex-wrap:wrap;">
            <button class="btn btn-outline" onclick="window.app.quickTestBin('${bin.id}')">🔬 Test</button>
            <button class="btn btn-outline" onclick="window.app.openNavigation(${bin.lat}, ${bin.lng})" title="Navigate via Google Maps">🧭 Route</button>
            <button class="btn btn-outline" onclick="window.app.tagBinWithUserGPS('${bin.id}')" title="Set bin coordinate to current device GPS">📍 Tag GPS</button>
            <button class="btn btn-primary" onclick="window.app.emptyBin('${bin.id}')">🧹 Empty</button>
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
            this.calcCooldownStatus.innerHTML = `<span style="color:#fbbf24">In Cooldown: ${this.formatTime(bin.cooldownSecondsRemaining)} left. Repeated alert BLOCKED.</span>`;
          }
        }
      }
    });
  }

  populateSimulatorSelect() {
    if (!this.simBinSelect) return;
    const current = this.simBinSelect.value;
    this.simBinSelect.innerHTML = this.bins.map(b => `
      <option value="${b.id}" ${b.id === current ? 'selected' : ''}>${b.id} - ${b.name}</option>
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
        <div style="padding: 2.5rem; text-align: center; color: var(--text-muted); background: var(--bg-card); border-radius: 12px; border: 1px dashed var(--border);">
          <div style="font-size: 2.5rem; margin-bottom: 0.5rem">✨</div>
          <h3 style="color: #34d399">All Bins Within Normal Fill Limits</h3>
          <p style="font-size: 0.85rem; margin-top: 0.35rem">No automated cleaning dispatch required right now.</p>
        </div>
      `;
      return;
    }

    this.cleanerAlertsList.innerHTML = criticalBins.map(bin => {
      const fill = Math.round(((bin.heightCm - bin.currentDistanceCm) / bin.heightCm) * 100);
      let distanceText = "";
      if (this.userLocation) {
        const d = this.calculateDistanceMeters(this.userLocation.lat, this.userLocation.lng, bin.lat, bin.lng);
        distanceText = ` &bull; <strong>Distance: ${d < 1000 ? d + 'm' : (d/1000).toFixed(2) + 'km'}</strong>`;
      }

      return `
        <div class="bin-card critical" style="margin-bottom: 1rem;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
            <div>
              <div class="badge badge-red">🚨 DISPATCH REQUIRED</div>
              <h3 style="font-size: 1.1rem; color: #fff; margin-top: 0.4rem;">${bin.name} (${bin.id})</h3>
              <p style="font-size: 0.8rem; color: #94a3b8; margin-top: 0.15rem;">Location: ${bin.location} &bull; GPS: ${bin.lat.toFixed(5)}° N, ${bin.lng.toFixed(5)}° E ${distanceText}</p>
            </div>
            <div style="text-align: right">
              <div style="font-size: 1.6rem; font-weight: 800; color: #ef4444">${fill}% FULL</div>
              <div style="font-size: 0.75rem; color: #fbbf24">Cooldown: ${this.formatTime(bin.cooldownSecondsRemaining)}</div>
            </div>
          </div>

          <div style="background: #0f172a; border-radius: 8px; padding: 0.85rem; margin: 1rem 0; font-size: 0.8rem; border: 1px solid #334155;">
            <div style="color: #38bdf8; font-weight: 600; margin-bottom: 0.25rem">📱 Automated SMS/Webhook Payload:</div>
            <code>"ALERT: Waste Bin [${bin.id}] at [${bin.location}] (GPS: ${bin.lat}, ${bin.lng}) reached ${fill}% capacity. Assigned Cleaner: ${bin.cleanerAssigned}. Please empty immediately."</code>
          </div>

          <div style="display: flex; gap: 0.75rem; justify-content: flex-end; flex-wrap:wrap;">
            <button class="btn btn-outline" onclick="window.app.openNavigation(${bin.lat}, ${bin.lng})">🧭 Open in Google Maps</button>
            <button class="btn btn-outline" onclick="window.app.playAlertSound()">🔊 Sound Chime</button>
            <button class="btn btn-primary" onclick="window.app.emptyBin('${bin.id}')">✅ Confirm Emptied</button>
          </div>
        </div>
      `;
    }).join("");
  }

  renderLogs() {
    if (!this.logTableBody) return;
    this.logTableBody.innerHTML = this.logs.slice(0, 50).map(log => {
      let badge = `<span class="badge badge-green">INFO</span>`;
      if (log.type === "ALERT_SENT") badge = `<span class="badge badge-red">ALERT SENT</span>`;
      else if (log.type === "COOLDOWN_SKIP") badge = `<span class="badge badge-amber">COOLDOWN BLOCKED</span>`;
      else if (log.type === "VALIDATION") badge = `<span class="badge badge-purple">CORRECTED</span>`;
      else if (log.type === "EMPTY_ACTION") badge = `<span class="badge badge-green">EMPTIED</span>`;
      else if (log.type === "GPS_UPDATE") badge = `<span class="badge badge-purple">GPS TAG</span>`;

      return `
        <tr>
          <td style="color: var(--text-dim); font-family: monospace;">${log.timestamp}</td>
          <td><strong>${log.binId}</strong></td>
          <td>${badge}</td>
          <td>${log.message}</td>
        </tr>
      `;
    }).join("");
  }

  // =====================================================================
  // DYNAMIC GPS CAMPUS MAP & COLLECTION ROUTE
  // =====================================================================
  drawCampusRouteMap() {
    if (!this.canvas || !this.ctx) return;
    const ctx = this.ctx;
    const w = this.canvas.width = this.canvas.parentElement.clientWidth;
    const h = this.canvas.height = this.canvas.parentElement.clientHeight || 480;

    // Background campus grid
    ctx.fillStyle = "#090d16";
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 40) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Facility zone boundary
    ctx.fillStyle = "rgba(2, 132, 199, 0.05)";
    ctx.strokeStyle = "rgba(2, 132, 199, 0.2)";
    ctx.beginPath();
    ctx.roundRect(80, 50, Math.min(w - 120, 500), 370, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
    ctx.font = "12px sans-serif";
    ctx.fillText("SMART CAMPUS / FACILITY GPS GRID", 95, 75);

    // Vehicle Depot Station
    const defaultDepot = { x: 100, y: 390, name: "Waste Vehicle Depot" };
    let startPoint = defaultDepot;

    // Determine user/vehicle live position on canvas
    let userCanvasPos = null;
    if (this.userLocation) {
      // Map user's lat/lng to canvas coordinates
      // Bins span lat: 12.90675 to 12.90920, lng: 77.56540 to 77.56740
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

    // Identify bins needing pickup
    const criticalBins = this.bins.filter(b => {
      const fill = Math.round(((b.heightCm - b.currentDistanceCm) / b.heightCm) * 100);
      return fill >= b.alertThresholdPct;
    });

    // Draw route if any bins are critical
    let totalPathDistance = 0;
    if (criticalBins.length > 0) {
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);

      ctx.beginPath();
      ctx.moveTo(startPoint.x, startPoint.y);

      let prevPoint = startPoint;
      criticalBins.forEach(bin => {
        ctx.lineTo(bin.x, bin.y);
        const dist = Math.hypot(bin.x - prevPoint.x, bin.y - prevPoint.y);
        totalPathDistance += Math.round(dist * 1.5);
        prevPoint = bin;
      });

      // Return to depot/start
      ctx.lineTo(startPoint.x, startPoint.y);
      totalPathDistance += Math.round(Math.hypot(startPoint.x - prevPoint.x, startPoint.y - prevPoint.y) * 1.5);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draw Bins
    this.bins.forEach(bin => {
      const fill = Math.round(((bin.heightCm - bin.currentDistanceCm) / bin.heightCm) * 100);
      const isCritical = fill >= bin.alertThresholdPct;

      ctx.fillStyle = isCritical ? "#ef4444" : fill >= 60 ? "#f59e0b" : "#10b981";
      ctx.beginPath();
      ctx.arc(bin.x, bin.y, isCritical ? 14 : 9, 0, Math.PI * 2);
      ctx.fill();

      if (isCritical) {
        ctx.strokeStyle = "rgba(239, 68, 68, 0.4)";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(bin.x, bin.y, 20, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = "#fff";
      ctx.font = "bold 10px sans-serif";
      ctx.fillText(`${bin.id}: ${fill}%`, bin.x + 14, bin.y - 2);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "9px sans-serif";
      ctx.fillText(bin.name.split(" ")[0], bin.x + 14, bin.y + 10);
    });

    // Draw Depot
    if (!this.userLocation) {
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(defaultDepot.x, defaultDepot.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "11px sans-serif";
      ctx.fillText("🚛 Vehicle Depot", defaultDepot.x + 16, defaultDepot.y + 4);
    }

    // Draw Live GPS User/Vehicle Position
    if (userCanvasPos && this.userLocation) {
      // Accuracy pulse halo
      ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
      ctx.beginPath();
      ctx.arc(userCanvasPos.x, userCanvasPos.y, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Center Beacon
      ctx.fillStyle = "#0284c7";
      ctx.beginPath();
      ctx.arc(userCanvasPos.x, userCanvasPos.y, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(userCanvasPos.x, userCanvasPos.y, 4, 0, Math.PI * 2);
      ctx.fill();

      // Label
      const tag = this.userLocation.simulated ? "🚛 Live Vehicle GPS" : "📍 You (Live Device GPS)";
      ctx.fillStyle = "#38bdf8";
      ctx.font = "bold 11px sans-serif";
      ctx.fillText(tag, userCanvasPos.x + 16, userCanvasPos.y + 4);
    }

    // Update route summary stats
    const routeBinsCountElem = document.getElementById("routeBinsCount");
    const routeTotalDistElem = document.getElementById("routeTotalDist");
    const routeSavingsElem = document.getElementById("routeSavings");

    if (routeBinsCountElem) routeBinsCountElem.textContent = `${criticalBins.length} Bins`;
    if (routeTotalDistElem) routeTotalDistElem.textContent = criticalBins.length > 0 ? `${totalPathDistance} meters` : `0 meters (Idle)`;
    if (routeSavingsElem) {
      const benchmark = 1800;
      const saved = criticalBins.length === 0 ? 100 : Math.max(0, Math.round(((benchmark - totalPathDistance) / benchmark) * 100));
      routeSavingsElem.textContent = `${saved}% Fuel & Trip Reduction`;
    }
  }

  exportLogs() {
    const csvRows = [
      ["Timestamp", "Bin ID", "Event Type", "Details"]
    ];
    this.logs.forEach(l => {
      csvRows.push([`"${l.timestamp}"`, `"${l.binId}"`, `"${l.type}"`, `"${l.message.replace(/"/g, '""')}"`]);
    });
    const csvContent = "data:text/csv;charset=utf-8," + csvRows.map(e => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `waste_management_logs_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
}

// Window init
window.addEventListener("DOMContentLoaded", () => {
  window.app = new SmartWasteApp();
});
