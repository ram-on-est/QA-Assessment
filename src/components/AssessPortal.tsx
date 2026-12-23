import { useState } from 'react';
import { ArrowLeft, AlertCircle, ShieldCheck } from 'lucide-react';

interface CandidateSession {
  fullName: string;
  email: string;
  track: string;
  batchCode: string;
  startedAt: string;
  role: 'candidate' | 'assessor';
}

interface AssessPortalProps {
  onEnterQA: (session: CandidateSession) => void;
  onEnterAssessor: (session: CandidateSession) => void;
  onOpenAdmin?: () => void;
  initialFullName?: string;
  initialEmail?: string;
  initialTrack?: string;
}

const TRACK_OPTIONS = ['QA Testing & Automation'];

export function AssessPortal({
  onEnterQA,
  onEnterAssessor,
  onOpenAdmin,
  initialFullName = '',
  initialEmail = '',
  initialTrack = 'QA Testing & Automation',
}: AssessPortalProps) {
  const [mode, setMode] = useState<'candidate' | 'assessor'>('candidate');
  const [fullName, setFullName] = useState(initialFullName);
  const [email, setEmail] = useState(initialEmail);
  const [track, setTrack] = useState(initialTrack);
  const [batchCode, setBatchCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [assessorEmail, setAssessorEmail] = useState('');
  const [assessorCode, setAssessorCode] = useState('');
  const [assessorError, setAssessorError] = useState<string | null>(null);

  const handleCandidateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const normalizedCode = batchCode.trim().toUpperCase();

    if (batchCode.trim().toLowerCase() === '/admin' && onOpenAdmin) {
      setBatchCode('');
      onOpenAdmin();
      return;
    }

    if (!trimmedName) {
      setError('Please enter your full name to continue.');
      return;
    }

    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!normalizedCode) {
      setError('Please enter your batch access code. Use "QA" to launch the bug testing platform.');
      return;
    }

    if (normalizedCode === 'QA') {
      onEnterQA({
        fullName: trimmedName,
        email: trimmedEmail,
        track,
        batchCode: 'QA',
        startedAt: new Date().toISOString(),
        role: 'candidate',
      });
      return;
    }

    setError(
      `Batch code "${batchCode.trim()}" is not linked to this track. Enter "QA" to transfer to the QA bug testing platform.`,
    );
  };

  const handleAssessorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAssessorError(null);

    const normalized = assessorCode.trim().toUpperCase();
    if (normalized && normalized !== 'QA' && normalized !== 'ASSESSOR') {
      setAssessorError('Enter "QA" or leave blank for assessor preview access.');
      return;
    }

    onEnterAssessor({
      fullName: assessorEmail.trim() ? assessorEmail.split('@')[0] : 'QA Assessor',
      email: assessorEmail.trim() || 'assessor@buglab.local',
      track: 'QA Review & Reports',
      batchCode: normalized || 'QA',
      startedAt: new Date().toISOString(),
      role: 'assessor',
    });
  };

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center px-4 py-12"
      style={{
        background:
          'radial-gradient(circle at 20% 25%, #FFFFFF 0%, #F1F5F9 48%, #E2E8F0 100%)',
      }}
    >
      <div className="w-full max-w-[490px] bg-white rounded-[22px] border border-slate-200/80 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.12)] p-8 sm:p-9 animate-fade-in">
        {mode === 'candidate' ? (
          <>
            <div className="flex items-start justify-between gap-4 mb-7">
              <div>
                <h1 className="text-[24px] font-bold tracking-tight text-slate-950 leading-tight">
                  Assess
                </h1>
                <p className="text-[13.5px] text-slate-500 mt-1">
                  QA Internship Technical Assessment (55 Mins)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode('assessor');
                  setError(null);
                }}
                className="px-3.5 py-1.5 text-[12.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-full hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Assessor Login
              </button>
            </div>

            <form onSubmit={handleCandidateSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="assess-full-name"
                  className="block text-[12.5px] font-medium text-slate-700 mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="assess-full-name"
                  data-test="assess-full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Juan Dela Cruz"
                  className="w-full h-11 px-3.5 text-[14px] text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="assess-email"
                  className="block text-[12.5px] font-medium text-slate-700 mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="assess-email"
                  data-test="assess-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="juan@university.edu.ph"
                  className="w-full h-11 px-3.5 text-[14px] text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="assess-track"
                    className="block text-[12.5px] font-medium text-slate-700 mb-1.5"
                  >
                    Preferred Track
                  </label>
                  <select
                    id="assess-track"
                    data-test="assess-track"
                    value={track}
                    onChange={(e) => setTrack(e.target.value)}
                    className="w-full h-11 px-3 text-[13.5px] text-slate-900 bg-white border border-slate-200 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition-colors cursor-pointer"
                  >
                    {TRACK_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="assess-batch-code"
                    className="block text-[12.5px] font-medium text-slate-700 mb-1.5"
                  >
                    Batch Access Code
                  </label>
                  <input
                    id="assess-batch-code"
                    data-test="assess-batch-code"
                    type="text"
                    value={batchCode}
                    onChange={(e) => {
                      setBatchCode(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Ask your assessor"
                    className="w-full h-11 px-3.5 text-[14px] text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition-colors"
                  />
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  data-test="assess-error"
                  className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-[10px] bg-red-50 border border-red-200/80 text-[12.5px] text-red-700"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="rounded-[10px] bg-slate-100/90 px-4 py-3 text-[12.5px] leading-relaxed text-slate-600 mt-1">
                <span className="font-semibold text-slate-800">Rules:</span> 55-minute timer (late
                submissions are flagged). DevTools &amp; official docs are allowed. External paste
                into the editor and AI tools are prohibited.
              </div>

              <button
                type="submit"
                data-test="start-assessment-button"
                className="w-full h-11 mt-2 rounded-full bg-[#18181B] hover:bg-slate-800 active:scale-[0.99] text-white text-[14px] font-medium transition-all cursor-pointer"
              >
                Start Assessment
              </button>

              <p className="text-center text-[12px] text-slate-400 pt-1">
                Enter batch code{' '}
                <button
                  type="button"
                  onClick={() => {
                    setBatchCode('QA');
                    setTrack('QA Testing & Automation');
                    setError(null);
                  }}
                  className="font-mono font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900 cursor-pointer"
                >
                  QA
                </button>{' '}
                to transfer to the BugLab QA Testing Platform.
              </p>
            </form>
          </>
        ) : (
          <>
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-teal-700" />
                  <h1 className="text-[22px] font-bold tracking-tight text-slate-950">
                    Assessor Access
                  </h1>
                </div>
                <p className="text-[13.5px] text-slate-500 mt-1">
                  Open the Bug Log and automated QA reports dashboard.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode('candidate');
                  setAssessorError(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-slate-600 bg-white border border-slate-200 rounded-full hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            </div>

            <form onSubmit={handleAssessorSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="assessor-email"
                  className="block text-[12.5px] font-medium text-slate-700 mb-1.5"
                >
                  Assessor Email
                </label>
                <input
                  id="assessor-email"
                  type="email"
                  value={assessorEmail}
                  onChange={(e) => setAssessorEmail(e.target.value)}
                  placeholder="assessor@company.com"
                  className="w-full h-11 px-3.5 text-[14px] text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="assessor-code"
                  className="block text-[12.5px] font-medium text-slate-700 mb-1.5"
                >
                  Access Code
                </label>
                <input
                  id="assessor-code"
                  type="text"
                  value={assessorCode}
                  onChange={(e) => {
                    setAssessorCode(e.target.value);
                    if (assessorError) setAssessorError(null);
                  }}
                  placeholder="QA"
                  className="w-full h-11 px-3.5 text-[14px] text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200 rounded-[10px] focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 transition-colors"
                />
              </div>

              {assessorError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-[10px] bg-red-50 border border-red-200/80 text-[12.5px] text-red-700"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{assessorError}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full h-11 mt-2 rounded-full bg-[#18181B] hover:bg-slate-800 active:scale-[0.99] text-white text-[14px] font-medium transition-all cursor-pointer"
              >
                Open Assessor View
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export type { CandidateSession };
