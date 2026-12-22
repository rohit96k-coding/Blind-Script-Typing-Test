import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { execSync, spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

import authRoutes from './routes/authRoutes.js';
import competitionRoutes from './routes/competitionRoutes.js';
import participantRoutes from './routes/participantRoutes.js';
import { setupCompetitionSockets } from './sockets/competitionSocket.js';

const app = express();
const server = http.createServer(app);

const PORT = Number(process.env.PORT || 5000);
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientDist = path.resolve(__dirname, '../../client/dist');

let customPublicUrl: string = process.env.PUBLIC_URL || '';

// ─── Auto-kill stale process on the target port (Windows & Unix) ───
function killProcessOnPort(port: number): void {
  try {
    if (process.platform === 'win32') {
      // Find PID listening on the port using netstat
      const output = execSync(
        `netstat -ano | findstr :${port} | findstr LISTENING`,
        { encoding: 'utf-8', timeout: 5000 }
      );
      const pids = new Set<string>();
      for (const line of output.trim().split('\n')) {
        const parts = line.trim().split(/\s+/);
        const pid = parts[parts.length - 1];
        if (pid && pid !== '0') pids.add(pid);
      }
      for (const pid of pids) {
        try {
          execSync(`taskkill /F /PID ${pid}`, { timeout: 5000 });
          console.log(`⚡ Killed stale process PID ${pid} on port ${port}`);
        } catch { /* already dead */ }
      }
    } else {
      // Linux / macOS
      execSync(`lsof -ti:${port} | xargs kill -9 2>/dev/null || true`, {
        timeout: 5000,
      });
    }
  } catch {
    // No process found on the port — that's fine
  }
}

// Middleware
app.use(cors({
  origin: '*', // Allow frontend development & local network participant access
  credentials: true,
}));
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/competitions', competitionRoutes);
app.use('/api/participant', participantRoutes);

// Network Info Endpoint (auto-detects local network IP for participant access)
app.get('/api/network-info', (req, res) => {
  const nets = os.networkInterfaces();
  const allIps: { name: string; ip: string; isPreferred: boolean }[] = [];
  let preferredIp = 'localhost';

  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        if (!net.address.startsWith('169.254.')) {
          const isStandardLan =
            net.address.startsWith('192.168.') ||
            net.address.startsWith('10.') ||
            /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(net.address);

          allIps.push({
            name,
            ip: net.address,
            isPreferred: isStandardLan,
          });

          if (preferredIp === 'localhost' || isStandardLan) {
            preferredIp = net.address;
          }
        }
      }
    }
  }

  if (preferredIp === 'localhost' && allIps.length > 0) {
    preferredIp = allIps[0].ip;
  }

  res.json({
    lanIp: preferredIp,
    allIps,
    frontendPort: 5173,
    backendPort: PORT,
    publicUrl: customPublicUrl,
  });
});

app.post('/api/network-info', (req, res) => {
  const { publicUrl } = req.body;
  customPublicUrl = (publicUrl || '').trim();
  res.json({ success: true, publicUrl: customPublicUrl });
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'Blind Script Typing Competition Engine',
  });
});

// Serve compiled React frontend directly on port 5000 (enables seamless single-port public tunnel)
app.use(express.static(clientDist));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
    return next();
  }
  res.sendFile(path.join(clientDist, 'index.html'));
});

// Setup WebSockets
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

setupCompetitionSockets(io);

// ─── Cloudflare Tunnel for phone & multi-network internet access ───
let tunnelProcess: ChildProcess | null = null;

function autoStartCloudflareTunnel(port: number): void {
  if (process.env.NO_TUNNEL === 'true') return;

  const candidatePaths = [
    'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',
    'C:\\Program Files\\cloudflared\\cloudflared.exe',
    'cloudflared',
  ];

  let binary = '';
  for (const p of candidatePaths) {
    try {
      if (p.includes('\\')) {
        if (fs.existsSync(p)) {
          binary = p;
          break;
        }
      } else {
        execSync('where cloudflared', { stdio: 'ignore' });
        binary = 'cloudflared';
        break;
      }
    } catch {
      // not found
    }
  }

  if (!binary) {
    console.log('ℹ️  cloudflared not detected. Running in standard LAN/localhost mode.');
    return;
  }

  console.log('🌐 Starting Cloudflare Tunnel for Phone & Multi-Network Access...');
  try {
    tunnelProcess = spawn(binary, ['tunnel', '--url', `http://localhost:${port}`]);

    const handleOutput = (chunk: Buffer) => {
      const text = chunk.toString();
      const match = text.match(/https:\/\/[a-z0-9\-]+\.trycloudflare\.com/i);
      if (match && match[0]) {
        customPublicUrl = match[0].trim();
        console.log(`\n================================================================`);
        console.log(`🌍 PUBLIC INTERNET HTTPS LINK (WORKS ON ANY PHONE & ANY NETWORK):`);
        console.log(`👉 Participant URL : ${customPublicUrl}/join/BLIND26`);
        console.log(`👉 Host Portal     : ${customPublicUrl}/host`);
        console.log(`👉 Projector URL   : ${customPublicUrl}/projector/BLIND26`);
        console.log(`================================================================\n`);
        io.emit('network:public_url_ready', { publicUrl: customPublicUrl });
      }
    };

    tunnelProcess.stdout?.on('data', handleOutput);
    tunnelProcess.stderr?.on('data', handleOutput);

    tunnelProcess.on('error', (err) => {
      console.warn('⚠️  Cloudflare tunnel error:', err.message);
    });

    tunnelProcess.on('close', () => {
      console.log('ℹ️  Cloudflare tunnel closed.');
    });

    process.on('exit', () => {
      if (tunnelProcess) tunnelProcess.kill();
    });
  } catch (err: any) {
    console.warn('⚠️  Could not start cloudflared:', err.message);
  }
}

// ─── Startup with auto-port-recovery ───
function startServer(port: number, retried = false): void {
  server.listen(port, '0.0.0.0', () => {
    console.log(`🚀 Blind Script Typing Server running on http://0.0.0.0:${port}`);
    console.log(`📡 WebSocket ready for live competitions`);
    autoStartCloudflareTunnel(port);
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      if (!retried) {
        console.log(`⚠️  Port ${port} is busy — auto-killing stale process...`);
        killProcessOnPort(port);
        // Wait a moment for the OS to release the port, then retry once
        setTimeout(() => {
          server.close();
          startServer(port, true);
        }, 1500);
      } else {
        console.error(`❌ Port ${port} still in use after cleanup. Try manually: taskkill /F /PID <pid>`);
        process.exit(1);
      }
    } else {
      console.error('Server error:', err);
      process.exit(1);
    }
  });
}

startServer(PORT);
