import React, { useState, useEffect } from 'react';
import { 
  Keyboard, 
  EyeOff, 
  Trophy, 
  Tv, 
  ShieldCheck, 
  Sparkles, 
  ArrowRight, 
  LogIn, 
  Users, 
  Timer,
  FileText,
  Wifi,
  Zap,
  HelpCircle,
  Copy,
  Check,
  ExternalLink,
  Globe
} from 'lucide-react';
import { SoundToggle } from '../components/SoundToggle.js';
import { CollegeLabModal } from '../components/CollegeLabModal.js';
import { copyToClipboard } from '../lib/clipboard.js';
import { sound } from '../lib/sound.js';
import { API_BASE } from '../lib/api.js';
import { socket } from '../lib/socket.js';
import { buildAppUrl, getAppBaseUrl, isPrivateOrLocalHost, isStaticPagesWithoutBackend } from '../lib/urls.js';

interface LandingPageProps {
  onJoinAsParticipant: (roomCode: string, name: string) => void;
  onOpenHostLogin: () => void;
  onOpenProjector: (roomCode: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onJoinAsParticipant,
  onOpenHostLogin,
  onOpenProjector,
}) => {
  const isPublicHost = !isPrivateOrLocalHost();
  const isStaticDemo = isStaticPagesWithoutBackend();
  const [roomCode, setRoomCode] = useState('BLIND26');
  const [displayName, setDisplayName] = useState('');
  const [projectorCode, setProjectorCode] = useState('BLIND26');
  const [lanIp, setLanIp] = useState(() => (isPrivateOrLocalHost() ? window.location.hostname : 'localhost'));
  const [publicUrl, setPublicUrl] = useState('');
  const [networkTarget, setNetworkTarget] = useState<'internet' | 'lan' | 'local'>(() =>
    isPublicHost ? 'internet' : 'lan'
  );
  const [copiedType, setCopiedType] = useState<'participant' | 'host' | 'projector' | null>(null);
  const [showLabModal, setShowLabModal] = useState(false);

  useEffect(() => {
    if (isStaticDemo) {
      return;
    }
    fetch(`${API_BASE}/network-info`)
      .then((r) => r.json())
      .then((d) => {
        if (d?.lanIp && d.lanIp !== 'localhost') setLanIp(d.lanIp);
        if (d?.publicUrl && d.publicUrl.trim() !== '') {
          setPublicUrl(d.publicUrl.trim());
          setNetworkTarget('internet'); // Auto-select public link if available
        }
      })
      .catch(() => {
        if (window.location.hostname !== 'localhost') {
          setLanIp(window.location.hostname);
        }
      });

    const handlePublicUrlReady = (data: { publicUrl: string }) => {
      if (data?.publicUrl) {
        setPublicUrl(data.publicUrl.trim());
        setNetworkTarget('internet');
      }
    };

    socket.on('network:public_url_ready', handlePublicUrlReady);
    return () => {
      socket.off('network:public_url_ready', handlePublicUrlReady);
    };
  }, []);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCode.trim() || !displayName.trim()) return;
    sound.countdownBeep(true);
    onJoinAsParticipant(roomCode.trim().toUpperCase(), displayName.trim());
  };

  const handleProjectorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectorCode.trim()) return;
    sound.tick();
    onOpenProjector(projectorCode.trim().toUpperCase());
  };

  const handleCopyLink = async (type: 'participant' | 'host' | 'projector', url: string) => {
    const ok = await copyToClipboard(url);
    if (ok) {
      sound.tick();
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    }
  };

  const currentPort = window.location.port || (window.location.protocol === 'https:' ? '443' : '80');
  const appBaseUrl = getAppBaseUrl();
  const activePublicBase = publicUrl || appBaseUrl;
  const activeRoom = (roomCode || 'BLIND26').trim().toUpperCase();

  let participantUrl = '';
  let hostUrl = '';
  let projectorUrl = '';

  if (networkTarget === 'internet' || isPublicHost) {
    participantUrl = buildAppUrl(`/join/${activeRoom}`, activePublicBase);
    hostUrl = buildAppUrl('/host', activePublicBase);
    projectorUrl = buildAppUrl(`/projector/${activeRoom}`, activePublicBase);
  } else if (networkTarget === 'local') {
    participantUrl = `http://localhost:${currentPort}/join/${activeRoom}`;
    hostUrl = `http://localhost:${currentPort}/host`;
    projectorUrl = `http://localhost:${currentPort}/projector/${activeRoom}`;
  } else {
    // 'lan' (local college network)
    participantUrl = `http://${lanIp}:${currentPort}/join/${activeRoom}`;
    hostUrl = `http://${lanIp}:${currentPort}/host`;
    projectorUrl = `http://${lanIp}:${currentPort}/projector/${activeRoom}`;
  }

  return (
    <div className="min-h-screen flex flex-col justify-between">
      {/* Top Navigation */}
      <header className="border-b border-slate-800/80 bg-dark-900/70 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand-cyan to-brand-emerald flex items-center justify-center shadow-lg shadow-brand-cyan/20">
              <Keyboard className="w-5 h-5 text-dark-950 font-bold" />
            </div>
            <div>
              <span className="font-extrabold tracking-tight text-lg text-white">
                BLIND<span className="text-brand-cyan">SCRIPT</span>
              </span>
              <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-brand-cyan/10 text-brand-cyan border border-brand-cyan/20 font-mono">
                Championship 2026
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-2 sm:space-x-3">
            {/* College Lab Guide Button */}
            <button
              onClick={() => {
                sound.tick();
                setShowLabModal(true);
              }}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-300 hover:text-amber-200 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 transition shadow-sm"
              title="College Lab LAN & Chrome Setup"
            >
              <Wifi className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">College Lab Setup</span>
            </button>

            {/* Sound Toggle */}
            <SoundToggle />

            {/* Projector Shortcut */}
            <button
              onClick={() => {
                sound.tick();
                onOpenProjector(roomCode || 'BLIND26');
              }}
              className="hidden md:inline-flex items-center space-x-2 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 transition"
            >
              <Tv className="w-3.5 h-3.5 text-brand-violet" />
              <span>Projector</span>
            </button>

            {/* Host Login */}
            <button
              onClick={() => {
                sound.tick();
                onOpenHostLogin();
              }}
              className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-900 bg-brand-cyan hover:bg-cyan-400 transition shadow-md shadow-brand-cyan/20"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Host Portal</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero Section */}
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 flex flex-col items-center">
        {/* Glow badge */}
        <div className="inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-brand-cyan/10 border border-brand-cyan/30 text-brand-cyan text-xs font-semibold mb-6 animate-fade-in shadow-sm">
          <Sparkles className="w-4 h-4 text-brand-cyan animate-pulse" />
          <span>Inter-College Memory & Speed Championship</span>
        </div>

        {/* Title */}
        <h1 className="text-4xl sm:text-6xl font-black text-center tracking-tight max-w-4xl leading-[1.12] mb-5">
          Memorize the passage.{' '}
          <span className="bg-clip-text text-transparent bg-gradient-to-r from-brand-cyan via-emerald-400 to-brand-violet">
            Type completely blind.
          </span>
        </h1>

        <p className="text-slate-400 text-center max-w-2xl text-sm sm:text-base mb-8 leading-relaxed">
          Participants preview a passage for seconds, the reference text disappears, and they must reproduce the entire script from memory. Real-time scoring, live projector display, and automated tie-breaking.
        </p>

        {/* College Network Multi-Link Banner */}
        <div className="mb-10 w-full max-w-4xl p-4 rounded-2xl bg-dark-900/90 border border-brand-cyan/30 text-xs text-slate-300 shadow-2xl backdrop-blur-md space-y-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-3 border-b border-slate-800 gap-2">
            <div className="flex items-center space-x-2">
              <div className="w-7 h-7 rounded-lg bg-brand-cyan/20 text-brand-cyan flex items-center justify-center">
                <Wifi className="w-4 h-4" />
              </div>
              <span className="font-bold text-white text-sm">Competition URLs & Links</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
                {isPublicHost ? 'Live HTTPS' : `Port ${currentPort}`}
              </span>
            </div>

            <div className="flex items-center space-x-2">
              {/* Target Switcher: Public Internet vs LAN vs Localhost */}
              <div className="inline-flex p-0.5 rounded-lg bg-dark-950 border border-slate-800 text-[11px]">
                {(publicUrl || isPublicHost) && (
                  <button
                    type="button"
                    onClick={() => setNetworkTarget('internet')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition flex items-center space-x-1 ${
                      networkTarget === 'internet' || isPublicHost
                        ? 'bg-gradient-to-r from-brand-cyan to-brand-emerald text-dark-950 font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="Works on ANY mobile phone, 4G, 5G, and computers on other networks"
                  >
                    <Globe className="w-3 h-3" />
                    <span>Live Website URL</span>
                  </button>
                )}
                {!isPublicHost && (
                  <button
                    type="button"
                    onClick={() => setNetworkTarget('lan')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition ${
                      networkTarget === 'lan'
                        ? 'bg-brand-cyan text-dark-950 font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="Use this for other computers on the same college Wi-Fi router"
                  >
                    📶 College Wi-Fi ({lanIp})
                  </button>
                )}
                {!isPublicHost && (
                  <button
                    type="button"
                    onClick={() => setNetworkTarget('local')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition ${
                      networkTarget === 'local'
                        ? 'bg-brand-emerald text-dark-950 font-bold shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                    title="Use this when testing on this exact computer"
                  >
                    💻 This PC (localhost)
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowLabModal(true)}
                className="px-2.5 py-1 rounded-lg bg-brand-cyan/15 hover:bg-brand-cyan/25 text-brand-cyan border border-brand-cyan/30 text-xs font-semibold flex items-center space-x-1 transition"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Lab Guide</span>
              </button>
            </div>
          </div>

          {isStaticDemo && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span>
                <strong>Live Web Mode Active:</strong> Host Portal, Participant Join (room <code className="font-mono font-bold text-white">BLIND26</code>), and Projector Screen all work right here with real-time multi-tab sync! Demo host login: <code className="font-mono text-white">admin@blindtyping.com</code> / <code className="font-mono text-white">HostAdmin@2026</code>.
              </span>
              <a
                href="https://render.com/deploy?repo=https://github.com/rohit96k-coding/Blind-Script-Typing-Test"
                target="_blank"
                rel="noreferrer"
                className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-dark-950 font-bold inline-flex items-center space-x-1 transition"
                title="Optional: deploy the Node/Express server for multi-device tournaments"
              >
                <span>Multi-Device Deploy</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {/* Participant Link */}
            <div className="p-3 rounded-xl bg-dark-950 border border-slate-800 flex flex-col justify-between space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-brand-cyan uppercase tracking-wider flex items-center space-x-1">
                  <Users className="w-3.5 h-3.5" />
                  <span>Participant Link</span>
                </span>
                <span className="text-[10px] text-emerald-400 font-mono">For Typists</span>
              </div>
              <a
                href={participantUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-xs text-brand-cyan hover:text-cyan-300 font-bold break-all select-all block transition hover:underline"
                title="Click to open participant page in a new tab"
              >
                {participantUrl}
              </a>
              <div className="flex items-center space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopyLink('participant', participantUrl)}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-sans flex items-center justify-center space-x-1 transition"
                >
                  {copiedType === 'participant' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedType === 'participant' ? 'Copied' : 'Copy'}</span>
                </button>
                <a
                  href={participantUrl}
                  onClick={(e) => {
                    if (isPublicHost || networkTarget === 'internet') {
                      e.preventDefault();
                      sound.tick();
                      onJoinAsParticipant(activeRoom, displayName.trim());
                    }
                  }}
                  target={isPublicHost || networkTarget === 'internet' ? undefined : '_blank'}
                  rel="noreferrer"
                  className="py-1.5 px-3 rounded-lg bg-brand-cyan hover:bg-cyan-400 text-dark-950 font-bold text-xs inline-flex items-center space-x-1 transition"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* Host Link */}
            <div className="p-3 rounded-xl bg-dark-950 border border-slate-800 flex flex-col justify-between space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider flex items-center space-x-1">
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Host Portal</span>
                </span>
                <span className="text-[10px] text-amber-400 font-mono">For Admin</span>
              </div>
              <a
                href={hostUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-xs text-amber-300 hover:text-amber-200 font-bold break-all select-all block transition hover:underline"
                title="Click to open host portal in a new tab"
              >
                {hostUrl}
              </a>
              <div className="flex items-center space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopyLink('host', hostUrl)}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-sans flex items-center justify-center space-x-1 transition"
                >
                  {copiedType === 'host' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedType === 'host' ? 'Copied' : 'Copy'}</span>
                </button>
                <a
                  href={hostUrl}
                  onClick={(e) => {
                    if (isPublicHost || networkTarget === 'internet') {
                      e.preventDefault();
                      sound.tick();
                      onOpenHostLogin();
                    }
                  }}
                  target={isPublicHost || networkTarget === 'internet' ? undefined : '_blank'}
                  rel="noreferrer"
                  className="py-1.5 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-dark-950 font-bold text-xs inline-flex items-center space-x-1 transition"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* Projector Link */}
            <div className="p-3 rounded-xl bg-dark-950 border border-slate-800 flex flex-col justify-between space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-brand-violet uppercase tracking-wider flex items-center space-x-1">
                  <Tv className="w-3.5 h-3.5" />
                  <span>Projector Screen</span>
                </span>
                <span className="text-[10px] text-brand-violet font-mono">Big Screen</span>
              </div>
              <a
                href={projectorUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-xs text-brand-violet hover:text-purple-300 font-bold break-all select-all block transition hover:underline"
                title="Click to open projector display in a new tab"
              >
                {projectorUrl}
              </a>
              <div className="flex items-center space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopyLink('projector', projectorUrl)}
                  className="flex-1 py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-sans flex items-center justify-center space-x-1 transition"
                >
                  {copiedType === 'projector' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedType === 'projector' ? 'Copied' : 'Copy'}</span>
                </button>
                <a
                  href={projectorUrl}
                  onClick={(e) => {
                    if (isPublicHost || networkTarget === 'internet') {
                      e.preventDefault();
                      sound.tick();
                      onOpenProjector(activeRoom);
                    }
                  }}
                  target={isPublicHost || networkTarget === 'internet' ? undefined : '_blank'}
                  rel="noreferrer"
                  className="py-1.5 px-3 rounded-lg bg-brand-violet hover:bg-purple-400 text-white font-bold text-xs inline-flex items-center space-x-1 transition"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Interaction Grid: Participant Join & Projector Launcher */}
        <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
          {/* Join Form */}
          <div className="glass-panel p-6 sm:p-8 rounded-2xl relative overflow-hidden group border-brand-cyan/30 shadow-2xl">
            <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition text-brand-cyan pointer-events-none">
              <EyeOff className="w-28 h-28" />
            </div>
            <div className="flex items-center space-x-3 mb-3">
              <div className="w-8 h-8 rounded-lg bg-brand-cyan/20 text-brand-cyan flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
              <h2 className="text-xl font-bold text-white">Join as Participant</h2>
            </div>
            <p className="text-slate-400 text-xs mb-6">
              Enter your official room code and roll number to enter the live waiting lobby.
            </p>

            <form onSubmit={handleJoinSubmit} className="space-y-4 relative z-10">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Room Code
                </label>
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="e.g. BLIND26"
                  maxLength={10}
                  className="w-full px-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white font-mono font-bold tracking-widest focus:outline-none focus:border-brand-cyan text-sm uppercase"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Your Full Name & Roll No
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Rohit Sharma (CS-42)"
                  maxLength={40}
                  className="w-full px-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white focus:outline-none focus:border-brand-cyan text-sm"
                  required
                />
              </div>

              <button
                type="submit"
                className="w-full mt-2 py-3 px-4 rounded-xl bg-gradient-to-r from-brand-cyan to-brand-emerald text-dark-950 font-bold text-sm flex items-center justify-center space-x-2 hover:opacity-95 transition shadow-lg shadow-brand-cyan/25"
              >
                <span>Enter Waiting Room</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Projector Launcher */}
          <div className="glass-panel p-6 sm:p-8 rounded-2xl relative overflow-hidden group border-slate-800 shadow-2xl flex flex-col justify-between">
            <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition text-brand-violet pointer-events-none">
              <Tv className="w-28 h-28" />
            </div>

            <div>
              <div className="flex items-center space-x-3 mb-3">
                <div className="w-8 h-8 rounded-lg bg-brand-violet/20 text-brand-violet flex items-center justify-center">
                  <Tv className="w-4 h-4" />
                </div>
                <h2 className="text-xl font-bold text-white">Audience Projector</h2>
              </div>
              <p className="text-slate-400 text-xs mb-6">
                Cast the synchronized competition countdown, round status, and grand leaderboard onto auditorium screens.
              </p>

              <form onSubmit={handleProjectorSubmit} className="space-y-4 relative z-10">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                    Room Code to Project
                  </label>
                  <input
                    type="text"
                    value={projectorCode}
                    onChange={(e) => setProjectorCode(e.target.value.toUpperCase())}
                    placeholder="BLIND26"
                    maxLength={10}
                    className="w-full px-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white font-mono font-bold tracking-widest focus:outline-none focus:border-brand-violet text-sm uppercase"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm flex items-center justify-center space-x-2 transition border border-slate-700 shadow-lg"
                >
                  <Tv className="w-4 h-4 text-brand-violet" />
                  <span>Launch Projector Display</span>
                </button>
              </form>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
              <span>Auditorium / Big Screen Mode</span>
              <span className="font-mono text-brand-violet">4K Ready • Zero Lag</span>
            </div>
          </div>
        </div>

        {/* Feature Highlights Grid */}
        <div className="w-full max-w-4xl grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="p-4 rounded-xl bg-dark-900/60 border border-slate-800 flex items-start space-x-3">
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
              <EyeOff className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-white text-xs mb-1">Passage Vanishes</h3>
              <p className="text-[11px] text-slate-400">Memorize for 30s. The text disappears and typing occurs strictly from memory.</p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-dark-900/60 border border-slate-800 flex items-start space-x-3">
            <div className="w-8 h-8 rounded-lg bg-brand-cyan/10 text-brand-cyan flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-white text-xs mb-1">Dual Alignment AI</h3>
              <p className="text-[11px] text-slate-400">Character & word level DP alignment calculates 70% accuracy and 30% speed score.</p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-dark-900/60 border border-slate-800 flex items-start space-x-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-white text-xs mb-1">College Anti-Cheat</h3>
              <p className="text-[11px] text-slate-400">Paste blocked, tab switches tracked, right-click disabled, and offline font resilient.</p>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-dark-900/60 py-6 text-center text-xs text-slate-500">
        <p>College Blind Script Typing Competition Engine • Built for Inter-College IT Festivals & Championships</p>
      </footer>

      {/* College Lab Modal */}
      <CollegeLabModal
        isOpen={showLabModal}
        onClose={() => setShowLabModal(false)}
        roomCode={roomCode}
      />
    </div>
  );
};
