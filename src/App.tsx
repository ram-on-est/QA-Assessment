import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminLogin, type AdminAuthState } from './components/AdminLogin';
import { AssessPortal, type CandidateSession } from './components/AssessPortal';
import { BugDrawer } from './components/BugDrawer';
import { BugLog } from './components/BugLog';
import { ReportsView } from './components/ReportsView';
import { SandboxLogin } from './components/SandboxLogin';
import { SandboxStore } from './components/SandboxStore';
import { SubmitReportDrawer } from './components/SubmitReportDrawer';
import { TopBar } from './components/TopBar';
import { createInitialSeedBugs, generateBugId } from './engine/defectMatrix';
import { gradeAssessmentSubmission } from './engine/gradingEngine';
import {
  isExpiredAttachment,
  isExpiredNoHireSession,
  refreshSupabaseSession,
  signOutAdminFromSupabase,
  syncActivityLogToSupabase,
  syncBugToSupabase,
  syncSessionToSupabase,
  syncSubmissionToSupabase,
} from './lib/supabase';
import type {
  BugRecord,
  BugStatus,
  CartItem,
  DiagnosticEvent,
  PersonaId,
  SandboxRoute,
  SavedReport,
  SubmissionResult,
  TesterActivityLog,
  TesterSessionRecord,
  ViewTab,
} from './types';

const STORAGE_KEYS = {
  session: 'buglab_session_v3',
  bugs: 'buglab_bugs_v3',
  reports: 'buglab_reports_v3',
  cart: 'buglab_cart_v3',
  submission: 'buglab_submission_v3',
  testerSessions: 'buglab_tester_sessions_v3',
  activityLogs: 'buglab_activity_logs_v3',
  currentSessionId: 'buglab_current_session_id_v3',
  navState: 'buglab_nav_state_v3',
};

const ADMIN_SESSION_KEY = 'buglab_admin_auth_v1';

interface SavedNavState {
  activeTab: ViewTab;
  sandboxLoggedIn: boolean;
  sandboxRoute: SandboxRoute;
  selectedProductId: string | null;
}

function readAdminSession(): AdminAuthState | null {
  try {
    const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminAuthState;
    if (!parsed || !parsed.email) return null;
    if (parsed.mode === 'local' && !import.meta.env.DEV) {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
      return null;
    }
    if (parsed.mode === 'supabase' && !parsed.accessToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isAdminLocation(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.pathname === '/admin' ||
    window.location.pathname.endsWith('/admin') ||
    window.location.hash === '#/admin'
  );
}

function makeUniqueSuffix(len = 12): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, len).toUpperCase();
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
    .slice(0, len)
    .toUpperCase();
}

function makeSessionId(): string {
  return `SES-${Date.now().toString(36).toUpperCase()}-${makeUniqueSuffix(10)}`;
}

function makeLogId(): string {
  return `LOG-${Date.now().toString(36).toUpperCase()}-${makeUniqueSuffix(8)}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function App() {
  const [session, setSession] = useState<CandidateSession | null>(() =>
    readJson<CandidateSession | null>(STORAGE_KEYS.session, null),
  );
  const savedNav = readJson<SavedNavState | null>(STORAGE_KEYS.navState, null);
  const [activeTab, setActiveTab] = useState<ViewTab>(savedNav?.activeTab || 'sandbox');

  const [sandboxLoggedIn, setSandboxLoggedIn] = useState<boolean>(
    Boolean(savedNav?.sandboxLoggedIn),
  );
  const [sandboxRoute, setSandboxRoute] = useState<SandboxRoute>(
    savedNav?.sandboxLoggedIn ? savedNav.sandboxRoute : 'login',
  );
  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    savedNav?.selectedProductId ?? null,
  );
  const [cart, setCart] = useState<CartItem[]>(() =>
    readJson<CartItem[]>(STORAGE_KEYS.cart, []),
  );
  const [events, setEvents] = useState<DiagnosticEvent[]>([]);

  const [bugs, setBugs] = useState<BugRecord[]>(() => {
    const stored = readJson<BugRecord[] | null>(STORAGE_KEYS.bugs, null);
    if (!stored) return createInitialSeedBugs();
    return stored.map((b) =>
      b.attachments
        ? { ...b, attachments: b.attachments.filter((a) => !isExpiredAttachment(a)) }
        : b,
    );
  });
  const [savedReports, setSavedReports] = useState<SavedReport[]>(() =>
    readJson<SavedReport[]>(STORAGE_KEYS.reports, []),
  );
  const [submission, setSubmission] = useState<SubmissionResult | null>(() =>
    readJson<SubmissionResult | null>(STORAGE_KEYS.submission, null),
  );
  const [submissionCount, setSubmissionCount] = useState<number>(1);

  // Admin portal state (persisted in sessionStorage so hard refresh stays signed in,
  // cleared automatically when the tab closes or on explicit Logout)
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isAdminLocation());
  const [adminAuth, setAdminAuth] = useState<AdminAuthState | null>(() =>
    readAdminSession(),
  );

  // Persistent multi-tester logs & session records for Admin Dashboard
  // Automatically enforce 3-day retention for failed / No Hire (< 10 pts) sessions
  const [testerSessions, setTesterSessions] = useState<TesterSessionRecord[]>(() => {
    const raw = readJson<TesterSessionRecord[]>(STORAGE_KEYS.testerSessions, []);
    return raw.filter((rec) => !isExpiredNoHireSession(rec));
  });
  const [activityLogs, setActivityLogs] = useState<TesterActivityLog[]>(() => {
    const rawSessions = readJson<TesterSessionRecord[]>(STORAGE_KEYS.testerSessions, []);
    const expiredIds = new Set(
      rawSessions.filter((rec) => isExpiredNoHireSession(rec)).map((rec) => rec.id),
    );
    const rawLogs = readJson<TesterActivityLog[]>(STORAGE_KEYS.activityLogs, []);
    return expiredIds.size > 0
      ? rawLogs.filter((l) => !expiredIds.has(l.sessionId))
      : rawLogs;
  });
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(() =>
    readJson<string | null>(STORAGE_KEYS.currentSessionId, null),
  );
  const currentSessionIdRef = useRef<string | null>(currentSessionId);

  useEffect(() => {
    currentSessionIdRef.current = currentSessionId;
  }, [currentSessionId]);

  useEffect(() => {
    const syncRoute = () => setIsAdminRoute(isAdminLocation());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit'>('create');
  const [editingBug, setEditingBug] = useState<BugRecord | null>(null);
  const [draftDefaults, setDraftDefaults] = useState<
    | {
        persona?: PersonaId;
        route?: SandboxRoute;
        selector?: string;
        evidence?: string;
      }
    | undefined
  >(undefined);

  // Right-to-center Submit Report drawer
  const [submitDrawerOpen, setSubmitDrawerOpen] = useState(false);
  const [openDrawerToResults, setOpenDrawerToResults] = useState(false);
  const autoSubmittedSessionRef = useRef<string | null>(null);
  const bugsRef = useRef<BugRecord[]>(bugs);
  const submissionCountRef = useRef<number>(submissionCount);
  const submissionRef = useRef<SubmissionResult | null>(submission);

  useEffect(() => {
    bugsRef.current = bugs;
  }, [bugs]);

  useEffect(() => {
    submissionCountRef.current = submissionCount;
  }, [submissionCount]);

  useEffect(() => {
    submissionRef.current = submission;
  }, [submission]);

  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => setToast(msg);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const [remainingSeconds, setRemainingSeconds] = useState<number>(55 * 60);
  useEffect(() => {
    if (!session) return;
    const tick = () => {
      const elapsed = Math.floor(
        (Date.now() - new Date(session.startedAt).getTime()) / 1000,
      );
      const nextRemaining = Math.max(0, 55 * 60 - elapsed);
      setRemainingSeconds(nextRemaining);

      if (
        nextRemaining === 0 &&
        session.role === 'candidate' &&
        !submissionRef.current?.autoSubmitted &&
        autoSubmittedSessionRef.current !== session.startedAt
      ) {
        autoSubmittedSessionRef.current = session.startedAt;
        const activeSid = currentSessionIdRef.current;
        const autoResult: SubmissionResult = {
          ...gradeAssessmentSubmission(
            bugsRef.current,
            session.fullName,
            submissionCountRef.current,
            activeSid || undefined,
          ),
          autoSubmitted: true,
        };
        submissionRef.current = autoResult;
        setSubmission(autoResult);
        setSubmissionCount((c) => c + 1);
        setOpenDrawerToResults(true);
        setSubmitDrawerOpen(true);
        if (activeSid) {
          setTesterSessions((prev) =>
            prev.map((rec) =>
              rec.id === activeSid
                ? {
                    ...rec,
                    status: 'auto_submitted',
                    submittedAt: autoResult.submittedAt,
                    bugs: bugsRef.current,
                    submission: autoResult,
                  }
                : rec,
            ),
          );
          void (async () => {
            await syncSessionToSupabase({
              id: activeSid,
              fullName: session.fullName,
              email: session.email,
              track: session.track,
              batchCode: session.batchCode || 'QA',
              startedAt: session.startedAt,
              status: 'auto_submitted',
            });
            await syncSubmissionToSupabase(
              activeSid,
              session.email,
              autoResult,
              'Auto-submitted when 55:00 timer reached 00:00',
            );
          })();
          const autoLog: TesterActivityLog = {
            id: makeLogId(),
            sessionId: activeSid,
            actorName: session.fullName,
            actorEmail: session.email,
            action: 'Auto-submitted assessment',
            route: 'timer',
            details: `Timer expired at 00:00 (${autoResult.totalPoints.toFixed(1)} / ${autoResult.maxPoints.toFixed(1)} pts, ${bugsRef.current.length} bugs).`,
            timestamp: new Date().toISOString(),
          };
          setActivityLogs((prev) => [autoLog, ...prev.slice(0, 499)]);
          void syncActivityLogToSupabase(autoLog);
        }
        setToast(
          `Time is up — report auto-submitted (${autoResult.totalPoints.toFixed(1)} / ${autoResult.maxPoints.toFixed(1)} pts).`,
        );
      }
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [session]);

  useEffect(() => {
    try {
      if (session) localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(session));
      else localStorage.removeItem(STORAGE_KEYS.session);
    } catch {
      // ignore
    }
  }, [session]);

  useEffect(() => {
    try {
      const payload: SavedNavState = {
        activeTab,
        sandboxLoggedIn,
        sandboxRoute,
        selectedProductId,
      };
      localStorage.setItem(STORAGE_KEYS.navState, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [activeTab, sandboxLoggedIn, sandboxRoute, selectedProductId]);

  useEffect(() => {
    try {
      if (adminAuth) {
        sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(adminAuth));
      } else {
        sessionStorage.removeItem(ADMIN_SESSION_KEY);
      }
    } catch {
      // ignore
    }
  }, [adminAuth]);

  // Refresh Supabase admin token silently before expiry so sessions survive long refreshes
  useEffect(() => {
    if (!adminAuth || adminAuth.mode !== 'supabase' || !adminAuth.refreshToken) return;
    const msUntilRefresh = adminAuth.expiresAt
      ? Math.max(1000, adminAuth.expiresAt - Date.now() - 60_000)
      : 45 * 60_000;

    const timer = window.setTimeout(() => {
      void (async () => {
        const refreshed = await refreshSupabaseSession(adminAuth.refreshToken!);
        if (!refreshed) {
          setAdminAuth(null);
          return;
        }
        setAdminAuth({
          email: refreshed.email || adminAuth.email,
          accessToken: refreshed.accessToken,
          refreshToken: refreshed.refreshToken,
          expiresAt: refreshed.expiresAt,
          mode: 'supabase',
        });
      })();
    }, msUntilRefresh);

    return () => window.clearTimeout(timer);
  }, [adminAuth]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bugs, JSON.stringify(bugs));
    } catch {
      // ignore
    }
  }, [bugs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.reports, JSON.stringify(savedReports));
    } catch {
      // ignore
    }
  }, [savedReports]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      if (submission) localStorage.setItem(STORAGE_KEYS.submission, JSON.stringify(submission));
      else localStorage.removeItem(STORAGE_KEYS.submission);
    } catch {
      // ignore
    }
  }, [submission]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.testerSessions, JSON.stringify(testerSessions));
    } catch {
      // ignore
    }
  }, [testerSessions]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.activityLogs, JSON.stringify(activityLogs));
    } catch {
      // ignore
    }
  }, [activityLogs]);

  useEffect(() => {
    try {
      if (currentSessionId) {
        localStorage.setItem(STORAGE_KEYS.currentSessionId, JSON.stringify(currentSessionId));
      } else {
        localStorage.removeItem(STORAGE_KEYS.currentSessionId);
      }
    } catch {
      // ignore
    }
  }, [currentSessionId]);

  const openAdminPortal = () => {
    window.location.hash = '#/admin';
    setIsAdminRoute(true);
  };

  const exitAdminPortal = () => {
    if (window.location.hash === '#/admin') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } else if (window.location.pathname === '/admin') {
      window.history.replaceState(null, '', '/');
    }
    setIsAdminRoute(false);
  };

  const appendActivity = (
    action: string,
    route: string,
    details: string,
    actorOverride?: { sessionId: string; fullName: string; email: string },
  ) => {
    const sid = actorOverride?.sessionId || currentSessionIdRef.current;
    const actorName = actorOverride?.fullName || session?.fullName || 'Anonymous';
    const actorEmail = actorOverride?.email || session?.email || '';
    if (!sid) return;
    const log: TesterActivityLog = {
      id: makeLogId(),
      sessionId: sid,
      actorName,
      actorEmail,
      action,
      route,
      details,
      timestamp: new Date().toISOString(),
    };
    setActivityLogs((prev) => [log, ...prev.slice(0, 499)]);
    void syncActivityLogToSupabase(log);
  };

  const recordEvent = (ev: Omit<DiagnosticEvent, 'id' | 'timestamp'>) => {
    const timestamp = new Date().toTimeString().slice(0, 8);
    setEvents((prev) => [
      { ...ev, id: `${Date.now()}-${Math.random()}`, timestamp },
      ...prev.slice(0, 59),
    ]);
  };

  if (isAdminRoute) {
    if (!adminAuth) {
      return (
        <AdminLogin
          onAuthenticated={(auth) => setAdminAuth(auth)}
          onBack={exitAdminPortal}
        />
      );
    }
    return (
      <AdminDashboard
        adminAuth={adminAuth}
        localSessions={testerSessions}
        localLogs={activityLogs}
        onClearLocalLogs={() => {
          setActivityLogs([]);
          showToast('Cleared local activity logs.');
        }}
        onClearLocalSessions={() => {
          setTesterSessions([]);
          showToast('Cleared local tester session records.');
        }}
        onDeleteLocalSession={(sessionId) => {
          setTesterSessions((prev) => prev.filter((rec) => rec.id !== sessionId));
          showToast('Deleted tester session.');
        }}
        onLogout={() => {
          const token = adminAuth.accessToken;
          if (adminAuth.mode === 'supabase' && token) {
            void signOutAdminFromSupabase(token);
          }
          try {
            sessionStorage.removeItem(ADMIN_SESSION_KEY);
          } catch {
            // ignore
          }
          setAdminAuth(null);
          exitAdminPortal();
        }}
        onBackToApp={exitAdminPortal}
      />
    );
  }

  if (!session) {
    return (
      <AssessPortal
        onOpenAdmin={openAdminPortal}
        onEnterQA={(nextSession) => {
          const newSessionId = makeSessionId();
          const newRecord: TesterSessionRecord = {
            id: newSessionId,
            fullName: nextSession.fullName,
            email: nextSession.email,
            track: nextSession.track,
            startedAt: nextSession.startedAt,
            status: 'in_progress',
            bugs: [],
            submission: null,
          };
          setCurrentSessionId(newSessionId);
          setTesterSessions((prev) => [newRecord, ...prev]);
          void syncSessionToSupabase({
            id: newSessionId,
            fullName: nextSession.fullName,
            email: nextSession.email,
            track: nextSession.track,
            batchCode: nextSession.batchCode,
            startedAt: nextSession.startedAt,
            status: 'in_progress',
          });
          appendActivity(
            'Started QA assessment',
            'assess-portal',
            `Entered batch code QA on track "${nextSession.track}".`,
            {
              sessionId: newSessionId,
              fullName: nextSession.fullName,
              email: nextSession.email,
            },
          );

          // Always start each new candidate session with a clean, empty Bug Log
          setBugs([]);
          setCart([]);
          setEvents([]);
          setSubmission(null);
          setSubmissionCount(1);
          autoSubmittedSessionRef.current = null;
          setOpenDrawerToResults(false);
          setSubmitDrawerOpen(false);
          setSession(nextSession);
          setActiveTab('sandbox');
          setSandboxLoggedIn(false);
          setSandboxRoute('login');
          showToast(`Transferred to BugLab QA platform for ${nextSession.fullName}`);
        }}
        onEnterAssessor={(assessorSession) => {
          setSession(assessorSession);
          setActiveTab('reports');
          setSubmitDrawerOpen(false);
          setOpenDrawerToResults(false);
          showToast('Assessor review mode active');
        }}
      />
    );
  }

  const isAssessor = session.role === 'assessor';

  const handleSandboxLogin = () => {
    setSandboxLoggedIn(true);
    setSandboxRoute('inventory');
    setSelectedProductId(null);
    recordEvent({
      level: 'info',
      source: 'Auth',
      persona: 'qa_tester',
      route: 'inventory',
      message: 'Signed into storefront as qa_tester.',
    });
    appendActivity('Signed into sandbox', 'login', 'Authenticated as qa_tester.');
  };

  const handleLogAuthError = (username: string, message: string, durationMs: number) => {
    recordEvent({
      level: 'error',
      source: 'Auth',
      persona: username === 'qa_tester' ? 'qa_tester' : 'guest',
      route: 'login',
      message,
      durationMs,
    });
  };

  const handleSaveBug = (
    payload: Omit<BugRecord, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    const now = new Date().toISOString();
    const activeSid = currentSessionIdRef.current;
    if (existingId) {
      const updatedList = bugsRef.current.map((b) =>
        b.id === existingId ? { ...b, ...payload, updatedAt: now } : b,
      );
      const updatedBug = updatedList.find((b) => b.id === existingId) || null;
      bugsRef.current = updatedList;
      setBugs(updatedList);
      if (activeSid) {
        setTesterSessions((prev) =>
          prev.map((rec) =>
            rec.id === activeSid ? { ...rec, bugs: updatedList } : rec,
          ),
        );
        if (updatedBug) {
          const bugToSync = updatedBug;
          void (async () => {
            await syncSessionToSupabase({
              id: activeSid,
              fullName: session.fullName,
              email: session.email,
              track: session.track,
              batchCode: session.batchCode || 'QA',
              startedAt: session.startedAt,
              status: 'in_progress',
            });
            await syncBugToSupabase(activeSid, bugToSync);
          })();
        }
      }
      appendActivity('Updated bug', payload.route, `${existingId}: ${payload.title}`);
      showToast(`Updated ${existingId}.`);
    } else {
      const newId = generateBugId(bugsRef.current);
      const newBug: BugRecord = {
        ...payload,
        id: newId,
        createdAt: now,
        updatedAt: now,
      };
      const nextList = [newBug, ...bugsRef.current];
      bugsRef.current = nextList;
      setBugs(nextList);
      if (activeSid) {
        setTesterSessions((prev) =>
          prev.map((rec) =>
            rec.id === activeSid ? { ...rec, bugs: nextList } : rec,
          ),
        );
        void (async () => {
          await syncSessionToSupabase({
            id: activeSid,
            fullName: session.fullName,
            email: session.email,
            track: session.track,
            batchCode: session.batchCode || 'QA',
            startedAt: session.startedAt,
            status: 'in_progress',
          });
          await syncBugToSupabase(activeSid, newBug);
        })();
      }
      appendActivity(
        'Logged bug',
        payload.route,
        `${newId}: ${payload.title} (${payload.severity})`,
      );
      showToast(`Logged ${newId} to Bug Log.`);
    }
  };

  const handleDeleteBug = (id: string) => {
    const activeSid = currentSessionIdRef.current;
    const nextList = bugsRef.current.filter((b) => b.id !== id);
    bugsRef.current = nextList;
    setBugs(nextList);
    if (activeSid) {
      setTesterSessions((prev) =>
        prev.map((rec) =>
          rec.id === activeSid ? { ...rec, bugs: nextList } : rec,
        ),
      );
    }
    appendActivity('Deleted bug', 'bug-log', `Removed ${id} from Bug Log.`);
    showToast(`Deleted ${id}.`);
  };

  const handleQuickStatus = (id: string, status: BugStatus) => {
    const updatedAt = new Date().toISOString();
    const activeSid = currentSessionIdRef.current;
    setBugs((prev) =>
      prev.map((b) => (b.id === id ? { ...b, status, updatedAt } : b)),
    );
    if (activeSid) {
      setTesterSessions((prev) =>
        prev.map((rec) =>
          rec.id === activeSid
            ? {
                ...rec,
                bugs: rec.bugs.map((b) =>
                  b.id === id ? { ...b, status, updatedAt } : b,
                ),
              }
            : rec,
        ),
      );
    }
    appendActivity('Changed bug status', 'bug-log', `${id} → ${status}`);
  };

  const handleInspectInSandbox = (route: SandboxRoute) => {
    setActiveTab('sandbox');
    if (route === 'login') {
      setSandboxLoggedIn(false);
      setSandboxRoute('login');
      return;
    }
    setSandboxLoggedIn(true);
    setSandboxRoute(route);
  };

  const handleConfirmSubmission = (note = '') => {
    const activeSid = currentSessionIdRef.current;
    const latestBugs = bugsRef.current;
    const result = gradeAssessmentSubmission(
      latestBugs,
      session.fullName,
      submissionCountRef.current,
      activeSid || undefined,
    );
    submissionRef.current = result;
    setSubmission(result);
    setSubmissionCount((c) => c + 1);
    if (activeSid) {
      setTesterSessions((prev) =>
        prev.map((rec) =>
          rec.id === activeSid
            ? {
                ...rec,
                status: 'submitted',
                submittedAt: result.submittedAt,
                bugs: latestBugs,
                submission: result,
                note: note || rec.note,
              }
            : rec,
        ),
      );
      void (async () => {
        await syncSessionToSupabase({
          id: activeSid,
          fullName: session.fullName,
          email: session.email,
          track: session.track,
          batchCode: session.batchCode || 'QA',
          startedAt: session.startedAt,
          status: 'submitted',
        });
        await syncSubmissionToSupabase(activeSid, session.email, result, note);
      })();
      appendActivity(
        'Submitted assessment',
        'submit-drawer',
        `Score: ${result.totalPoints.toFixed(1)} / ${result.maxPoints.toFixed(1)} pts (${result.exactCount} exact, ${result.partialCount} partial, ${bugs.length} logged).`,
      );
    }
    showToast(
      `Report submitted: ${result.totalPoints.toFixed(1)} / ${result.maxPoints.toFixed(1)} pts`,
    );
  };

  const safeActiveTab: ViewTab =
    !isAssessor && (activeTab === 'reports' || activeTab === 'scanner')
      ? 'sandbox'
      : activeTab === 'scanner'
        ? 'sandbox'
        : activeTab;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <TopBar
        activeTab={safeActiveTab}
        role={session.role}
        onSelectTab={(tab) => setActiveTab(tab)}
        onSubmitReport={() => {
          setOpenDrawerToResults(false);
          setSubmitDrawerOpen(true);
        }}
      />

      <main className="flex-1">
        {safeActiveTab === 'sandbox' &&
          (!sandboxLoggedIn || sandboxRoute === 'login' ? (
            <SandboxLogin
              onLogin={handleSandboxLogin}
              onLogAuthError={handleLogAuthError}
              onOpenBugLog={() => setActiveTab('bugs')}
              bugsFoundCount={bugs.length}
              candidateName={session.fullName}
            />
          ) : (
            <SandboxStore
              route={sandboxRoute}
              selectedProductId={selectedProductId}
              cart={cart}
              events={events}
              remainingTimeLabel={formatClock(remainingSeconds)}
              candidateName={session.fullName}
              onChangeRoute={(nextRoute, prodId) => {
                setSandboxRoute(nextRoute);
                if (prodId !== undefined) setSelectedProductId(prodId);
              }}
              onLogout={() => {
                setSandboxLoggedIn(false);
                setSandboxRoute('login');
              }}
              onResetAppState={() => {
                setCart([]);
                setEvents([]);
                setSandboxRoute('inventory');
                showToast('Sandbox cart and event log reset.');
              }}
              onAddToCart={(productId) => {
                setCart((prev) =>
                  prev.some((c) => c.productId === productId)
                    ? prev
                    : [...prev, { productId, quantity: 1 }],
                );
              }}
              onUpdateQty={(productId, quantity) => {
                setCart((prev) =>
                  prev.map((c) =>
                    c.productId === productId ? { ...c, quantity } : c,
                  ),
                );
              }}
              onRemoveFromCart={(productId) => {
                setCart((prev) => prev.filter((c) => c.productId !== productId));
              }}
              onClearCart={() => setCart([])}
              onRecordEvent={recordEvent}
              onOpenFlagBug={(defaults) => {
                setDrawerMode('create');
                setEditingBug(null);
                setDraftDefaults(defaults);
                setDrawerOpen(true);
              }}
            />
          ))}

        {safeActiveTab === 'bugs' && (
          <BugLog
            bugs={bugs}
            onSelectBug={(bug) => {
              setDrawerMode('edit');
              setEditingBug(bug);
              setDraftDefaults(undefined);
              setDrawerOpen(true);
            }}
            onCreateBug={() => {
              setDrawerMode('create');
              setEditingBug(null);
              setDraftDefaults({
                persona: 'qa_tester',
                route: sandboxRoute === 'login' ? 'inventory' : sandboxRoute,
              });
              setDrawerOpen(true);
            }}
            onQuickStatusChange={handleQuickStatus}
            onClearAll={() => {
              const activeSid = currentSessionIdRef.current;
              setBugs([]);
              if (activeSid) {
                setTesterSessions((prev) =>
                  prev.map((rec) => (rec.id === activeSid ? { ...rec, bugs: [] } : rec)),
                );
              }
              appendActivity('Cleared bug log', 'bug-log', 'Removed all logged bugs.');
              showToast('Cleared all logged bugs.');
            }}
            onSubmitAssessment={() => {
              setOpenDrawerToResults(false);
              setSubmitDrawerOpen(true);
            }}
            onOpenAdmin={openAdminPortal}
          />
        )}

        {isAssessor && safeActiveTab === 'reports' && (
          <ReportsView
            bugs={bugs}
            latestScan={null}
            savedReports={savedReports}
            submission={submission}
            defaultAuthor={session.fullName}
            onSaveReport={(snap) => {
              setSavedReports((prev) => [snap, ...prev]);
              showToast(`Saved report snapshot ${snap.id}.`);
            }}
            onDeleteReport={(id) => {
              setSavedReports((prev) => prev.filter((r) => r.id !== id));
              showToast(`Deleted snapshot ${id}.`);
            }}
            onSubmitAssessment={handleConfirmSubmission}
            onResetSubmission={() => setSubmission(null)}
          />
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white/70 no-print">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-slate-500">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span>BugLab QA Assessment</span>
            <span aria-hidden="true">·</span>
            <span>{session.fullName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatClock(remainingSeconds)} remaining
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSession(null)}
            className="text-slate-600 hover:text-slate-950 font-medium cursor-pointer"
          >
            Return to Assess portal
          </button>
        </div>
      </footer>

      <BugDrawer
        open={drawerOpen}
        mode={drawerMode}
        bug={editingBug}
        draftDefaults={draftDefaults}
        sessionId={currentSessionId}
        onClose={() => setDrawerOpen(false)}
        onSave={handleSaveBug}
        onDelete={handleDeleteBug}
        onReproduce={handleInspectInSandbox}
      />

      <SubmitReportDrawer
        open={submitDrawerOpen}
        bugs={bugs}
        candidateName={session.fullName}
        candidateEmail={session.email}
        submission={submission}
        openToResults={openDrawerToResults}
        onClose={() => {
          setSubmitDrawerOpen(false);
          setOpenDrawerToResults(false);
        }}
        onConfirmSubmit={handleConfirmSubmission}
        onReturnAssess={() => {
          setSubmitDrawerOpen(false);
          setOpenDrawerToResults(false);
          setSession(null);
        }}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-950 text-white text-[13px] shadow-xl animate-fade-in no-print"
        >
          <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
          <span>{toast}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
            className="ml-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
