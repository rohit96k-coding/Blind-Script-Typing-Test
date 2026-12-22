# 🌐 Permanent Cloud Deployment & Hosting Guide
## Blind Typing Competition Platform (College & Tournament Edition)

This guide explains how to host your competition platform permanently in the cloud so it remains online 24/7 without needing your laptop to stay awake.

---

### 1. Permanent URLs
Once deployed to your domain or cloud provider (e.g., `https://typing-championship.onrender.com` or custom domain `https://blindtyping.college.edu`):

- **Host Dashboard Portal:**  
  `https://your-domain.com/host`  
  Full controls for creating rooms, live monitoring, spectator HUD, score recalculations, and round controls.

- **Participant Direct Access Portal:**  
  `https://your-domain.com/join`  
  Participants enter their **Room Code**, **Full Name**, and **Participant ID / Roll No**.

- **Direct Room Share Link:**  
  `https://your-domain.com/join/ROOMCODE`  
  Auto-fills the room code for quick student onboarding.

- **Big-Screen Projector Screen:**  
  `https://your-domain.com/projector/ROOMCODE`  
  Live tournament leaderboard and stage timer.

---

### 2. Free / Low-Cost 24/7 Cloud Deployment Options

#### Option A: Render.com (Recommended - Easiest & Free)
1. Push this project folder to your GitHub repository (`https://github.com/rohit96k-coding/Blind-Script-Typing-Test`).
2. Sign in to [Render.com](https://render.com).
3. Click **New +** → **Blueprint** or **Web Service**.
4. Select your repository.
5. Render detects the included `render.yaml` configuration automatically:
   - **Build Command:** `npm run install:all && npm --prefix server run prisma:generate && npm run build`
   - **Start Command:** `./server/node_modules/.bin/prisma db push --schema=server/prisma/schema.prisma --skip-generate && node server/dist/index.js`
   - **Port:** `5000`
   - **Important:** Render's free tier uses an ephemeral filesystem, so SQLite data (`file:./dev.db`) resets on redeploys/spin-down. For persistent tournament history, attach a Render Disk or switch Prisma to PostgreSQL.
6. Click **Deploy**. Your site is permanently live with a free SSL `https://...` address.

#### Option B: Railway.app
1. Go to [Railway.app](https://railway.app).
2. Click **New Project** → **Deploy from GitHub repo**.
3. Railway automatically uses the included `Dockerfile`.
4. Add environment variable `JWT_SECRET` (any random secure string).
5. Generate a public domain under service settings.

#### Option C: Self-Hosted College Linux Server / VPS (Ubuntu / Debian)
```bash
# Clone and install
git clone <your-repo>
cd SA
npm run install:all

# Build production assets
cd server && npx prisma generate && cd ..
npm run build

# Run permanently with PM2 process manager
npm install -g pm2
pm2 start server/dist/index.js --name "blind-typing"
pm2 startup
pm2 save
```

---

### 3. Upgraded Feature Summary
1. **Live Participant Monitoring:** Dedicated tab updating live WPM, accuracy, correct/incorrect words, backspace counts, and status via WebSockets.
2. **Live Spectator Mode (BGMI-Style):** Real-time player viewer HUD with live cursor stream, speedometer, and instant participant switching.
3. **Typing Replay & Highlights:** Cricket-highlights style timeline with 0.5x–4x playback speed, jump to mistake, fastest moments, and pause alerts.
4. **Post-Competition Analysis:** Green (correct) and Red (misspelled) visual word alignment diffs.
5. **5 Evaluation Methods:** Standard, Accuracy-Focused, Speed-Focused, Manual Host Override, and AI-Assisted Rhythm Scoring.
6. **Participant ID Enforcement:** Both Full Name and Participant ID / Roll No are strictly required and unique per competition.
