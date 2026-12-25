import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import {
  Wifi,
  Shield,
  HelpCircle,
  Copy,
  Check,
  ExternalLink,
  X,
  AlertTriangle,
  Server,
  Monitor,
  Flame,
  Terminal,
  RefreshCw
} from 'lucide-react';
import { api } from '../lib/api.js';
import { API_BASE } from '../lib/api.js';
import { copyToClipboard } from '../lib/clipboard.js';
import { buildAppUrl, isPrivateOrLocalHost, isStaticPagesWithoutBackend } from '../lib/urls.js';

interface CollegeLabModalProps {
  isOpen: boolean;
  onClose: () => void;
  roomCode?: string;
}

export const CollegeLabModal: React.FC<CollegeLabModalProps> = ({
  isOpen,
  onClose,
  roomCode = 'BLIND26',
}) => {
  const isPublicHost = !isPrivateOrLocalHost();
  const [lanIp, setLanIp] = useState<string>(() => (isPrivateOrLocalHost() ? window.location.hostname : 'localhost'));
  const [allIps, setAllIps] = useState<{ name: string; ip: string; isPreferred: boolean }[]>([]);
  const [frontendPort, setFrontendPort] = useState<number>(() => Number(window.location.port) || 5173);
  const [backendPort, setBackendPort] = useState<number>(5000);
  const [activeTab, setActiveTab] = useState<'network' | 'chrome' | 'firewall'>('network');
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [copiedFw, setCopiedFw] = useState(false);
  const [pingStatus, setPingStatus] = useState<string | null>(null);
  const [testingPing, setTestingPing] = useState(false);

  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  const loadNetworkInfo = async () => {
    if (isStaticPagesWithoutBackend()) {
      return;
    }
    try {
      const data = await api.getNetworkInfo();
      if (data?.lanIp && data.lanIp !== 'localhost') {
        setLanIp(data.lanIp);
      } else if (window.location.hostname !== 'localhost') {
        setLanIp(window.location.hostname);
      }
      if (data?.allIps) {
        setAllIps(data.allIps);
      }
      if (data?.frontendPort) setFrontendPort(data.frontendPort);
      if (data?.backendPort) setBackendPort(data.backendPort);
    } catch {
      if (window.location.hostname !== 'localhost') {
        setLanIp(window.location.hostname);
      }
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadNetworkInfo();
    }
  }, [isOpen]);

  const joinUrl = isPublicHost ? buildAppUrl(`/join/${roomCode}`) : `http://${lanIp}:${frontendPort}/join/${roomCode}`;
  const hostUrl = isPublicHost ? buildAppUrl('/host') : `http://${lanIp}:${frontendPort}/host`;
  const projectorUrl = isPublicHost ? buildAppUrl(`/projector/${roomCode}`) : `http://${lanIp}:${frontendPort}/projector/${roomCode}`;

  useEffect(() => {
    if (qrCanvasRef.current && isOpen) {
      QRCode.toCanvas(qrCanvasRef.current, joinUrl, {
        width: 170,
        margin: 2,
        color: {
          dark: '#06b6d4',
          light: '#07090e',
        },
      }).catch(console.error);
    }
  }, [isOpen, joinUrl, activeTab]);

  const handleCopy = async (key: string, url: string) => {
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedType(key);
      setTimeout(() => setCopiedType(null), 2000);
    }
  };

  const firewallCmd = `netsh advfirewall firewall add rule name="BlindTypingComp" dir=in action=allow protocol=TCP localport=5000,5173`;

  const handleCopyFirewall = async () => {
    const ok = await copyToClipboard(firewallCmd);
    if (ok) {
      setCopiedFw(true);
      setTimeout(() => setCopiedFw(false), 2200);
    }
  };

  const handleTestPing = async () => {
    if (isStaticPagesWithoutBackend()) {
      setPingStatus('Connected! Running in Browser Live Mode (0ms local multi-tab sync).');
      return;
    }
    try {
      setTestingPing(true);
      setPingStatus(null);
      const start = performance.now();
      const res = await fetch(`${API_BASE}/health`);
      const timeMs = Math.round(performance.now() - start);
      if (res.ok) {
        setPingStatus(`Connected! Server latency: ${timeMs}ms (Status: Healthy)`);
      } else {
        setPingStatus(`Server returned error status ${res.status}`);
      }
    } catch (err: any) {
      setPingStatus(`Ping failed: ${err.message || 'Server unreachable'}`);
    } finally {
      setTestingPing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="glass-panel w-full max-w-2xl rounded-2xl border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-dark-900/80">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-brand-cyan/20 text-brand-cyan flex items-center justify-center">
              <Wifi className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white flex items-center space-x-2">
                <span>College Lab Network & Chrome Setup</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono font-normal">
                  LAN Ready
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Setup guide for connecting lab computers on the same campus network
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-800 bg-dark-950/70 px-5 pt-2 space-x-2 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('network')}
            className={`pb-2.5 px-3 border-b-2 transition flex items-center space-x-2 ${
              activeTab === 'network'
                ? 'border-brand-cyan text-brand-cyan'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Server className="w-4 h-4" />
            <span>Lab Computer URL</span>
          </button>
          <button
            onClick={() => setActiveTab('chrome')}
            className={`pb-2.5 px-3 border-b-2 transition flex items-center space-x-2 ${
              activeTab === 'chrome'
                ? 'border-brand-cyan text-brand-cyan'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Chrome Protections</span>
          </button>
          <button
            onClick={() => setActiveTab('firewall')}
            className={`pb-2.5 px-3 border-b-2 transition flex items-center space-x-2 ${
              activeTab === 'firewall'
                ? 'border-brand-cyan text-brand-cyan'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Flame className="w-4 h-4" />
            <span>Windows Firewall</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-300">
          {activeTab === 'network' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-dark-900 border border-slate-800 space-y-3">
                {/* Participant URL */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                      <Monitor className="w-3.5 h-3.5 text-brand-cyan" />
                      <span>1. Participant Link (Open on Student Lab PCs)</span>
                    </span>
                    <span className="font-mono text-[10px] text-emerald-400">All Lab PCs on LAN</span>
                  </div>
                  <div className="flex items-center space-x-2 bg-dark-950 p-2.5 rounded-lg border border-slate-700">
                    <a
                      href={joinUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-xs text-brand-cyan hover:text-cyan-300 font-bold flex-1 select-all break-all hover:underline"
                    >
                      {joinUrl}
                    </a>
                    <button
                      onClick={() => handleCopy('participant', joinUrl)}
                      className="px-2.5 py-1.5 rounded-lg bg-brand-cyan hover:bg-cyan-400 text-dark-950 font-bold font-sans text-xs flex items-center space-x-1 transition shrink-0"
                    >
                      {copiedType === 'participant' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 text-dark-950" />}
                      <span>{copiedType === 'participant' ? 'Copied' : 'Copy'}</span>
                    </button>
                    <a
                      href={joinUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-brand-cyan font-bold font-sans text-xs flex items-center space-x-1 transition shrink-0 border border-slate-700"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                {/* Host URL */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-300 uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                      <Server className="w-3.5 h-3.5 text-amber-400" />
                      <span>2. Host Portal Link (Admin / Teacher PC Only)</span>
                    </span>
                    <span className="font-mono text-[10px] text-amber-400">Requires Password</span>
                  </div>
                  <div className="flex items-center space-x-2 bg-dark-950 p-2.5 rounded-lg border border-slate-700">
                    <a
                      href={hostUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-xs text-amber-300 hover:text-amber-200 font-bold flex-1 select-all break-all hover:underline"
                    >
                      {hostUrl}
                    </a>
                    <button
                      onClick={() => handleCopy('host', hostUrl)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold font-sans text-xs flex items-center space-x-1 transition shrink-0 border border-slate-700"
                    >
                      {copiedType === 'host' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedType === 'host' ? 'Copied' : 'Copy'}</span>
                    </button>
                    <a
                      href={hostUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-dark-950 font-bold font-sans text-xs flex items-center space-x-1 transition shrink-0"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                {/* Projector URL */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-brand-violet uppercase tracking-wider text-[11px] flex items-center space-x-1.5">
                      <Monitor className="w-3.5 h-3.5 text-brand-violet" />
                      <span>3. Auditorium Projector Link (Big Screen)</span>
                    </span>
                    <span className="font-mono text-[10px] text-brand-violet">Live Leaderboard</span>
                  </div>
                  <div className="flex items-center space-x-2 bg-dark-950 p-2.5 rounded-lg border border-slate-700">
                    <a
                      href={projectorUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-xs text-brand-violet hover:text-purple-300 font-bold flex-1 select-all break-all hover:underline"
                    >
                      {projectorUrl}
                    </a>
                    <button
                      onClick={() => handleCopy('projector', projectorUrl)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-brand-violet font-bold font-sans text-xs flex items-center space-x-1 transition shrink-0 border border-slate-700"
                    >
                      {copiedType === 'projector' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedType === 'projector' ? 'Copied' : 'Copy'}</span>
                    </button>
                    <a
                      href={projectorUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-brand-violet hover:bg-purple-400 text-white font-bold font-sans text-xs flex items-center space-x-1 transition shrink-0"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                {/* Multiple Network Interfaces Selector */}
                {allIps.length > 1 && (
                  <div className="pt-2 flex items-center space-x-2 text-[11px] text-slate-400">
                    <span>Host Network Adapter:</span>
                    <select
                      value={lanIp}
                      onChange={(e) => setLanIp(e.target.value)}
                      className="bg-dark-950 border border-slate-700 text-white rounded px-2 py-1 font-mono text-xs focus:outline-none focus:border-brand-cyan"
                    >
                      {allIps.map((adapter) => (
                        <option key={adapter.ip} value={adapter.ip}>
                          {adapter.name} ({adapter.ip}){adapter.isPreferred ? ' ★ Recommended' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* QR Code and Quick Steps */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="flex flex-col items-center p-4 rounded-xl bg-dark-900 border border-slate-800 text-center">
                  <canvas ref={qrCanvasRef} className="rounded-lg shadow-md mb-2"></canvas>
                  <span className="text-[11px] text-slate-400">
                    Scan with phone camera or barcode scanner
                  </span>
                </div>

                <div className="space-y-2.5 text-slate-300">
                  <div className="font-bold text-white text-xs">Steps for College Lab Computers:</div>
                  <ol className="list-decimal list-inside space-y-1.5 text-slate-400 text-[11px] leading-relaxed">
                    <li>Ensure all student computers are connected to the college Wi-Fi or Ethernet switch.</li>
                    <li>Open <strong>Google Chrome</strong> on student PCs.</li>
                    <li>Type the URL: <strong className="text-white font-mono">{joinUrl}</strong>.</li>
                    <li>Students enter their Roll Number / Name and click "Join Competition".</li>
                  </ol>
                </div>
              </div>

              {/* Ping Test */}
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-white block">Connection Health Check</span>
                  <span className="text-[11px] text-slate-400">
                    Verify this computer can reach the competition API
                  </span>
                </div>
                <div className="flex items-center space-x-3">
                  {pingStatus && (
                    <span className="text-[11px] font-mono text-emerald-400 font-medium">
                      {pingStatus}
                    </span>
                  )}
                  <button
                    onClick={handleTestPing}
                    disabled={testingPing}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition flex items-center space-x-1"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testingPing ? 'animate-spin' : ''}`} />
                    <span>{testingPing ? 'Testing...' : 'Test Connection'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'chrome' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300 space-y-2">
                <div className="flex items-center space-x-2 font-bold text-xs uppercase tracking-wider text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <span>College Chrome Protections Handled by This App</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  College lab computers often have strict Google Chrome policies or warnings when accessing local network IP addresses. Here is how our system protects against every restriction:
                </p>
              </div>

              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-dark-900 border border-slate-800">
                  <div className="font-bold text-white text-xs mb-1">1. "Not Secure" warning in Chrome address bar</div>
                  <p className="text-[11px] text-slate-400">
                    Chrome displays "Not Secure" because the site uses internal HTTP (e.g. <code className="text-brand-cyan">http://192.168.x.x</code>). This is completely normal for college intranets. All data stays inside your lab and does not leave the local network.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-dark-900 border border-slate-800">
                  <div className="font-bold text-white text-xs mb-1">2. Anti-Cheat & Clipboard Protections</div>
                  <p className="text-[11px] text-slate-400">
                    On HTTP LAN, Chrome restricts the modern Clipboard API. Our system provides automated fallback copy routines and <strong>blocks pasting</strong> into the blind typing box to prevent cheating.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-dark-900 border border-slate-800">
                  <div className="font-bold text-white text-xs mb-1">3. Chrome Audio Autoplay Restrictions</div>
                  <p className="text-[11px] text-slate-400">
                    Chrome blocks countdown beeps unless the student has interacted with the document. Our audio engine unlocks safely on the first mouse click or key press so sounds never crash.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-dark-900 border border-slate-800">
                  <div className="font-bold text-white text-xs mb-1">4. Offline Fonts & Zero CDN Reliance</div>
                  <p className="text-[11px] text-slate-400">
                    If your college network blocks Google Fonts or external internet CDNs, the application automatically uses system font stacks and embedded SVG icons so nothing is broken or slow.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'firewall' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-dark-900 border border-slate-800 space-y-3">
                <div className="font-bold text-white text-xs">
                  Other Computers Cannot Connect? (Windows Firewall Fix)
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  By default, Windows Firewall on the host PC may block incoming connections on port 5173 and 5000. If other lab PCs show "This site can't be reached", run this 1-line command in <strong>PowerShell as Administrator</strong> on the host PC:
                </p>

                <div className="p-3 bg-dark-950 rounded-lg border border-slate-700 font-mono text-[11px] text-brand-emerald flex items-center justify-between space-x-2">
                  <span className="select-all break-all">{firewallCmd}</span>
                  <button
                    onClick={handleCopyFirewall}
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white font-sans text-xs flex items-center space-x-1 shrink-0"
                  >
                    {copiedFw ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedFw ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px]">
                  ✓ This instantly allows all college computers on the LAN to load the competition without turning off your firewall!
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-800 bg-dark-900/80 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            Room Code: <strong className="text-brand-cyan font-mono">{roomCode}</strong>
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-brand-cyan hover:bg-cyan-400 text-dark-950 font-bold text-xs transition"
          >
            Got It, Close
          </button>
        </div>
      </div>
    </div>
  );
};
