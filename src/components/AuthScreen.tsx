import { useState } from 'react';
import { Download, Eye, EyeOff, Lock, User } from 'lucide-react';
import { api } from '../api';
import type { AuthUser } from '../types';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser, migratedLegacy?: boolean) => void;
  onOpenDownloads: () => void;
}

export function AuthScreen({ onAuthenticated, onOpenDownloads }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const u = username.trim();
    if (!u || !password) {
      setError('Enter both username and password.');
      return;
    }
    if (mode === 'register') {
      if (!/^[a-zA-Z0-9_-]{3,24}$/.test(u)) {
        setError('Username must be 3–24 characters (letters, numbers, _ or -).');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await api.register(u, password);
        onAuthenticated(res.user, res.migratedLegacy);
      } else {
        const res = await api.login(u, password);
        onAuthenticated(res.user, false);
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-full w-full flex items-center justify-center p-5 bg-[#111010] text-[#f2efe9]">
      <div className="w-full max-w-sm rounded-2xl border border-[#2a2826] bg-[#181716] p-6 sm:p-7 shadow-2xl space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <img
            src="/icon-192.png"
            alt="big-O"
            className="w-14 h-14 rounded-2xl shadow-lg border border-white/10"
          />
          <div>
            <h1 className="font-mono text-xl font-semibold tracking-tight">
              big-<span className="text-[#ff4f00]">O</span>
            </h1>
            <p className="text-xs text-[#9c968d] mt-0.5">
              Apna College C++ DSA · Synced across Mac &amp; phone
            </p>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#111010] border border-[#2a2826] text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 rounded-lg cursor-pointer transition-colors ${
              mode === 'login'
                ? 'bg-[#242220] text-[#f2efe9] shadow-sm'
                : 'text-[#8c867d] hover:text-[#f2efe9]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-2 rounded-lg cursor-pointer transition-colors ${
              mode === 'register'
                ? 'bg-[#242220] text-[#f2efe9] shadow-sm'
                : 'text-[#8c867d] hover:text-[#f2efe9]'
            }`}
          >
            Register
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="text-[11px] font-mono uppercase tracking-wider text-[#9c968d]">
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#736d65] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. ripuhan"
                className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl bg-[#111010] border border-[#2e2b28] text-[#f2efe9] placeholder:text-[#5c5750] focus:outline-none focus:border-[#ff4f00]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-mono uppercase tracking-wider text-[#9c968d]">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#736d65] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPw ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'At least 6 characters' : 'Your password'}
                className="w-full pl-9 pr-10 py-2.5 text-sm rounded-xl bg-[#111010] border border-[#2e2b28] text-[#f2efe9] placeholder:text-[#5c5750] focus:outline-none focus:border-[#ff4f00]"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#736d65] hover:text-[#f2efe9] cursor-pointer"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-mono uppercase tracking-wider text-[#9c968d]">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#736d65] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPw ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl bg-[#111010] border border-[#2e2b28] text-[#f2efe9] placeholder:text-[#5c5750] focus:outline-none focus:border-[#ff4f00]"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-[#ff4f00] hover:bg-[#e84700] text-white text-sm font-medium cursor-pointer disabled:opacity-50 transition-colors"
          >
            {submitting
              ? mode === 'register'
                ? 'Creating account…'
                : 'Signing in…'
              : mode === 'register'
                ? 'Create Account'
                : 'Sign In'}
          </button>
        </form>

        <p className="text-[11px] text-center text-[#7d776e] leading-relaxed">
          No OTP or email needed. Every account gets its own saved progress, notes, and LC/CF sync.
        </p>

        <button
          type="button"
          onClick={onOpenDownloads}
          className="w-full py-2 rounded-xl border border-[#2e2b28] hover:bg-[#242220] text-[#d8d3ca] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          Download App (Android · iOS · Mac)
        </button>
      </div>
    </div>
  );
}
