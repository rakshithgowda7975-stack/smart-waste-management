// EcoPulse - Smart Waste Monitoring & Collection Dashboard
// Preserves all Firebase telemetry, calibration, thresholds, clearance verification, GPS, dispatch & audit logic.

const LIVE_BIN_ID = "BIN-101";
const LIVE_BIN_DISPLAY_NAME = "BIN-101 \u2013 CSE Building";
const LIVE_BIN_LOCATION = "CSE Building";
const LIVE_URL = "https://smart-dustbin-demo-default-rtdb.firebaseio.com/bins/bin1.json";
const BIN_NAMES_URL = "https://smart-dustbin-demo-default-rtdb.firebaseio.com/config/binNames.json";
const BIN_NAME_PUT_URL = (binId) =>
  `https://smart-dustbin-demo-default-rtdb.firebaseio.com/config/binNames/${encodeURIComponent(binId)}.json`;
const OPERATIONS_BASE_URL = "https://smart-dustbin-demo-default-rtdb.firebaseio.com/operations";
const OPERATIONS_URL = `${OPERATIONS_BASE_URL}.json`;
const SOLE_ADMIN_UID = "AjcWfJxaqFQHdLp7Cfk8Dg2QvpN2";

const BIN_NAMES_STORAGE_KEY = "ecopulse_bin_names_v1";
const BIN_NAMES_SYNC_KEY = "ecopulse_bin_names_local_only_v1";
const BIN_NAME_MAX_LEN = 40;
const THEME_STORAGE_KEY = "ecopulse_theme";

const LIVE_BIN_HEIGHT_CM = 29.5;
const LIVE_BIN_FULL_DISTANCE_CM = 4;
const LIVE_EMPTY_TOLERANCE_CM = 1.0;
const LIVE_BIN_ALERT_THRESHOLD_PCT = 85;
const LIVE_OFFLINE_TIMEOUT_MS = 45000;
const LAST_LIVE_GPS_STORAGE_KEY = "ecopulse_bin101_last_gps_v1";
const EMPTY_THRESHOLD_PCT = 20;
const POLL_MS = 3000;
const CLEARANCE_WAIT_MS = 8000;
const CLEARANCE_POLL_MS = 1500;
const PUSH_NOTIFIED_STATE_KEY = "ecopulse_push_notified_v1";
const PUSH_TOKENS_BASE_URL = "https://smart-dustbin-demo-default-rtdb.firebaseio.com/notifications/tokens";
const IOS_INSTALL_DISMISSED_KEY = "ecopulse_ios_install_dismissed_v1";
const NOTIF_BANNER_DISMISSED_KEY = "ecopulse_notif_banner_dismissed_v1";
const FCM_DEVICE_ID_KEY = "ecopulse_fcm_device_id_v1";

const DEFAULT_BINS = [
  {
    id: "BIN-101",
    nodeId: "ESP32 Prototype",
    name: LIVE_BIN_DISPLAY_NAME,
    location: LIVE_BIN_LOCATION,
    lat: null,
    lng: null,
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

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

class SmartWasteApp {
  constructor() {
    try {
      localStorage.removeItem("ecopulse_allow_any_gps_v1");
    } catch (e) {}

    this.savedBinNames = this.loadSavedBinNamesCache();
    this.binNamesLocalOnly = this.loadBinNamesLocalOnlyFlag();
    this.editingBinId = null;
    this.editingDraftName = "";
    this.editingError = "";

    this.bins = this.loadBins();
    this.logs = this.loadLogs();
    this.alerts = [];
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

    this.initElements();
    this.syncThemeUI();
    this.authUser = null;
    this.authIdToken = null;
    this.firebaseAuth = null;
    this.opsPollTick = 0;
    this.deferredInstallPrompt = null;
    this.swRegistration = null;
    this.highlightedBinId = null;
    this.highlightClearTimer = null;
    this.pendingDeepLinkBinId = this.readBinIdFromUrl();
    this.pushNotifiedState = this.loadPushNotifiedState();
    this.introCompleted = !(window.ecoIntroController && !window.ecoIntroController.finished);
    this.bindEvents();
    this.initAdminAuth();
    this.initPwaInstall();
    this.initPushNotifications();
    this.syncAdminControlsUI();
    this.startCooldownInterval();
    this.render();
    this.loadRemoteBinNames();
    this.loadRemoteOperations();
    this.startLivePolling();
    if (this.introCompleted && this.pendingDeepLinkBinId) {
      this.focusBinFromNotification(this.pendingDeepLinkBinId);
      this.pendingDeepLinkBinId = null;
    }
  }

  createInitialLiveState() {
    const lastKnown = this.loadLastKnownLiveGps();
    return {
      lastUpdatedAt: null,
      lastSeenLocalMs: null,
      fetchFailed: false,
      lastRenderedIsLive: null,
      lastLogTimeMs: 0,
      lastLoggedFillPct: null,
      gpsFix: false,
      satellites: 0,
      lastKnownLat: lastKnown ? lastKnown.lat : null,
      lastKnownLng: lastKnown ? lastKnown.lng : null,
      pendingLiveCenter: false
    };
  }

  loadLastKnownLiveGps() {
    try {
      const raw = localStorage.getItem(LAST_LIVE_GPS_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed.lat === "number" &&
        typeof parsed.lng === "number" &&
        Number.isFinite(parsed.lat) &&
        Number.isFinite(parsed.lng) &&
        parsed.lat !== 0 &&
        parsed.lng !== 0
      ) {
        return { lat: parsed.lat, lng: parsed.lng };
      }
    } catch (e) {}
    return null;
  }

  saveLastKnownLiveGps(lat, lng) {
    try {
      localStorage.setItem(LAST_LIVE_GPS_STORAGE_KEY, JSON.stringify({ lat, lng }));
    } catch (e) {}
  }

  hasBinCoordinates(bin) {
    return Boolean(
      bin &&
      typeof bin.lat === "number" &&
      typeof bin.lng === "number" &&
      Number.isFinite(bin.lat) &&
      Number.isFinite(bin.lng) &&
      bin.lat !== 0 &&
      bin.lng !== 0
    );
  }

  getDefaultBinName(binId) {
    const def = DEFAULT_BINS.find(d => d.id === binId);
    return def ? def.name : binId;
  }

  sanitizeBinName(raw) {
    if (typeof raw !== "string") return "";
    return raw.trim().slice(0, BIN_NAME_MAX_LEN);
  }

  loadSavedBinNamesCache() {
    const result = {};
    try {
      const raw = localStorage.getItem(BIN_NAMES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          DEFAULT_BINS.forEach(def => {
            const clean = this.sanitizeBinName(parsed[def.id]);
            if (clean) {
              result[def.id] = clean;
            }
          });
        }
      }
    } catch (e) {
      console.warn("Saved bin names cache read error", e);
    }
    return result;
  }

  saveBinNamesCache() {
    try {
      localStorage.setItem(BIN_NAMES_STORAGE_KEY, JSON.stringify(this.savedBinNames));
    } catch (e) {}
  }

  loadBinNamesLocalOnlyFlag() {
    try {
      return localStorage.getItem(BIN_NAMES_SYNC_KEY) === "true";
    } catch (e) {
      return false;
    }
  }

  setBinNamesLocalOnly(isLocalOnly) {
    this.binNamesLocalOnly = Boolean(isLocalOnly);
    try {
      if (this.binNamesLocalOnly) {
        localStorage.setItem(BIN_NAMES_SYNC_KEY, "true");
      } else {
        localStorage.removeItem(BIN_NAMES_SYNC_KEY);
      }
    } catch (e) {}
    this.renderBinNameSyncStatus();
  }

  applyBinNamesToState() {
    this.bins.forEach(bin => {
      bin.name = this.savedBinNames[bin.id] || this.getDefaultBinName(bin.id);
    });
    this.alerts.forEach(alert => {
      const bin = this.bins.find(b => b.id === alert.binId);
      if (bin) {
        alert.binName = bin.name;
      }
    });
  }

  getBinDisplayNameById(binId) {
    if (binId === "DEMO") return "Demo Bins";
    const bin = this.bins.find(b => b.id === binId);
    if (bin) return bin.name;
    if (this.savedBinNames[binId]) return this.savedBinNames[binId];
    return this.getDefaultBinName(binId);
  }

  async loadRemoteBinNames() {
    try {
      const response = await fetch(BIN_NAMES_URL, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      const remoteNames = {};
      if (data && typeof data === "object") {
        DEFAULT_BINS.forEach(def => {
          const clean = this.sanitizeBinName(data[def.id]);
          if (clean) {
            remoteNames[def.id] = clean;
          }
        });
      }
      this.savedBinNames = remoteNames;
      this.saveBinNamesCache();
      this.setBinNamesLocalOnly(false);
      this.applyBinNamesToState();
      this.saveBins();
      this.render();
      if (this.userLocation) {
        this.onGPSLocationUpdated();
      }
      this.syncSimulatorWithSelectedBin();
    } catch (e) {
      console.warn("Could not load bin names from Firebase, using local cache", e);
      this.setBinNamesLocalOnly(true);
    }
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
            bin.location = LIVE_BIN_LOCATION;
            const lastKnown = this.loadLastKnownLiveGps();
            bin.lat = lastKnown ? lastKnown.lat : null;
            bin.lng = lastKnown ? lastKnown.lng : null;
            if (typeof bin.currentDistanceCm !== "number" || bin.currentDistanceCm < 0 || bin.currentDistanceCm > LIVE_BIN_HEIGHT_CM) {
              bin.currentDistanceCm = LIVE_BIN_HEIGHT_CM;
            }
            bin.status = this.validateAndCalculate(bin, bin.currentDistanceCm).status;
          }
          // Saved names or defaults always take precedence over stale bin.name in old localStorage
          bin.name = this.savedBinNames[bin.id] || this.getDefaultBinName(bin.id);
        });
        localStorage.setItem("ecopulse_bins_v2", JSON.stringify(parsed));
        return parsed;
      }
    } catch (e) {
      console.warn("Storage read error", e);
    }
    const fresh = JSON.parse(JSON.stringify(DEFAULT_BINS));
    const lastKnown = this.loadLastKnownLiveGps();
    fresh.forEach(bin => {
      bin.name = this.savedBinNames[bin.id] || this.getDefaultBinName(bin.id);
      if (bin.id === LIVE_BIN_ID && lastKnown) {
        bin.lat = lastKnown.lat;
        bin.lng = lastKnown.lng;
      }
    });
    return fresh;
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

  initElements() {
    this.tabButtons = document.querySelectorAll(".nav-item");
    this.tabPanes = document.querySelectorAll(".tab-pane");

    this.headerLiveStatus = document.getElementById("headerLiveStatus");
    this.headerLiveStatusText = document.getElementById("headerLiveStatusText");
    this.btnThemeToggle = document.getElementById("btnThemeToggle");
    this.themeIconSun = document.getElementById("themeIconSun");
    this.themeIconMoon = document.getElementById("themeIconMoon");
    this.themeToggleLabel = document.getElementById("themeToggleLabel");

    this.binsGrid = document.getElementById("binsGrid");
    this.statTotalBins = document.getElementById("statTotalBins");
    this.statCriticalBins = document.getElementById("statCriticalBins");
    this.statAverageFill = document.getElementById("statAverageFill");
    this.statLiveSensor = document.getElementById("statLiveSensor");
    this.statLiveSensorCaption = document.getElementById("statLiveSensorCaption");
    this.statLiveSensorBadge = document.getElementById("statLiveSensorBadge");
    this.statLastUpdated = document.getElementById("statLastUpdated");
    this.statLastUpdatedCaption = document.getElementById("statLastUpdatedCaption");

    this.binNamesSyncNote = document.getElementById("binNamesSyncNote");
    this.filterStatus = document.getElementById("filterStatus");
    this.filterBin = document.getElementById("filterBin");
    this.demoGpsBinSelect = document.getElementById("demoGpsBinSelect");
    this.btnDemoTagGps = document.getElementById("btnDemoTagGps");

    this.refillDropdown = document.getElementById("refillDropdown");
    this.btnRefillDemoBins = document.getElementById("btnRefillDemoBins");
    this.refillMenu = document.getElementById("refillMenu");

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

    this.btnInstallApp = document.getElementById("btnInstallApp");
    this.btnEnableNotifications = document.getElementById("btnEnableNotifications");
    this.btnNotifLabel = document.getElementById("btnNotifLabel");
    this.iosInstallBanner = document.getElementById("iosInstallBanner");
    this.btnDismissIosInstall = document.getElementById("btnDismissIosInstall");
    this.notifPromptBanner = document.getElementById("notifPromptBanner");
    this.notifPromptDesc = document.getElementById("notifPromptDesc");
    this.btnBannerEnableNotif = document.getElementById("btnBannerEnableNotif");
    this.btnDismissNotifBanner = document.getElementById("btnDismissNotifBanner");

    this.btnAdminAuth = document.getElementById("btnAdminAuth");
    this.btnAdminAuthLabel = document.getElementById("btnAdminAuthLabel");
    this.readonlyModeBadge = document.getElementById("readonlyModeBadge");
    this.refillBar = document.querySelector(".refill-bar");
    this.overviewDemoTools = document.getElementById("overviewDemoTools");
    this.adminAuthModal = document.getElementById("adminAuthModal");
    this.adminAuthBackdrop = document.getElementById("adminAuthBackdrop");
    this.btnCloseAdminModal = document.getElementById("btnCloseAdminModal");
    this.btnCancelAdminModal = document.getElementById("btnCancelAdminModal");
    this.btnDoneAdminModal = document.getElementById("btnDoneAdminModal");
    this.adminAuthConfigWarning = document.getElementById("adminAuthConfigWarning");
    this.adminAuthError = document.getElementById("adminAuthError");
    this.formAdminSignIn = document.getElementById("formAdminSignIn");
    this.adminEmailInput = document.getElementById("adminEmailInput");
    this.adminPasswordInput = document.getElementById("adminPasswordInput");
    this.btnAdminSignInSubmit = document.getElementById("btnAdminSignInSubmit");
    this.adminVerifySection = document.getElementById("adminVerifySection");
    this.adminPendingEmail = document.getElementById("adminPendingEmail");
    this.btnSendAdminVerify = document.getElementById("btnSendAdminVerify");
    this.btnRefreshAdminVerify = document.getElementById("btnRefreshAdminVerify");
    this.btnPendingSignOut = document.getElementById("btnPendingSignOut");
    this.adminSignedInSection = document.getElementById("adminSignedInSection");
    this.adminSignedInEmail = document.getElementById("adminSignedInEmail");
    this.btnAdminSignOut = document.getElementById("btnAdminSignOut");
  }

  syncThemeUI() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (this.themeIconSun) this.themeIconSun.style.display = isDark ? "block" : "none";
    if (this.themeIconMoon) this.themeIconMoon.style.display = isDark ? "none" : "block";
    if (this.themeToggleLabel) this.themeToggleLabel.textContent = isDark ? "Light" : "Dark";
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", isDark ? "#0c1411" : "#f6faf7");
  }

  toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch (e) {}
    this.syncThemeUI();
  }

  bindEvents() {
    this.tabButtons.forEach(btn => {
      btn.addEventListener("click", () => {
        const targetTab = btn.getAttribute("data-tab");
        this.switchTab(targetTab);
      });
    });

    if (this.btnThemeToggle) {
      this.btnThemeToggle.addEventListener("click", () => this.toggleTheme());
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
    if (this.btnDemoTagGps) {
      this.btnDemoTagGps.addEventListener("click", () => {
        if (!this.requireVerifiedAdmin("recalibrate bin GPS coordinates")) return;
        const targetId = this.demoGpsBinSelect ? this.demoGpsBinSelect.value : LIVE_BIN_ID;
        if (targetId) this.tagBinWithUserGPS(targetId);
      });
    }

    if (this.btnAdminAuth) {
      this.btnAdminAuth.addEventListener("click", () => this.openAdminAuthModal());
    }
    if (this.adminAuthBackdrop) {
      this.adminAuthBackdrop.addEventListener("click", () => this.closeAdminAuthModal());
    }
    if (this.btnCloseAdminModal) {
      this.btnCloseAdminModal.addEventListener("click", () => this.closeAdminAuthModal());
    }
    if (this.btnCancelAdminModal) {
      this.btnCancelAdminModal.addEventListener("click", () => this.closeAdminAuthModal());
    }
    if (this.btnDoneAdminModal) {
      this.btnDoneAdminModal.addEventListener("click", () => this.closeAdminAuthModal());
    }
    if (this.formAdminSignIn) {
      this.formAdminSignIn.addEventListener("submit", (e) => {
        e.preventDefault();
        this.signInAdminFromForm();
      });
    }
    if (this.btnSendAdminVerify) {
      this.btnSendAdminVerify.addEventListener("click", () => this.sendAdminVerificationEmail());
    }
    if (this.btnRefreshAdminVerify) {
      this.btnRefreshAdminVerify.addEventListener("click", () => this.refreshAdminVerificationStatus());
    }
    if (this.btnPendingSignOut) {
      this.btnPendingSignOut.addEventListener("click", () => this.signOutAdmin());
    }
    if (this.btnAdminSignOut) {
      this.btnAdminSignOut.addEventListener("click", () => this.signOutAdmin());
    }
    window.addEventListener("resize", () => {
      if (this.routeMap) this.routeMap.invalidateSize();
    });

    if (this.btnInstallApp) {
      this.btnInstallApp.addEventListener("click", () => this.promptAppInstall());
    }
    if (this.btnDismissIosInstall) {
      this.btnDismissIosInstall.addEventListener("click", () => this.dismissIosInstallBanner());
    }
    if (this.btnEnableNotifications) {
      this.btnEnableNotifications.addEventListener("click", () => this.requestNotificationPermission());
    }
    if (this.btnBannerEnableNotif) {
      this.btnBannerEnableNotif.addEventListener("click", () => this.requestNotificationPermission());
    }
    if (this.btnDismissNotifBanner) {
      this.btnDismissNotifBanner.addEventListener("click", () => this.dismissNotificationBanner());
    }
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", (event) => {
        const msg = event.data;
        if (msg && msg.type === "OPEN_BIN" && msg.binId) {
          this.focusBinFromNotification(msg.binId);
        }
      });
    }

    if (this.btnResetDemo) {
      this.btnResetDemo.addEventListener("click", async () => {
        if (!this.requireVerifiedAdmin("reset demo bins and logs")) return;
        if (confirm("Reset sample bin fill levels and activity logs? Custom bin names will be preserved.")) {
          localStorage.removeItem("ecopulse_bins_v2");
          localStorage.removeItem("ecopulse_logs_v2");
          this.bins = JSON.parse(JSON.stringify(DEFAULT_BINS));
          this.applyBinNamesToState();
          this.logs = [];
          this.liveState = this.createInitialLiveState();
          const resetLiveBin = this.bins.find(b => b.id === LIVE_BIN_ID);
          if (resetLiveBin && this.liveState.lastKnownLat !== null && this.liveState.lastKnownLng !== null) {
            resetLiveBin.lat = this.liveState.lastKnownLat;
            resetLiveBin.lng = this.liveState.lastKnownLng;
          }
          this.hasInitialMapFit = false;
          this.mapViewMode = "auto";
          this.addLog("SYSTEM", "SYS-00", "Sample bin levels and logs reset to baseline.");
          this.saveBins();
          this.render();
          await this.syncOperationsResetToFirebase();
          this.pollLiveBin();
          this.showToast("Sample Data Reset", "Demo bin levels and logs restored.", "info");
        }
      });
    }

    if (this.filterStatus) {
      this.filterStatus.addEventListener("change", () => this.renderBinsGrid(true));
    }
    if (this.filterBin) {
      this.filterBin.addEventListener("change", () => this.renderBinsGrid(true));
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
        if (!this.requireVerifiedAdmin("update demo bin levels")) return;
        if (this.simBinSelect && this.simBinSelect.value === LIVE_BIN_ID) return;
        const rawDistance = parseFloat(this.simDistanceInput.value);
        this.processSensorReading(this.simBinSelect.value, rawDistance);
        const updatedBin = this.bins.find(b => b.id === this.simBinSelect.value);
        if (updatedBin) {
          this.syncOperationToFirebase("demoBins", updatedBin.id, {
            currentDistanceCm: updatedBin.currentDistanceCm,
            updatedAt: Date.now()
          });
        }
      });
    }

    if (this.chkFastCooldown) {
      this.chkFastCooldown.addEventListener("change", (e) => {
        if (!this.requireVerifiedAdmin("modify alert cooldown settings")) {
          e.target.checked = this.fastCooldownMode;
          return;
        }
        this.fastCooldownMode = e.target.checked;
        this.cooldownDuration = this.fastCooldownMode ? 30 : 3600;
        this.syncConfigSettingToFirebase("fastCooldownMode", this.fastCooldownMode);
        this.showToast(
          "Alert Cooldown Updated",
          this.fastCooldownMode ? "Test mode active: repeat-alert cooldown shortened to 30s." : "Standard 60-minute cooldown active.",
          "info"
        );
      });
    }

    if (this.btnToggleSimulate) {
      this.btnToggleSimulate.addEventListener("click", () => {
        if (!this.requireVerifiedAdmin("toggle auto-simulation")) return;
        this.autoSimulate = !this.autoSimulate;
        if (this.autoSimulate) {
          this.btnToggleSimulate.textContent = "Stop Auto-Simulate";
          this.btnToggleSimulate.classList.add("btn-danger");
          this.startAutoSimulation();
        } else {
          this.btnToggleSimulate.textContent = "Auto-Simulate Bins";
          this.btnToggleSimulate.classList.remove("btn-danger");
          clearInterval(this.autoSimInterval);
        }
      });
    }

    if (this.btnExportLogs) {
      this.btnExportLogs.addEventListener("click", () => this.exportLogs());
    }

    if (this.btnClearLogs) {
      this.btnClearLogs.addEventListener("click", async () => {
        if (!this.requireVerifiedAdmin("clear audit logs")) return;
        this.logs = [];
        this.saveLogs();
        this.renderLogs();
        await this.deleteOperationPathFromFirebase("logs");
      });
    }

    if (this.btnRefillDemoBins && this.refillMenu) {
      const closeRefillMenu = () => {
        this.refillMenu.hidden = true;
        this.btnRefillDemoBins.setAttribute("aria-expanded", "false");
      };

      this.btnRefillDemoBins.addEventListener("click", (e) => {
        e.stopPropagation();
        const isOpen = !this.refillMenu.hidden;
        this.refillMenu.hidden = isOpen;
        this.btnRefillDemoBins.setAttribute("aria-expanded", isOpen ? "false" : "true");
      });

      this.refillMenu.querySelectorAll("[data-refill-mode]").forEach(item => {
        item.addEventListener("click", () => {
          const mode = item.getAttribute("data-refill-mode");
          closeRefillMenu();
          this.refillDemoBins(mode);
        });
      });

      document.addEventListener("click", (e) => {
        if (!this.refillMenu.hidden && this.refillDropdown && !this.refillDropdown.contains(e.target)) {
          closeRefillMenu();
        }
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !this.refillMenu.hidden) {
          closeRefillMenu();
          this.btnRefillDemoBins.focus();
        }
      });
    }
  }

  // Editable Bin Name Handlers
  startEditingBinName(binId) {
    if (!this.requireVerifiedAdmin("rename bins")) return;
    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;
    this.editingBinId = binId;
    this.editingDraftName = bin.name;
    this.editingError = "";
    this.renderBinsGrid(true);
    requestAnimationFrame(() => {
      const input = document.getElementById(`binNameInput-${binId}`);
      if (input) {
        input.focus();
        input.select();
      }
    });
  }

  onEditNameInput(binId, value) {
    if (this.editingBinId !== binId) return;
    this.editingDraftName = value.slice(0, BIN_NAME_MAX_LEN);
    if (this.editingError && this.editingDraftName.trim().length > 0) {
      this.editingError = "";
      const errEl = document.getElementById(`binEditError-${binId}`);
      if (errEl) errEl.textContent = "";
    }
  }

  onEditNameKeydown(event, binId) {
    if (event.key === "Enter") {
      event.preventDefault();
      this.commitEditingBinName(binId);
    } else if (event.key === "Escape") {
      event.preventDefault();
      this.cancelEditingBinName();
    }
  }

  cancelEditingBinName() {
    this.editingBinId = null;
    this.editingDraftName = "";
    this.editingError = "";
    this.renderBinsGrid(true);
  }

  async commitEditingBinName(binId) {
    if (!this.requireVerifiedAdmin("rename bins")) return;
    const idToken = await this.getFreshAdminIdToken();
    if (!idToken) {
      this.showToast("Authentication Required", "Sign in as the verified EcoPulse administrator to save bin names.", "warning");
      return;
    }

    const input = document.getElementById(`binNameInput-${binId}`);
    const rawValue = input ? input.value : this.editingDraftName;
    const cleanName = this.sanitizeBinName(rawValue);

    if (!cleanName) {
      this.editingError = "Please enter a bin name (cannot be empty).";
      const errEl = document.getElementById(`binEditError-${binId}`);
      if (errEl) errEl.textContent = this.editingError;
      if (input) input.focus();
      return;
    }

    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;

    const prevSaved = this.savedBinNames[binId];
    const prevName = bin.name;

    this.savedBinNames[binId] = cleanName;
    this.saveBinNamesCache();
    bin.name = cleanName;
    this.applyBinNamesToState();
    this.saveBins();

    this.editingBinId = null;
    this.editingDraftName = "";
    this.editingError = "";

    this.render();
    if (this.userLocation) {
      this.onGPSLocationUpdated();
    }
    this.syncSimulatorWithSelectedBin();

    try {
      const response = await fetch(`${BIN_NAME_PUT_URL(binId)}?auth=${encodeURIComponent(idToken)}`, {
        method: "PUT",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cleanName)
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      this.setBinNamesLocalOnly(false);
      this.addLog("CONFIG", binId, `Bin renamed to "${cleanName}".`);
      this.showToast("Bin Renamed", `"${cleanName}" saved to cloud.`, "success");
    } catch (e) {
      console.warn("Firebase bin name PUT failed", e);
      if (prevSaved !== undefined) this.savedBinNames[binId] = prevSaved;
      else delete this.savedBinNames[binId];
      this.saveBinNamesCache();
      bin.name = prevName;
      this.applyBinNamesToState();
      this.saveBins();
      this.render();
      this.setBinNamesLocalOnly(true);
      this.showToast("Write Rejected by Firebase", "Your account lacks verified write permission for bin names.", "danger");
    }
  }

  async resetBinNameToDefault(binId) {
    if (!this.requireVerifiedAdmin("restore default bin names")) return;
    const idToken = await this.getFreshAdminIdToken();
    if (!idToken) {
      this.showToast("Authentication Required", "Sign in as the verified EcoPulse administrator to restore bin names.", "warning");
      return;
    }

    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;
    const defaultName = this.getDefaultBinName(binId);

    delete this.savedBinNames[binId];
    this.saveBinNamesCache();
    bin.name = defaultName;
    this.applyBinNamesToState();
    this.saveBins();

    this.editingBinId = null;
    this.editingDraftName = "";
    this.editingError = "";

    this.render();
    if (this.userLocation) {
      this.onGPSLocationUpdated();
    }
    this.syncSimulatorWithSelectedBin();

    try {
      const response = await fetch(`${BIN_NAME_PUT_URL(binId)}?auth=${encodeURIComponent(idToken)}`, {
        method: "PUT",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(null)
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      this.setBinNamesLocalOnly(false);
      this.addLog("CONFIG", binId, `Restored default bin name "${defaultName}".`);
      this.showToast("Default Name Restored", `${binId} restored to "${defaultName}".`, "info");
    } catch (e) {
      console.warn("Firebase bin name reset PUT failed", e);
      this.setBinNamesLocalOnly(true);
      this.showToast("Write Rejected by Firebase", "Could not update default bin name in Firebase.", "warning");
    }
  }

  renderBinNameSyncStatus() {
    if (!this.binNamesSyncNote) return;
    this.binNamesSyncNote.style.display = this.binNamesLocalOnly ? "inline-flex" : "none";
  }

  // Send collection action from Overview card
  sendCollectionForBin(binId) {
    if (!this.requireVerifiedAdmin("dispatch collection tasks")) return;
    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;
    const fill = this.getBinFillPercent(bin);
    if (fill < bin.alertThresholdPct) {
      bin.manualPickupRequested = true;
      this.saveBins();
      this.addLog("DISPATCH", bin.id, `Manual collection requested for ${bin.name} (${fill}% full).`);
      this.syncOperationToFirebase("dispatches", `DISP-${bin.id}-${Date.now()}`, {
        binId: bin.id,
        binName: bin.name,
        fillPercent: fill,
        timestamp: Date.now(),
        adminUid: this.authUser.uid
      });
      if (bin.id !== LIVE_BIN_ID) {
        this.syncOperationToFirebase("demoBins", bin.id, {
          currentDistanceCm: bin.currentDistanceCm,
          manualPickupRequested: true,
          updatedAt: Date.now()
        });
      }
      this.showToast("Collection Requested", `Added pickup task for ${bin.name}.`, "info");
    }
    this.render();
    this.switchTab("tabAlerts");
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
      this.showToast("GPS Unavailable", "Browser does not support geolocation. Starting simulated patrol.", "warning");
      this.startSimulatedGPS();
      return;
    }

    this.showToast("Acquiring GPS", "Requesting device location...", "info");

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
      this.showToast("GPS Inaccessible", "Switching to simulated patrol route.", "warning");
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
    this.showToast("Patrol Simulation Active", "Simulated collection vehicle moving on map.", "info");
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
    this.showToast("GPS Stopped", "Location tracking turned off.", "info");
  }

  updateGPSButtonState(active, simulated = false) {
    if (this.btnToggleGPS) {
      const label = active ? (simulated ? "GPS: Sim Active" : "GPS: Live Active") : "GPS: Offline";
      this.btnToggleGPS.querySelector("span").textContent = label;
      this.btnToggleGPS.classList.toggle("btn-primary", active);
      this.btnToggleGPS.classList.toggle("btn-secondary", !active);
    }

    if (this.gpsPulseDot) {
      this.gpsPulseDot.style.background = active ? "var(--accent)" : "var(--text-muted)";
      this.gpsPulseDot.style.boxShadow = active ? "0 0 8px var(--accent)" : "none";
    }

    if (!active) {
      if (this.gpsCoordText) this.gpsCoordText.textContent = "Vehicle GPS: Not active";
      if (this.gpsSubText) this.gpsSubText.textContent = "Turn on location to see your distance to the nearest full bin";
    }
  }

  onGPSLocationUpdated() {
    if (!this.userLocation) return;

    if (this.gpsCoordText) {
      const mode = this.userLocation.simulated ? "Simulated Patrol" : "Live Device";
      this.gpsCoordText.innerHTML = `${mode}: <strong>${this.userLocation.lat.toFixed(5)}° N, ${this.userLocation.lng.toFixed(5)}° E</strong> (±${this.userLocation.accuracy}m)`;
    }

    if (this.gpsSubText) {
      const criticalBins = this.bins.filter(
        b => this.hasBinCoordinates(b) && this.getBinFillPercent(b) >= b.alertThresholdPct
      );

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

        this.gpsSubText.innerHTML = `Nearest bin needing pickup: <strong>${escapeHtml(closestBin.name)}</strong> (${minDistance < 1000 ? minDistance + " m" : (minDistance / 1000).toFixed(2) + " km"} away)`;
      } else {
        this.gpsSubText.textContent = "All bins are currently below pickup threshold.";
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
    if (!this.requireVerifiedAdmin("recalibrate bin GPS coordinates")) return;
    if (!this.userLocation) {
      this.showToast("GPS Inactive", "Turn on GPS in Demo tools or Map first to capture your location.", "warning");
      return;
    }
    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;

    bin.lat = parseFloat(this.userLocation.lat.toFixed(5));
    bin.lng = parseFloat(this.userLocation.lng.toFixed(5));
    this.saveBins();
    this.render();
    this.showToast("Location Updated", `${bin.name} (${bin.id}) moved to ${bin.lat}° N, ${bin.lng}° E`, "success");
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

    if (window.ecoHowItWorks3d && typeof window.ecoHowItWorks3d.setTabActive === "function") {
      window.ecoHowItWorks3d.setTabActive(tabId === "tabHowItWorks", this.getHowItWorksSnapshot());
    }
  }

  getHowItWorksSnapshot() {
    const liveBin = this.bins.find(b => b.id === LIVE_BIN_ID);
    const isLiveOnline = this.isLiveNodeOnline();
    const distanceCm = liveBin ? liveBin.currentDistanceCm : LIVE_BIN_HEIGHT_CM;
    const fillPercent = liveBin ? this.getBinFillPercent(liveBin) : 0;
    return {
      isLiveOnline,
      distanceCm,
      fillPercent,
      emptyCm: LIVE_BIN_HEIGHT_CM,
      fullCm: LIVE_BIN_FULL_DISTANCE_CM,
      alertThresholdPct: LIVE_BIN_ALERT_THRESHOLD_PCT,
      gpsFix: Boolean(this.liveState.gpsFix),
      satellites: this.liveState.satellites || 0,
      lat: liveBin ? liveBin.lat : null,
      lng: liveBin ? liveBin.lng : null
    };
  }

  generateRandomDemoFillLevels(count) {
    const used = new Set();
    const low = 20 + Math.floor(Math.random() * 19); // 20..38 (< 40)
    used.add(low);
    const high = 80 + Math.floor(Math.random() * 21); // 80..100 (>= 80)
    used.add(high);

    const levels = [low, high];
    while (levels.length < count) {
      const candidate = 20 + Math.floor(Math.random() * 81);
      if (!used.has(candidate)) {
        used.add(candidate);
        levels.push(candidate);
      }
    }
    for (let i = levels.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [levels[i], levels[j]] = [levels[j], levels[i]];
    }
    return levels;
  }

  fillPercentToDistanceCm(bin, fillPct) {
    const emptyDist = bin.heightCm;
    const fullDist = typeof bin.fullDistanceCm === "number" ? bin.fullDistanceCm : 0;
    const span = emptyDist - fullDist;
    if (span <= 0) return emptyDist;
    const clampedPct = Math.max(0, Math.min(100, fillPct));
    return Math.round((emptyDist - (clampedPct / 100) * span) * 10) / 10;
  }

  refillDemoBins(mode) {
    if (!this.requireVerifiedAdmin("refill demo bins")) return;
    const demoBins = this.bins.filter(b => b.id !== LIVE_BIN_ID);
    if (demoBins.length === 0) return;

    let targetLevels;
    let modeLabel;
    if (mode === "random") {
      targetLevels = this.generateRandomDemoFillLevels(demoBins.length);
      modeLabel = "Random levels";
    } else if (mode === "50") {
      targetLevels = demoBins.map(() => 50);
      modeLabel = "All 50%";
    } else if (mode === "80") {
      targetLevels = demoBins.map(() => 80);
      modeLabel = "All 80%";
    } else if (mode === "100") {
      targetLevels = demoBins.map(() => 100);
      modeLabel = "All 100% (full)";
    } else {
      return;
    }

    demoBins.forEach((bin, idx) => {
      bin.cooldownSecondsRemaining = 0;
      bin.lastAlertTime = null;
      bin.manualPickupRequested = false;
      const distanceCm = this.fillPercentToDistanceCm(bin, targetLevels[idx]);
      this.processSensorReading(bin.id, distanceCm, {
        suppressLog: true,
        suppressDispatchToast: true
      });
    });

    const summary = demoBins.map(b => `${b.id}: ${this.getBinFillPercent(b)}%`).join(", ");
    this.addLog("REFILL", "DEMO", `Demo bins refilled (${modeLabel}) — ${summary}.`);
    demoBins.forEach(bin => {
      this.syncOperationToFirebase("demoBins", bin.id, {
        currentDistanceCm: bin.currentDistanceCm,
        manualPickupRequested: false,
        updatedAt: Date.now()
      });
    });
    this.syncSimulatorWithSelectedBin();
    this.showToast("Demo bins refilled", `${modeLabel} applied to BIN-102 through BIN-106.`, "success");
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

    if (this.simHeightDisplay) this.simHeightDisplay.textContent = `${bin.heightCm} cm`;
    if (this.simDistanceSlider) {
      this.simDistanceSlider.max = Math.max(160, bin.heightCm + 40);
      this.simDistanceSlider.value = bin.currentDistanceCm;
    }
    if (this.simDistanceInput) this.simDistanceInput.value = bin.currentDistanceCm;
    if (this.simDistanceVal) this.simDistanceVal.textContent = `${bin.currentDistanceCm} cm`;
    this.previewCalculation(bin.currentDistanceCm);
  }

  computeFillPercent(bin, distanceCm) {
    const emptyDist = bin.heightCm;
    const fullDist = typeof bin.fullDistanceCm === "number" ? bin.fullDistanceCm : 0;
    const span = emptyDist - fullDist;
    if (span <= 0) return 0;
    if (bin.id === LIVE_BIN_ID && distanceCm >= emptyDist - LIVE_EMPTY_TOLERANCE_CM) {
      return 0;
    }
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
      correctionReason = "Negative echo detected. Clamped to 0 cm (100% full).";
    } else if (rawDistance > bin.heightCm) {
      isValid = false;
      correctedDistance = bin.heightCm;
      correctionReason = `Reading (${rawDistance} cm) exceeds bin depth (${bin.heightCm} cm). Clamped to empty (${bin.heightCm} cm).`;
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
      this.calcInputEcho.textContent = `${bin.name} (${bin.id}) • Empty depth: ${bin.heightCm} cm • Measured distance: ${distance} cm`;
    }

    if (this.calcValidationStatus) {
      if (result.isValid) {
        this.calcValidationStatus.innerHTML = `<span style="color:var(--primary); font-weight:600;">Valid reading (0 &le; ${distance} cm &le; ${bin.heightCm} cm)</span>`;
      } else {
        this.calcValidationStatus.innerHTML = `<span style="color:var(--danger); font-weight:600;">Noise Filter Applied: ${escapeHtml(result.correctionReason)}</span>`;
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
        this.calcAlertDecision.innerHTML = `<strong style="color:var(--danger)">Needs pickup (${result.fillPercent}% &ge; ${bin.alertThresholdPct}% limit)</strong>`;
      } else {
        this.calcAlertDecision.innerHTML = `<span>Below pickup limit (${result.fillPercent}% &lt; ${bin.alertThresholdPct}% limit)</span>`;
      }
    }

    if (this.calcCooldownStatus) {
      if (!isThresholdHit) {
        this.calcCooldownStatus.textContent = "Cooldown inactive (fill is below pickup limit).";
      } else if (bin.cooldownSecondsRemaining > 0) {
        this.calcCooldownStatus.innerHTML = `<span style="color:var(--warning); font-weight:600;">Cooldown active: ${this.formatTime(bin.cooldownSecondsRemaining)} remaining (prevents repeat alerts).</span>`;
      } else {
        this.calcCooldownStatus.innerHTML = `<span style="color:var(--primary); font-weight:600;">Ready: a pickup alert will fire if threshold is reached.</span>`;
      }
    }
  }

  processSensorReading(binId, rawDistance, options = {}) {
    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;
    const {
      suppressAlertNotification = false,
      suppressLog = false,
      suppressDispatchToast = false
    } = options;

    const calc = this.validateAndCalculate(bin, rawDistance);
    bin.currentDistanceCm = calc.correctedDistance;
    bin.status = calc.status;

    if (!suppressLog) {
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
    }

    if (calc.fillPercent < bin.alertThresholdPct) {
      if (bin.cooldownSecondsRemaining > 0) {
        bin.cooldownSecondsRemaining = 0;
        bin.lastAlertTime = null;
        if (!suppressLog) {
          this.addLog(
            "RESET",
            bin.id,
            `Capacity normalized (${calc.fillPercent}% < ${bin.alertThresholdPct}%). Hysteresis timer reset to zero.`
          );
        }
      }
    } else if (!suppressAlertNotification) {
      if (bin.cooldownSecondsRemaining > 0) {
        if (!suppressLog) {
          this.addLog(
            "HYSTERESIS",
            bin.id,
            `Notification suppressed for ${bin.name} (${bin.id}) (${this.formatTime(bin.cooldownSecondsRemaining)} remaining on debounce).`
          );
        }
        if (!suppressDispatchToast) {
          this.showToast(
            "Alert Cooldown Active",
            `${bin.name} is at ${calc.fillPercent}%, but repeat alert is paused by the 60-minute cooldown.`,
            "warning"
          );
        }
      } else {
        bin.cooldownSecondsRemaining = this.cooldownDuration;
        bin.lastAlertTime = Date.now();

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
        if (!suppressLog) {
          this.addLog(
            "DISPATCH",
            bin.id,
            `DISPATCH ISSUED: ${bin.name} breached ${bin.alertThresholdPct}% setpoint (Current: ${calc.fillPercent}%). Assigned to ${bin.cleanerAssigned}.`
          );
        }

        if (!suppressDispatchToast) {
          this.showToast(
            `Pickup Needed: ${bin.name}`,
            `${bin.name} reached ${calc.fillPercent}%. Task assigned to ${bin.cleanerAssigned.split(" ")[0]}.`,
            "danger"
          );
        }
      }
    }

    this.checkBinThresholdForPush(bin, calc, options);

    this.saveBins();
    this.render();
    this.previewCalculation(calc.correctedDistance);
  }

  emptyBin(binId) {
    if (!this.requireVerifiedAdmin("mark bins as emptied")) return;
    if (binId === LIVE_BIN_ID) {
      return this.verifyBinClearance(binId);
    }
    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;

    bin.currentDistanceCm = bin.heightCm;
    bin.status = "normal";
    bin.cooldownSecondsRemaining = 0;
    bin.lastAlertTime = null;
    bin.manualPickupRequested = false;
    bin.lastService = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    this.addLog(
      "SERVICE",
      bin.id,
      `Service event logged for ${bin.name}. Bin cleared to baseline depth (${bin.heightCm} cm).`
    );
    this.syncOperationToFirebase("clearances", `CLR-${bin.id}-${Date.now()}`, {
      binId: bin.id,
      binName: bin.name,
      timestamp: Date.now(),
      adminUid: this.authUser.uid,
      distanceCm: bin.heightCm
    });
    this.syncOperationToFirebase("demoBins", bin.id, {
      currentDistanceCm: bin.heightCm,
      manualPickupRequested: false,
      updatedAt: Date.now()
    });

    this.showToast("Bin Emptied", `${bin.name} marked as emptied and reset.`, "success");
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
      if (ageMs >= -60000 && ageMs <= LIVE_OFFLINE_TIMEOUT_MS) {
        lastSeenLocalMs = Math.min(nowMs, updatedAt);
        isFreshReading = true;
      } else if (ageMs > LIVE_OFFLINE_TIMEOUT_MS) {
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
      Number.isFinite(data.lat) &&
      Number.isFinite(data.lng) &&
      data.lat !== 0 &&
      data.lng !== 0;

    if (hasValidFix) {
      this.liveState.gpsFix = true;
      this.liveState.satellites = typeof data.satellites === "number" ? data.satellites : 0;

      const coordsChanged =
        this.liveState.lastKnownLat !== data.lat ||
        this.liveState.lastKnownLng !== data.lng;

      liveBin.lat = data.lat;
      liveBin.lng = data.lng;
      this.liveState.lastKnownLat = data.lat;
      this.liveState.lastKnownLng = data.lng;
      this.saveLastKnownLiveGps(data.lat, data.lng);

      if (coordsChanged) {
        this.liveState.pendingLiveCenter = true;
      }
      return;
    }

    this.liveState.gpsFix = false;
    this.liveState.satellites = 0;
    this.liveState.pendingLiveCenter = false;

    const remembered =
      typeof this.liveState.lastKnownLat === "number" &&
      typeof this.liveState.lastKnownLng === "number" &&
      Number.isFinite(this.liveState.lastKnownLat) &&
      Number.isFinite(this.liveState.lastKnownLng) &&
      this.liveState.lastKnownLat !== 0 &&
      this.liveState.lastKnownLng !== 0
        ? { lat: this.liveState.lastKnownLat, lng: this.liveState.lastKnownLng }
        : this.loadLastKnownLiveGps();

    if (remembered) {
      liveBin.lat = remembered.lat;
      liveBin.lng = remembered.lng;
      this.liveState.lastKnownLat = remembered.lat;
      this.liveState.lastKnownLng = remembered.lng;
    } else {
      liveBin.lat = null;
      liveBin.lng = null;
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

  isValidLiveDistanceCm(distanceCm) {
    return (
      typeof distanceCm === "number" &&
      Number.isFinite(distanceCm) &&
      distanceCm > 0 &&
      distanceCm <= LIVE_BIN_HEIGHT_CM + 2.0
    );
  }

  async verifyBinClearance(binId) {
    if (!this.requireVerifiedAdmin("verify live bin clearance")) return;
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
        const hasValidDistance = this.isValidLiveDistanceCm(data.distanceCm);

        if (!tsEval.isValid || !hasValidDistance) {
          lastRejectionReason = "Firebase telemetry is missing a valid distance or timestamp.";
          if (nowMs < deadlineMs) {
            await new Promise(resolve => setTimeout(resolve, Math.min(CLEARANCE_POLL_MS, deadlineMs - Date.now())));
            continue;
          }
          break;
        }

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
            liveBin.manualPickupRequested = false;
            liveBin.lastService = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

            this.addLog(
              "SERVICE",
              liveBin.id,
              `Clearance confirmed by live sensor (${calc.correctedDistance} cm, ${calc.fillPercent}% fill). Hysteresis timer cleared.`
            );
            this.syncOperationToFirebase("clearances", `CLR-${liveBin.id}-${Date.now()}`, {
              binId: liveBin.id,
              binName: liveBin.name,
              timestamp: Date.now(),
              adminUid: this.authUser.uid,
              distanceCm: calc.correctedDistance,
              fillPercent: calc.fillPercent
            });
            this.showToast(
              "Clearance Confirmed",
              `${liveBin.name} verified empty by live sensor (${calc.fillPercent}% fill).`,
              "success"
            );
            this.saveBins();
          } else {
            this.showToast(
              "Not cleared yet",
              `${liveBin.name} still reads ${calc.fillPercent}% full (${calc.correctedDistance} cm). Empty below ${EMPTY_THRESHOLD_PCT}% and retry.`,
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
    if (this.liveState.lastSeenLocalMs === null) {
      return false;
    }
    return Date.now() - this.liveState.lastSeenLocalMs <= LIVE_OFFLINE_TIMEOUT_MS;
  }

  checkLiveStatusTimeout() {
    const currentlyLive = this.isLiveNodeOnline();
    if (this.liveState.lastRenderedIsLive !== currentlyLive) {
      this.liveState.lastRenderedIsLive = currentlyLive;
      this.renderStats();
      this.renderBinsGrid();
      this.renderCleanerAlerts();
      this.drawCampusRouteMap();
      if (window.ecoHowItWorks3d && typeof window.ecoHowItWorks3d.syncData === "function") {
        window.ecoHowItWorks3d.syncData(this.getHowItWorksSnapshot());
      }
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

        if (this.isValidLiveDistanceCm(data.distanceCm)) {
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
      this.opsPollTick = (this.opsPollTick || 0) + 1;
      if (this.opsPollTick % 5 === 0) {
        this.loadRemoteOperations();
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
      const delta = -(Math.floor(Math.random() * 8) + 2);
      if (Math.random() < 0.15 && randomBin.currentDistanceCm < 30) {
        this.emptyBin(randomBin.id);
        return;
      }

      const newDistance = Math.max(5, randomBin.currentDistanceCm + delta);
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
    if (this.isVerifiedAdmin() && ["ADMIN", "CONFIG", "DISPATCH", "SERVICE", "REFILL", "CALIBRATION", "SYSTEM"].includes(type)) {
      this.syncOperationToFirebase("logs", `${item.id}-${Date.now()}`, {
        timestamp: item.timestamp,
        binId: item.binId,
        type: item.type,
        message: item.message,
        createdAt: Date.now()
      });
    }
  }

  formatTime(totalSeconds) {
    if (totalSeconds <= 0) return "Ready";
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}m ${secs < 10 ? "0" : ""}${secs}s`;
  }

  showToast(title, message, type = "info") {
    if (!this.notificationContainer) return;
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;

    toast.innerHTML = `
      <div class="toast-body">
        <h4>${escapeHtml(title)}</h4>
        <p>${escapeHtml(message)}</p>
      </div>
      <button class="toast-dismiss" type="button" aria-label="Dismiss notification">&times;</button>
    `;

    toast.querySelector(".toast-dismiss").addEventListener("click", () => toast.remove());
    this.notificationContainer.appendChild(toast);

    setTimeout(() => {
      if (toast.parentElement) toast.remove();
    }, 5000);
  }

  render() {
    this.renderBinNameSyncStatus();
    this.renderStats();
    this.populateBinFilterDropdowns();
    this.renderBinsGrid();
    this.populateSimulatorSelect();
    this.renderCleanerAlerts();
    this.renderLogs();
    this.drawCampusRouteMap();
    if (window.ecoHowItWorks3d && typeof window.ecoHowItWorks3d.syncData === "function") {
      window.ecoHowItWorks3d.syncData(this.getHowItWorksSnapshot());
    }
  }

  renderStats() {
    const activeBins = this.bins;
    const total = activeBins.length;
    let criticalCount = 0;
    let totalFill = 0;

    activeBins.forEach(bin => {
      const fill = this.getBinFillPercent(bin);
      totalFill += fill;
      if (fill >= bin.alertThresholdPct) criticalCount++;
    });

    const avgFill = total > 0 ? Math.round(totalFill / total) : 0;
    const isLiveOnline = this.isLiveNodeOnline();
    const liveBin = this.bins.find(b => b.id === LIVE_BIN_ID);

    if (this.statTotalBins) this.statTotalBins.textContent = total;
    if (this.statCriticalBins) {
      this.statCriticalBins.textContent = criticalCount;
      this.statCriticalBins.style.color = criticalCount > 0 ? "var(--danger)" : "var(--primary)";
    }
    if (this.statAverageFill) this.statAverageFill.textContent = `${avgFill}%`;

    if (this.statLiveSensor) {
      this.statLiveSensor.textContent = isLiveOnline ? "Online" : "Offline";
      this.statLiveSensor.style.color = isLiveOnline ? "var(--primary)" : "var(--text-muted)";
    }
    if (this.statLiveSensorCaption && liveBin) {
      if (!isLiveOnline && this.liveState.lastSeenLocalMs) {
        const lastSeenStr = new Date(this.liveState.lastSeenLocalMs).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        });
        this.statLiveSensorCaption.textContent = `Last seen ${lastSeenStr}`;
      } else {
        this.statLiveSensorCaption.textContent = `${liveBin.name}`;
      }
    }
    if (this.statLiveSensorBadge) {
      this.statLiveSensorBadge.className = `metric-badge ${isLiveOnline ? "green" : "amber"}`;
    }

    if (this.headerLiveStatus && this.headerLiveStatusText) {
      this.headerLiveStatus.classList.toggle("online", isLiveOnline);
      this.headerLiveStatus.classList.toggle("offline", !isLiveOnline);
      this.headerLiveStatusText.textContent = isLiveOnline
        ? "ESP32 Live: Online"
        : "ESP32 Live: Offline";
    }

    if (this.statLastUpdated) {
      if (this.liveState.lastSeenLocalMs) {
        this.statLastUpdated.textContent = new Date(this.liveState.lastSeenLocalMs).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        });
        if (this.statLastUpdatedCaption) {
          this.statLastUpdatedCaption.textContent = isLiveOnline
            ? "Live ESP32 reading"
            : "Last recorded sensor reading";
        }
      } else {
        this.statLastUpdated.textContent = "Waiting...";
        if (this.statLastUpdatedCaption) {
          this.statLastUpdatedCaption.textContent = "Checking Firebase every 3s";
        }
      }
    }

    const badge = document.getElementById("criticalCountBadge");
    if (badge) {
      badge.textContent = criticalCount;
      badge.style.display = criticalCount > 0 ? "inline-block" : "none";
    }
  }

  populateBinFilterDropdowns() {
    if (this.filterBin) {
      const currentFilter = this.filterBin.value || "all";
      const optionsHtml = [`<option value="all">All bins</option>`].concat(
        this.bins.map(b => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)} (${escapeHtml(b.id)})</option>`)
      );
      this.filterBin.innerHTML = optionsHtml.join("");
      if (currentFilter === "all" || this.bins.some(b => b.id === currentFilter)) {
        this.filterBin.value = currentFilter;
      }
    }

    if (this.demoGpsBinSelect) {
      const currentDemoBin = this.demoGpsBinSelect.value || LIVE_BIN_ID;
      this.demoGpsBinSelect.innerHTML = this.bins
        .map(b => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)} (${escapeHtml(b.id)})</option>`)
        .join("");
      if (this.bins.some(b => b.id === currentDemoBin)) {
        this.demoGpsBinSelect.value = currentDemoBin;
      }
    }
  }

  renderBinsGrid(forceRebuild = false) {
    if (!this.binsGrid) return;

    // Avoid interrupting active typing inside the inline rename input during background polling
    if (!forceRebuild && this.editingBinId) {
      const activeEl = document.activeElement;
      const editForm = document.getElementById(`binEditForm-${this.editingBinId}`);
      if (editForm && activeEl && editForm.contains(activeEl)) {
        return;
      }
    }

    const isLiveOnline = this.isLiveNodeOnline();
    this.liveState.lastRenderedIsLive = isLiveOnline;
    const statusFilter = this.filterStatus ? this.filterStatus.value : "all";
    const binFilter = this.filterBin ? this.filterBin.value : "all";

    const filtered = this.bins.filter(bin => {
      if (binFilter !== "all" && bin.id !== binFilter) return false;
      const fill = this.getBinFillPercent(bin);
      if (statusFilter === "critical") return fill >= bin.alertThresholdPct;
      if (statusFilter === "warning") return fill >= 60 && fill < bin.alertThresholdPct;
      if (statusFilter === "normal") return fill < 60;
      return true;
    });

    if (filtered.length === 0) {
      this.binsGrid.innerHTML = `
        <div class="empty-tasks-card" style="grid-column: 1 / -1;">
          <h3>No matching bins</h3>
          <p>Try clearing your status or bin filter to view all monitored bins.</p>
        </div>
      `;
      return;
    }

    this.binsGrid.innerHTML = filtered.map(bin => {
      const fill = this.getBinFillPercent(bin);
      let statusColor = "#15803d";
      let badgeClass = "green";
      let statusLabel = "OK";
      let statusHelp = "Plenty of space left";

      if (fill >= bin.alertThresholdPct) {
        statusColor = "#dc2626";
        badgeClass = "red";
        statusLabel = "Needs pickup";
        statusHelp = `Reached ${bin.alertThresholdPct}% limit`;
      } else if (fill >= 60) {
        statusColor = "#d97706";
        badgeClass = "amber";
        statusLabel = "Getting full";
        statusHelp = `Pickup starts at ${bin.alertThresholdPct}%`;
      }

      const isLiveBin = bin.id === LIVE_BIN_ID;
      const hasCoords = this.hasBinCoordinates(bin);
      let liveStatusBadge = "";
      let gpsStatusChip = "";
      let gpsCoordsLine = "";
      if (isLiveBin) {
        if (isLiveOnline) {
          liveStatusBadge = `<span class="status-pill live-badge"><span class="live-dot"></span>LIVE</span>`;
        } else {
          const lastSeenText = this.liveState.lastSeenLocalMs
            ? new Date(this.liveState.lastSeenLocalMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
            : "never";
          liveStatusBadge = `<span class="status-pill grey">OFFLINE - last seen ${escapeHtml(lastSeenText)}</span>`;
        }

        if (this.liveState.gpsFix && hasCoords) {
          gpsStatusChip = `<span class="chip chip-gps-live">GPS: live fix (${this.liveState.satellites} satellites)</span>`;
          gpsCoordsLine = `<div class="bin-gps-coords">${bin.lat.toFixed(6)}&deg;N, ${bin.lng.toFixed(6)}&deg;E</div>`;
        } else if (hasCoords) {
          gpsStatusChip = `<span class="chip chip-gps-nofix">GPS: searching for satellites</span>`;
          gpsCoordsLine = `<div class="bin-gps-coords">Last known position: ${bin.lat.toFixed(6)}&deg;N, ${bin.lng.toFixed(6)}&deg;E</div>`;
        } else {
          gpsStatusChip = `<span class="chip chip-gps-nofix">GPS: searching for satellites</span>`;
          gpsCoordsLine = `<div class="bin-gps-coords">Waiting for GPS fix</div>`;
        }
      }

      let distanceBadge = "";
      if (this.userLocation && hasCoords) {
        const dMeters = this.calculateDistanceMeters(this.userLocation.lat, this.userLocation.lng, bin.lat, bin.lng);
        distanceBadge = `<span class="chip chip-dist">${dMeters < 1000 ? dMeters + " m" : (dMeters / 1000).toFixed(2) + " km"} away</span>`;
      }

      const isAdmin = this.isVerifiedAdmin();
      const isEditing = isAdmin && this.editingBinId === bin.id;
      const titleSection = isEditing
        ? `
          <form class="bin-edit-form" id="binEditForm-${escapeHtml(bin.id)}" onsubmit="event.preventDefault(); window.app.commitEditingBinName('${escapeHtml(bin.id)}');">
            <input
              id="binNameInput-${escapeHtml(bin.id)}"
              class="bin-edit-input"
              type="text"
              maxlength="${BIN_NAME_MAX_LEN}"
              value="${escapeHtml(this.editingDraftName)}"
              aria-label="Edit bin name for ${escapeHtml(bin.id)}"
              oninput="window.app.onEditNameInput('${escapeHtml(bin.id)}', this.value)"
              onkeydown="window.app.onEditNameKeydown(event, '${escapeHtml(bin.id)}')"
            >
            <div id="binEditError-${escapeHtml(bin.id)}" class="bin-edit-error">${escapeHtml(this.editingError)}</div>
            <div class="bin-edit-actions">
              <button class="btn btn-primary btn-xs" type="submit">Save</button>
              <button class="btn btn-secondary btn-xs" type="button" onclick="window.app.cancelEditingBinName()">Cancel</button>
              <button class="btn-link-reset" type="button" onclick="window.app.resetBinNameToDefault('${escapeHtml(bin.id)}')">Reset to default</button>
            </div>
          </form>
        `
        : `
          <div class="bin-name-row">
            <h3 class="bin-name">${escapeHtml(bin.name)}</h3>
            ${isAdmin ? `
            <button
              class="btn-edit-name"
              type="button"
              onclick="window.app.startEditingBinName('${escapeHtml(bin.id)}')"
              aria-label="Rename ${escapeHtml(bin.name)}"
              title="Rename bin"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 20h9"></path>
                <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
              </svg>
            </button>` : ""}
          </div>
        `;

      const showMainAction = isAdmin && fill >= 60;
      const actionButton = showMainAction
        ? `
          <div class="bin-actions">
            <button
              class="btn ${fill >= bin.alertThresholdPct ? "btn-primary" : "btn-secondary"}"
              type="button"
              onclick="window.app.sendCollectionForBin('${escapeHtml(bin.id)}')"
            >
              Send collection
            </button>
          </div>
        `
        : "";

      return `
        <article class="bin-item ${fill >= bin.alertThresholdPct ? "critical" : ""} ${isLiveBin ? "is-live-node" : ""} ${this.highlightedBinId === bin.id ? "is-notif-highlighted" : ""}" data-bin-id="${escapeHtml(bin.id)}">
          <div class="bin-top">
            <div class="bin-title-col">
              <div class="bin-id-row">
                <span class="bin-id">${escapeHtml(bin.id)}</span>
                ${isLiveBin ? `<span class="real-hardware-tag">Real ESP32 Sensor</span>` : ""}
              </div>
              ${titleSection}
              <div class="bin-loc">${escapeHtml(bin.location)}</div>
            </div>
            <div class="status-pill-stack">
              ${liveStatusBadge}
              <span class="status-pill ${badgeClass}">${statusLabel}</span>
            </div>
          </div>

          <div class="bin-middle">
            <div class="tank-shell" aria-hidden="true">
              <div class="tank-cap"></div>
              <div class="sensor-node"></div>
              <div class="ultrasonic-beam" style="height: ${Math.max(0, 100 - fill)}%"></div>
              <div class="tank-fluid" style="height: ${fill}%; background-color: ${statusColor}"></div>
              <div class="tank-graduation">
                <span>100</span>
                <span>50</span>
                <span>0</span>
              </div>
            </div>

            <div class="bin-data">
              <div class="fill-headline" style="color: ${statusColor}">${fill}%</div>
              <div class="bin-status-summary">${statusLabel} &bull; ${statusHelp}</div>
              <div class="bin-helper-line">Sensor gap: ${bin.currentDistanceCm} cm from lid</div>
              ${gpsCoordsLine}
              ${(gpsStatusChip || distanceBadge) ? `<div class="meta-chips">${gpsStatusChip}${distanceBadge}</div>` : ""}
            </div>
          </div>

          ${actionButton}
        </article>
      `;
    }).join("");
  }

  updateCooldownDisplaysOnly() {
    this.bins.forEach(bin => {
      if (bin.cooldownSecondsRemaining > 0) {
        if (this.simBinSelect && this.simBinSelect.value === bin.id) {
          if (this.calcCooldownStatus) {
            this.calcCooldownStatus.innerHTML = `<span style="color:var(--warning); font-weight:600;">Cooldown active: ${this.formatTime(bin.cooldownSecondsRemaining)} remaining (prevents repeat alerts).</span>`;
          }
        }
      }
    });
  }

  populateSimulatorSelect() {
    if (!this.simBinSelect) return;
    const current = this.simBinSelect.value;
    this.simBinSelect.innerHTML = this.bins.map(b => `
      <option value="${escapeHtml(b.id)}" ${b.id === current ? "selected" : ""}>${escapeHtml(b.name)} (${escapeHtml(b.id)})</option>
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
    const taskBins = this.bins.filter(
      b => this.getBinFillPercent(b) >= b.alertThresholdPct || b.manualPickupRequested
    );

    if (taskBins.length === 0) {
      this.cleanerAlertsList.innerHTML = `
        <div class="empty-tasks-card">
          <h3>No pickups needed right now</h3>
          <p>All bins are operating below their pickup limit. Tickets will appear automatically when a bin fills up.</p>
        </div>
      `;
      return;
    }

    this.cleanerAlertsList.innerHTML = taskBins.map(bin => {
      const fill = this.getBinFillPercent(bin);
      const isCritical = fill >= bin.alertThresholdPct;
      const isLiveBin = bin.id === LIVE_BIN_ID;
      const hasCoords = this.hasBinCoordinates(bin);
      let distanceText = "";
      if (this.userLocation && hasCoords) {
        const d = this.calculateDistanceMeters(this.userLocation.lat, this.userLocation.lng, bin.lat, bin.lng);
        distanceText = ` &bull; <strong>${d < 1000 ? d + " m" : (d / 1000).toFixed(2) + " km"} away</strong>`;
      }

      const coordsText = hasCoords
        ? `${bin.lat.toFixed(isLiveBin ? 6 : 4)}°N, ${bin.lng.toFixed(isLiveBin ? 6 : 4)}°E`
        : "Waiting for GPS fix";

      const btnText = isLiveBin
        ? (this.isVerifyingClearance ? "Checking live sensor..." : "Confirm emptied")
        : "Confirm emptied";

      const directionsBtn = hasCoords
        ? `<button class="btn btn-secondary" type="button" onclick="window.app.openNavigation(${bin.lat}, ${bin.lng})">Directions</button>`
        : `<button class="btn btn-secondary" type="button" disabled title="Waiting for GPS fix">Directions</button>`;

      return `
        <div class="dispatch-ticket ${isCritical ? "" : "is-early"}">
          <div class="ticket-header">
            <div>
              <span class="status-pill ${isCritical ? "red" : "amber"}">${isCritical ? "NEEDS PICKUP" : "EARLY PICKUP REQUESTED"}</span>
              <h3 class="ticket-title">${escapeHtml(bin.name)} (${escapeHtml(bin.id)})</h3>
              <p class="ticket-meta">${escapeHtml(bin.location)} &bull; ${coordsText}${distanceText}</p>
            </div>
            <div class="ticket-fill-col">
              <div class="ticket-fill-val" style="color:${isCritical ? "var(--danger)" : "var(--warning)"}">${fill}% full</div>
              <div class="ticket-cooldown" title="Prevents repeat pickup alerts for 60 minutes">
                Alert cooldown: ${this.formatTime(bin.cooldownSecondsRemaining)}
              </div>
            </div>
          </div>

          <div class="ticket-payload">
            <strong>Crew Alert Message:</strong><br>
            <code>"[PICKUP TASK] ${escapeHtml(bin.name)} (${escapeHtml(bin.id)}) at ${escapeHtml(bin.location)} is at ${fill}% capacity. Assigned: ${escapeHtml(bin.cleanerAssigned)}."</code>
          </div>

          <div class="ticket-actions">
            ${directionsBtn}
            ${this.isVerifiedAdmin() ? `<button
              class="btn btn-primary"
              type="button"
              ${isLiveBin && this.isVerifyingClearance ? "disabled" : ""}
              onclick="window.app.${isLiveBin ? "verifyBinClearance" : "emptyBin"}('${escapeHtml(bin.id)}')"
            >${btnText}</button>` : ""}
          </div>
        </div>
      `;
    }).join("");
  }

  renderLogs() {
    if (!this.logTableBody) return;
    if (this.logs.length === 0) {
      this.logTableBody.innerHTML = `
        <tr>
          <td colspan="4" style="text-align:center; color:var(--text-muted); padding:1.5rem;">No activity logged yet.</td>
        </tr>
      `;
      return;
    }

    this.logTableBody.innerHTML = this.logs.slice(0, 50).map(log => {
      let badge = `<span class="status-pill green">INFO</span>`;
      if (log.type === "DISPATCH") badge = `<span class="status-pill red">PICKUP</span>`;
      else if (log.type === "HYSTERESIS") badge = `<span class="status-pill amber">COOLDOWN</span>`;
      else if (log.type === "FILTER") badge = `<span class="status-pill amber">FILTER</span>`;
      else if (log.type === "SERVICE") badge = `<span class="status-pill green">EMPTIED</span>`;
      else if (log.type === "CALIBRATION") badge = `<span class="status-pill grey">GPS</span>`;
      else if (log.type === "LOCATION") badge = `<span class="status-pill grey">LOCATION</span>`;
      else if (log.type === "REFILL") badge = `<span class="status-pill amber">REFILL</span>`;
      else if (log.type === "CONFIG") badge = `<span class="status-pill green">RENAMED</span>`;

      const binDisplayName = this.getBinDisplayNameById(log.binId);

      return `
        <tr>
          <td style="color: var(--text-muted); font-family: var(--font-mono); white-space:nowrap;">${escapeHtml(log.timestamp)}</td>
          <td>
            <div class="log-bin-name">${escapeHtml(binDisplayName)}</div>
            <div class="log-bin-id">${escapeHtml(log.binId)}</div>
          </td>
          <td>${badge}</td>
          <td>${escapeHtml(log.message)}</td>
        </tr>
      `;
    }).join("");
  }

  ensureRouteMap() {
    if (!this.mapContainer) return false;
    if (typeof L === "undefined") {
      if (!this.mapContainer.querySelector(".map-offline-fallback")) {
        this.mapContainer.innerHTML = `<div class="map-offline-fallback">Map tiles unavailable right now. Route summary below remains active.</div>`;
      }
      return false;
    }
    if (this.routeMap) return true;
    if (!this.isRouteTabVisible()) return false;
    if (this.mapContainer.clientWidth <= 0 || this.mapContainer.clientHeight <= 0) return false;

    const initialBin = this.bins.find(b => b.id === LIVE_BIN_ID && this.hasBinCoordinates(b))
      || this.bins.find(b => this.hasBinCoordinates(b));
    const initCenter = initialBin ? [initialBin.lat, initialBin.lng] : [12.9078, 77.5665];
    this.routeMap = L.map(this.mapContainer, {
      zoomControl: true,
      attributionControl: true
    }).setView(initCenter, 16);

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
    if (!liveBin || !this.hasBinCoordinates(liveBin)) {
      this.showToast("Waiting for GPS fix", "BIN-101 does not have a GPS position yet.", "info");
      return;
    }
    if (!this.ensureRouteMap()) return;
    this.mapViewMode = "live";
    this.liveState.pendingLiveCenter = false;
    this.routeMap.setView([liveBin.lat, liveBin.lng], Math.max(this.routeMap.getZoom() || 16, 16), { animate: true });
    const marker = this.binMapMarkers[liveBin.id];
    if (marker) marker.openPopup();
  }

  fitAllBinsOnMap() {
    if (!this.ensureRouteMap()) return;
    this.mapViewMode = "all";
    const visibleBins = this.bins.filter(b => this.hasBinCoordinates(b));
    const points = visibleBins.map(b => [b.lat, b.lng]);
    if (this.userLocation) {
      points.push([this.userLocation.lat, this.userLocation.lng]);
    } else {
      points.push([12.90680, 77.56545]);
    }
    if (points.length > 0) {
      this.routeMap.fitBounds(L.latLngBounds(points), { padding: [45, 45], maxZoom: 17 });
    }
  }

  applyMapAutoView() {
    if (!this.routeMap || !this.isRouteTabVisible()) return;
    this.routeMap.invalidateSize(false);
    const size = this.routeMap.getSize();
    if (!size || size.x <= 0 || size.y <= 0) return;

    const liveBin = this.bins.find(b => b.id === LIVE_BIN_ID);

    if (!this.hasInitialMapFit) {
      this.fitAllBinsOnMap();
      this.mapViewMode = "auto";
      this.hasInitialMapFit = true;
      return;
    }

    if (this.liveState.pendingLiveCenter && liveBin && this.hasBinCoordinates(liveBin) && this.mapViewMode !== "manual") {
      this.liveState.pendingLiveCenter = false;
      this.fitAllBinsOnMap();
      this.mapViewMode = "auto";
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
    const coordPrecision = isLiveBin ? 6 : 4;
    let gpsMeta = "Campus Bin";
    if (isLiveBin) {
      const isOnline = this.isLiveNodeOnline();
      const gpsStatus = this.liveState.gpsFix
        ? `GPS: live fix (${this.liveState.satellites} satellites)`
        : "GPS: searching for satellites &bull; Last known position";
      if (!isOnline) {
        const lastSeenText = this.liveState.lastSeenLocalMs
          ? new Date(this.liveState.lastSeenLocalMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
          : "never";
        gpsMeta = `${gpsStatus}<br>OFFLINE - last seen ${escapeHtml(lastSeenText)}`;
      } else {
        gpsMeta = gpsStatus;
      }
    }
    const navUrl = `https://www.google.com/maps/dir/?api=1&destination=${bin.lat},${bin.lng}`;

    const popupTitle = `${escapeHtml(bin.name)} &bull; ${fill}% Full`;
    const popupMeta = `${escapeHtml(bin.id)} &bull; ${escapeHtml(bin.location)}<br>${gpsMeta}`;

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
    const liveBin = this.bins.find(b => b.id === LIVE_BIN_ID);
    const liveHasCoords = this.hasBinCoordinates(liveBin);
    if (this.btnCenterLiveBin) {
      this.btnCenterLiveBin.disabled = !liveHasCoords;
      this.btnCenterLiveBin.title = liveHasCoords
        ? "Center map on BIN-101"
        : "Waiting for GPS fix";
    }

    const defaultDepot = { lat: 12.90680, lng: 77.56545, name: "Collection Depot" };
    const startLatLng = this.userLocation
      ? [this.userLocation.lat, this.userLocation.lng]
      : [defaultDepot.lat, defaultDepot.lng];

    const criticalBins = this.bins.filter(
      b => this.hasBinCoordinates(b) && this.getBinFillPercent(b) >= b.alertThresholdPct
    );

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

    if (routeBinsCountElem) routeBinsCountElem.textContent = `${criticalBins.length} ${criticalBins.length === 1 ? "Stop" : "Stops"}`;
    if (routeTotalDistElem) routeTotalDistElem.textContent = criticalBins.length > 0 ? `${totalPathDistance} meters` : `0 meters`;
    if (routeSavingsElem) {
      const benchmark = 1800;
      const saved = criticalBins.length === 0 ? 100 : Math.max(0, Math.round(((benchmark - totalPathDistance) / benchmark) * 100));
      routeSavingsElem.textContent = `${saved}% Less Driving`;
    }

    if (!this.ensureRouteMap()) return;

    if (this.routePolyline) {
      this.routePolyline.setLatLngs(routeLatLngs);
    } else {
      this.routePolyline = L.polyline(routeLatLngs, {
        color: "#dc2626",
        weight: 3,
        dashArray: "6 6",
        opacity: 0.9
      }).addTo(this.routeMap);
    }

    const isLiveOnline = this.isLiveNodeOnline();

    this.bins.forEach(bin => {
      const isLiveBin = bin.id === LIVE_BIN_ID;
      if (!this.hasBinCoordinates(bin)) {
        const existing = this.binMapMarkers[bin.id];
        if (existing) {
          this.routeMap.removeLayer(existing);
          delete this.binMapMarkers[bin.id];
          delete this.binMapMarkerKeys[bin.id];
        }
        return;
      }

      const fill = this.getBinFillPercent(bin);
      const isCritical = fill >= bin.alertThresholdPct;
      const isLiveOffline = isLiveBin && !isLiveOnline;
      const color = isLiveOffline
        ? "#64748b"
        : isCritical ? "#dc2626" : fill >= 60 ? "#d97706" : "#15803d";
      const size = isCritical && !isLiveOffline ? 22 : 18;
      const pinClasses = [
        "bin-map-pin",
        isCritical && !isLiveOffline ? "is-critical" : "",
        isLiveBin && isLiveOnline ? "is-live-bin" : "",
        isLiveOffline ? "is-offline-bin" : ""
      ].filter(Boolean).join(" ");

      const iconKey = `${color}|${size}|${pinClasses}`;
      let labelText = `${escapeHtml(bin.name)}: ${fill}%`;
      if (isLiveBin) {
        if (isLiveOffline) {
          labelText = `${escapeHtml(bin.name)}: ${fill}% (OFFLINE)`;
        } else if (this.liveState.gpsFix) {
          labelText = `${escapeHtml(bin.name)}: ${fill}% (LIVE GPS)`;
        } else {
          labelText = `${escapeHtml(bin.name)}: ${fill}% (Last known)`;
        }
      }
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

    const vehicleLabel = this.userLocation
      ? (this.userLocation.simulated ? "Patrol Vehicle #1" : "My Location")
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
    const csvRows = [["Timestamp", "Bin ID", "Bin Name", "Event Category", "Transaction Record"]];
    this.logs.forEach(l => {
      const binName = this.getBinDisplayNameById(l.binId);
      csvRows.push([
        `"${l.timestamp}"`,
        `"${l.binId}"`,
        `"${binName.replace(/"/g, '""')}"`,
        `"${l.type}"`,
        `"${l.message.replace(/"/g, '""')}"`
      ]);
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

  readBinIdFromUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const binId = params.get("bin");
      return binId ? binId.trim() : null;
    } catch (e) {
      return null;
    }
  }

  isRunningStandalone() {
    try {
      return Boolean(
        (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
        (window.matchMedia && window.matchMedia("(display-mode: window-controls-overlay)").matches) ||
        window.navigator.standalone === true
      );
    } catch (e) {
      return false;
    }
  }

  isIosSafariBrowser() {
    try {
      const ua = window.navigator.userAgent || "";
      const isIos = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const isWebkit = /WebKit/i.test(ua);
      const isCriOS = /CriOS|FxiOS|EdgiOS/i.test(ua);
      return isIos && isWebkit && !isCriOS;
    } catch (e) {
      return false;
    }
  }

  initPwaInstall() {
    if (this.btnInstallApp) {
      this.btnInstallApp.hidden = true;
    }
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      this.deferredInstallPrompt = event;
      if (this.btnInstallApp && !this.isRunningStandalone()) {
        this.btnInstallApp.hidden = false;
      }
    });
    window.addEventListener("appinstalled", () => {
      this.deferredInstallPrompt = null;
      if (this.btnInstallApp) this.btnInstallApp.hidden = true;
      if (this.iosInstallBanner) this.iosInstallBanner.hidden = true;
      this.showToast("EcoPulse Installed", "EcoPulse can now launch as a standalone app.", "success");
    });
    this.syncIosInstallBanner();
  }

  syncIosInstallBanner() {
    if (!this.iosInstallBanner) return;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(IOS_INSTALL_DISMISSED_KEY) === "1";
    } catch (e) {}
    const shouldShow = this.introCompleted && !this.isRunningStandalone() && this.isIosSafariBrowser() && !dismissed;
    this.iosInstallBanner.hidden = !shouldShow;
  }

  dismissIosInstallBanner() {
    try {
      localStorage.setItem(IOS_INSTALL_DISMISSED_KEY, "1");
    } catch (e) {}
    if (this.iosInstallBanner) this.iosInstallBanner.hidden = true;
  }

  async promptAppInstall() {
    if (!this.deferredInstallPrompt) {
      if (this.isIosSafariBrowser()) {
        if (this.iosInstallBanner) this.iosInstallBanner.hidden = false;
      } else {
        this.showToast("Install EcoPulse", "Use your browser menu -> Install App / Add to Home Screen.", "info");
      }
      return;
    }
    try {
      this.deferredInstallPrompt.prompt();
      const choice = await this.deferredInstallPrompt.userChoice;
      if (choice && choice.outcome === "accepted") {
        this.deferredInstallPrompt = null;
        if (this.btnInstallApp) this.btnInstallApp.hidden = true;
      }
    } catch (e) {}
  }

  onIntroCompleted() {
    this.introCompleted = true;
    this.syncIosInstallBanner();
    this.updateNotificationButtonUI();
    this.maybeShowNotificationBanner();
    if (this.pendingDeepLinkBinId) {
      const targetId = this.pendingDeepLinkBinId;
      this.pendingDeepLinkBinId = null;
      this.focusBinFromNotification(targetId);
    }
  }

  loadPushNotifiedState() {
    try {
      const raw = localStorage.getItem(PUSH_NOTIFIED_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (e) {}
    return {};
  }

  savePushNotifiedState() {
    try {
      localStorage.setItem(PUSH_NOTIFIED_STATE_KEY, JSON.stringify(this.pushNotifiedState));
    } catch (e) {}
  }

  onServiceWorkerReady(reg) {
    this.swRegistration = reg;
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      this.registerFcmTokenIfConfigured();
    }
  }

  initPushNotifications() {
    this.updateNotificationButtonUI();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.ready
        .then((reg) => {
          this.swRegistration = reg;
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            this.registerFcmTokenIfConfigured();
          }
        })
        .catch(() => {});
    }
  }

  updateNotificationButtonUI() {
    if (!this.btnEnableNotifications || !this.btnNotifLabel) return;
    if (typeof Notification === "undefined") {
      this.btnEnableNotifications.disabled = true;
      this.btnNotifLabel.textContent = "Alerts N/A";
      return;
    }
    const perm = Notification.permission;
    this.btnEnableNotifications.classList.remove("is-granted", "is-denied");
    if (perm === "granted") {
      this.btnEnableNotifications.classList.add("is-granted");
      this.btnNotifLabel.textContent = "Alerts On";
      if (this.notifPromptBanner) this.notifPromptBanner.hidden = true;
    } else if (perm === "denied") {
      this.btnEnableNotifications.classList.add("is-denied");
      this.btnNotifLabel.textContent = "Alerts Blocked";
      if (this.notifPromptBanner) this.notifPromptBanner.hidden = true;
    } else {
      this.btnNotifLabel.textContent = "Alerts Off";
    }
  }

  maybeShowNotificationBanner() {
    if (!this.notifPromptBanner || typeof Notification === "undefined") return;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(NOTIF_BANNER_DISMISSED_KEY) === "1";
    } catch (e) {}
    if (Notification.permission === "default" && !dismissed && this.introCompleted) {
      if (this.isIosSafariBrowser() && !this.isRunningStandalone() && this.notifPromptDesc) {
        this.notifPromptDesc.textContent = "On iPhone/iPad, install EcoPulse via Share -> Add to Home Screen first (iOS 16.4+), then enable alerts.";
      }
      this.notifPromptBanner.hidden = false;
    } else {
      this.notifPromptBanner.hidden = true;
    }
  }

  dismissNotificationBanner() {
    try {
      localStorage.setItem(NOTIF_BANNER_DISMISSED_KEY, "1");
    } catch (e) {}
    if (this.notifPromptBanner) this.notifPromptBanner.hidden = true;
  }

  async requestNotificationPermission() {
    if (typeof Notification === "undefined") {
      this.showToast("Notifications Unsupported", "This browser does not support Web Push notifications.", "warning");
      return "unsupported";
    }
    if (Notification.permission === "denied") {
      this.showToast(
        "Notifications Blocked",
        "Allow notifications for EcoPulse in your browser or OS site settings.",
        "warning"
      );
      this.updateNotificationButtonUI();
      return "denied";
    }
    try {
      const result = await Notification.requestPermission();
      this.updateNotificationButtonUI();
      if (result === "granted") {
        this.showToast(
          "Push Alerts Enabled",
          "You will receive alerts whenever a bin reaches its full threshold.",
          "success"
        );
        await this.registerFcmTokenIfConfigured();
      } else if (result === "denied") {
        this.showToast("Notifications Declined", "Enable site notifications later in browser settings if needed.", "warning");
      }
      return result;
    } catch (e) {
      return "default";
    }
  }

  getOrCreateDeviceTokenId() {
    try {
      let id = localStorage.getItem(FCM_DEVICE_ID_KEY);
      if (!id) {
        id = "dev_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36);
        localStorage.setItem(FCM_DEVICE_ID_KEY, id);
      }
      return id;
    } catch (e) {
      return "dev_" + Date.now().toString(36);
    }
  }

  hasValidFcmConfig() {
    const cfg = window.ECOPULSE_PUSH_CONFIG;
    return Boolean(
      cfg &&
      cfg.firebaseConfig &&
      cfg.firebaseConfig.apiKey &&
      cfg.firebaseConfig.messagingSenderId &&
      cfg.firebaseConfig.appId &&
      cfg.vapidKey
    );
  }

  async loadScriptOnce(src) {
    if (document.querySelector(`script[src="${src}"]`)) return;
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  async registerFcmTokenIfConfigured() {
    if (!this.hasValidFcmConfig() || typeof Notification === "undefined" || Notification.permission !== "granted") {
      return null;
    }
    try {
      if (!window.firebase || !window.firebase.messaging) {
        await this.loadScriptOnce("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
        await this.loadScriptOnce("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");
      }
      const cfg = window.ECOPULSE_PUSH_CONFIG;
      if (!window.firebase.apps || window.firebase.apps.length === 0) {
        window.firebase.initializeApp(cfg.firebaseConfig);
      }
      const messaging = window.firebase.messaging();
      const swReg = this.swRegistration || (await navigator.serviceWorker.ready);
      const token = await messaging.getToken({
        vapidKey: cfg.vapidKey,
        serviceWorkerRegistration: swReg
      });
      if (!token) return null;

      const deviceId = this.getOrCreateDeviceTokenId();
      await fetch(`${PUSH_TOKENS_BASE_URL}/${encodeURIComponent(deviceId)}.json`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          platform: navigator.platform || "web",
          standalone: this.isRunningStandalone(),
          updatedAt: Date.now()
        })
      });
      return token;
    } catch (e) {
      return null;
    }
  }

  checkBinThresholdForPush(bin, calc, options = {}) {
    if (!bin || !calc || !Number.isFinite(calc.fillPercent)) return;
    if (bin.id === LIVE_BIN_ID && !this.isValidLiveDistanceCm(calc.correctedDistance)) {
      return;
    }

    const threshold = Number(bin.alertThresholdPct) || 85;
    if (calc.fillPercent < threshold) {
      if (this.pushNotifiedState[bin.id]) {
        this.pushNotifiedState[bin.id] = false;
        this.savePushNotifiedState();
      }
      return;
    }

    if (options.suppressAlertNotification) return;
    if (this.pushNotifiedState[bin.id]) return;

    this.pushNotifiedState[bin.id] = true;
    this.savePushNotifiedState();

    // Dispatch OS notification through active Service Worker when notifications are granted
    // (covers backgrounded/minimized browser and desktop/Android when FCM backend isn't wired yet).
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    if (!document.hidden && this.hasValidFcmConfig()) return;

    const payload = {
      binId: bin.id,
      binName: bin.name || this.getBinDisplayNameById(bin.id),
      fillPercent: Math.round(calc.fillPercent),
      alertThresholdPct: threshold,
      location: bin.location || "",
      tag: `ecopulse-full-${bin.id}`
    };
    this.dispatchServiceWorkerNotification(payload);
  }

  async dispatchServiceWorkerNotification(payload) {
    try {
      if (!("serviceWorker" in navigator)) return;
      const target =
        navigator.serviceWorker.controller ||
        (this.swRegistration && this.swRegistration.active) ||
        ((await navigator.serviceWorker.ready).active);
      if (target) {
        target.postMessage({ type: "SHOW_BIN_NOTIFICATION", payload });
      }
    } catch (e) {}
  }

  focusBinFromNotification(binId) {
    if (!binId) return;
    const bin = this.bins.find(b => b.id === binId);
    if (!bin) return;

    this.switchTab("tabDashboard");
    this.highlightedBinId = bin.id;
    this.render();

    if (this.highlightClearTimer) clearTimeout(this.highlightClearTimer);
    this.highlightClearTimer = setTimeout(() => {
      this.highlightedBinId = null;
      this.render();
    }, 4500);

    requestAnimationFrame(() => {
      const card = document.querySelector(`.bin-item[data-bin-id="${CSS.escape(bin.id)}"]`);
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });

    try {
      const cleanUrl = new URL(window.location.href);
      if (cleanUrl.searchParams.has("bin")) {
        cleanUrl.searchParams.delete("bin");
        window.history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
      }
    } catch (e) {}
  }

  hasValidFirebaseAuthConfig() {
    const cfg = window.ECOPULSE_PUSH_CONFIG && window.ECOPULSE_PUSH_CONFIG.firebaseConfig;
    return Boolean(cfg && cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
  }

  isVerifiedAdmin() {
    return Boolean(
      this.authUser &&
      this.authUser.uid === SOLE_ADMIN_UID &&
      this.authUser.emailVerified === true &&
      this.authIdToken
    );
  }

  requireVerifiedAdmin(actionLabel) {
    if (this.isVerifiedAdmin()) return true;
    this.showToast(
      "Read-Only Mode",
      `Administrator sign-in is required to ${actionLabel || "modify dashboard data"}.`,
      "warning"
    );
    return false;
  }

  async getFreshAdminIdToken() {
    if (!this.authUser || this.authUser.uid !== SOLE_ADMIN_UID || !this.authUser.emailVerified) {
      return null;
    }
    try {
      if (typeof this.authUser.getIdToken === "function") {
        const token = await this.authUser.getIdToken();
        this.authIdToken = token || null;
        return this.authIdToken;
      }
      return this.authIdToken || null;
    } catch (e) {
      return null;
    }
  }

  async initAdminAuth() {
    if (!this.hasValidFirebaseAuthConfig()) {
      this.syncAdminControlsUI();
      return;
    }
    try {
      await this.loadScriptOnce("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
      await this.loadScriptOnce("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js");
      const cfg = window.ECOPULSE_PUSH_CONFIG.firebaseConfig;
      if (!window.firebase.apps || window.firebase.apps.length === 0) {
        window.firebase.initializeApp(cfg);
      }
      this.firebaseAuth = window.firebase.auth();
      await this.firebaseAuth.setPersistence(window.firebase.auth.Auth.Persistence.LOCAL);

      this.firebaseAuth.onAuthStateChanged(async (user) => {
        if (!user) {
          this.authUser = null;
          this.authIdToken = null;
          this.editingBinId = null;
          this.syncAdminControlsUI();
          this.render();
          this.syncAdminModalView();
          return;
        }

        if (user.uid !== SOLE_ADMIN_UID) {
          this.authUser = null;
          this.authIdToken = null;
          try { await this.firebaseAuth.signOut(); } catch (e) {}
          this.showAdminAuthError("Access denied: this Firebase account is not the EcoPulse sole administrator.");
          this.syncAdminControlsUI();
          this.render();
          return;
        }

        this.authUser = user;
        try {
          this.authIdToken = user.emailVerified ? await user.getIdToken() : null;
        } catch (e) {
          this.authIdToken = null;
        }
        this.syncAdminControlsUI();
        this.render();
        this.syncAdminModalView();
      });
    } catch (e) {
      console.warn("Firebase Auth SDK load error", e);
    }
  }

  openAdminAuthModal() {
    if (!this.adminAuthModal) return;
    this.hideAdminAuthError();
    this.syncAdminModalView();
    this.adminAuthModal.hidden = false;
    if (!this.authUser && this.adminEmailInput) {
      requestAnimationFrame(() => this.adminEmailInput.focus());
    }
  }

  closeAdminAuthModal() {
    if (!this.adminAuthModal) return;
    this.adminAuthModal.hidden = true;
    this.hideAdminAuthError();
    if (this.adminPasswordInput) this.adminPasswordInput.value = "";
  }

  showAdminAuthError(msg) {
    if (!this.adminAuthError) return;
    this.adminAuthError.textContent = msg;
    this.adminAuthError.hidden = false;
  }

  hideAdminAuthError() {
    if (!this.adminAuthError) return;
    this.adminAuthError.textContent = "";
    this.adminAuthError.hidden = true;
  }

  syncAdminModalView() {
    const hasCfg = this.hasValidFirebaseAuthConfig();
    if (this.adminAuthConfigWarning) {
      this.adminAuthConfigWarning.hidden = hasCfg;
    }

    const isPendingVerify = Boolean(this.authUser && this.authUser.uid === SOLE_ADMIN_UID && !this.authUser.emailVerified);
    const isVerified = this.isVerifiedAdmin();

    if (this.formAdminSignIn) this.formAdminSignIn.hidden = Boolean(isPendingVerify || isVerified);
    if (this.adminVerifySection) this.adminVerifySection.hidden = !isPendingVerify;
    if (this.adminSignedInSection) this.adminSignedInSection.hidden = !isVerified;

    if (isPendingVerify && this.adminPendingEmail) {
      this.adminPendingEmail.textContent = this.authUser.email || "";
    }
    if (isVerified && this.adminSignedInEmail) {
      this.adminSignedInEmail.textContent = this.authUser.email || "";
    }
  }

  syncAdminControlsUI() {
    const isAdmin = this.isVerifiedAdmin();
    const isPending = Boolean(this.authUser && this.authUser.uid === SOLE_ADMIN_UID && !this.authUser.emailVerified);

    if (this.btnAdminAuth && this.btnAdminAuthLabel) {
      this.btnAdminAuth.classList.remove("is-admin-active", "is-admin-pending");
      if (isAdmin) {
        this.btnAdminAuth.classList.add("is-admin-active");
        this.btnAdminAuthLabel.textContent = "Admin On";
      } else if (isPending) {
        this.btnAdminAuth.classList.add("is-admin-pending");
        this.btnAdminAuthLabel.textContent = "Verify Admin";
      } else {
        this.btnAdminAuthLabel.textContent = "Admin";
      }
    }

    if (this.readonlyModeBadge) this.readonlyModeBadge.hidden = isAdmin;
    if (this.refillBar) this.refillBar.hidden = !isAdmin;
    if (this.overviewDemoTools) this.overviewDemoTools.hidden = !isAdmin;
    if (this.btnClearLogs) this.btnClearLogs.hidden = !isAdmin;
    if (this.btnSendReading) this.btnSendReading.hidden = !isAdmin;
    if (this.btnToggleSimulate) this.btnToggleSimulate.hidden = !isAdmin;
    if (this.chkFastCooldown && this.chkFastCooldown.closest("label")) {
      this.chkFastCooldown.closest("label").hidden = !isAdmin;
    }
  }

  async signInAdminFromForm() {
    this.hideAdminAuthError();
    if (!this.hasValidFirebaseAuthConfig() || !this.firebaseAuth) {
      this.showAdminAuthError("Firebase Web App config (apiKey, appId) is required in push-config.js before signing in.");
      return;
    }
    const email = this.adminEmailInput ? this.adminEmailInput.value.trim() : "";
    const password = this.adminPasswordInput ? this.adminPasswordInput.value : "";
    if (!email || !password) {
      this.showAdminAuthError("Enter both your administrator Gmail address and EcoPulse password.");
      return;
    }
    if (this.btnAdminSignInSubmit) this.btnAdminSignInSubmit.disabled = true;
    try {
      const cred = await this.firebaseAuth.signInWithEmailAndPassword(email, password);
      if (this.adminPasswordInput) this.adminPasswordInput.value = "";
      const user = cred.user;
      if (!user || user.uid !== SOLE_ADMIN_UID) {
        await this.firebaseAuth.signOut();
        this.showAdminAuthError("Unauthorized account: this UID is not permitted as EcoPulse administrator.");
        return;
      }
      this.authUser = user;
      this.authIdToken = user.emailVerified ? await user.getIdToken(true) : null;
      this.syncAdminControlsUI();
      this.syncAdminModalView();
      this.render();

      if (user.emailVerified) {
        this.closeAdminAuthModal();
        this.addLog("ADMIN", "SYS-00", "Verified administrator signed in.");
        this.showToast("Administrator Signed In", "Protected controls unlocked for verified admin session.", "success");
      } else {
        this.showToast("Verify Email", "Send and confirm your Gmail verification link to unlock admin writes.", "warning");
      }
    } catch (err) {
      const msg = err && err.message ? err.message : "Authentication failed.";
      this.showAdminAuthError(msg);
    } finally {
      if (this.btnAdminSignInSubmit) this.btnAdminSignInSubmit.disabled = false;
    }
  }

  async sendAdminVerificationEmail() {
    if (!this.authUser) return;
    try {
      await this.authUser.sendEmailVerification();
      this.showToast("Verification Email Sent", `Check ${this.authUser.email} and click the verification link.`, "info");
    } catch (e) {
      this.showAdminAuthError(e && e.message ? e.message : "Could not send verification email.");
    }
  }

  async refreshAdminVerificationStatus() {
    if (!this.authUser) return;
    try {
      await this.authUser.reload();
      this.authUser = this.firebaseAuth.currentUser;
      this.authIdToken = this.authUser && this.authUser.emailVerified ? await this.authUser.getIdToken(true) : null;
      this.syncAdminControlsUI();
      this.syncAdminModalView();
      this.render();
      if (this.isVerifiedAdmin()) {
        this.closeAdminAuthModal();
        this.showToast("Email Verified", "Administrator privileges active.", "success");
      } else {
        this.showAdminAuthError("Email still shows unverified. Open the link in your Gmail inbox first, then click Refresh.");
      }
    } catch (e) {
      this.showAdminAuthError(e && e.message ? e.message : "Could not refresh status.");
    }
  }

  async signOutAdmin() {
    try {
      if (this.firebaseAuth) await this.firebaseAuth.signOut();
    } catch (e) {}
    this.authUser = null;
    this.authIdToken = null;
    this.editingBinId = null;
    this.syncAdminControlsUI();
    this.syncAdminModalView();
    this.render();
    this.closeAdminAuthModal();
    this.showToast("Signed Out", "Returned to read-only public dashboard view.", "info");
  }

  async syncOperationToFirebase(subPath, key, payload) {
    if (!this.isVerifiedAdmin()) return false;
    const token = await this.getFreshAdminIdToken();
    if (!token) return false;
    try {
      const url = `${OPERATIONS_BASE_URL}/${encodeURIComponent(subPath)}/${encodeURIComponent(key)}.json?auth=${encodeURIComponent(token)}`;
      const res = await fetch(url, {
        method: "PUT",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  async syncConfigSettingToFirebase(settingKey, val) {
    if (!this.isVerifiedAdmin()) return false;
    const token = await this.getFreshAdminIdToken();
    if (!token) return false;
    try {
      const url = `https://smart-dustbin-demo-default-rtdb.firebaseio.com/config/settings/${encodeURIComponent(settingKey)}.json?auth=${encodeURIComponent(token)}`;
      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(val)
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  async deleteOperationPathFromFirebase(subPath) {
    if (!this.isVerifiedAdmin()) return false;
    const token = await this.getFreshAdminIdToken();
    if (!token) return false;
    try {
      const url = `${OPERATIONS_BASE_URL}/${encodeURIComponent(subPath)}.json?auth=${encodeURIComponent(token)}`;
      const res = await fetch(url, { method: "DELETE" });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  async syncOperationsResetToFirebase() {
    if (!this.isVerifiedAdmin()) return false;
    const token = await this.getFreshAdminIdToken();
    if (!token) return false;
    try {
      const res = await fetch(`${OPERATIONS_BASE_URL}.json?auth=${encodeURIComponent(token)}`, {
        method: "DELETE"
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  async loadRemoteOperations() {
    try {
      const res = await fetch(OPERATIONS_URL, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || typeof data !== "object") return;

      let changed = false;
      if (data.demoBins && typeof data.demoBins === "object") {
        Object.keys(data.demoBins).forEach((binId) => {
          if (binId === LIVE_BIN_ID) return;
          const entry = data.demoBins[binId];
          const bin = this.bins.find((b) => b.id === binId);
          if (bin && entry && typeof entry.currentDistanceCm === "number") {
            const calc = this.validateAndCalculate(bin, entry.currentDistanceCm);
            bin.currentDistanceCm = calc.correctedDistance;
            bin.status = calc.status;
            bin.manualPickupRequested = Boolean(entry.manualPickupRequested);
            changed = true;
          }
        });
      }

      if (data.logs && typeof data.logs === "object") {
        const remoteLogs = Object.entries(data.logs)
          .map(([k, v]) => ({ id: k.slice(0, 12), ...(v || {}) }))
          .filter((l) => l.timestamp && l.binId && l.type && l.message)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        if (remoteLogs.length > 0) {
          this.logs = remoteLogs.slice(0, 200);
          this.saveLogs();
          changed = true;
        }
      }

      if (changed) {
        this.saveBins();
        this.render();
      }
    } catch (e) {}
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.app = new SmartWasteApp();
});
