import React, { useState } from 'react';
import { X, Lock, Mail, User as UserIcon, LogIn, AlertCircle } from 'lucide-react';
import { api, setAuthToken } from '../lib/api.js';
import { isStaticPagesWithoutBackend } from '../lib/urls.js';
import { User } from '../types/index.js';

interface HostAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: User) => void;
}

export const HostAuthModal: React.FC<HostAuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('admin@blindtyping.com');
  const [password, setPassword] = useState('HostAdmin@2026');
  const [name, setName] = useState('SAMi Universe');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (isStaticPagesWithoutBackend()) {
      setError('GitHub Pages hosts the frontend UI only. Deploy the full-stack app on Render (render.yaml) to enable Host login and live rooms.');
      return;
    }
    setLoading(true);

    try {
      if (isRegister) {
        const res = await api.register({ email, password, name });
        setAuthToken(res.token);
        onSuccess(res.user);
      } else {
        const res = await api.login({ email, password });
        setAuthToken(res.token);
        onSuccess(res.user);
      }
      onClose();
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="glass-panel w-full max-w-md rounded-2xl p-6 sm:p-8 border border-slate-700/80 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-white transition p-1"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-brand-cyan/20 text-brand-cyan flex items-center justify-center mx-auto mb-3">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            {isRegister ? 'Host Administrator Signup' : 'Host Control Center'}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {isRegister
              ? 'Create a new host account to manage typing competitions'
              : 'Sign in to configure rounds, launch timers, and view real-time participant metrics'}
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isRegister && (
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
                Full Name & Title
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. SAMi Universe"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan"
                  required
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
              Host Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@blindtyping.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1">
              Master Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-dark-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-brand-cyan"
                required
              />
            </div>
          </div>

          {/* Seed demo account quick fill hint */}
          <div className="p-2.5 rounded-lg bg-brand-cyan/5 border border-brand-cyan/15 text-[11px] text-slate-300 flex items-center justify-between">
            <span>Pre-configured Demo Host:</span>
            <span className="font-mono text-brand-cyan font-semibold">admin@blindtyping.com</span>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-brand-cyan hover:bg-cyan-400 text-dark-950 font-bold text-sm flex items-center justify-center space-x-2 transition shadow-lg shadow-brand-cyan/20 disabled:opacity-50"
          >
            <LogIn className="w-4 h-4" />
            <span>{loading ? 'Authenticating...' : isRegister ? 'Create Host Account' : 'Authenticate & Enter'}</span>
          </button>
        </form>

        <div className="mt-5 text-center text-xs text-slate-400">
          {isRegister ? (
            <p>
              Already have a host account?{' '}
              <button
                type="button"
                onClick={() => { setIsRegister(false); setError(''); }}
                className="text-brand-cyan hover:underline font-semibold"
              >
                Log In
              </button>
            </p>
          ) : (
            <p>
              Need to register as an event host?{' '}
              <button
                type="button"
                onClick={() => { setIsRegister(true); setError(''); }}
                className="text-brand-cyan hover:underline font-semibold"
              >
                Register
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
