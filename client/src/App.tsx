import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useParams, useLocation } from 'react-router-dom';
import { LandingPage } from './pages/LandingPage.js';
import { HostDashboard } from './pages/HostDashboard.js';
import { ParticipantView } from './pages/ParticipantView.js';
import { ProjectorScreen } from './pages/ProjectorScreen.js';
import { HostAuthModal } from './pages/HostAuthModal.js';
import { api, getAuthToken } from './lib/api.js';
import { User } from './types/index.js';

/* ─── Wrapper: Host Dashboard (requires auth) ─── */
function HostPage() {
  const navigate = useNavigate();
  const [hostUser, setHostUser] = useState<User | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    (async () => {
      const token = getAuthToken();
      if (!token) {
        setShowAuth(true);
        setChecking(false);
        return;
      }
      try {
        const res = await api.getMe();
        if (res.user) {
          setHostUser(res.user);
        } else {
          setShowAuth(true);
        }
      } catch {
        setShowAuth(true);
      }
      setChecking(false);
    })();
  }, []);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-brand-cyan text-lg font-semibold">Loading Host Portal...</div>
      </div>
    );
  }

  if (!hostUser) {
    return (
      <HostAuthModal
        isOpen={showAuth}
        onClose={() => navigate('/')}
        onSuccess={(user) => {
          setHostUser(user);
          setShowAuth(false);
        }}
      />
    );
  }

  return (
    <HostDashboard
      user={hostUser}
      onLogout={() => {
        setHostUser(null);
        navigate('/');
      }}
      onOpenProjector={(code) => navigate(`/projector/${code || 'BLIND26'}`)}
    />
  );
}

/* ─── Wrapper: Participant View (takes room code and name from URL/state) ─── */
function ParticipantPage() {
  const { code } = useParams<{ code?: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  const state = location.state as { displayName?: string; participantNumber?: string } | undefined;
  const searchParams = new URLSearchParams(location.search);
  const initialName = searchParams.get('name') || state?.displayName || '';
  const initialNumber = searchParams.get('id') || state?.participantNumber || '';

  return (
    <ParticipantView
      initialRoomCode={code?.toUpperCase() || ''}
      initialDisplayName={initialName}
      initialParticipantNumber={initialNumber}
      onExit={() => navigate('/')}
    />
  );
}

/* ─── Wrapper: Projector Screen (takes room code from URL) ─── */
function ProjectorPage() {
  const { code } = useParams<{ code?: string }>();
  const navigate = useNavigate();

  return (
    <ProjectorScreen
      roomCode={code?.toUpperCase() || 'BLIND26'}
      onExit={() => navigate('/')}
    />
  );
}

/* ─── Main App Router ─── */
export function App() {
  return (
    <div className="min-h-screen">
      <Routes>
        {/* Landing / Home */}
        <Route path="/" element={<LandingPageWrapper />} />

        {/* Host Dashboard — separate URL */}
        <Route path="/host" element={<HostPage />} />

        {/* Participant — separate URLs */}
        <Route path="/join/:code" element={<ParticipantPage />} />
        <Route path="/join" element={<ParticipantPage />} />
        <Route path="/participant/:code" element={<ParticipantPage />} />
        <Route path="/participant" element={<ParticipantPage />} />

        {/* Projector — separate URLs */}
        <Route path="/projector/:code" element={<ProjectorPage />} />
        <Route path="/projector" element={<ProjectorPage />} />

        {/* Legacy query-param support: redirect old URLs */}
        <Route path="*" element={<LegacyRedirect />} />
      </Routes>
    </div>
  );
}

/* ─── Landing Page Wrapper (adapts callbacks to navigate) ─── */
function LandingPageWrapper() {
  const navigate = useNavigate();

  return (
    <LandingPage
      onJoinAsParticipant={(roomCode, name) =>
        navigate(`/join/${roomCode}`, { state: { displayName: name } })
      }
      onOpenHostLogin={() => navigate('/host')}
      onOpenProjector={(roomCode) => navigate(`/projector/${roomCode || 'BLIND26'}`)}
    />
  );
}

/* ─── Legacy Redirect: ?join=X, ?host, ?projector=X → new routes ─── */
function LegacyRedirect() {
  const params = new URLSearchParams(window.location.search);
  const joinCode = params.get('join');
  const projectorCode = params.get('projector');
  const hostParam = params.get('host');

  if (joinCode) return <Navigate to={`/join/${joinCode.toUpperCase()}`} replace />;
  if (projectorCode) return <Navigate to={`/projector/${projectorCode.toUpperCase()}`} replace />;
  if (hostParam !== null) return <Navigate to="/host" replace />;

  return <Navigate to="/" replace />;
}
