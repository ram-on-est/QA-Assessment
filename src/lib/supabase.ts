import type { BugRecord, SubmissionResult, TesterActivityLog } from '../types';

function normalizeSupabaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.origin;
  } catch {
    return trimmed.replace(/\/+$/, '');
  }
}

const SUPABASE_URL = normalizeSupabaseUrl(
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '',
);
const SUPABASE_ANON_KEY = (
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || ''
)
  .trim()
  .replace(/^["']|["']$/g, '');

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function getHeaders(accessToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=minimal',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.startsWith('sb_')) {
    headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  }
  return headers;
}

export async function signInAdminWithSupabase(
  email: string,
  password: string,
): Promise<{ accessToken: string; email: string } | { error: string }> {
  if (!isSupabaseConfigured()) {
    return { error: 'Supabase environment variables are not configured.' };
  }
  if (!/^https?:\/\//i.test(SUPABASE_URL)) {
    return { error: 'VITE_SUPABASE_URL must start with https:// (no quotes or extra spaces).' };
  }

  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      user?: { email?: string };
      error_description?: string;
      msg?: string;
      message?: string;
      error?: string;
      error_code?: string;
    };

    if (!res.ok || !data.access_token) {
      const detail =
        data.error_description ||
        data.msg ||
        data.message ||
        data.error ||
        `Authentication failed (HTTP ${res.status}).`;
      const code = data.error_code ? ` (${data.error_code})` : '';
      return {
        error: `${detail}${code}`,
      };
    }

    return {
      accessToken: data.access_token,
      email: data.user?.email || email.trim(),
    };
  } catch {
    return { error: 'Unable to reach Supabase Auth endpoint.' };
  }
}

export async function syncSessionToSupabase(session: {
  id: string;
  fullName: string;
  email: string;
  track: string;
  batchCode: string;
  startedAt: string;
  status?: 'in_progress' | 'submitted' | 'auto_submitted';
}): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/qa_sessions`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        id: session.id,
        full_name: session.fullName,
        email: session.email,
        track: session.track,
        batch_code: session.batchCode,
        started_at: session.startedAt,
        status: session.status || 'in_progress',
      }),
    });
  } catch {
    // Non-blocking sync failure keeps local assessment running smoothly
  }
}

export async function syncBugToSupabase(sessionId: string, bug: BugRecord): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/qa_bugs`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        id: bug.id,
        session_id: sessionId,
        rule_id: bug.ruleId || null,
        difficulty: bug.difficulty || null,
        title: bug.title,
        severity: bug.severity,
        status: bug.status,
        category: bug.category,
        route: bug.route,
        selector: bug.selector,
        source: bug.source,
        expected: bug.expected,
        actual: bug.actual,
        steps_to_reproduce: bug.stepsToReproduce,
        evidence: bug.evidence,
        notes: bug.notes,
        created_at: bug.createdAt,
        updated_at: bug.updatedAt,
      }),
    });
  } catch {
    // Non-blocking
  }
}

export async function syncSubmissionToSupabase(
  sessionId: string,
  candidateEmail: string,
  submission: SubmissionResult,
  note = '',
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const tierPts = (tier: string) =>
    submission.byTier.find((t) => t.difficulty === tier)?.points || 0;

  try {
    await fetch(`${SUPABASE_URL}/rest/v1/qa_submissions`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        id: submission.id,
        session_id: sessionId,
        candidate_name: submission.candidateName,
        candidate_email: candidateEmail,
        total_points: submission.totalPoints,
        max_points: submission.maxPoints,
        percentage: submission.percentage,
        exact_count: submission.exactCount,
        partial_count: submission.partialCount,
        unmatched_count: submission.unmatchedCount,
        missed_count: submission.missedCount,
        easy_points: tierPts('Easy'),
        medium_points: tierPts('Medium'),
        hard_points: tierPts('Hard'),
        super_hard_points: tierPts('Super Hard'),
        auto_submitted: Boolean(submission.autoSubmitted),
        note,
        items: submission.items,
        submitted_at: submission.submittedAt,
      }),
    });
  } catch {
    // Non-blocking
  }
}

export async function syncActivityLogToSupabase(log: TesterActivityLog): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/qa_activity_logs`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        id: log.id,
        session_id: log.sessionId,
        actor_name: log.actorName,
        actor_email: log.actorEmail,
        action: log.action,
        route: log.route,
        details: log.details,
        created_at: log.timestamp,
      }),
    });
  } catch {
    // Non-blocking
  }
}

export interface SupabaseAdminPayload {
  sessions: Record<string, unknown>[];
  bugs: Record<string, unknown>[];
  submissions: Record<string, unknown>[];
  logs: Record<string, unknown>[];
}

export async function fetchAdminDataFromSupabase(
  accessToken: string,
): Promise<{ data: SupabaseAdminPayload } | { error: string }> {
  if (!isSupabaseConfigured() || !accessToken) {
    return { error: 'Supabase session is not active.' };
  }
  if (!/^https?:\/\//i.test(SUPABASE_URL)) {
    return { error: 'Invalid VITE_SUPABASE_URL format. Expected https://...' };
  }
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${accessToken}`,
  };
  try {
    const [sessionsRes, bugsRes, submissionsRes, logsRes] = await Promise.all([
      fetch(`${SUPABASE_URL}/rest/v1/qa_sessions?order=started_at.desc&limit=200`, {
        headers,
      }),
      fetch(`${SUPABASE_URL}/rest/v1/qa_bugs?order=created_at.desc&limit=1000`, {
        headers,
      }),
      fetch(`${SUPABASE_URL}/rest/v1/qa_submissions?order=submitted_at.desc&limit=200`, {
        headers,
      }),
      fetch(`${SUPABASE_URL}/rest/v1/qa_activity_logs?order=created_at.desc&limit=500`, {
        headers,
      }),
    ]);

    if (sessionsRes.status === 401 || sessionsRes.status === 403) {
      return {
        error:
          'Access denied by Supabase Row Level Security. Add your email to public.qa_admins.',
      };
    }

    if (!sessionsRes.ok || !bugsRes.ok || !submissionsRes.ok || !logsRes.ok) {
      return {
        error:
          'Could not load Supabase tables. Verify that schema.sql has been executed in your SQL Editor.',
      };
    }

    const [sessions, bugs, submissions, logs] = await Promise.all([
      sessionsRes.json(),
      bugsRes.json(),
      submissionsRes.json(),
      logsRes.json(),
    ]);
    return { data: { sessions, bugs, submissions, logs } };
  } catch {
    return { error: 'Unable to reach Supabase REST endpoint.' };
  }
}

export async function deleteSessionFromSupabase(
  accessToken: string,
  sessionId: string,
): Promise<{ ok: true } | { error: string }> {
  if (!isSupabaseConfigured() || !accessToken) {
    return { error: 'Supabase session is not active.' };
  }
  if (!/^https?:\/\//i.test(SUPABASE_URL)) {
    return { error: 'Invalid VITE_SUPABASE_URL format.' };
  }
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/qa_sessions?id=eq.${encodeURIComponent(sessionId)}`,
      {
        method: 'DELETE',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${accessToken}`,
        },
      },
    );
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        return {
          error:
            'Delete blocked by Supabase RLS. Run the sessions_admin_delete policy in SQL Editor.',
        };
      }
      return { error: `Failed to delete session (HTTP ${res.status}).` };
    }
    return { ok: true };
  } catch {
    return { error: 'Unable to reach Supabase REST endpoint.' };
  }
}
