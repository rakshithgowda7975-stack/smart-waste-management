# EcoPulse Background Push Notifications Setup (Firebase Cloud Messaging)

## Why a Backend Function is Required
Browser tabs cannot poll Firebase when the EcoPulse PWA is completely closed or the phone screen is locked. `functions/index.js` runs securely inside Firebase Cloud Functions using `firebase-admin` (never exposing private service-account credentials in frontend files), watches `/bins/bin1` for genuine threshold crossings (`>= 85%` using the `29.5 cm` empty / `4 cm` full calibration and `> 0 .. <= 31.5 cm` validity bounds), deduplicates via `/notifications/state/BIN-101`, and dispatches Web Push via FCM to `/notifications/tokens`.

## Required Firebase Credentials & Steps
1. Open **Firebase Console** (`smart-dustbin-demo`) → **Project Settings** → **General** → Register/select a **Web App** to obtain:
   - `apiKey`
   - `messagingSenderId`
   - `appId`
2. Open **Project Settings** → **Cloud Messaging** → **Web Push certificates** → **Generate key pair** to obtain your public **VAPID key**.
3. Paste those **public** client values into `push-config.js` (`window.ECOPULSE_PUSH_CONFIG`). *(Never place private Admin SDK JSON keys in `push-config.js` or frontend files.)*
4. Deploy the Cloud Function (requires Firebase Blaze plan for Cloud Functions):
   ```bash
   cd functions
   npm install
   firebase deploy --only functions
   ```
5. Ensure Firebase Realtime Database rules allow clients to write their push token under `/notifications/tokens/{tokenId}` while restricting `/notifications/state` to Admin SDK only.
