# TWJM Notify Server

Chinna Node.js server — 2 velai pannum:
1. Ovvoru naal காலை 6 AM-ku "Verse of the Day" + "Daily Bible Reading" notification anுப்பும் (`daily-verse-en` / `daily-verse-ta` FCM topics-ku).
2. Admin oru Fellowship post podumbothu, `fellowship-members` topic-ku notification anuppum.

## 1. Render.com-la Deploy Pannardhu

1. Indha `twjm-notify-server` folder-ah **GitHub-la oru pudhusa repo** create panni push pannunga.
   ⚠️ **`serviceAccountKey.json`-ah ஒருபோதும் commit பண்ணாதீங்க.** Indha server adha file venamave illa — keys ellam Environment Variables-ah than vekkanum (kீழ பாருங்க).

2. https://render.com -ku poyi, GitHub account-ah connect pannunga.

3. **New +** → **Web Service** click pannunga, andha repo-ah select pannunga.

4. Settings:
   - **Name**: `twjm-notify-server` (edhuvum venum)
   - **Region**: Singapore (India-ku close-ah)
   - **Branch**: main
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Instance Type**: Free

5. **Environment Variables** section-la idha add pannunga (unga `serviceAccountKey.json` file-la irundhu values eduthu):

   | Key | Value |
   |---|---|
   | `FIREBASE_PROJECT_ID` | `twjm-bb4d9` |
   | `FIREBASE_CLIENT_EMAIL` | `firebase-adminsdk-fbsvc@twjm-bb4d9.iam.gserviceaccount.com` |
   | `FIREBASE_PRIVATE_KEY` | `serviceAccountKey.json`-la irundhu `private_key` field full-ah copy pannunga (the `\n` characters adha madhiriye paste pannunga, maathaadheenga) |
   | `NOTIFY_SECRET` | Edhachavadhu random password neenga create pannunga (e.g. `twjm-secret-9f8x...`) — idha share pannadheenga |

6. **Create Web Service** click pannunga. 2-3 nimisham-la deploy aagidum. URL kidaikkum, idhu maadhiri irukkum:
   `https://twjm-notify-server.onrender.com`

7. Test pannunga (browser-la open pannunga):
   `https://twjm-notify-server.onrender.com/` → `{"status":"ok",...}` kaattanum.

## 2. cron-job.org-la Daily Trigger Setup Pannardhu

1. https://cron-job.org -ku poyi free account create pannunga.

2. **Create cronjob** click pannunga:
   - **Title**: Daily Verse Notification
   - **URL**: `https://twjm-notify-server.onrender.com/send-daily-verse`
   - **Schedule**: Every day, 06:00 (unga timezone-ah IST-ku set pannunga, settings-la)
   - **Request method**: POST
   - **Advanced** → **Headers** add pannunga:
     - Key: `X-Notify-Secret`
     - Value: (Render-la set pannina `NOTIFY_SECRET` value)

3. Save pannunga. Ippo every day 6 AM IST-ku automatic-ah trigger aagum.

   ⚠️ Render free tier 15 nimisham idle-ah irundha sleep aagidum, so first request-ku 30-50 second delay varum — cron-job.org idha wait pannum, problem illa.

## 3. Flutter App-la Fellowship Notification Trigger Pannardhu

`firestore_service.dart`-la `createFellowshipPost()` call aana udane, server-ku oru HTTP request anuppanum. Idha eppadi pannanum nu vera separate-ah sொllren — `http` package already unga `pubspec.yaml`-la irukku.

## Local-ah Test Pannanum-na

```bash
cd twjm-notify-server
npm install
# .env file create pannunga (illa terminal-laye export pannunga):
export FIREBASE_PROJECT_ID="twjm-bb4d9"
export FIREBASE_CLIENT_EMAIL="firebase-adminsdk-fbsvc@twjm-bb4d9.iam.gserviceaccount.com"
export FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
export NOTIFY_SECRET="test-secret-123"
node server.js
```

Veru terminal-la test pannunga:
```bash
curl -X POST http://localhost:3000/send-daily-verse \
  -H "X-Notify-Secret: test-secret-123"
```
