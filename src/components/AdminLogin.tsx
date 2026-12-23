import { useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import { isSupabaseConfigured, signInAdminWithSupabase } from '../lib/supabase';

export interface AdminAuthState {
  email: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  mode: 'supabase' | 'local';
}

interface AdminLoginProps {
  onAuthenticated: (auth: AdminAuthState) => void;
  onBack: () => void;
}

const LOCAL_SAMPLE_EMAIL = 'admin@buglab.local';
const LOCAL_SAMPLE_PASSWORD = 'demo_admin_2025';

export function AdminLogin({ onAuthenticated, onBack }: AdminLoginProps) {
  const supabaseReady = isSupabaseConfigured();
  const showDevSample = import.meta.env.DEV && !supabaseReady;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid admin email address.');
      return;
    }

    if (supabaseReady) {
      if (!password) {
        setError('Enter your Supabase account password.');
        return;
      }
      setSubmitting(true);
      const result = await signInAdminWithSupabase(trimmedEmail, password);
      setSubmitting(false);

      if ('error' in result) {
        setError(result.error);
        return;
      }

      onAuthenticated({
        email: result.email,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        expiresAt: result.expiresAt,
        mode: 'supabase',
      });
      return;
    }

    if (import.meta.env.DEV) {
      if (
        trimmedEmail.toLowerCase() !== LOCAL_SAMPLE_EMAIL ||
        password !== LOCAL_SAMPLE_PASSWORD
      ) {
        setError('Invalid sample credentials for local development.');
        return;
      }

      onAuthenticated({
        email: LOCAL_SAMPLE_EMAIL,
        mode: 'local',
      });
      return;
    }

    setError('Admin login is unavailable until Supabase environment variables are configured.');
  };

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center px-4 py-12"
      style={{
        background:
          'radial-gradient(circle at 20% 25%, #FFFFFF 0%, #F1F5F9 48%, #E2E8F0 100%)',
      }}
    >
      <div className="w-full max-w-[440px] bg-white rounded-[22px] border border-slate-200/80 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.12)] p-8 sm:p-9 animate-fade-in">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <Lock className="w-4.5 h-4.5 text-[#0F766E]" />
              <h1 className="text-[22px] font-bold tracking-tight text-slate-950">
                Admin Login
              </h1>
            </div>
            <p className="text-[13.5px] text-slate-500 mt-1">
              View tester logs, scores, and Supabase setup SQL.
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-email"
              className="block text-[12.5px] font-medium text-slate-700 mb-1.5"
            >
              Admin Email
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              placeholder="admin@company.com"
              className="w-full h-11 px-3.5 text-[14px] text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15 focus:border-[#0F766E] transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="block text-[12.5px] font-medium text-slate-700 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter your password"
                className="w-full h-11 pl-3.5 pr-10 text-[14px] text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15 focus:border-[#0F766E] transition-colors"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-[10px] bg-red-50 border border-red-200/80 text-[12.5px] text-red-700"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {showDevSample && (
            <div className="rounded-[10px] bg-slate-50 border border-slate-200 px-4 py-3 text-[12px] text-slate-600 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">Dev-only sample account</span>
                <button
                  type="button"
                  onClick={() => {
                    setEmail(LOCAL_SAMPLE_EMAIL);
                    setPassword(LOCAL_SAMPLE_PASSWORD);
                    setError(null);
                  }}
                  className="text-[12px] font-medium text-[#0F766E] hover:underline cursor-pointer"
                >
                  Fill credentials
                </button>
              </div>
              <div className="font-mono text-[12px] text-slate-700 space-y-0.5">
                <p>Email: {LOCAL_SAMPLE_EMAIL}</p>
                <p>Password: {LOCAL_SAMPLE_PASSWORD}</p>
              </div>
              <p className="text-[11.5px] text-slate-500 leading-relaxed">
                Shown only in local development before Supabase is configured. Excluded
                automatically from production deployments.
              </p>
            </div>
          )}

          {!supabaseReady && !import.meta.env.DEV && (
            <div className="rounded-[10px] bg-slate-100/90 px-4 py-3 text-[12px] leading-relaxed text-slate-600">
              Admin sign-in is disabled until{' '}
              <span className="font-mono text-slate-800">VITE_SUPABASE_URL</span> and{' '}
              <span className="font-mono text-slate-800">VITE_SUPABASE_ANON_KEY</span> are set in
              your deployment environment variables.
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (!supabaseReady && !import.meta.env.DEV)}
            className="w-full h-11 mt-1 rounded-lg bg-[#0F766E] hover:bg-[#0D625C] disabled:opacity-60 disabled:cursor-not-allowed text-white text-[14px] font-medium transition-colors cursor-pointer"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
