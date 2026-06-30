const express = require("express");
const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");

// ── Firebase init ────────────────────────────────────────────────
// On Render, set these as Environment Variables (see README.md):
//   FIREBASE_PROJECT_ID
//   FIREBASE_CLIENT_EMAIL
//   FIREBASE_PRIVATE_KEY   (paste with \n kept as literal \n)
//   NOTIFY_SECRET          (any random string you choose — shared secret)
const serviceAccount = {
  projectId: process.env.FIREBASE_PROJECT_ID,
  clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
  privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
};

initializeApp({
  credential: cert(serviceAccount),
});

const db = getFirestore();
const messaging = getMessaging();

const app = express();
app.use(express.json());

const NOTIFY_SECRET = process.env.NOTIFY_SECRET || "";

function checkSecret(req, res) {
  const provided = req.headers["x-notify-secret"] || req.query.secret;
  if (!NOTIFY_SECRET || provided !== NOTIFY_SECRET) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  return true;
}

// Same cycling logic as the Flutter app: 365-day cycle starting from
// the anchor date, so the schedule wraps around automatically.
const ANCHOR_DATE = new Date(Date.UTC(2026, 5, 29)); // 2026-06-29 (month is 0-indexed)

function cycledDateKey(now) {
  const todayMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  const anchorMidnight = ANCHOR_DATE.getTime();
  const daysSinceAnchor = Math.floor(
    (todayMidnight - anchorMidnight) / (1000 * 60 * 60 * 24)
  );
  const cycledOffset = ((daysSinceAnchor % 365) + 365) % 365;
  const cycledDate = new Date(anchorMidnight + cycledOffset * 86400000);
  const y = cycledDate.getUTCFullYear();
  const m = String(cycledDate.getUTCMonth() + 1).padStart(2, "0");
  const d = String(cycledDate.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// ── Route: health check ──────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({ status: "ok", service: "twjm-notify-server" });
});

// ── Route: daily verse + bible reading notification ──────────────
// Call this once a day (e.g. via cron-job.org at 6:00 AM IST) with:
//   POST https://<your-app>.onrender.com/send-daily-verse
//   Header: X-Notify-Secret: <NOTIFY_SECRET>
app.post("/send-daily-verse", async (req, res) => {
  if (!checkSecret(req, res)) return;

  try {
    const todayKey = cycledDateKey(new Date());

    const verseDoc = await db.collection("dailyVerse").doc(todayKey).get();
    const scheduleDoc = await db
      .collection("bible_schedule")
      .doc(todayKey)
      .get();

    const verse = verseDoc.exists ? verseDoc.data() : null;
    const schedule = scheduleDoc.exists ? scheduleDoc.data() : null;

    const results = {};

    // English notification → topic "daily-verse-en"
    if (verse?.en || schedule?.chapters) {
      const bodyEn = [
        verse?.en ? `"${verse.en}"${verse?.ref_en ? " — " + verse.ref_en : ""}` : null,
        schedule?.chapters?.length
          ? `Today's reading: ${schedule.chapters.join(", ")}`
          : null,
      ]
        .filter(Boolean)
        .join("\n");

      if (bodyEn) {
        const responseEn = await messaging.send({
          topic: "daily-verse-en",
          notification: {
            title: "Verse of the Day",
            body: bodyEn,
          },
        });
        results.en = responseEn;
      }
    }

    // Tamil notification → topic "daily-verse-ta"
    if (verse?.ta || schedule?.chapters_ta) {
      const bodyTa = [
        verse?.ta ? `"${verse.ta}"${verse?.ref_ta ? " — " + verse.ref_ta : ""}` : null,
        schedule?.chapters_ta?.length
          ? `இன்றைய வாசிப்பு: ${schedule.chapters_ta.join(", ")}`
          : null,
      ]
        .filter(Boolean)
        .join("\n");

      if (bodyTa) {
        const responseTa = await messaging.send({
          topic: "daily-verse-ta",
          notification: {
            title: "இன்றைய வசனம்",
            body: bodyTa,
          },
        });
        results.ta = responseTa;
      }
    }

    res.json({ success: true, dateKey: todayKey, results });
  } catch (err) {
    console.error("send-daily-verse error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── Route: fellowship post notification ──────────────────────────
// Call this from the Flutter app right after createFellowshipPost()
// succeeds (admin-only action), with:
//   POST https://<your-app>.onrender.com/send-fellowship-notification
//   Header: X-Notify-Secret: <NOTIFY_SECRET>
//   Body: { "title": "...", "body": "..." }
app.post("/send-fellowship-notification", async (req, res) => {
  if (!checkSecret(req, res)) return;

  const { title, body } = req.body || {};
  if (!body) {
    return res.status(400).json({ error: "body is required" });
  }

  try {
    const response = await messaging.send({
      topic: "fellowship-members",
      notification: {
        title: title || "TWJM Fellowship",
        body,
      },
    });
    res.json({ success: true, response });
  } catch (err) {
    console.error("send-fellowship-notification error:", err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`twjm-notify-server listening on port ${PORT}`);
});
