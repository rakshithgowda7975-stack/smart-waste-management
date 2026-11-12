# Smart Waste Management System Using Ultrasonic Sensors and Automated Alerts

**Department of Computer Science and Engineering**  
**Dayananda Sagar College of Engineering (DSCE), Bengaluru**  
*(Autonomous Institution affiliated to VTU, Belagavi)*  
**First Year Mini-Project (Sep 2026 – Jan 2027)**

---

## 👥 Project Team & Guide
- **Project Guide:** Dr. Nagaraju Y, Assistant Professor (M.Tech, Ph.D)
- **Student Team:**
  - Manasi S Gaonkar — USN: `26UGDS0467` | Phone: `7892472545` | `manasisg07@gmail.com`
  - Deepak — USN: `26UGDS0410` | Phone: `8660858922` | `deepakjojana968@gmail.com`
  - Rakshith Gowda J — USN: `26UGDS0415` | Phone: `9880474318` | `rakshithgowda7975@gmail.com`
  - N Jayadithya Shetty — USN: `26UGDS0422` | Phone: `8317320840` | `shettyjayadithya@gmail.com`

---

## 📌 Problem Statement Addressed
Waste bins in cities, campuses, and public places are traditionally emptied on a fixed schedule without knowing how full they are. This results in:
1. Some bins overflowing, causing bad odour and unhygienic conditions.
2. Unnecessary collection trips for bins that are nearly empty, wasting fuel, vehicle wear, and labor.
3. Lack of real-time visibility for cleaning staff on which bins require immediate attention.
4. Risk of repeated alert spamming cleaning personnel.

---

## 💡 System Architecture & Solution Steps
The web application implements the exact 6-step solution outlined in the project synopsis:

```
[ Ultrasonic Sensor (HC-SR04) ]
               │
               ▼
   [ Distance Reading (cm) ]
               │
               ▼
   [ Step 2: Input Validation ] ──► (Bad readings: < 0 or > H corrected)
               │
               ▼
[ Step 3: Fill-Level Calculation ] ──► Fill (%) = (H - d) / H × 100
               │
               ▼
[ Step 4: Threshold Check ] ──► Is Fill (%) ≥ Alert Limit (e.g. 80%)?
               │
               ├── (YES) ──► [ Step 5: 1-Hour Cooldown Check ]
               │                     │
               │                     ├── (Active) ──► Alert Suppressed (Prevents alert fatigue)
               │                     └── (Expired) ──► Cleaner Alert Dispatched (Bin, Fill %, Location)
               │
               └── (NO) ──► Normal Monitoring; Resets cooldown timer if level dropped below limit
               │
               ▼
[ Step 6: Real-time Dashboard, Map Route Planner & Activity Audit Log ]
```

---

## 🚀 Key Features in the Web Application

1. **📊 Real-time Dashboard:**
   - 6 campus bins (Main Academic Block, CSE Labs, Library, Cafeteria, Sports Complex, Bus Bay).
   - Animated visual liquid/waste fill tanks with HC-SR04 sensor indicator and laser beam visualizer.
   - Dynamic status badges: *Normal* (< 60%), *Moderate* (60-79%), and *Critical Alert* (≥ 80%).

2. **🔬 Sensor Simulator & Validation Bench:**
   - Interactive slider and direct numerical input for distance ($d$).
   - Dedicated buttons to test edge cases: **Negative distance** ($-12\text{ cm}$ reflection glitch), **Distance exceeding bin height** ($145\text{ cm}$), **Full bin**, and **Empty bin**.
   - Real-time step-by-step formula calculation card showing exact math:
     $$\text{Fill Level (\%)} = \frac{H - d}{H} \times 100$$
   - **1-Hour Cooldown Filter**: Accurately blocks repeated alerts within the 1-hour window.
   - **Demo Fast-Cooldown Mode**: Shortens 1 hour to 30 seconds for live project demonstrations!

3. **🗺️ Collection Route Planner (Application #5):**
   - Interactive 2D Campus Map of DSCE.
   - Calculates the dynamic pickup route for waste collection vehicles visiting only bins in alert status.
   - Displays real-time fuel and trip reduction percentage (up to 62%+ reduction compared to fixed schedules).

4. **🔔 Cleaner Alerts & Dispatch Console:**
   - Simulated mobile/SMS webhook payload with cleaner name, phone number, and location.
   - Audible alert sound chime (Web Audio API).
   - Instant "Confirm Emptied" action that resets the bin to 0% fill and clears the cooldown timer.

5. **📋 Activity & Audit Log:**
   - Timestamped record of every reading, validation correction, threshold trigger, cooldown block, and empty action.
   - One-click **Export to CSV** button for research records.

6. **🎓 Full DSCE Project Synopsis Viewer:**
   - Institutional banner, team member directory, hardware & software specifications, and interactive system architecture flowchart.

---

## 💻 How to Open and Run

This application is built with standard HTML5, CSS3, and modern Vanilla JavaScript without external dependencies:

### In Windows:
1. Navigate to:
   `C:\Users\admin\.gemini\antigravity\scratch\smart-waste-management`
2. Double-click **`index.html`** to open directly in Google Chrome, Microsoft Edge, or any modern web browser.

### In Android Studio / Android WebView:
- Directly load `index.html` into an Android `WebView` using `webView.loadUrl("file:///android_asset/index.html")` as specified in the platform notes of the synopsis.
