const { onValueWritten } = require("firebase-functions/v2/database");
const admin = require("firebase-admin");

admin.initializeApp();

const EMPTY_CM = 29.5;
const FULL_CM = 4.0;
const EMPTY_TOLERANCE_CM = 1.0;
const SPAN_CM = EMPTY_CM - FULL_CM; // 25.5 cm
const BIN_101_THRESHOLD_PCT = 85;
const DEFAULT_BIN_NAME = "BIN-101 – CSE Building";

function isValidDistanceCm(distanceCm) {
  return (
    typeof distanceCm === "number" &&
    Number.isFinite(distanceCm) &&
    distanceCm > 0 &&
    distanceCm <= EMPTY_CM + 2.0
  );
}

function computeFillPercent(distanceCm) {
  if (distanceCm >= EMPTY_CM - EMPTY_TOLERANCE_CM) {
    return 0;
  }
  const rawPct = ((EMPTY_CM - distanceCm) / SPAN_CM) * 100;
  return Math.max(0, Math.min(100, Math.round(rawPct)));
}

/**
 * Triggers whenever /bins/bin1 is written in Firebase Realtime Database.
 * - Rejects invalid/noisy out-of-range distanceCm values so they never trigger false notifications.
 * - Uses an RTDB transaction on /notifications/state/BIN-101 so only a genuine threshold crossing
 *   (< 85% -> >= 85%) sends a push notification, preventing duplicate alerts while full.
 * - Resets the active alert state once fill drops below 85%.
 */
exports.notifyOnBin1Threshold = onValueWritten(
  {
    ref: "/bins/bin1",
    region: "us-central1"
  },
  async (event) => {
    const afterVal = event.data.after.val();
    if (!afterVal || typeof afterVal !== "object") {
      return null;
    }

    const distanceCm = afterVal.distanceCm;
    if (!isValidDistanceCm(distanceCm)) {
      console.log("Ignoring invalid BIN-101 distanceCm for push check:", distanceCm);
      return null;
    }

    const fillPercent = computeFillPercent(distanceCm);
    const db = admin.database();
    const stateRef = db.ref("/notifications/state/BIN-101");

    if (fillPercent < BIN_101_THRESHOLD_PCT) {
      await stateRef.transaction((current) => {
        if (current && current.active) {
          return {
            active: false,
            lastClearedAt: Date.now(),
            lastFillPercent: fillPercent
          };
        }
        return current;
      });
      return null;
    }

    // Genuine threshold crossing check via atomic RTDB transaction (deduplication)
    const txResult = await stateRef.transaction((current) => {
      if (current && current.active === true) {
        return; // Abort transaction: already notified while full
      }
      return {
        active: true,
        lastNotifiedAt: Date.now(),
        lastFillPercent: fillPercent
      };
    });

    if (!txResult.committed) {
      return null;
    }

    const [nameSnap, tokensSnap] = await Promise.all([
      db.ref("/config/binNames/BIN-101").get(),
      db.ref("/notifications/tokens").get()
    ]);

    const savedName = nameSnap.exists() && typeof nameSnap.val() === "string" && nameSnap.val().trim()
      ? nameSnap.val().trim()
      : DEFAULT_BIN_NAME;

    const tokensMap = tokensSnap.val();
    if (!tokensMap || typeof tokensMap !== "object") {
      console.log("BIN-101 crossed threshold, but no FCM tokens are registered.");
      return null;
    }

    const entries = Object.entries(tokensMap).filter(
      ([, v]) => v && typeof v.token === "string" && v.token.length > 0
    );
    if (entries.length === 0) {
      return null;
    }

    const tokens = entries.map(([, v]) => v.token);
    const title = `EcoPulse Alert: BIN-101 at ${fillPercent}%`;
    const body = `${savedName} (BIN-101) reached ${fillPercent}% capacity and needs pickup.`;

    const message = {
      tokens,
      notification: { title, body },
      data: {
        binId: "BIN-101",
        binName: savedName,
        fillPercent: String(fillPercent),
        tag: "ecopulse-full-BIN-101",
        url: "/?bin=BIN-101"
      },
      webpush: {
        headers: {
          Urgency: "high",
          TTL: "3600"
        },
        notification: {
          title,
          body,
          icon: "/icon-192.png",
          badge: "/icon-192.png",
          tag: "ecopulse-full-BIN-101",
          renotify: false,
          requireInteraction: true
        },
        fcmOptions: {
          link: "/?bin=BIN-101"
        }
      }
    };

    const response = await admin.messaging().sendEachForMulticast(message);
    const cleanupPromises = [];
    response.responses.forEach((resp, idx) => {
      if (!resp.success && resp.error) {
        const code = resp.error.code || "";
        if (
          code === "messaging/registration-token-not-registered" ||
          code === "messaging/invalid-registration-token"
        ) {
          const [key] = entries[idx];
          cleanupPromises.push(db.ref(`/notifications/tokens/${key}`).remove());
        }
      }
    });

    if (cleanupPromises.length > 0) {
      await Promise.all(cleanupPromises);
    }

    console.log(
      `Sent BIN-101 full-bin notification (${fillPercent}%) to ${response.successCount}/${tokens.length} devices.`
    );
    return null;
  }
);
