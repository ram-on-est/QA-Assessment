import { useState } from 'react';
import { AlertCircle, ArrowRight, ChevronDown, ChevronUp, Eye, EyeOff } from 'lucide-react';
import {
  DEMO_PASSWORD,
  QA_PROBE_AREAS,
  SANDBOX_USERNAME,
  TOTAL_HIDDEN_BUGS,
} from '../data/catalog';
import type { PersonaId } from '../types';

interface SandboxLoginProps {
  onLogin: (personaId: PersonaId) => void;
  onLogAuthError: (username: string, message: string, durationMs: number) => void;
  onOpenBugLog: () => void;
  bugsFoundCount: number;
  candidateName?: string;
}

export function SandboxLogin({
  onLogin,
  onLogAuthError,
  onOpenBugLog,
  bugsFoundCount,
  candidateName,
}: SandboxLoginProps) {
  const [username, setUsername] = useState(SANDBOX_USERNAME);
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showChecklist, setShowChecklist] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanUser = username.trim();

    if (!cleanUser) {
      const msg = 'Username is required.';
      setError(msg);
      onLogAuthError('', msg, 18);
      return;
    }

    if (!password) {
      const msg = 'Password is required.';
      setError(msg);
      onLogAuthError(cleanUser, msg, 19);
      return;
    }

    if (cleanUser !== SANDBOX_USERNAME || password !== DEMO_PASSWORD) {
      const msg = `Invalid credentials. Sign in with "${SANDBOX_USERNAME}" and "${DEMO_PASSWORD}".`;
      setError(msg);
      onLogAuthError(cleanUser, msg, 28);
      return;
    }

    onLogin('qa_tester');
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-10 sm:py-14 animate-fade-in">
      <div className="max-w-2xl mb-10">
        <p className="text-[13px] font-medium text-[#0F766E] mb-2">
          {candidateName
            ? `QA Bug Hunt · ${candidateName}`
            : 'QA Bug Hunt'}
        </p>
        <h1 className="text-[clamp(2rem,3.5vw,2.8rem)] font-bold tracking-tight text-slate-950 leading-[1.12]">
          One storefront account. Twenty hidden defects to uncover.
        </h1>
        <p className="text-[15.5px] text-slate-600 mt-3 leading-relaxed max-w-[60ch]">
          There are no obvious crashes or neon warnings here. Probe edge cases, cross-check numbers, inspect DevTools, and test multi-step flows to catch subtle regressions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Single User Sign In */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-7 sm:p-8 flex flex-col justify-between">
          <div>
            <h2 className="text-[19px] font-semibold text-slate-950 mb-1">
              Sandbox sign in
            </h2>
            <p className="text-[13.5px] text-slate-500 mb-6">
              Single QA account containing all {TOTAL_HIDDEN_BUGS} planted defects.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="sandbox-username"
                  className="block text-[13px] font-medium text-slate-700 mb-1.5"
                >
                  Username
                </label>
                <input
                  id="sandbox-username"
                  data-test="username"
                  type="text"
                  autoComplete="off"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError(null);
                  }}
                  className="w-full h-11 px-3.5 text-[14px] font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/15 focus:border-[#0F766E] transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="sandbox-password"
                  className="block text-[13px] font-medium text-slate-700 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="sandbox-password"
                    data-test="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    className="w-full h-11 pl-3.5 pr-10 text-[14px] font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/15 focus:border-[#0F766E] transition-colors"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  data-test="error"
                  className="flex items-start gap-2.5 px-3.5 py-3 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                data-test="login-button"
                className="w-full h-11 mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F766E] hover:bg-[#0D625C] text-white text-[14px] font-medium transition-colors cursor-pointer"
              >
                Enter Sandbox
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          <div className="pt-6 mt-6 border-t border-slate-100 flex items-center justify-between gap-4 text-[12.5px] text-slate-500">
            <span>
              Credentials: <code className="font-mono text-slate-800">{SANDBOX_USERNAME}</code> /{' '}
              <code className="font-mono text-slate-800">{DEMO_PASSWORD}</code>
            </span>
          </div>
        </section>

        {/* Right: Challenge Brief & Optional Probe Areas */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-7 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <h2 className="text-[18px] font-semibold text-slate-950">
                  Assessment brief
                </h2>
                <p className="text-[13px] text-slate-500 mt-0.5">
                  Explore carefully — every defect requires deliberate testing to expose.
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[12px] text-slate-500">Logged</p>
                <p className="font-mono tabular-nums text-[22px] font-bold text-slate-950 leading-tight">
                  {bugsFoundCount} / {TOTAL_HIDDEN_BUGS}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 py-6 border-b border-slate-100">
              <div>
                <p className="text-[12px] text-slate-500">Easy</p>
                <p className="text-[20px] font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                  5
                </p>
              </div>
              <div>
                <p className="text-[12px] text-slate-500">Medium</p>
                <p className="text-[20px] font-bold font-mono tabular-nums text-blue-700 mt-0.5">
                  5
                </p>
              </div>
              <div>
                <p className="text-[12px] text-slate-500">Hard</p>
                <p className="text-[20px] font-bold font-mono tabular-nums text-amber-700 mt-0.5">
                  5
                </p>
              </div>
              <div>
                <p className="text-[12px] text-slate-500">Super Hard</p>
                <p className="text-[20px] font-bold font-mono tabular-nums text-red-700 mt-0.5">
                  5
                </p>
              </div>
            </div>

            <div className="py-4 border-b border-slate-100 text-[13px] text-slate-600 leading-relaxed">
              <span className="font-semibold text-slate-900">Scoring:</span>{' '}
              <span className="font-mono font-medium text-slate-900">1.0 pt</span> for a real bug with a complete, accurate report ·{' '}
              <span className="font-mono font-medium text-slate-900">0.5 pt</span> if the bug is found but report details are missing ·{' '}
              <span className="font-mono font-medium text-slate-900">0 pts</span> if unmatched. Promo code:{' '}
              <code className="font-mono text-slate-900">SAVE10</code> · Tax: <span className="font-mono">8%</span>.
            </div>

            <div className="mt-5">
              <button
                type="button"
                onClick={() => setShowChecklist((prev) => !prev)}
                className="w-full flex items-center justify-between py-2.5 text-[13.5px] font-medium text-slate-800 hover:text-slate-950 cursor-pointer"
              >
                <span>Optional testing focus areas (no spoilers)</span>
                {showChecklist ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>

              {showChecklist && (
                <ol className="mt-2 pl-5 list-decimal space-y-1.5 text-[13px] text-slate-600 leading-relaxed animate-fade-in">
                  {QA_PROBE_AREAS.map((hint, idx) => (
                    <li key={idx}>{hint}</li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <p className="text-[13px] text-slate-500 max-w-[40ch]">
              Log each bug you find manually in the Bug Log, then submit your report to receive your score.
            </p>
            <button
              type="button"
              onClick={onOpenBugLog}
              className="px-4 py-2 text-[13px] font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Bug Log
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
