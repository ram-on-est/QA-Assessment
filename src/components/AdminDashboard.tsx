import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bug,
  Check,
  Copy,
  Database,
  Download,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { SUPABASE_ENV_SNIPPET, SUPABASE_SCHEMA_SQL } from '../data/supabaseSql';
import { DEFECT_RULES } from '../engine/defectMatrix';
import { downloadTextFile } from '../engine/reportGenerator';
import {
  ATTACHMENT_RETENTION_MS,
  NO_HIRE_RETENTION_MS,
  deleteSessionFromSupabase,
  fetchAdminDataFromSupabase,
  isExpiredAttachment,
  isExpiredNoHireSession,
  isSupabaseConfigured,
  purgeExpiredAttachmentsInSupabase,
  purgeExpiredNoHireInSupabase,
  subscribeLocalRealtime,
  subscribeToSupabaseRealtime,
  syncLocalSessionsToSupabase,
  type RealtimeStatus,
} from '../lib/supabase';
import type {
  BugAttachment,
  BugDifficulty,
  BugRecord,
  BugSeverity,
  GradedBugItem,
  SubmissionResult,
  TesterActivityLog,
  TesterSessionRecord,
  TierScoreSummary,
} from '../types';
import type { AdminAuthState } from './AdminLogin';

interface AdminDashboardProps {
  adminAuth: AdminAuthState;
  localSessions: TesterSessionRecord[];
  localLogs: TesterActivityLog[];
  onClearLocalLogs: () => void;
  onClearLocalSessions: () => void;
  onDeleteLocalSession?: (sessionId: string) => void;
  onLogout: () => void;
  onBackToApp: () => void;
}

type AdminTab = 'sessions' | 'logs' | 'supabase' | 'bugs';
type StatusFilter = 'all' | 'in_progress' | 'submitted' | 'auto_submitted';

function difficultyBadgeClass(difficulty: BugDifficulty): string {
  switch (difficulty) {
    case 'Easy':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80';
    case 'Medium':
      return 'bg-sky-50 text-sky-700 border-sky-200/80';
    case 'Hard':
      return 'bg-amber-50 text-amber-800 border-amber-200/80';
    case 'Super Hard':
      return 'bg-rose-50 text-rose-700 border-rose-200/80';
  }
}

function severityBadgeClass(severity: BugSeverity): string {
  switch (severity) {
    case 'Critical':
      return 'bg-red-50 text-red-700';
    case 'High':
      return 'bg-orange-50 text-orange-700';
    case 'Medium':
      return 'bg-amber-50 text-amber-800';
    case 'Low':
      return 'bg-slate-100 text-slate-600';
  }
}

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeCsvCell(value: unknown): string {
  const s = String(value ?? '');
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function statusLabel(status: TesterSessionRecord['status']): string {
  if (status === 'auto_submitted') return 'Auto-Submitted';
  if (status === 'submitted') return 'Submitted';
  return 'In Progress';
}

function statusClass(status: TesterSessionRecord['status']): string {
  if (status === 'auto_submitted') return 'text-amber-700 font-semibold';
  if (status === 'submitted') return 'text-teal-700 font-semibold';
  return 'text-blue-700 font-medium';
}

const ASSESSMENT_MINUTES = 55;

function getTimingBadge(record: TesterSessionRecord): {
  label: string;
  className: string;
} {
  if (!record.submittedAt) {
    return {
      label: 'In Progress',
      className: 'bg-slate-100 text-slate-600',
    };
  }
  const startMs = new Date(record.startedAt).getTime();
  const endMs = new Date(record.submittedAt).getTime();
  const elapsedMinutes = Math.round((endMs - startMs) / 60000);
  if (record.status === 'auto_submitted') {
    return {
      label: 'Auto 00:00',
      className: 'bg-amber-50 text-amber-800',
    };
  }
  if (elapsedMinutes > ASSESSMENT_MINUTES) {
    return {
      label: `Late +${elapsedMinutes - ASSESSMENT_MINUTES}m`,
      className: 'bg-red-50 text-red-700',
    };
  }
  return {
    label: 'On Time',
    className: 'bg-emerald-50 text-emerald-700',
  };
}

function getDecisionBadge(
  record: TesterSessionRecord,
  finalScore: number,
): { label: string; className: string } {
  if (!record.submission) {
    return { label: 'Pending', className: 'bg-slate-100 text-slate-600' };
  }
  if (finalScore >= 15) {
    return { label: 'Hire', className: 'bg-emerald-50 text-emerald-700' };
  }
  if (finalScore >= 10) {
    return { label: 'Consider', className: 'bg-amber-50 text-amber-800' };
  }
  return { label: 'No Hire', className: 'bg-red-50 text-red-700' };
}

function getNoHireExpiryLabel(
  record: TesterSessionRecord,
  finalScore: number,
): string | null {
  if (!record.submission || !record.submittedAt || finalScore >= 10) return null;
  const submittedMs = new Date(record.submittedAt).getTime();
  if (Number.isNaN(submittedMs)) return null;
  const remainingMs = submittedMs + NO_HIRE_RETENTION_MS - Date.now();
  if (remainingMs <= 0) return 'Expiring';
  const remainingHours = Math.ceil(remainingMs / (60 * 60 * 1000));
  if (remainingHours >= 24) {
    return `Expires in ${Math.ceil(remainingHours / 24)}d`;
  }
  return `Expires in ${remainingHours}h`;
}

const MANUAL_SCORES_STORAGE_KEY = 'buglab_admin_manual_scores_v1';

function readManualScores(): Record<string, number> {
  try {
    const raw = localStorage.getItem(MANUAL_SCORES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function mapSupabaseRows(payload: {
  sessions: Record<string, unknown>[];
  bugs: Record<string, unknown>[];
  submissions: Record<string, unknown>[];
  logs: Record<string, unknown>[];
}): { sessions: TesterSessionRecord[]; logs: TesterActivityLog[] } {
  const bugsBySession = new Map<string, BugRecord[]>();
  for (const row of payload.bugs) {
    const sid = String(row.session_id ?? '');
    if (!sid) continue;
    const bug: BugRecord = {
      id: String(row.id ?? ''),
      ruleId: row.rule_id ? String(row.rule_id) : undefined,
      difficulty: row.difficulty ? (String(row.difficulty) as BugDifficulty) : undefined,
      title: String(row.title ?? 'Untitled Bug'),
      severity: (row.severity as BugRecord['severity']) || 'Medium',
      status: (row.status as BugRecord['status']) || 'Open',
      category: (row.category as BugRecord['category']) || 'State Management',
      persona: 'qa_tester',
      route: (row.route as BugRecord['route']) || 'inventory',
      selector: String(row.selector ?? ''),
      source: row.source === 'Automated Scan' ? 'Automated Scan' : 'Manual',
      expected: String(row.expected ?? ''),
      actual: String(row.actual ?? ''),
      stepsToReproduce: Array.isArray(row.steps_to_reproduce)
        ? row.steps_to_reproduce.map(String)
        : [],
      evidence: String(row.evidence ?? ''),
      notes: String(row.notes ?? ''),
      attachments: Array.isArray(row.attachments)
        ? (row.attachments as BugAttachment[]).filter(
            (att) => att && typeof att.url === 'string' && !isExpiredAttachment(att),
          )
        : [],
      createdAt: String(row.created_at ?? new Date().toISOString()),
      updatedAt: String(row.updated_at ?? new Date().toISOString()),
    };
    const list = bugsBySession.get(sid) || [];
    list.push(bug);
    bugsBySession.set(sid, list);
  }

  const latestSubBySession = new Map<string, Record<string, unknown>>();
  for (const row of payload.submissions) {
    const sid = String(row.session_id ?? '');
    if (!sid || latestSubBySession.has(sid)) continue;
    latestSubBySession.set(sid, row);
  }

  const sessions: TesterSessionRecord[] = payload.sessions.map((row) => {
    const id = String(row.id ?? '');
    const subRow = latestSubBySession.get(id);
    let submission: SubmissionResult | null = null;
    if (subRow) {
      const items = Array.isArray(subRow.items) ? (subRow.items as GradedBugItem[]) : [];
      const tiers: BugDifficulty[] = ['Easy', 'Medium', 'Hard', 'Super Hard'];
      const byTier: TierScoreSummary[] = tiers.map((difficulty) => {
        const key =
          difficulty === 'Super Hard'
            ? 'super_hard_points'
            : `${difficulty.toLowerCase()}_points`;
        return {
          difficulty,
          points: Number(subRow[key] ?? 0),
          maxPoints: 5,
          exactCount: items.filter((i) => i.difficulty === difficulty && i.verdict === 'exact')
            .length,
          partialCount: items.filter(
            (i) => i.difficulty === difficulty && i.verdict === 'partial',
          ).length,
          missedCount: Math.max(
            0,
            5 -
              items.filter(
                (i) => i.difficulty === difficulty && i.verdict !== 'unmatched',
              ).length,
          ),
        };
      });
      submission = {
        id: String(subRow.id ?? ''),
        submittedAt: String(subRow.submitted_at ?? ''),
        candidateName: String(subRow.candidate_name ?? row.full_name ?? ''),
        totalPoints: Number(subRow.total_points ?? 0),
        maxPoints: Number(subRow.max_points ?? 20),
        percentage: Number(subRow.percentage ?? 0),
        exactCount: Number(subRow.exact_count ?? 0),
        partialCount: Number(subRow.partial_count ?? 0),
        unmatchedCount: Number(subRow.unmatched_count ?? 0),
        missedCount: Number(subRow.missed_count ?? 20),
        byTier,
        items,
        missedRuleIds: [],
        autoSubmitted: Boolean(subRow.auto_submitted),
      };
    }

    const derivedStatus: TesterSessionRecord['status'] = submission
      ? submission.autoSubmitted
        ? 'auto_submitted'
        : 'submitted'
      : ((row.status as TesterSessionRecord['status']) || 'in_progress');

    return {
      id,
      fullName: String(row.full_name ?? 'Unknown Tester'),
      email: String(row.email ?? ''),
      track: String(row.track ?? 'QA Testing & Automation'),
      startedAt: String(row.started_at ?? new Date().toISOString()),
      submittedAt: submission?.submittedAt || (row.submitted_at ? String(row.submitted_at) : undefined),
      status: derivedStatus,
      bugs: bugsBySession.get(id) || [],
      submission,
      note: subRow?.note ? String(subRow.note) : undefined,
    };
  });

  const logs: TesterActivityLog[] = payload.logs.map((row) => ({
    id: String(row.id ?? ''),
    sessionId: String(row.session_id ?? ''),
    actorName: String(row.actor_name ?? 'Unknown'),
    actorEmail: String(row.actor_email ?? ''),
    action: String(row.action ?? ''),
    route: String(row.route ?? 'sandbox'),
    details: String(row.details ?? ''),
    timestamp: String(row.created_at ?? new Date().toISOString()),
  }));

  return { sessions, logs };
}

export function AdminDashboard({
  adminAuth,
  localSessions,
  localLogs,
  onClearLocalLogs,
  onClearLocalSessions,
  onDeleteLocalSession,
  onLogout,
  onBackToApp,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('sessions');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [logQuery, setLogQuery] = useState('');
  const [bugQuery, setBugQuery] = useState('');
  const [bugDifficultyFilter, setBugDifficultyFilter] = useState<BugDifficulty | 'all'>('all');
  const [bugSeverityFilter, setBugSeverityFilter] = useState<BugSeverity | 'all'>('all');
  const [selectedSession, setSelectedSession] = useState<TesterSessionRecord | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<BugAttachment | null>(null);

  const [remoteSessions, setRemoteSessions] = useState<TesterSessionRecord[] | null>(null);
  const [remoteLogs, setRemoteLogs] = useState<TesterActivityLog[] | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [manualScores, setManualScores] = useState<Record<string, number>>(() =>
    readManualScores(),
  );

  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(MANUAL_SCORES_STORAGE_KEY, JSON.stringify(manualScores));
    } catch {
      // ignore
    }
  }, [manualScores]);

  useEffect(() => {
    if (!confirmDeleteId) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  const getManualScore = (sessionId: string): number => manualScores[sessionId] ?? 0;
  const getFinalScore = (record: TesterSessionRecord): number =>
    (record.submission?.totalPoints ?? 0) + getManualScore(record.id);

  const usingSupabase = adminAuth.mode === 'supabase' && Boolean(adminAuth.accessToken);

  const loadRemote = useCallback(async (silent = false) => {
    if (!usingSupabase || !adminAuth.accessToken) return;
    if (!silent) setLoadingRemote(true);
    setRemoteError(null);
    const res = await fetchAdminDataFromSupabase(adminAuth.accessToken);
    if (!silent) setLoadingRemote(false);
    if ('error' in res) {
      if (!silent) setRemoteError(res.error);
      return;
    }
    const mapped = mapSupabaseRows(res.data);
    setRemoteSessions(mapped.sessions);
    setRemoteLogs(mapped.logs);
  }, [usingSupabase, adminAuth.accessToken]);

  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('connecting');

  useEffect(() => {
    void loadRemote(false);
  }, [loadRemote]);

  // Live Supabase Realtime WebSocket + cross-tab BroadcastChannel sync
  useEffect(() => {
    let debounceTimer: number | null = null;
    const scheduleReload = () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        void loadRemote(true);
      }, 250);
    };

    const unsubLocal = subscribeLocalRealtime(scheduleReload);
    let unsubWs = () => {};

    if (usingSupabase && adminAuth.accessToken) {
      unsubWs = subscribeToSupabaseRealtime(
        adminAuth.accessToken,
        scheduleReload,
        (status) => setRealtimeStatus(status),
      );
    }

    return () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      unsubLocal();
      unsubWs();
    };
  }, [usingSupabase, adminAuth.accessToken, loadRemote]);

  // Run 3-day No Hire & 1-day attachment retention cleanup once on Admin load (no polling)
  useEffect(() => {
    if (!usingSupabase || !adminAuth.accessToken) return;
    let cancelled = false;
    void (async () => {
      const [sessionRes, attachRes] = await Promise.all([
        purgeExpiredNoHireInSupabase(adminAuth.accessToken!),
        purgeExpiredAttachmentsInSupabase(adminAuth.accessToken!),
      ]);
      if (cancelled) return;
      const purgedSessions = 'deleted' in sessionRes ? sessionRes.deleted : 0;
      const purgedImages = 'deleted' in attachRes ? attachRes.deleted : 0;
      if (purgedSessions > 0 || purgedImages > 0) {
        const parts: string[] = [];
        if (purgedSessions > 0) {
          parts.push(
            `${purgedSessions} expired No Hire session${purgedSessions === 1 ? '' : 's'}`,
          );
        }
        if (purgedImages > 0) {
          parts.push(
            `${purgedImages} expired image${purgedImages === 1 ? '' : 's'}`,
          );
        }
        setSyncNotice(`Auto-purged ${parts.join(' and ')}.`);
        void loadRemote(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [usingSupabase, adminAuth.accessToken, loadRemote]);

  const sessions = useMemo(() => {
    const merged: TesterSessionRecord[] = (() => {
      if (!usingSupabase || !remoteSessions) return localSessions;
      const byId = new Map<string, TesterSessionRecord>();
      for (const r of remoteSessions) {
        byId.set(r.id, r);
      }
      for (const l of localSessions) {
        if (!byId.has(l.id)) {
          byId.set(l.id, l);
        } else {
          // Keep richer local submission/bugs if remote row was inserted earlier without them
          const existing = byId.get(l.id)!;
          if (!existing.submission && l.submission) {
            byId.set(l.id, {
              ...existing,
              bugs: existing.bugs.length >= l.bugs.length ? existing.bugs : l.bugs,
              submission: l.submission,
              submittedAt: l.submittedAt || existing.submittedAt,
              status: l.status,
            });
          }
        }
      }
      return Array.from(byId.values());
    })();

    return merged.filter((s) => !isExpiredNoHireSession(s, manualScores[s.id] ?? 0));
  }, [usingSupabase, remoteSessions, localSessions, manualScores]);

  const activityLogs = useMemo(() => {
    if (!usingSupabase || !remoteLogs) return localLogs;
    const byId = new Map<string, TesterActivityLog>();
    for (const r of remoteLogs) byId.set(r.id, r);
    for (const l of localLogs) {
      if (!byId.has(l.id)) byId.set(l.id, l);
    }
    return Array.from(byId.values());
  }, [usingSupabase, remoteLogs, localLogs]);

  const unsyncedLocalSessions = useMemo(() => {
    if (!usingSupabase || !remoteSessions) return [];
    const remoteIds = new Set(remoteSessions.map((r) => r.id));
    return localSessions.filter((l) => !remoteIds.has(l.id));
  }, [usingSupabase, remoteSessions, localSessions]);

  const [syncingLocal, setSyncingLocal] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions
      .filter((s) => (statusFilter === 'all' ? true : s.status === statusFilter))
      .filter((s) => {
        if (!q) return true;
        return (
          s.fullName.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.track.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  }, [sessions, query, statusFilter]);

  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    return activityLogs
      .filter((l) => {
        if (!q) return true;
        return (
          l.actorName.toLowerCase().includes(q) ||
          l.actorEmail.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          l.route.toLowerCase().includes(q) ||
          l.details.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [activityLogs, logQuery]);

  const indexedDefectRules = useMemo(
    () => DEFECT_RULES.map((rule, index) => ({ ...rule, number: index + 1 })),
    [],
  );

  const filteredDefectRules = useMemo(() => {
    const q = bugQuery.trim().toLowerCase();
    return indexedDefectRules
      .filter((r) =>
        bugDifficultyFilter === 'all' ? true : r.difficulty === bugDifficultyFilter,
      )
      .filter((r) => (bugSeverityFilter === 'all' ? true : r.severity === bugSeverityFilter))
      .filter((r) => {
        if (!q) return true;
        return (
          r.bugTitle.toLowerCase().includes(q) ||
          r.ruleId.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          r.route.toLowerCase().includes(q) ||
          r.selector.toLowerCase().includes(q) ||
          r.expected.toLowerCase().includes(q) ||
          r.actual.toLowerCase().includes(q) ||
          r.matchKeywords.some((k) => k.toLowerCase().includes(q))
        );
      });
  }, [indexedDefectRules, bugQuery, bugDifficultyFilter, bugSeverityFilter]);

  const handleExportBugsCsv = () => {
    const header = [
      '#',
      'Rule ID',
      'Difficulty',
      'Severity',
      'Category',
      'Route',
      'Bug Title',
      'Selector',
      'Expected',
      'Actual',
      'Steps to Reproduce',
      'Evidence',
    ];
    const rows = filteredDefectRules.map((r) => [
      r.number,
      r.ruleId,
      r.difficulty,
      r.severity,
      r.category,
      r.route,
      r.bugTitle,
      r.selector,
      r.expected,
      r.actual,
      r.stepsToReproduce.join(' | '),
      r.evidence,
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    downloadTextFile('buglab-20-bug-answer-key.csv', csv, 'text/csv;charset=utf-8');
  };

  const kpis = useMemo(() => {
    const submitted = sessions.filter((s) => s.submission !== null);
    const totalBugs = sessions.reduce((acc, s) => acc + s.bugs.length, 0);
    const avgScore =
      submitted.length > 0
        ? submitted.reduce((acc, s) => acc + (s.submission?.totalPoints || 0), 0) /
          submitted.length
        : 0;
    const totalExact = submitted.reduce((acc, s) => acc + (s.submission?.exactCount || 0), 0);
    const totalPartial = submitted.reduce(
      (acc, s) => acc + (s.submission?.partialCount || 0),
      0,
    );
    return {
      totalSessions: sessions.length,
      submittedCount: submitted.length,
      avgScore,
      totalBugs,
      totalExact,
      totalPartial,
    };
  }, [sessions]);

  const handleDeleteSession = async (sessionId: string) => {
    if (confirmDeleteId !== sessionId) {
      setConfirmDeleteId(sessionId);
      setActionError(null);
      return;
    }

    setConfirmDeleteId(null);
    setActionError(null);

    if (usingSupabase && adminAuth.accessToken) {
      setDeletingId(sessionId);
      const res = await deleteSessionFromSupabase(adminAuth.accessToken, sessionId);
      setDeletingId(null);
      if ('error' in res) {
        setActionError(res.error);
        return;
      }
      setRemoteSessions((prev) => (prev ? prev.filter((s) => s.id !== sessionId) : prev));
    }

    onDeleteLocalSession?.(sessionId);
    setManualScores((prev) => {
      if (!(sessionId in prev)) return prev;
      const next = { ...prev };
      delete next[sessionId];
      return next;
    });
    if (selectedSession?.id === sessionId) {
      setSelectedSession(null);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Session ID',
      'Full Name',
      'Email',
      'Track',
      'Started At',
      'Submitted At',
      'Timing',
      'Bugs Logged',
      'Exact (/20)',
      'Auto Score (/20)',
      'Manual Score',
      'Final Score',
      'Decision',
    ];
    const rows = filteredSessions.map((s) => {
      const auto = s.submission ? s.submission.totalPoints : 0;
      const manual = getManualScore(s.id);
      const finalScore = auto + manual;
      return [
        s.id,
        s.fullName,
        s.email,
        s.track,
        s.startedAt,
        s.submittedAt || '',
        getTimingBadge(s).label,
        s.bugs.length,
        s.submission ? `${s.submission.exactCount}/20` : '0/20',
        s.submission ? auto.toFixed(1) : '—',
        manual,
        s.submission || manual !== 0 ? finalScore.toFixed(1) : '—',
        getDecisionBadge(s, finalScore).label,
      ];
    });
    const csv = [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    downloadTextFile('buglab-tester-scores.csv', csv, 'text/csv;charset=utf-8');
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        source: usingSupabase && remoteSessions ? 'supabase' : 'local',
        sessions: filteredSessions,
        activityLogs: filteredLogs,
      },
      null,
      2,
    );
    downloadTextFile('buglab-admin-export.json', payload, 'application/json');
  };

  const copyText = async (text: string, type: 'sql' | 'env') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    if (type === 'sql') {
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2000);
    } else {
      setCopiedEnv(true);
      window.setTimeout(() => setCopiedEnv(false), 2000);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Header */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToApp}
            className="text-[16px] font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            BugLab Admin
          </button>
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">
            |
          </span>
          <span className="hidden sm:inline text-[12.5px] font-medium text-slate-500 whitespace-nowrap">
            {usingSupabase
              ? realtimeStatus === 'live'
                ? 'Supabase Connected · Live'
                : realtimeStatus === 'reconnecting'
                  ? 'Supabase Connected · Reconnecting'
                  : 'Supabase Connected · Syncing'
              : isSupabaseConfigured()
                ? 'Local Storage Mode'
                : 'Local Storage Mode (Supabase Ready)'}
          </span>
        </div>

        <nav className="flex items-center gap-1">
          {(
            [
              { id: 'sessions', label: 'Tester Logs & Scores' },
              { id: 'logs', label: 'Activity Stream' },
              { id: 'supabase', label: 'Supabase SQL' },
              { id: 'bugs', label: '20 Bug Key' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-[13px] font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {usingSupabase && (
            <button
              type="button"
              onClick={() => void loadRemote()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRemote ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-8 animate-fade-in">
        {remoteError && (
          <div
            role="alert"
            className="mb-6 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-[13px] text-amber-800"
          >
            {remoteError} Showing local browser logs as fallback.
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="mb-6 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-[13px] text-red-700 flex items-center justify-between gap-3"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-red-500 hover:text-red-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {syncNotice && (
          <div
            role="status"
            className="mb-6 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[13px] text-emerald-800 flex items-center justify-between gap-3"
          >
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSyncNotice(null)}
              className="text-emerald-600 hover:text-emerald-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {unsyncedLocalSessions.length > 0 && (
          <div className="mb-6 px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-[13px] text-slate-700 flex flex-wrap items-center justify-between gap-3">
            <span>
              <strong>{unsyncedLocalSessions.length}</strong> session
              {unsyncedLocalSessions.length === 1 ? '' : 's'} saved in this browser{' '}
              {unsyncedLocalSessions.length === 1 ? 'is' : 'are'} not in Supabase yet.
            </span>
            <button
              type="button"
              disabled={syncingLocal}
              onClick={() => {
                if (!adminAuth.accessToken) return;
                setSyncingLocal(true);
                setActionError(null);
                setSyncNotice(null);
                void (async () => {
                  const res = await syncLocalSessionsToSupabase(
                    adminAuth.accessToken!,
                    unsyncedLocalSessions,
                    localLogs,
                  );
                  setSyncingLocal(false);
                  if ('error' in res) {
                    setActionError(res.error);
                    return;
                  }
                  setSyncNotice(
                    `Synced ${res.synced} session${res.synced === 1 ? '' : 's'} to Supabase.`,
                  );
                  await loadRemote(true);
                })();
              }}
              className="px-3.5 py-1.5 text-[12.5px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {syncingLocal ? 'Syncing...' : 'Sync to Supabase'}
            </button>
          </div>
        )}

        {activeTab === 'sessions' && (
          <>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
              <div>
                <h1 className="text-[26px] font-bold tracking-tight text-slate-950">
                  Tester logs &amp; scores
                </h1>
                <p className="text-[13.5px] text-slate-500 mt-1">
                  Signed in as {adminAuth.email} · {kpis.totalSessions} session
                  {kpis.totalSessions === 1 ? '' : 's'} tracked · No Hire (&lt;10 pts) retained 3 days
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
                {!usingSupabase && sessions.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearLocalSessions}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-red-700 bg-white border border-slate-300 rounded-lg hover:bg-red-50 hover:border-red-200 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear Local
                  </button>
                )}
              </div>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                <p className="text-[12px] font-medium text-slate-500">Total Sessions</p>
                <p className="text-[26px] font-bold text-slate-950 mt-1 font-mono tabular-nums">
                  {kpis.totalSessions}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                <p className="text-[12px] font-medium text-slate-500">Submitted</p>
                <p className="text-[26px] font-bold text-slate-950 mt-1 font-mono tabular-nums">
                  {kpis.submittedCount}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                <p className="text-[12px] font-medium text-slate-500">Average Score</p>
                <p className="text-[26px] font-bold text-slate-950 mt-1 font-mono tabular-nums">
                  {kpis.avgScore.toFixed(1)}
                  <span className="text-[14px] font-medium text-slate-400"> / 20.0</span>
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
                <p className="text-[12px] font-medium text-slate-500">
                  Total Bugs · Exact / Partial
                </p>
                <p className="text-[26px] font-bold text-slate-950 mt-1 font-mono tabular-nums">
                  {kpis.totalBugs}
                  <span className="text-[13px] font-medium text-slate-500 ml-2">
                    ({kpis.totalExact} / {kpis.totalPartial})
                  </span>
                </p>
              </div>
            </div>

            {/* Table Card */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search tester name, email, or track..."
                    className="w-full h-9 pl-9 pr-3 text-[13px] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0F766E]"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className="h-9 px-2.5 text-[13px] text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  <option value="all">All statuses</option>
                  <option value="in_progress">In Progress</option>
                  <option value="submitted">Submitted</option>
                  <option value="auto_submitted">Auto-Submitted</option>
                </select>
              </div>

              {filteredSessions.length === 0 ? (
                <div className="p-14 text-center">
                  <p className="text-[15.5px] font-semibold text-slate-900">
                    No tester sessions recorded yet
                  </p>
                  <p className="text-[13.5px] text-slate-500 mt-1 max-w-md mx-auto">
                    When a candidate enters batch code <span className="font-mono">QA</span> on
                    the Assess portal, their session, logged bugs, and score will appear here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                        <th className="py-2.5 pl-6 pr-3">Name</th>
                        <th className="py-2.5 px-3">Track</th>
                        <th className="py-2.5 px-3">Timing</th>
                        <th className="py-2.5 px-3 text-center">Bugs</th>
                        <th className="py-2.5 px-3 text-center">Exact</th>
                        <th className="py-2.5 px-3 text-center">Auto</th>
                        <th className="py-2.5 px-3 text-center">Manual</th>
                        <th className="py-2.5 px-3 text-center">Final</th>
                        <th className="py-2.5 px-3 text-center">Decision</th>
                        <th className="py-2.5 pl-3 pr-6 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[13px]">
                      {filteredSessions.map((s) => {
                        const timing = getTimingBadge(s);
                        const autoScore = s.submission ? s.submission.totalPoints : 0;
                        const manualScore = getManualScore(s.id);
                        const finalScore = getFinalScore(s);
                        const decision = getDecisionBadge(s, finalScore);
                        const isConfirming = confirmDeleteId === s.id;
                        const isDeleting = deletingId === s.id;

                        return (
                          <tr
                            key={s.id}
                            onClick={() => setSelectedSession(s)}
                            className="hover:bg-slate-50 cursor-pointer transition-colors"
                          >
                            <td className="py-3.5 pl-6 pr-3 min-w-[200px]">
                              <p className="font-semibold text-slate-950">{s.fullName}</p>
                              <p className="text-[12px] text-slate-500">{s.email}</p>
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <p className="text-slate-700 font-medium">
                                {s.track === 'QA Testing & Automation' ? 'QA' : s.track}
                              </p>
                              <p className="text-[11.5px] font-mono text-slate-400 tabular-nums">
                                {formatDateTime(s.startedAt)}
                              </p>
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold ${timing.className}`}
                              >
                                {timing.label}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-center font-mono tabular-nums text-slate-800">
                              {s.bugs.length}
                            </td>
                            <td className="py-3.5 px-3 text-center font-mono tabular-nums text-slate-700 whitespace-nowrap">
                              {s.submission ? `${s.submission.exactCount}/20` : '0/20'}
                            </td>
                            <td className="py-3.5 px-3 text-center font-mono tabular-nums text-slate-800">
                              {s.submission ? autoScore.toFixed(1) : '0'}
                            </td>
                            <td className="py-3.5 px-3 text-center font-mono tabular-nums text-slate-600">
                              {manualScore}
                            </td>
                            <td className="py-3.5 px-3 text-center font-mono tabular-nums font-bold text-slate-950">
                              {s.submission || manualScore !== 0 ? finalScore.toFixed(1) : '0'}
                            </td>
                            <td className="py-3.5 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold ${decision.className}`}
                              >
                                {decision.label}
                              </span>
                              {(() => {
                                const expiry = getNoHireExpiryLabel(s, finalScore);
                                return expiry ? (
                                  <p className="text-[10.5px] text-slate-400 mt-0.5 font-mono tabular-nums">
                                    {expiry}
                                  </p>
                                ) : null;
                              })()}
                            </td>
                            <td
                              className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void handleDeleteSession(s.id)}
                                className={`px-3.5 py-1.5 text-[12px] font-medium rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                                  isConfirming
                                    ? 'bg-red-600 text-white border-red-600 hover:bg-red-700'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-200'
                                }`}
                              >
                                {isDeleting
                                  ? 'Deleting...'
                                  : isConfirming
                                    ? 'Confirm?'
                                    : 'Delete'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'logs' && (
          <>
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
              <div>
                <h1 className="text-[26px] font-bold tracking-tight text-slate-950">
                  Activity stream
                </h1>
                <p className="text-[13.5px] text-slate-500 mt-1 tabular-nums">
                  {filteredLogs.length} recorded tester event
                  {filteredLogs.length === 1 ? '' : 's'}
                </p>
              </div>
              {!usingSupabase && localLogs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearLocalLogs}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-red-700 bg-white border border-slate-300 rounded-lg hover:bg-red-50 hover:border-red-200 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Local Logs
                </button>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200">
                <div className="relative max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={logQuery}
                    onChange={(e) => setLogQuery(e.target.value)}
                    placeholder="Filter by tester, action, route, or details..."
                    className="w-full h-9 pl-9 pr-3 text-[13px] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0F766E]"
                  />
                </div>
              </div>

              {filteredLogs.length === 0 ? (
                <div className="p-14 text-center">
                  <p className="text-[15.5px] font-semibold text-slate-900">
                    No activity logs yet
                  </p>
                  <p className="text-[13.5px] text-slate-500 mt-1">
                    Tester sign-ins, bug logs, edits, and submissions are recorded automatically.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-[12px] font-medium text-slate-500">
                        <th className="py-2.5 pl-6 pr-3">Time</th>
                        <th className="py-2.5 px-3">Tester</th>
                        <th className="py-2.5 px-3">Action</th>
                        <th className="py-2.5 px-3">Route</th>
                        <th className="py-2.5 pl-3 pr-6">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[13px]">
                      {filteredLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50">
                          <td className="py-3 pl-6 pr-3 font-mono text-[12px] tabular-nums text-slate-500 whitespace-nowrap">
                            {formatDateTime(log.timestamp)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <p className="font-medium text-slate-900">{log.actorName}</p>
                            <p className="text-[11.5px] text-slate-500">{log.actorEmail}</p>
                          </td>
                          <td className="py-3 px-3 font-medium text-slate-800 whitespace-nowrap">
                            {log.action}
                          </td>
                          <td className="py-3 px-3 font-mono text-[12px] text-slate-500 whitespace-nowrap">
                            {log.route}
                          </td>
                          <td className="py-3 pl-3 pr-6 text-slate-600 min-w-[240px]">
                            {log.details}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'supabase' && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Database className="w-5 h-5 text-[#0F766E]" />
                  <h1 className="text-[26px] font-bold tracking-tight text-slate-950">
                    Supabase SQL setup
                  </h1>
                </div>
                <p className="text-[13.5px] text-slate-500 mt-1">
                  Copy and paste the schema below into your Supabase SQL Editor to store all
                  sessions, bugs, submissions, and admin activity logs.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(SUPABASE_SCHEMA_SQL, 'sql')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg cursor-pointer"
                >
                  {copiedSql ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedSql ? 'Copied SQL' : 'Copy SQL'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile('buglab-supabase-schema.sql', SUPABASE_SCHEMA_SQL, 'text/sql')
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .sql
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {[
                {
                  step: '1',
                  title: 'Run SQL Schema',
                  body: 'Open Supabase Dashboard → SQL Editor → New query, paste the SQL below, and click Run.',
                },
                {
                  step: '2',
                  title: 'Create Admin User',
                  body: 'Create your user under Authentication → Users, then insert that email into public.qa_admins.',
                },
                {
                  step: '3',
                  title: 'Add Environment Keys',
                  body: 'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file and restart the app.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="bg-white border border-slate-200 rounded-xl p-5"
                >
                  <p className="font-mono text-[12px] font-semibold text-[#0F766E]">
                    Step {item.step}
                  </p>
                  <p className="text-[14.5px] font-semibold text-slate-950 mt-1">{item.title}</p>
                  <p className="text-[13px] text-slate-600 mt-1.5 leading-relaxed">{item.body}</p>
                </div>
              ))}
            </div>

            {/* .env Snippet */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
                <span className="text-[13px] font-semibold text-slate-900">.env variables</span>
                <button
                  type="button"
                  onClick={() => void copyText(SUPABASE_ENV_SNIPPET, 'env')}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-[12px] font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  {copiedEnv ? <Check className="w-3.5 h-3.5 text-teal-700" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedEnv ? 'Copied' : 'Copy .env'}
                </button>
              </div>
              <pre className="p-4 bg-slate-950 text-slate-100 text-[12.5px] font-mono overflow-x-auto leading-relaxed">
                {SUPABASE_ENV_SNIPPET}
              </pre>
            </div>

            {/* Full SQL Block */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
                <span className="text-[13px] font-semibold text-slate-900">
                  supabase/schema.sql
                </span>
                <span className="text-[12px] text-slate-500 font-mono">
                  Tables: qa_admins, qa_sessions, qa_bugs, qa_submissions, qa_activity_logs
                </span>
              </div>
              <pre className="p-5 bg-slate-950 text-slate-100 text-[12px] font-mono overflow-x-auto max-h-[520px] leading-relaxed">
                {SUPABASE_SCHEMA_SQL}
              </pre>
            </div>
          </div>
        )}

        {activeTab === 'bugs' && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Bug className="w-5 h-5 text-[#0F766E]" />
                  <h1 className="text-[26px] font-bold tracking-tight text-slate-950">
                    20 planted bugs (answer key)
                  </h1>
                </div>
                <p className="text-[13.5px] text-slate-500 mt-1">
                  Reference list of all {DEFECT_RULES.length} subtle defects graded in this
                  assessment · 1.0 pt exact, 0.5 pt missing details, 0.0 pt unmatched.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportBugsCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer self-start md:self-auto"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>

            {/* Difficulty Tier Filter Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {(['Easy', 'Medium', 'Hard', 'Super Hard'] as const).map((tier) => {
                const count = DEFECT_RULES.filter((r) => r.difficulty === tier).length;
                const active = bugDifficultyFilter === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setBugDifficultyFilter(active ? 'all' : tier)}
                    className={`text-left rounded-xl px-5 py-4 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-950 text-white border-slate-950'
                        : 'bg-white text-slate-950 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <p
                      className={`text-[12px] font-medium ${active ? 'text-slate-300' : 'text-slate-500'}`}
                    >
                      {tier}
                    </p>
                    <p className="text-[24px] font-bold mt-1 font-mono tabular-nums">
                      {count}
                      <span
                        className={`text-[13px] font-medium ml-1.5 ${active ? 'text-slate-300' : 'text-slate-400'}`}
                      >
                        bugs
                      </span>
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Search & Filters */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={bugQuery}
                    onChange={(e) => setBugQuery(e.target.value)}
                    placeholder="Search title, rule ID, route, selector, or keyword..."
                    className="w-full h-9 pl-9 pr-3 text-[13px] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0F766E]"
                  />
                </div>
                <select
                  value={bugDifficultyFilter}
                  onChange={(e) =>
                    setBugDifficultyFilter(e.target.value as BugDifficulty | 'all')
                  }
                  className="h-9 px-2.5 text-[13px] text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  <option value="all">All difficulties</option>
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                  <option value="Super Hard">Super Hard</option>
                </select>
                <select
                  value={bugSeverityFilter}
                  onChange={(e) => setBugSeverityFilter(e.target.value as BugSeverity | 'all')}
                  className="h-9 px-2.5 text-[13px] text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  <option value="all">All severities</option>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>

              {filteredDefectRules.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-[15px] font-semibold text-slate-900">
                    No planted bugs match your filter
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setBugQuery('');
                      setBugDifficultyFilter('all');
                      setBugSeverityFilter('all');
                    }}
                    className="mt-3 px-3.5 py-1.5 text-[12.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {filteredDefectRules.map((rule) => (
                    <article key={rule.ruleId} className="p-5 sm:px-6 space-y-3 hover:bg-slate-50/50">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[12px] font-semibold text-slate-400 tabular-nums">
                              #{String(rule.number).padStart(2, '0')}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${difficultyBadgeClass(rule.difficulty)}`}
                            >
                              {rule.difficulty}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${severityBadgeClass(rule.severity)}`}
                            >
                              {rule.severity}
                            </span>
                            <span className="text-[11.5px] font-medium text-slate-500">
                              {rule.category}
                            </span>
                          </div>
                          <h2 className="text-[15px] font-semibold text-slate-950">
                            {rule.bugTitle}
                          </h2>
                        </div>
                        <div className="text-left sm:text-right shrink-0">
                          <p className="font-mono text-[11.5px] font-medium text-slate-700">
                            {rule.ruleId}
                          </p>
                          <p className="font-mono text-[11.5px] text-slate-400 mt-0.5">
                            /{rule.route}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12.5px]">
                        <div className="rounded-lg bg-slate-50 border border-slate-200/70 px-3.5 py-2.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                            Expected
                          </p>
                          <p className="text-slate-700 leading-relaxed">{rule.expected}</p>
                        </div>
                        <div className="rounded-lg bg-red-50/40 border border-red-100 px-3.5 py-2.5">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-red-700 mb-1">
                            Actual Error
                          </p>
                          <p className="text-slate-800 leading-relaxed">{rule.actual}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-[12.5px] text-slate-600">
                        <div>
                          <p className="font-semibold text-slate-800 mb-1">Steps to Reproduce</p>
                          <ol className="list-decimal list-inside space-y-0.5 leading-relaxed">
                            {rule.stepsToReproduce.map((step, i) => (
                              <li key={`${rule.ruleId}-step-${i}`}>{step}</li>
                            ))}
                          </ol>
                        </div>
                        <div className="space-y-2">
                          <p>
                            <strong className="text-slate-800">Selector:</strong>{' '}
                            <code className="font-mono text-[11.5px] bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded">
                              {rule.selector}
                            </code>
                          </p>
                          <p className="leading-relaxed">
                            <strong className="text-slate-800">Evidence:</strong> {rule.evidence}
                          </p>
                          <p className="text-[12px] text-slate-500 leading-relaxed">
                            <strong className="text-slate-700">Grading keywords:</strong>{' '}
                            {rule.matchKeywords.join(', ')}
                          </p>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Session Detail Drawer */}
      {selectedSession && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/30 backdrop-blur-[1px]"
          onClick={() => setSelectedSession(null)}
        >
          <div
            className="w-full max-w-[640px] bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col animate-slide-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-[18px] font-bold text-slate-950">
                  {selectedSession.fullName}
                </h2>
                <p className="text-[13px] text-slate-500">
                  {selectedSession.email} · {selectedSession.track}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close session inspector"
                onClick={() => setSelectedSession(null)}
                className="p-1.5 text-slate-400 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="border border-slate-200 rounded-lg p-3">
                  <p className="text-[11.5px] text-slate-500">Status</p>
                  <p className={`text-[13.5px] mt-0.5 ${statusClass(selectedSession.status)}`}>
                    {statusLabel(selectedSession.status)}
                  </p>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <p className="text-[11.5px] text-slate-500">Auto Score</p>
                  <p className="text-[14px] font-mono font-bold text-slate-950 mt-0.5 tabular-nums">
                    {selectedSession.submission
                      ? `${selectedSession.submission.totalPoints.toFixed(1)} / 20.0`
                      : 'Not submitted'}
                  </p>
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <label
                    htmlFor="admin-manual-score"
                    className="block text-[11.5px] text-slate-500"
                  >
                    Manual Bonus
                  </label>
                  <input
                    id="admin-manual-score"
                    type="number"
                    step="0.5"
                    value={getManualScore(selectedSession.id)}
                    onChange={(e) => {
                      const val = Number.parseFloat(e.target.value);
                      setManualScores((prev) => ({
                        ...prev,
                        [selectedSession.id]: Number.isFinite(val) ? val : 0,
                      }));
                    }}
                    className="mt-0.5 w-full font-mono text-[14px] font-bold text-slate-950 bg-slate-50 border border-slate-200 rounded px-2 py-0.5 focus:outline-none focus:border-[#0F766E] tabular-nums"
                  />
                </div>
                <div className="border border-slate-200 rounded-lg p-3">
                  <p className="text-[11.5px] text-slate-500">Final Score</p>
                  <p className="text-[14px] font-mono font-bold text-slate-950 mt-0.5 tabular-nums">
                    {getFinalScore(selectedSession).toFixed(1)}
                  </p>
                </div>
              </div>

              {selectedSession.submission && selectedSession.submission.items.length > 0 && (
                <div>
                  <h3 className="text-[13.5px] font-semibold text-slate-950 mb-3">
                    Graded Feedback Breakdown
                  </h3>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {selectedSession.submission.items.map((item) => (
                      <div key={`${item.bugId}-${item.submittedTitle}`} className="p-3.5 text-[12.5px]">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-medium text-slate-900">{item.submittedTitle}</p>
                            {item.difficulty && (
                              <p className="text-[11.5px] text-slate-500 mt-0.5">
                                {item.difficulty}
                                {item.matchedTitle ? ` · Matched: ${item.matchedTitle}` : ''}
                              </p>
                            )}
                          </div>
                          <span
                            className={`font-mono font-semibold whitespace-nowrap tabular-nums ${
                              item.points === 1
                                ? 'text-teal-700'
                                : item.points === 0.5
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            {item.points.toFixed(1)} pt
                          </span>
                        </div>
                        <p className="text-slate-600 mt-1.5 leading-relaxed">{item.feedback}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-[13.5px] font-semibold text-slate-950 mb-3">
                  Submitted Bug Reports ({selectedSession.bugs.length})
                </h3>
                {selectedSession.bugs.length === 0 ? (
                  <p className="text-[13px] text-slate-500 border border-slate-200 rounded-xl p-5">
                    This tester did not log any bugs yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedSession.bugs.map((bug) => (
                      <div
                        key={bug.id}
                        className="border border-slate-200 rounded-xl p-4 text-[12.5px] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="font-mono text-[11.5px] text-slate-500 mr-2">
                              {bug.id}
                            </span>
                            <span className="font-semibold text-slate-950">{bug.title}</span>
                          </div>
                          <span className="text-[11.5px] text-slate-500 whitespace-nowrap">
                            {bug.severity} · {bug.route}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-1.5 text-slate-600">
                          <p>
                            <strong className="text-slate-800">Expected:</strong>{' '}
                            {bug.expected || '—'}
                          </p>
                          <p>
                            <strong className="text-slate-800">Actual:</strong>{' '}
                            {bug.actual || '—'}
                          </p>
                          <p>
                            <strong className="text-slate-800">Steps:</strong>{' '}
                            {bug.stepsToReproduce.length > 0
                              ? bug.stepsToReproduce.join(' → ')
                              : '—'}
                          </p>
                          <p>
                            <strong className="text-slate-800">Evidence:</strong>{' '}
                            {bug.evidence || '—'}
                          </p>
                        </div>
                        {(() => {
                          const activeAtts = (bug.attachments || []).filter(
                            (att) => !isExpiredAttachment(att),
                          );
                          if (activeAtts.length === 0) return null;
                          return (
                            <div className="pt-2 border-t border-slate-100">
                              <p className="text-[11.5px] font-semibold text-slate-700 mb-2">
                                Attachments ({activeAtts.length}) · auto-deleted after 1 day
                              </p>
                              <div className="grid grid-cols-3 gap-2.5">
                                {activeAtts.map((att) => {
                                  const uploadedMs = new Date(att.uploadedAt).getTime();
                                  const remHours = Number.isNaN(uploadedMs)
                                    ? 24
                                    : Math.max(
                                        1,
                                        Math.ceil(
                                          (uploadedMs + ATTACHMENT_RETENTION_MS - Date.now()) /
                                            (60 * 60 * 1000),
                                        ),
                                      );
                                  return (
                                    <button
                                      key={att.id}
                                      type="button"
                                      onClick={() => setPreviewAttachment(att)}
                                      className="text-left group rounded-lg overflow-hidden border border-slate-200 bg-slate-50 hover:border-[#0F766E] transition-colors cursor-pointer"
                                    >
                                      <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                                        <img
                                          src={att.url}
                                          alt={att.name}
                                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                                        />
                                      </div>
                                      <p className="px-2 py-1 text-[10.5px] font-mono text-slate-500 truncate">
                                        Expires in {remHours}h
                                      </p>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {previewAttachment && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-[2px]"
          onClick={() => setPreviewAttachment(null)}
        >
          <div
            className="max-w-4xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-slate-950 truncate">
                  {previewAttachment.name}
                </p>
                <p className="text-[11.5px] text-slate-500">
                  Uploaded {formatDateTime(previewAttachment.uploadedAt)} · 1-day retention
                </p>
              </div>
              <button
                type="button"
                aria-label="Close image preview"
                onClick={() => setPreviewAttachment(null)}
                className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-auto p-3">
              <img
                src={previewAttachment.url}
                alt={previewAttachment.name}
                className="max-h-[70vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
