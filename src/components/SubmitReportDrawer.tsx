import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Download, RotateCcw, Send, X } from 'lucide-react';
import { TOTAL_HIDDEN_BUGS } from '../data/catalog';
import { downloadTextFile } from '../engine/reportGenerator';
import type { BugDifficulty, BugRecord, SubmissionResult } from '../types';

interface SubmitReportDrawerProps {
  open: boolean;
  bugs: BugRecord[];
  candidateName: string;
  candidateEmail: string;
  submission: SubmissionResult | null;
  openToResults?: boolean;
  onClose: () => void;
  onConfirmSubmit: (note: string) => void;
  onReturnAssess: () => void;
}

const TIER_COLOR: Record<BugDifficulty, string> = {
  Easy: '#059669',
  Medium: '#2563EB',
  Hard: '#D97706',
  'Super Hard': '#DC2626',
};

export function SubmitReportDrawer({
  open,
  bugs,
  candidateName,
  candidateEmail,
  submission,
  openToResults = false,
  onClose,
  onConfirmSubmit,
  onReturnAssess,
}: SubmitReportDrawerProps) {
  const [note, setNote] = useState('');
  const [viewMode, setViewMode] = useState<'confirm' | 'results'>('confirm');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setIsSubmitting(false);
      setViewMode(openToResults && submission ? 'results' : 'confirm');
    }
  }, [open, openToResults, submission]);

  if (!open) return null;

  const showingResults = Boolean(submission && viewMode === 'results');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    onConfirmSubmit(note.trim());
    setViewMode('results');
    window.setTimeout(() => setIsSubmitting(false), 600);
  };

  const handleDownloadReceipt = () => {
    if (!submission) return;
    const lines = [
      `# BugLab QA Submission Receipt (${submission.id})`,
      '',
      `**Candidate:** ${candidateName} (${candidateEmail})`,
      `**Submitted:** ${new Date(submission.submittedAt).toLocaleString()}`,
      `**Final Score:** ${submission.totalPoints.toFixed(1)} / ${submission.maxPoints.toFixed(1)} pts (${submission.percentage}%)`,
      '',
      '## Difficulty Breakdown',
      ...submission.byTier.map(
        (t) =>
          `- **${t.difficulty}:** ${t.points.toFixed(1)} / ${t.maxPoints} pts (${t.exactCount} exact, ${t.partialCount} partial, ${t.missedCount} missed)`,
      ),
      '',
      '## Graded Findings',
      ...submission.items.map(
        (item) =>
          `- **${item.bugId}** (${item.points.toFixed(1)} pt) — ${item.submittedTitle}: ${item.feedback}`,
      ),
      note.trim() ? `\n## Candidate Note\n${note.trim()}` : '',
    ];
    downloadTextFile(
      `buglab-score-${submission.id.toLowerCase()}.md`,
      lines.join('\n'),
      'text/markdown;charset=utf-8',
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/35 backdrop-blur-[2px] overflow-hidden"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Submit QA Report"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[680px] max-h-[88vh] bg-white border border-slate-200 rounded-2xl shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] flex flex-col overflow-hidden animate-slide-to-center"
      >
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-[12px] font-mono text-slate-500">
              {showingResults && submission
                ? `${submission.id} · ${submission.autoSubmitted ? 'Time expired · Auto-submitted' : 'Graded'}`
                : 'Assessment Submission'}
            </p>
            <h2 className="text-[19px] font-bold tracking-tight text-slate-950 mt-0.5">
              {showingResults ? 'Your assessment score' : 'Submit your bug report'}
            </h2>
          </div>

          <button
            type="button"
            aria-label="Close submission drawer"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {!showingResults ? (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 px-4 rounded-xl bg-slate-50 border border-slate-200/80">
              <div>
                <p className="text-[12px] text-slate-500">Bugs logged</p>
                <p className="text-[22px] font-bold font-mono tabular-nums text-slate-950 mt-0.5">
                  {bugs.length}
                  <span className="text-[14px] text-slate-400 font-normal">
                    /{TOTAL_HIDDEN_BUGS}
                  </span>
                </p>
              </div>
              <div>
                <p className="text-[12px] text-slate-500">Exact match</p>
                <p className="text-[15px] font-mono font-semibold text-emerald-700 mt-1.5">
                  1.0 pt
                </p>
              </div>
              <div>
                <p className="text-[12px] text-slate-500">Missing details</p>
                <p className="text-[15px] font-mono font-semibold text-amber-700 mt-1.5">
                  0.5 pt
                </p>
              </div>
              <div>
                <p className="text-[12px] text-slate-500">Unmatched</p>
                <p className="text-[15px] font-mono font-semibold text-slate-500 mt-1.5">
                  0.0 pt
                </p>
              </div>
            </div>

            <div className="text-[13.5px] text-slate-600 leading-relaxed space-y-1.5">
              <p className="font-medium text-slate-900">
                Before submitting, verify each logged bug includes:
              </p>
              <ul className="pl-5 list-disc space-y-1 text-[13px] text-slate-600">
                <li>Clear bug title and accurate Severity / Affected Route</li>
                <li>Both Expected Result and Actual Result</li>
                <li>At least 2 concrete Steps to Reproduce</li>
                <li>Diagnostic evidence or DOM selector</li>
              </ul>
            </div>

            {bugs.length > 0 && (
              <div>
                <p className="text-[12.5px] font-medium text-slate-700 mb-2">
                  Included findings ({bugs.length})
                </p>
                <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {bugs.map((bug) => (
                    <div
                      key={bug.id}
                      className="px-3.5 py-2 flex items-center justify-between gap-3 text-[13px]"
                    >
                      <span className="truncate text-slate-900">
                        <span className="font-mono text-[12px] text-slate-500 mr-2">
                          {bug.id}
                        </span>
                        {bug.title}
                      </span>
                      <span className="text-[12px] text-slate-500 whitespace-nowrap shrink-0">
                        {bug.severity}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="submission-note"
                className="block text-[12.5px] font-medium text-slate-700 mb-1.5"
              >
                Optional summary note for assessor
              </label>
              <textarea
                id="submission-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Any testing approach notes, environment observations, or blockers..."
                className="w-full p-3 text-[13px] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E] resize-none"
              />
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              {submission && (
                <button
                  type="button"
                  onClick={() => setViewMode('results')}
                  className="text-[13px] font-medium text-[#0F766E] hover:underline cursor-pointer"
                >
                  View previous score ({submission.totalPoints.toFixed(1)} pts)
                </button>
              )}
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-[13.5px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  data-test="confirm-submit-report"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-[13.5px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {isSubmitting ? 'Submitting...' : 'Confirm & Submit'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          submission && (
            <div className="flex-1 overflow-y-auto flex flex-col">
              {/* Total Score Banner */}
              <div className="px-6 py-5 bg-teal-50/50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                    <Award className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-[12.5px] text-slate-600">{candidateName}</p>
                    <p
                      data-test="drawer-final-score"
                      className="text-[26px] font-bold font-mono tabular-nums text-slate-950 leading-tight"
                    >
                      {submission.totalPoints.toFixed(1)} / {submission.maxPoints.toFixed(1)} pts
                      <span className="ml-2 text-[14px] font-sans font-medium text-slate-500">
                        ({submission.percentage}%)
                      </span>
                    </p>
                  </div>
                </div>
                <div className="text-right text-[12.5px] text-slate-600 tabular-nums space-y-0.5">
                  <p className="text-emerald-700 font-medium">
                    {submission.exactCount} exact · 1.0 pt
                  </p>
                  <p className="text-amber-700 font-medium">
                    {submission.partialCount} partial · 0.5 pt
                  </p>
                  <p className="text-slate-500">
                    {submission.missedCount} undiscovered
                  </p>
                </div>
              </div>

              {/* 4-Tier Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 border-b border-slate-200">
                {submission.byTier.map((tier) => (
                  <div key={tier.difficulty} className="p-4">
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span
                        className="text-[12px] font-semibold"
                        style={{ color: TIER_COLOR[tier.difficulty] }}
                      >
                        {tier.difficulty}
                      </span>
                      <span className="font-mono tabular-nums text-[13px] font-bold text-slate-950">
                        {tier.points.toFixed(1)}/{tier.maxPoints}
                      </span>
                    </div>
                    <svg width="100%" height="5" className="block">
                      <rect x="0" y="0" width="100%" height="5" rx="2.5" fill="#F1F5F9" />
                      <rect
                        x="0"
                        y="0"
                        width={`${(tier.points / tier.maxPoints) * 100}%`}
                        height="5"
                        rx="2.5"
                        fill={TIER_COLOR[tier.difficulty]}
                      />
                    </svg>
                  </div>
                ))}
              </div>

              {/* Graded Items List */}
              <div className="flex-1 divide-y divide-slate-100">
                {submission.items.length === 0 ? (
                  <div className="px-6 py-10 text-center text-[13.5px] text-slate-500">
                    No bugs were submitted yet (0.0 / 20.0 pts). Close this drawer to explore the storefront and log defects.
                  </div>
                ) : (
                  submission.items.map((item) => (
                    <div key={item.bugId} className="px-6 py-3.5 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono text-[12px] text-slate-400">
                            {item.bugId}
                          </span>
                          <span className="text-[13.5px] font-medium text-slate-950">
                            {item.submittedTitle}
                          </span>
                          {item.difficulty && (
                            <span
                              className="text-[11.5px] font-semibold"
                              style={{ color: TIER_COLOR[item.difficulty] }}
                            >
                              · {item.difficulty}
                            </span>
                          )}
                        </div>
                        <p className="text-[12.5px] text-slate-600 mt-1 flex items-start gap-1.5">
                          {item.verdict === 'exact' && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          )}
                          <span>{item.feedback}</span>
                        </p>
                      </div>
                      <span
                        className={`font-mono tabular-nums text-[13px] font-semibold whitespace-nowrap shrink-0 ${
                          item.points === 1
                            ? 'text-emerald-700'
                            : item.points === 0.5
                              ? 'text-amber-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {item.points.toFixed(1)} pt
                      </span>
                    </div>
                  ))
                )}
              </div>

              {/* Footer Actions */}
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadReceipt}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Score Receipt
                </button>
                <div className="flex items-center gap-2">
                  {!submission.autoSubmitted && (
                    <button
                      type="button"
                      onClick={() => setViewMode('confirm')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Revise &amp; Resubmit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onReturnAssess}
                    className="px-4 py-2 text-[13px] font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    Finish
                  </button>
                </div>
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
