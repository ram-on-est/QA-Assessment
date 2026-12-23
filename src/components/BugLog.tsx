import { useMemo, useState } from 'react';
import { Paperclip, Plus, Search, Trash2 } from 'lucide-react';
import { ROUTE_LABELS, TOTAL_HIDDEN_BUGS } from '../data/catalog';
import { severityWeight } from '../engine/defectMatrix';
import type { BugCategory, BugRecord, BugSeverity, BugStatus } from '../types';

interface BugLogProps {
  bugs: BugRecord[];
  onSelectBug: (bug: BugRecord) => void;
  onCreateBug: () => void;
  onQuickStatusChange: (id: string, status: BugStatus) => void;
  onClearAll: () => void;
  onSubmitAssessment: () => void;
  onOpenAdmin?: () => void;
}

const SEVERITY_TEXT: Record<BugSeverity, string> = {
  Critical: 'text-red-700 font-semibold',
  High: 'text-amber-700 font-semibold',
  Medium: 'text-blue-700 font-medium',
  Low: 'text-slate-600 font-medium',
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

export function BugLog({
  bugs,
  onSelectBug,
  onCreateBug,
  onQuickStatusChange,
  onClearAll,
  onSubmitAssessment,
  onOpenAdmin,
}: BugLogProps) {
  const [query, setQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<BugSeverity | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<BugStatus | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<BugCategory | 'all'>('all');
  const [sortBy, setSortBy] = useState<'severity' | 'id' | 'category'>('severity');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bugs
      .filter((b) => (severityFilter === 'all' ? true : b.severity === severityFilter))
      .filter((b) => (statusFilter === 'all' ? true : b.status === statusFilter))
      .filter((b) => (categoryFilter === 'all' ? true : b.category === categoryFilter))
      .filter((b) => {
        if (!q) return true;
        return (
          b.id.toLowerCase().includes(q) ||
          b.title.toLowerCase().includes(q) ||
          b.selector.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'id') return a.id.localeCompare(b.id);
        if (sortBy === 'category') return a.category.localeCompare(b.category);
        return severityWeight(b.severity) - severityWeight(a.severity) || a.id.localeCompare(b.id);
      });
  }, [bugs, query, severityFilter, statusFilter, categoryFilter, sortBy]);

  const counts = useMemo(() => {
    return {
      total: bugs.length,
      critical: bugs.filter((b) => b.severity === 'Critical').length,
      high: bugs.filter((b) => b.severity === 'High').length,
      open: bugs.filter((b) => b.status !== 'Resolved').length,
    };
  }, [bugs]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-slate-950">Bug log</h1>
          <p className="text-[14px] text-slate-500 mt-1 tabular-nums">
            {counts.total} / {TOTAL_HIDDEN_BUGS} logged · {counts.open} active ·{' '}
            {counts.critical} critical · {counts.high} high
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {bugs.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-red-700 bg-white border border-slate-300 rounded-lg hover:bg-red-50 hover:border-red-200 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          )}
          <button
            type="button"
            onClick={onCreateBug}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Log Manual Bug
          </button>
          <button
            type="button"
            onClick={onSubmitAssessment}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg cursor-pointer"
          >
            Submit for Score
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                const val = e.target.value;
                if (val.trim().toLowerCase() === '/admin' && onOpenAdmin) {
                  setQuery('');
                  onOpenAdmin();
                  return;
                }
                setQuery(val);
              }}
              placeholder="Search ID, title, category, or selector..."
              className="w-full h-9 pl-9 pr-3 text-[13px] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0F766E]"
            />
          </div>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as BugSeverity | 'all')}
            className="h-9 px-2.5 text-[13px] text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
          >
            <option value="all">All severities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as BugCategory | 'all')}
            className="h-9 px-2.5 text-[13px] text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
          >
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as BugStatus | 'all')}
            className="h-9 px-2.5 text-[13px] text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
          >
            <option value="all">All statuses</option>
            <option value="Open">Open</option>
            <option value="Confirmed">Confirmed</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'severity' | 'id' | 'category')}
            className="h-9 px-2.5 text-[13px] text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
          >
            <option value="severity">Sort: Severity</option>
            <option value="id">Sort: ID</option>
            <option value="category">Sort: Category</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="p-14 text-center">
            <p className="text-[16px] font-semibold text-slate-900">
              {bugs.length === 0
                ? '0 of 20 hidden bugs logged yet'
                : 'No defects match your filters'}
            </p>
            <p className="text-[13.5px] text-slate-500 mt-1 mb-6 max-w-md mx-auto">
              {bugs.length === 0
                ? 'Explore the Sandbox manually to find all 20 hidden defects (5 Easy, 5 Medium, 5 Hard, 5 Super Hard) and log them here.'
                : 'Adjust your search query or clear active filters to view logged bugs.'}
            </p>
            <div className="flex items-center justify-center gap-3">
              {bugs.length === 0 ? (
                <button
                  type="button"
                  onClick={onCreateBug}
                  className="px-4 py-2 text-[13.5px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg cursor-pointer"
                >
                  Log First Bug
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSeverityFilter('all');
                    setStatusFilter('all');
                    setCategoryFilter('all');
                  }}
                  className="px-4 py-2 text-[13.5px] font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                  <th className="py-2.5 pl-6 pr-3">ID</th>
                  <th className="py-2.5 px-3">Title &amp; Source</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-3">Route</th>
                  <th className="py-2.5 pl-3 pr-6 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {filtered.map((bug) => (
                  <tr
                    key={bug.id}
                    onClick={() => onSelectBug(bug)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 pl-6 pr-3 font-mono tabular-nums text-[12.5px] text-slate-500 whitespace-nowrap">
                      {bug.id}
                    </td>
                    <td className="py-3.5 px-3 min-w-[260px]">
                      <p className="font-medium text-slate-950 leading-snug">{bug.title}</p>
                      <p className="text-[12px] text-slate-500 mt-0.5 flex items-center gap-2">
                        <span>{bug.source}</span>
                        {bug.attachments && bug.attachments.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-slate-600">
                            <Paperclip className="w-3 h-3" />
                            {bug.attachments.length}
                          </span>
                        )}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap">
                      {bug.category}
                    </td>
                    <td
                      className={`py-3.5 px-3 whitespace-nowrap ${SEVERITY_TEXT[bug.severity]}`}
                    >
                      {bug.severity}
                    </td>
                    <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap">
                      {ROUTE_LABELS[bug.route]?.split(' ')[0] || bug.route}
                    </td>
                    <td
                      className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        value={bug.status}
                        onChange={(e) =>
                          onQuickStatusChange(bug.id, e.target.value as BugStatus)
                        }
                        className="h-8 px-2 text-[12.5px] font-medium text-slate-800 bg-white border border-slate-200 rounded-md cursor-pointer"
                      >
                        <option value="Open">Open</option>
                        <option value="Confirmed">Confirmed</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Resolved">Resolved</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
