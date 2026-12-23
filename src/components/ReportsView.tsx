import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  Printer,
  RotateCcw,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import { ROUTE_LABELS, TOTAL_HIDDEN_BUGS } from '../data/catalog';
import { DEFECT_RULES } from '../engine/defectMatrix';
import {
  buildRemediationPlan,
  computeReportSummary,
  downloadTextFile,
  filterBugsForReport,
  generateCsvReport,
  generateMarkdownReport,
} from '../engine/reportGenerator';
import type {
  BugCategory,
  BugDifficulty,
  BugRecord,
  BugSeverity,
  BugStatus,
  ReportConfig,
  SavedReport,
  ScanRun,
  SubmissionResult,
} from '../types';

interface ReportsViewProps {
  bugs: BugRecord[];
  latestScan: ScanRun | null;
  savedReports: SavedReport[];
  submission: SubmissionResult | null;
  defaultAuthor?: string;
  onSaveReport: (report: SavedReport) => void;
  onDeleteReport: (id: string) => void;
  onSubmitAssessment: () => void;
  onResetSubmission: () => void;
}

const SEVERITY_BAR_COLOR: Record<BugSeverity, string> = {
  Critical: '#DC2626',
  High: '#D97706',
  Medium: '#2563EB',
  Low: '#64748B',
};

const TIER_COLOR: Record<BugDifficulty, string> = {
  Easy: '#059669',
  Medium: '#2563EB',
  Hard: '#D97706',
  'Super Hard': '#DC2626',
};

const CATEGORIES: BugCategory[] = [
  'Sorting & Filtering',
  'Data Integrity',
  'Cart & Pricing',
  'Promo & Discounts',
  'Form & Validation',
  'State Management',
  'Accessibility',
  'Order Flow',
];

export function ReportsView({
  bugs,
  latestScan,
  savedReports,
  submission,
  defaultAuthor = '',
  onSaveReport,
  onDeleteReport,
  onSubmitAssessment,
  onResetSubmission,
}: ReportsViewProps) {
  const [config, setConfig] = useState<ReportConfig>({
    title: 'BugLab Storefront QA Assessment Report',
    buildVersion: 'v1.0.0-qa',
    author: defaultAuthor || 'QA Candidate',
    environment: 'Browser Sandbox · Account: qa_tester',
    notes: '',
    categoryFilter: 'all',
    severityFilter: 'all',
    statusFilter: 'all',
    includePassedChecks: false,
    includeReproSteps: true,
    includeEvidence: true,
  });
  const [copied, setCopied] = useState(false);
  const [showMarkdownSource, setShowMarkdownSource] = useState(false);
  const [revealMissed, setRevealMissed] = useState(false);

  const filteredBugs = useMemo(() => filterBugsForReport(bugs, config), [bugs, config]);
  const summary = useMemo(
    () => computeReportSummary(filteredBugs, latestScan),
    [filteredBugs, latestScan],
  );
  const remediationPlan = useMemo(() => buildRemediationPlan(filteredBugs), [filteredBugs]);
  const markdown = useMemo(
    () => generateMarkdownReport(config, filteredBugs, summary, latestScan),
    [config, filteredBugs, summary, latestScan],
  );

  const fileSlug =
    config.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'qa-report';

  const handleCopyMarkdown = () => {
    navigator.clipboard?.writeText(markdown);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadMd = () => {
    downloadTextFile(`${fileSlug}.md`, markdown, 'text/markdown;charset=utf-8');
  };

  const handleDownloadJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      config,
      summary,
      submission,
      latestScan,
      bugs: filteredBugs,
      remediationPlan,
    };
    downloadTextFile(
      `${fileSlug}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
  };

  const handleDownloadCsv = () => {
    const csv = generateCsvReport(filteredBugs);
    downloadTextFile(`${fileSlug}.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleSaveSnapshot = () => {
    const snap: SavedReport = {
      id: `REP-${String(savedReports.length + 1).padStart(3, '0')}`,
      createdAt: new Date().toISOString(),
      config: { ...config },
      summary: {
        totalBugs: summary.totalBugs,
        critical: summary.critical,
        high: summary.high,
        medium: summary.medium,
        low: summary.low,
        openCount: summary.openCount,
        resolvedCount: summary.resolvedCount,
        scanPassRate: summary.scanPassRate,
        totalChecks: summary.totalChecks,
        passedChecks: summary.passedChecks,
        failedChecks: summary.failedChecks,
      },
      markdown,
      bugIds: filteredBugs.map((b) => b.id),
    };
    onSaveReport(snap);
  };

  const maxSeverity = Math.max(1, ...summary.bySeverity.map((s) => s.count));
  const maxCategory = Math.max(1, ...summary.byCategory.map((c) => c.count));
  const missedRules = submission
    ? DEFECT_RULES.filter((r) => submission.missedRuleIds.includes(r.ruleId))
    : [];

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 animate-fade-in">
      {/* Header & Exports */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6 no-print">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-slate-950">
            Reports &amp; assessment scoring
          </h1>
          <p className="text-[14.5px] text-slate-600 mt-1">
            Earn <span className="font-mono font-medium text-slate-900">1.0 pt</span> for exact complete reports, <span className="font-mono font-medium text-slate-900">0.5 pt</span> if a real bug is missing report details, out of <span className="font-mono font-medium text-slate-900">{TOTAL_HIDDEN_BUGS}.0 pts</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? 'Copied' : 'Copy MD'}
          </button>
          <button
            type="button"
            onClick={handleDownloadMd}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            MD
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            type="button"
            onClick={handleSaveSnapshot}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Snapshot
          </button>
        </div>
      </div>

      {/* Submission & Grading Banner / Results Panel */}
      {!submission ? (
        <section className="mb-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
          <div>
            <h2 className="text-[17px] font-semibold text-slate-950">
              Ready to grade your report?
            </h2>
            <p className="text-[13.5px] text-slate-600 mt-1 max-w-[62ch]">
              Submitting checks all <span className="font-mono font-medium text-slate-900">{bugs.length}</span> logged bugs against the 5 Easy, 5 Medium, 5 Hard, and 5 Super Hard defects and calculates your exact score.
            </p>
          </div>
          <button
            type="button"
            data-test="submit-assessment-button"
            onClick={onSubmitAssessment}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-[14px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Submit Assessment
          </button>
        </section>
      ) : (
        <section
          data-test="score-results-panel"
          className="mb-8 bg-white border border-slate-200 rounded-xl overflow-hidden animate-fade-in"
        >
          <div className="px-6 py-5 border-b border-slate-200 bg-teal-50/40 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[12px] font-mono text-slate-500">
                  {submission.id} · Graded {new Date(submission.submittedAt).toLocaleTimeString()}
                </p>
                <h2 className="text-[22px] font-bold tracking-tight text-slate-950">
                  Score:{' '}
                  <span className="font-mono tabular-nums text-[#0F766E]">
                    {submission.totalPoints.toFixed(1)} / {submission.maxPoints.toFixed(1)} pts
                  </span>{' '}
                  <span className="text-[15px] font-medium text-slate-500">
                    ({submission.percentage}%)
                  </span>
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={onSubmitAssessment}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Resubmit &amp; Regrade
              </button>
              <button
                type="button"
                onClick={onResetSubmission}
                className="px-3.5 py-2 text-[13px] font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>

          {/* 4-Tier Difficulty Score Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 border-b border-slate-200">
            {submission.byTier.map((tier) => (
              <div key={tier.difficulty} className="p-5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span
                    className="text-[13px] font-semibold"
                    style={{ color: TIER_COLOR[tier.difficulty] }}
                  >
                    {tier.difficulty}
                  </span>
                  <span className="font-mono tabular-nums text-[15px] font-bold text-slate-950">
                    {tier.points.toFixed(1)} / {tier.maxPoints}
                  </span>
                </div>
                <svg width="100%" height="6" className="block mb-2.5">
                  <rect x="0" y="0" width="100%" height="6" rx="3" fill="#F1F5F9" />
                  <rect
                    x="0"
                    y="0"
                    width={`${(tier.points / tier.maxPoints) * 100}%`}
                    height="6"
                    rx="3"
                    fill={TIER_COLOR[tier.difficulty]}
                  />
                </svg>
                <p className="text-[12px] text-slate-500 tabular-nums">
                  {tier.exactCount} exact · {tier.partialCount} partial · {tier.missedCount} missed
                </p>
              </div>
            ))}
          </div>

          {/* Per-Bug Verdict Summary Strip */}
          <div className="px-6 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-[13px]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
              <span className="text-emerald-700 font-medium">
                {submission.exactCount} Exact (1.0 pt)
              </span>
              <span className="text-amber-700 font-medium">
                {submission.partialCount} Partial (0.5 pt)
              </span>
              <span className="text-slate-600 font-medium">
                {submission.unmatchedCount} Unmatched (0 pt)
              </span>
              <span className="text-slate-500">
                {submission.missedCount} Undiscovered
              </span>
            </div>

            {missedRules.length > 0 && (
              <button
                type="button"
                onClick={() => setRevealMissed((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#0F766E] hover:underline no-print cursor-pointer"
              >
                {revealMissed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {revealMissed ? 'Hide missed defects' : `Reveal missed (${missedRules.length})`}
              </button>
            )}
          </div>

          {/* Per-Item Grading Breakdown */}
          {submission.items.length === 0 ? (
            <div className="px-6 py-8 text-center text-[13.5px] text-slate-500">
              No bugs were in your Bug Log when submitted (0.0 / 20.0 pts). Log defects in the Sandbox or run Auto Scanner, then click Resubmit &amp; Regrade.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/40 text-[12px] font-medium text-slate-500">
                    <th className="py-2.5 pl-6 pr-3">ID</th>
                    <th className="py-2.5 px-3">Submitted Bug</th>
                    <th className="py-2.5 px-3">Difficulty</th>
                    <th className="py-2.5 px-3">Points</th>
                    <th className="py-2.5 pl-3 pr-6">Feedback</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {submission.items.map((item) => (
                    <tr key={item.bugId}>
                      <td className="py-3 pl-6 pr-3 font-mono text-[12.5px] text-slate-500 whitespace-nowrap">
                        {item.bugId}
                      </td>
                      <td className="py-3 px-3 min-w-[210px]">
                        <p className="font-medium text-slate-900">{item.submittedTitle}</p>
                        {item.matchedTitle && item.matchedTitle !== item.submittedTitle && (
                          <p className="text-[12px] text-slate-500 mt-0.5">
                            Matched: {item.matchedTitle}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-[12.5px] font-medium">
                        {item.difficulty ? (
                          <span style={{ color: TIER_COLOR[item.difficulty] }}>
                            {item.difficulty}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums font-semibold">
                        <span
                          className={
                            item.points === 1
                              ? 'text-emerald-700'
                              : item.points === 0.5
                                ? 'text-amber-700'
                                : 'text-slate-400'
                          }
                        >
                          {item.points.toFixed(1)} pt
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-6 text-[12.5px] text-slate-600 min-w-[240px]">
                        {item.verdict === 'exact' ? (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            {item.feedback}
                          </span>
                        ) : (
                          item.feedback
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Optional Missed Defects Reveal */}
          {revealMissed && missedRules.length > 0 && (
            <div className="px-6 py-5 bg-slate-50 border-t border-slate-200">
              <h3 className="text-[13.5px] font-semibold text-slate-900 mb-3">
                Missed defects ({missedRules.length})
              </h3>
              <ul className="space-y-1.5 text-[13px] text-slate-700">
                {missedRules.map((rule) => (
                  <li key={rule.ruleId} className="flex flex-wrap items-baseline gap-2">
                    <span
                      className="text-[12px] font-semibold w-20 shrink-0"
                      style={{ color: TIER_COLOR[rule.difficulty] }}
                    >
                      {rule.difficulty}
                    </span>
                    <span className="font-medium text-slate-900">{rule.bugTitle}</span>
                    <span className="text-[12px] font-mono text-slate-500">
                      ({ROUTE_LABELS[rule.route] || rule.route})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Report Builder & Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 space-y-5 no-print">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-[15px] font-semibold text-slate-950">Report settings</h2>

            <div>
              <label className="block text-[12px] font-medium text-slate-600 mb-1">
                Report Title
              </label>
              <input
                type="text"
                value={config.title}
                onChange={(e) => setConfig((prev) => ({ ...prev, title: e.target.value }))}
                className="w-full h-9 px-3 text-[13px] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium text-slate-600 mb-1">
                  Build / Version
                </label>
                <input
                  type="text"
                  value={config.buildVersion}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, buildVersion: e.target.value }))
                  }
                  className="w-full h-9 px-3 text-[12.5px] font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium text-slate-600 mb-1">
                  Prepared By
                </label>
                <input
                  type="text"
                  value={config.author}
                  onChange={(e) => setConfig((prev) => ({ ...prev, author: e.target.value }))}
                  className="w-full h-9 px-3 text-[13px] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-600 mb-1">
                Environment
              </label>
              <input
                type="text"
                value={config.environment}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, environment: e.target.value }))
                }
                className="w-full h-9 px-3 text-[13px] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={config.categoryFilter}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    categoryFilter: e.target.value as BugCategory | 'all',
                  }))
                }
                className="h-9 px-2 text-[12px] border border-slate-200 rounded-lg bg-slate-50 cursor-pointer"
              >
                <option value="all">Cat: All</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={config.severityFilter}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    severityFilter: e.target.value as BugSeverity | 'all',
                  }))
                }
                className="h-9 px-2 text-[12px] border border-slate-200 rounded-lg bg-slate-50 cursor-pointer"
              >
                <option value="all">Sev: All</option>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>

              <select
                value={config.statusFilter}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    statusFilter: e.target.value as BugStatus | 'all',
                  }))
                }
                className="h-9 px-2 text-[12px] border border-slate-200 rounded-lg bg-slate-50 cursor-pointer"
              >
                <option value="all">Status: All</option>
                <option value="Open">Open</option>
                <option value="Confirmed">Confirmed</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-600 mb-1">
                Executive Notes
              </label>
              <textarea
                rows={3}
                value={config.notes}
                onChange={(e) => setConfig((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Optional release risk notes or QA sign-off summary..."
                className="w-full p-2.5 text-[13px] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E] resize-none"
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100 text-[13px] text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.includeReproSteps}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, includeReproSteps: e.target.checked }))
                  }
                  className="accent-[#0F766E]"
                />
                Include reproduction steps
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.includeEvidence}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, includeEvidence: e.target.checked }))
                  }
                  className="accent-[#0F766E]"
                />
                Include diagnostic evidence
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.includePassedChecks}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, includePassedChecks: e.target.checked }))
                  }
                  className="accent-[#0F766E]"
                />
                Include passed controls in matrix
              </label>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="text-[15px] font-semibold text-slate-950 mb-3">
              Saved snapshots ({savedReports.length})
            </h2>
            {savedReports.length === 0 ? (
              <p className="text-[13px] text-slate-500">
                Save a snapshot to keep an archived copy of this report in local storage.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {savedReports.map((snap) => (
                  <div key={snap.id} className="py-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-slate-900 truncate">
                        {snap.config.title}
                      </p>
                      <p className="text-[12px] text-slate-500 font-mono tabular-nums mt-0.5">
                        {snap.id} · {snap.summary.totalBugs} bugs ·{' '}
                        {new Date(snap.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Download Markdown"
                        onClick={() =>
                          downloadTextFile(
                            `${snap.id.toLowerCase()}.md`,
                            snap.markdown,
                            'text/markdown;charset=utf-8',
                          )
                        }
                        className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Delete snapshot"
                        onClick={() => onDeleteReport(snap.id)}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        <article className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden print-full">
          <div className="px-7 py-4 border-b border-slate-200 flex items-center justify-between gap-4 no-print bg-slate-50/60">
            <span className="text-[12.5px] font-medium text-slate-600">
              Live report preview
            </span>
            <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setShowMarkdownSource(false)}
                className={`px-3 py-1 text-[12px] font-medium rounded-md cursor-pointer ${
                  !showMarkdownSource ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
                }`}
              >
                Formatted
              </button>
              <button
                type="button"
                onClick={() => setShowMarkdownSource(true)}
                className={`px-3 py-1 text-[12px] font-medium rounded-md cursor-pointer ${
                  showMarkdownSource ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600'
                }`}
              >
                Raw Markdown
              </button>
            </div>
          </div>

          {showMarkdownSource ? (
            <pre className="p-7 text-[12.5px] font-mono leading-relaxed text-slate-800 whitespace-pre-wrap overflow-x-auto bg-slate-50/40">
              {markdown}
            </pre>
          ) : (
            <div className="p-7 sm:p-9 space-y-8">
              <header className="pb-6 border-b border-slate-200">
                <h2 className="text-[26px] font-bold tracking-tight text-slate-950">
                  {config.title}
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-500 mt-2">
                  <span>{config.buildVersion}</span>
                  <span aria-hidden="true">·</span>
                  <span>Prepared by {config.author}</span>
                  <span aria-hidden="true">·</span>
                  <span>{config.environment}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {new Date().toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </div>
                {config.notes.trim() && (
                  <p className="text-[14px] text-slate-700 mt-4 leading-relaxed">
                    {config.notes}
                  </p>
                )}
              </header>

              <section className="grid grid-cols-2 sm:grid-cols-4 gap-6 print-break-inside-avoid">
                <div>
                  <p className="text-[12px] text-slate-500">Challenge coverage</p>
                  <p className="text-[28px] font-bold font-mono tabular-nums text-slate-950 mt-0.5">
                    {summary.hiddenDiscoveredCount}
                    <span className="text-[16px] text-slate-400 font-normal">
                      /{TOTAL_HIDDEN_BUGS}
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-slate-500">Critical / High</p>
                  <p className="text-[28px] font-bold font-mono tabular-nums text-red-700 mt-0.5">
                    {summary.critical + summary.high}
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-slate-500">Open vs Resolved</p>
                  <p className="text-[28px] font-bold font-mono tabular-nums text-slate-950 mt-0.5">
                    {summary.openCount}
                    <span className="text-[16px] text-slate-400 font-normal">
                      /{summary.resolvedCount}
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-[12px] text-slate-500">Scan pass rate</p>
                  <p className="text-[28px] font-bold font-mono tabular-nums text-[#0F766E] mt-0.5">
                    {summary.scanPassRate !== null ? `${summary.scanPassRate}%` : '—'}
                  </p>
                </div>
              </section>

              <section className="grid grid-cols-1 sm:grid-cols-2 gap-8 py-6 border-y border-slate-200 print-break-inside-avoid">
                <div>
                  <h3 className="text-[14px] font-semibold text-slate-950 mb-4">
                    Severity breakdown
                  </h3>
                  <div className="space-y-3">
                    {summary.bySeverity.map((row) => (
                      <div key={row.severity}>
                        <div className="flex justify-between text-[12.5px] mb-1">
                          <span className="font-medium text-slate-700">{row.severity}</span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {row.count}
                          </span>
                        </div>
                        <svg width="100%" height="8" className="block">
                          <rect x="0" y="0" width="100%" height="8" rx="4" fill="#F1F5F9" />
                          <rect
                            x="0"
                            y="0"
                            width={`${(row.count / maxSeverity) * 100}%`}
                            height="8"
                            rx="4"
                            fill={SEVERITY_BAR_COLOR[row.severity]}
                          />
                        </svg>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-[14px] font-semibold text-slate-950 mb-4">
                    Defects by category
                  </h3>
                  {summary.byCategory.length === 0 ? (
                    <p className="text-[13px] text-slate-500">
                      Log defects or run the Auto Scanner to populate category distribution.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {summary.byCategory.map((row) => (
                        <div key={row.category}>
                          <div className="flex justify-between text-[12.5px] mb-1">
                            <span className="text-slate-700 font-medium truncate pr-2">
                              {row.category}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500">
                              {row.count}
                            </span>
                          </div>
                          <svg width="100%" height="8" className="block">
                            <rect x="0" y="0" width="100%" height="8" rx="4" fill="#F1F5F9" />
                            <rect
                              x="0"
                              y="0"
                              width={`${(row.count / maxCategory) * 100}%`}
                              height="8"
                              rx="4"
                              fill="#0F766E"
                            />
                          </svg>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              <section>
                <h3 className="text-[16px] font-semibold text-slate-950 mb-4">
                  Detailed defect catalog ({filteredBugs.length})
                </h3>
                {filteredBugs.length === 0 ? (
                  <p className="text-[14px] text-slate-500">
                    No defects logged yet matching the active report filters.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {filteredBugs.map((bug) => (
                      <div key={bug.id} className="py-5 first:pt-0 print-break-inside-avoid">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h4 className="text-[15px] font-semibold text-slate-950">
                            <span className="font-mono text-[13px] text-slate-500 mr-2">
                              {bug.id}
                            </span>
                            {bug.title}
                          </h4>
                          <span
                            className={`text-[12.5px] font-semibold ${
                              bug.severity === 'Critical'
                                ? 'text-red-700'
                                : bug.severity === 'High'
                                  ? 'text-amber-700'
                                  : bug.severity === 'Medium'
                                    ? 'text-blue-700'
                                    : 'text-slate-600'
                            }`}
                          >
                            {bug.severity} · {bug.status}
                          </span>
                        </div>

                        <p className="text-[12.5px] text-slate-500 mt-1 font-mono">
                          {bug.category} · {ROUTE_LABELS[bug.route] || bug.route}
                          {bug.selector ? ` · ${bug.selector}` : ''}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3 text-[13px]">
                          <div>
                            <span className="font-medium text-slate-700">Expected: </span>
                            <span className="text-slate-600">{bug.expected}</span>
                          </div>
                          <div>
                            <span className="font-medium text-slate-700">Actual: </span>
                            <span className="text-slate-800">{bug.actual}</span>
                          </div>
                        </div>

                        {config.includeReproSteps && bug.stepsToReproduce.length > 0 && (
                          <ol className="mt-3 pl-5 list-decimal space-y-1 text-[13px] text-slate-600">
                            {bug.stepsToReproduce.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ol>
                        )}

                        {config.includeEvidence && bug.evidence.trim() && (
                          <p className="mt-3 text-[12px] font-mono text-slate-600 bg-slate-50 px-3 py-2 rounded-md">
                            {bug.evidence}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {remediationPlan.length > 0 && (
                <section className="pt-6 border-t border-slate-200 print-break-inside-avoid">
                  <h3 className="text-[16px] font-semibold text-slate-950 mb-4">
                    Recommended remediation plan
                  </h3>
                  <div className="space-y-4">
                    {remediationPlan.map((group) => (
                      <div key={group.phase}>
                        <p className="text-[13.5px] font-semibold text-slate-900">
                          {group.phase}
                        </p>
                        <p className="text-[13px] text-slate-500 mt-0.5 mb-2">{group.title}</p>
                        <ul className="space-y-1 text-[13px] text-slate-700">
                          {group.items.map((item) => (
                            <li key={item.id}>
                              <span className="font-mono text-[12px] text-slate-500 mr-2">
                                {item.id}
                              </span>
                              {item.title}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
