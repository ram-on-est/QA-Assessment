import { useEffect, useState } from 'react';
import { Trash2, X, ExternalLink, Copy, Check } from 'lucide-react';
import { ROUTE_LABELS, SANDBOX_USERNAME } from '../data/catalog';
import type {
  BugCategory,
  BugRecord,
  BugSeverity,
  BugStatus,
  PersonaId,
  SandboxRoute,
} from '../types';

interface BugDrawerProps {
  open: boolean;
  mode: 'create' | 'edit';
  bug?: BugRecord | null;
  draftDefaults?: Partial<{
    persona: PersonaId;
    route: SandboxRoute;
    selector: string;
    evidence: string;
    stepsToReproduce: string[];
    title: string;
    severity: BugSeverity;
    category: BugCategory;
    expected: string;
    actual: string;
  }>;
  onClose: () => void;
  onSave: (
    payload: Omit<BugRecord, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => void;
  onDelete?: (id: string) => void;
  onReproduce?: (route: SandboxRoute) => void;
}

const SEVERITIES: BugSeverity[] = ['Critical', 'High', 'Medium', 'Low'];
const STATUSES: BugStatus[] = ['Open', 'Confirmed', 'In Progress', 'Resolved'];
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

export function BugDrawer({
  open,
  mode,
  bug,
  draftDefaults,
  onClose,
  onSave,
  onDelete,
  onReproduce,
}: BugDrawerProps) {
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState<BugSeverity>('High');
  const [status, setStatus] = useState<BugStatus>('Open');
  const [category, setCategory] = useState<BugCategory>('Cart & Pricing');
  const [route, setRoute] = useState<SandboxRoute>('inventory');
  const [selector, setSelector] = useState('');
  const [expected, setExpected] = useState('');
  const [actual, setActual] = useState('');
  const [stepsText, setStepsText] = useState('');
  const [evidence, setEvidence] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValidationError(null);
    setCopiedId(false);

    if (mode === 'edit' && bug) {
      setTitle(bug.title);
      setSeverity(bug.severity);
      setStatus(bug.status);
      setCategory(bug.category);
      setRoute(bug.route);
      setSelector(bug.selector);
      setExpected(bug.expected);
      setActual(bug.actual);
      setStepsText(bug.stepsToReproduce.join('\n'));
      setEvidence(bug.evidence);
      setNotes(bug.notes);
    } else {
      setTitle(draftDefaults?.title || '');
      setSeverity(draftDefaults?.severity || 'High');
      setStatus('Open');
      setCategory(draftDefaults?.category || 'Cart & Pricing');
      setRoute(draftDefaults?.route || 'inventory');
      setSelector(draftDefaults?.selector || '');
      setExpected(draftDefaults?.expected || '');
      setActual(draftDefaults?.actual || '');
      setStepsText(
        draftDefaults?.stepsToReproduce?.join('\n') ||
          `Sign in as "${SANDBOX_USERNAME}".\nNavigate to ${ROUTE_LABELS[draftDefaults?.route || 'inventory'] || 'Catalog'}.`,
      );
      setEvidence(draftDefaults?.evidence || '');
      setNotes('');
    }
  }, [open, mode, bug, draftDefaults]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setValidationError('Enter a concise bug title.');
      return;
    }
    if (!actual.trim()) {
      setValidationError('Describe the actual observed defect.');
      return;
    }

    const steps = stepsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    onSave(
      {
        ruleId: bug?.ruleId,
        title: title.trim(),
        severity,
        status,
        category,
        persona: 'qa_tester',
        route,
        selector: selector.trim(),
        source: bug?.source || 'Manual',
        expected: expected.trim() || 'Feature functions as specified without errors.',
        actual: actual.trim(),
        stepsToReproduce: steps,
        evidence: evidence.trim(),
        notes: notes.trim(),
      },
      mode === 'edit' && bug ? bug.id : undefined,
    );
    onClose();
  };

  const handleCopyMarkdown = () => {
    const md = [
      `### ${bug ? `${bug.id}: ` : ''}${title}`,
      `- **Severity:** ${severity} | **Status:** ${status} | **Category:** ${category}`,
      `- **Route:** ${ROUTE_LABELS[route] || route} | **Selector:** \`${selector || 'N/A'}\``,
      `- **Expected:** ${expected}`,
      `- **Actual:** ${actual}`,
      stepsText.trim() ? `\n**Steps to Reproduce:**\n${stepsText}` : '',
      evidence.trim() ? `\n**Evidence:** \`${evidence.trim()}\`` : '',
    ]
      .filter(Boolean)
      .join('\n');

    navigator.clipboard?.writeText(md);
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/30 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'edit' ? 'Edit bug report' : 'Log new bug'}
        className="w-full max-w-[560px] h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col animate-slide-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <div className="flex items-center gap-2 text-[12px] font-mono text-slate-500">
              <span>{mode === 'edit' && bug ? bug.id : 'New Defect'}</span>
              <span aria-hidden="true">·</span>
              <span>{mode === 'edit' && bug ? bug.source : 'Manual Entry'}</span>
            </div>
            <h2 className="text-[18px] font-semibold text-slate-950 mt-0.5">
              {mode === 'edit' ? 'Inspect & update bug' : 'Log discovered defect'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            {mode === 'edit' && bug && (
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                {copiedId ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId ? 'Copied' : 'Copy MD'}
              </button>
            )}
            <button
              type="button"
              aria-label="Close drawer"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {validationError && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-[13px] text-red-700">
              {validationError}
            </div>
          )}

          <div>
            <label className="block text-[12.5px] font-medium text-slate-700 mb-1">
              Bug Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Tax adds $0.19 when 3+ distinct SKUs are in cart"
              className="w-full h-10 px-3 text-[13.5px] text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-slate-600 mb-1">
                Severity
              </label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as BugSeverity)}
                className="w-full h-9 px-2.5 text-[13px] text-slate-900 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                {SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-600 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as BugStatus)}
                className="w-full h-9 px-2.5 text-[13px] text-slate-900 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[12px] font-medium text-slate-600 mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BugCategory)}
                className="w-full h-9 px-2.5 text-[13px] text-slate-900 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-slate-600 mb-1">
                Affected Route
              </label>
              <select
                value={route}
                onChange={(e) => setRoute(e.target.value as SandboxRoute)}
                className="w-full h-9 px-2.5 text-[13px] text-slate-900 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                {Object.entries(ROUTE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-600 mb-1">
                DOM Selector
              </label>
              <input
                type="text"
                value={selector}
                onChange={(e) => setSelector(e.target.value)}
                placeholder='[data-test="tax-label"]'
                className="w-full h-9 px-3 text-[12.5px] font-mono text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-slate-600 mb-1">
                Expected Result
              </label>
              <textarea
                rows={3}
                value={expected}
                onChange={(e) => setExpected(e.target.value)}
                placeholder="Describe expected behavior..."
                className="w-full p-2.5 text-[13px] text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E] resize-none"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-slate-600 mb-1">
                Actual Result
              </label>
              <textarea
                rows={3}
                value={actual}
                onChange={(e) => setActual(e.target.value)}
                placeholder="Describe actual observed failure..."
                className="w-full p-2.5 text-[13px] text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E] resize-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-slate-600 mb-1">
              Steps to Reproduce (one per line)
            </label>
            <textarea
              rows={4}
              value={stepsText}
              onChange={(e) => setStepsText(e.target.value)}
              className="w-full p-2.5 text-[13px] text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-slate-600 mb-1">
              Diagnostic Evidence
            </label>
            <input
              type="text"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="Computed values, DOM attributes, or diff..."
              className="w-full h-9 px-3 text-[12.5px] font-mono text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-slate-600 mb-1">
              QA Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Additional triage context or impact..."
              className="w-full p-2.5 text-[13px] text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F766E] resize-none"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {mode === 'edit' && bug && onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(bug.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
              {mode === 'edit' && bug && onReproduce && (
                <button
                  type="button"
                  onClick={() => {
                    onReproduce(route);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in Sandbox
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-[13px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-[13px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg transition-colors cursor-pointer"
              >
                {mode === 'edit' ? 'Save Changes' : 'Log Defect'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
