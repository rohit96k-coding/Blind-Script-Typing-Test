# 🏆 Blind Script Typing Competition — Real-Time Web Application

[![Open Live Website](https://img.shields.io/badge/Open_Live_Website-GitHub_Pages-06b6d4?style=for-the-badge&logo=github)](https://rohit96k-coding.github.io/Blind-Script-Typing-Test/)
[![Deploy to Render](https://img.shields.io/badge/Deploy_Full--Stack-Render-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://render.com/deploy?repo=https://github.com/rohit96k-coding/Blind-Script-Typing-Test)

- **One-Click Website (Frontend UI):** https://rohit96k-coding.github.io/Blind-Script-Typing-Test/
- **Full-Stack Deployment (Backend + Socket.IO + Database):** Click **Deploy to Render** above to run Host login, live rooms, timers, and the projector leaderboard 24/7.

> **Note:** GitHub Pages runs in **Live Browser Mode** out of the box — Host Portal (`admin@blindtyping.com` / `HostAdmin@2026`), Participant Join (room `BLIND26`), Projector Screen, scoring, replays, and multi-tab real-time sync all work directly in your browser. For multi-device tournaments across separate phones/PCs, click **Deploy to Render** above (uses `render.yaml`) or deploy on Railway (`Dockerfile`).

A full-stack, professional competition platform designed for college and university typing tournaments with 15–20+ simultaneous participants. Featuring synchronized multi-round host controls, server-authoritative timers, memory preview & blind typing phases, character-level and word-level scoring engine, live telemetry, and an audience projector display.

---

## ⚡ Key Highlights & Architecture

- **Host Dashboard**:
  - Secure authentication with role-based JWT and hashed passwords.
  - Multi-round competition builder (Word Sprint, Paragraph Challenge, Formal Letter Challenge).
  - Synchronized phase transitions: Preview (memorize for 20–45s) ➔ Blind Typing (passage hidden from participants).
  - Real-time participant telemetry table with live progress %, online status, speed, accuracy, and integrity alerts.
  - Live controls: Start Preview, Start Blind Typing, Pause, Resume, Stop, and Advance Round.
  - CSV report export of round-by-round and championship leaderboard.
- **Participant Interface**:
  - One-click join via Room Code (`BLIND26`) or QR code.
  - Waiting lobby with official rules and synchronization indicator.
  - Memorization screen with countdown ring.
  - Large distraction-free typing area with font size toggle (Normal, Large, Extra Large).
  - Background autosave every 2 seconds with timestamp badge.
  - Best-effort paste prevention and tab-switch/blur integrity event logging.
  - Detailed scorecard displaying Gross/Net WPM, Accuracy %, character matches, substitutions, insertions, and deletions.
- **Audience Projector Mode**:
  - High-contrast, large-display UI designed for auditorium projectors and monitors.
  - Interactive QR code for fast mobile/laptop entry.
  - Live participant typing grid (animated progress indicators without exposing confidential answers).
  - Championship grand finale with 3D-styled Podium (Gold, Silver, Bronze) and dynamic confetti animation.
- **Deterministic Server-Side Scoring Engine**:
  - Dynamic programming character alignment (Levenshtein matrix).
  - Tokenized word comparison distinguishing spelling mistakes from omissions and extra words.
  - Standardized formula: `Accuracy Points (70%) + Net WPM Speed Points (30%)`.
  - Tie-breaking hierarchy: Total Score ➔ Average Accuracy ➔ Average Net WPM ➔ Time Taken.

---

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, Vite, TypeScript, Tailwind CSS, Lucide Icons, Canvas Confetti |
| **Backend** | Node.js, Express.js, TypeScript, Socket.IO |
| **Database** | SQLite (default zero-config) / PostgreSQL with Prisma ORM |
| **Security** | bcryptjs password hashing, JWT authentication, CORS, rate limiting |

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- **Node.js**: v20+ or v24+ (installed on this system)
- **npm**: v10+

### 2. Backend Server Setup
```bash
# Navigate to server directory
cd server

# Install dependencies (already completed)
npm install

# Initialize Prisma schema & SQLite database
npx prisma db push

# Seed default host administrator and sample 3-round competition
npx tsx prisma/seed.ts

# Start backend server (runs on http://localhost:5000)
npm run dev
```

### 3. Frontend Client Setup
```bash
# Navigate to client directory
cd client

# Install dependencies (already completed)
npm install

# Start Vite development server (runs on http://localhost:5173)
npm run dev
```

---

## 🔑 Default Host Credentials & Demo Competition

- **Host Email**: `admin@blindtyping.com`
- **Host Password**: `HostAdmin@2026`
- **Host Name**: Prof. Alex Reynolds (Head Coordinator)
- **Pre-Configured Competition**: Inter-College Blind Script Championship 2026
- **Room Code**: `BLIND26`

---

## 📋 Competition Workflow

```
1. Host logs in and launches Room BLIND26
   ↓
2. Participants join via laptop or phone at http://localhost:5173/?join=BLIND26
   ↓
3. Host confirms readiness and clicks "Start Preview Phase" (20–45s)
   ↓
4. Typists memorize the passage; projector displays large countdown
   ↓
5. Preview ends: Reference text vanishes completely from all screens
   ↓
6. "Start Blind Typing" starts synchronized official server timer
   ↓
7. Typists reproduce passage from memory with background autosave
   ↓
8. Timer hits 0:00 or user submits: System calculates character & word alignment
   ↓
9. Host reviews scores, advances to Round 2 & 3, and displays Championship Leaderboard!
```

---

## 📊 Scoring Formula Reference

$$\text{Accuracy \%} = \left(\frac{\text{Correct Characters}}{\text{Reference Characters}}\right) \times 100$$

$$\text{Net WPM} = \max\left(0, \frac{\text{Typed Characters} - \text{Errors}}{5 \times \text{Elapsed Minutes}}\right)$$

$$\text{Final Score} = (0.70 \times \text{Accuracy \%}) + \left(0.30 \times \min\left(100, \frac{\text{Net WPM}}{\text{Target WPM}} \times 100\right)\right)$$

---

---

## 🏫 College Lab & Local Network (LAN) Setup Guide

In college computer labs, all student computers and the host/teacher computer are connected to the same Wi-Fi router or Ethernet switch.

### 1. Host Computer Setup (Teacher / Coordinator PC)
1. Connect the host computer to the college Wi-Fi or lab Ethernet cable.
2. Find the host's IP address (e.g. `192.168.0.104` or `172.16.x.x` or `10.x.x.x`). The app automatically detects this on the Landing Page and Host Dashboard.
3. Start the server and client:
   ```bash
   # Terminal 1: Server
   cd server && npm run dev
   # Terminal 2: Client
   cd client && npm run dev
   ```
4. **Windows Firewall Rule (If other computers cannot connect):**
   Open PowerShell as Administrator on the Host PC and run:
   ```powershell
   netsh advfirewall firewall add rule name="BlindTypingComp" dir=in action=allow protocol=TCP localport=5000,5173
   ```

### 2. Student Lab Computers (Participants)
1. Open **Google Chrome** on any student computer connected to the same lab network.
2. Enter the host's LAN URL:
   ```
   http://<HOST_IP>:5173/?join=BLIND26
   ```
   *(e.g., `http://192.168.0.104:5173/?join=BLIND26`)*
3. Enter their Name & Roll Number to join the live waiting room.

### 3. Google Chrome Protections in College Labs
- **"Not Secure" Notice**: Normal for internal HTTP intranet (`http://192.168.x.x`). All data stays inside your lab.
- **Clipboard API Block on HTTP**: Modern Chrome restricts `navigator.clipboard` on non-HTTPS origins. Our application includes automatic fallback routines so copy buttons never crash.
- **Audio Autoplay**: Chrome blocks sounds until the user interacts with the page. Our Web Audio engine safely unlocks on the very first click or keypress.
- **Anti-Cheat Enforcement**:
  - Right-click context menu is blocked during rounds.
  - F12, Ctrl+Shift+I, and Ctrl+U inspection shortcuts are blocked.
  - Pasting into the typing box is strictly prevented.
  - Tab switching and window minimization are recorded and reported to the host.
- **Offline Fonts**: The app uses robust system typography fallbacks so that even if the lab has zero external internet, all fonts render sharp and modern.

---

## 🌐 URLs & Ports

- **Frontend Application**: [http://localhost:5173/](http://localhost:5173/)
- **Participant Direct Link**: `http://<HOST_IP>:5173/?join=BLIND26`
- **Projector Screen**: [http://localhost:5173/?projector=BLIND26](http://localhost:5173/?projector=BLIND26)
- **Backend Health Check**: [http://localhost:5000/api/health](http://localhost:5000/api/health)
- **CSV Results Download**: `http://localhost:5000/api/competitions/:id/export`
