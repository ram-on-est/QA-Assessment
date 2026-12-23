import type {
  BugAttachment,
  BugRecord,
  SubmissionResult,
  TesterActivityLog,
  TesterSessionRecord,
} from '../types';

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

export const NO_HIRE_RETENTION_DAYS = 3;
export const NO_HIRE_RETENTION_MS = NO_HIRE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const ATTACHMENT_RETENTION_DAYS = 1;
export const ATTACHMENT_RETENTION_MS = ATTACHMENT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_BUG = 3;

export function isExpiredAttachment(att: BugAttachment): boolean {
  const uploadedMs = new Date(att.uploadedAt).getTime();
  if (Number.isNaN(uploadedMs)) return false;
  return Date.now() - uploadedMs >= ATTACHMENT_RETENTION_MS;
}

export function isExpiredNoHireSession(
  record: TesterSessionRecord,
  manualScore = 0,
): boolean {
  if (!record.submission || !record.submittedAt) return false;
  const finalScore = record.submission.totalPoints + manualScore;
  if (finalScore >= 10) return false;
  const submittedMs = new Date(record.submittedAt).getTime();
  if (Number.isNaN(submittedMs)) return false;
  return Date.now() - submittedMs >= NO_HIRE_RETENTION_MS;
}

const syncedSessionIds = new Set<string>();
const inFlightSessionSyncs = new Map<string, Promise<boolean>>();

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 12_000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function getHeaders(accessToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
    // Plain INSERT only: resolution=merge-duplicates requires SELECT/UPDATE RLS
    // policies which anonymous candidates intentionally do not have.
    Prefer: 'return=minimal',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else if (SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.startsWith('sb_')) {
    headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  }
  return headers;
}

const LOCAL_CHANNEL_NAME = 'buglab_realtime_v1';

export function notifyLocalRealtime(): void {
  try {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(LOCAL_CHANNEL_NAME);
    ch.postMessage({ type: 'update', ts: Date.now() });
    ch.close();
  } catch {
    // Ignore in unsupported environments
  }
}

export function subscribeLocalRealtime(onUpdate: () => void): () => void {
  try {
    if (typeof BroadcastChannel === 'undefined') return () => {};
    const ch = new BroadcastChannel(LOCAL_CHANNEL_NAME);
    ch.onmessage = () => onUpdate();
    return () => {
      try {
        ch.close();
      } catch {
        // ignore
      }
    };
  } catch {
    return () => {};
  }
}

export interface SupabaseAuthSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  email: string;
}

export async function signInAdminWithSupabase(
  email: string,
  password: string,
): Promise<SupabaseAuthSession | { error: string }> {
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
      refresh_token?: string;
      expires_in?: number;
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
      refreshToken: data.refresh_token,
      expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : undefined,
      email: data.user?.email || email.trim(),
    };
  } catch {
    return { error: 'Unable to reach Supabase Auth endpoint.' };
  }
}

export async function refreshSupabaseSession(
  refreshToken: string,
): Promise<SupabaseAuthSession | null> {
  if (!isSupabaseConfigured() || !refreshToken) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      user?: { email?: string };
    };
    if (!data.access_token) return null;
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      expiresAt: data.expires_in ? Date.now() + data.expires_in * 1000 : undefined,
      email: data.user?.email || '',
    };
  } catch {
    return null;
  }
}

export async function signOutAdminFromSupabase(accessToken?: string): Promise<void> {
  if (!isSupabaseConfigured() || !accessToken) return;
  try {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    // Non-blocking logout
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
}): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  if (syncedSessionIds.has(session.id)) return true;

  const existing = inFlightSessionSyncs.get(session.id);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/qa_sessions`, {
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
      if (res.ok || res.status === 409) {
        syncedSessionIds.add(session.id);
        if (res.ok) notifyLocalRealtime();
        return true;
      }
      return false;
    } catch {
      // Non-blocking sync failure keeps local assessment running smoothly
      return false;
    } finally {
      inFlightSessionSyncs.delete(session.id);
    }
  })();

  inFlightSessionSyncs.set(session.id, promise);
  return promise;
}

export async function waitForSessionSync(sessionId: string): Promise<void> {
  const pending = inFlightSessionSyncs.get(sessionId);
  if (pending) {
    await pending;
  }
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxWidth = 960;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadBugAttachment(
  sessionId: string | null,
  file: File,
): Promise<{ attachment: BugAttachment } | { error: string }> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  if (!allowed.includes(file.type)) {
    return { error: 'Only PNG, JPG, WEBP, or GIF images are supported.' };
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return { error: 'Each image must be 5 MB or smaller.' };
  }

  const uploadedAt = new Date().toISOString();
  const safeId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const ext =
    file.type === 'image/png'
      ? 'png'
      : file.type === 'image/webp'
        ? 'webp'
        : file.type === 'image/gif'
          ? 'gif'
          : 'jpg';
  const safeFolder = (sessionId || 'local').replace(/[^a-zA-Z0-9_-]/g, '');
  const storagePath = `${safeFolder}/${safeId}.${ext}`;

  if (isSupabaseConfigured() && /^https?:\/\//i.test(SUPABASE_URL)) {
    try {
      const headers: Record<string, string> = {
        apikey: SUPABASE_ANON_KEY,
        'Content-Type': file.type,
      };
      if (SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.startsWith('sb_')) {
        headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
      }
      const res = await fetchWithTimeout(
        `${SUPABASE_URL}/storage/v1/object/bug-attachments/${storagePath}`,
        {
          method: 'POST',
          headers,
          body: file,
        },
        15_000,
      );
      if (res.ok) {
        return {
          attachment: {
            id: `ATT-${safeId.toUpperCase()}`,
            name: file.name,
            url: `${SUPABASE_URL}/storage/v1/object/public/bug-attachments/${storagePath}`,
            storagePath,
            mimeType: file.type,
            size: file.size,
            uploadedAt,
          },
        };
      }
    } catch {
      // Fall through to compact local data URL preview if Storage bucket isn't ready
    }
  }

  try {
    const dataUrl = await compressImageToDataUrl(file);
    return {
      attachment: {
        id: `ATT-${safeId.toUpperCase()}`,
        name: file.name,
        url: dataUrl,
        mimeType: 'image/jpeg',
        size: file.size,
        uploadedAt,
      },
    };
  } catch {
    return { error: 'Could not process image attachment.' };
  }
}

export async function syncBugToSupabase(sessionId: string, bug: BugRecord): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    await waitForSessionSync(sessionId);
    const activeAttachments = (bug.attachments || []).filter((a) => !isExpiredAttachment(a));
    const basePayload: Record<string, unknown> = {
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
    };

    let res = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/qa_bugs`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        ...basePayload,
        attachments: activeAttachments,
      }),
    });

    // Backward-compatible retry if schema migration for `attachments` hasn't been run yet
    if (res.status === 400) {
      const errText = await res.clone().text().catch(() => '');
      if (errText.toLowerCase().includes('attachments')) {
        res = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/qa_bugs`, {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify(basePayload),
        });
      }
    }

    if (res.ok) notifyLocalRealtime();
  } catch {
    // Non-blocking
  }
}

function ensureUniqueSubmissionId(rawId: string, sessionId: string): string {
  const id = (rawId || '').trim();
  if (/^SUB-\d{1,4}$/i.test(id)) {
    return `SUB-${sessionId.replace(/^SES-/i, '')}-${id.slice(4)}`;
  }
  return id || `SUB-${sessionId.replace(/^SES-/i, '')}-${Date.now().toString(36).toUpperCase()}`;
}

export async function syncSubmissionToSupabase(
  sessionId: string,
  candidateEmail: string,
  submission: SubmissionResult,
  note = '',
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const tierPts = (tier: string) =>
    submission.byTier.find((t) => t.difficulty === tier)?.points || 0;

  try {
    await waitForSessionSync(sessionId);
    const body = JSON.stringify({
      id: ensureUniqueSubmissionId(submission.id, sessionId),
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
    });
    const res = await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/qa_submissions`, {
      method: 'POST',
      headers: getHeaders(),
      body,
      keepalive: body.length < 50_000,
    });
    if (res.ok) notifyLocalRealtime();
    return res.ok || res.status === 409;
  } catch {
    // Non-blocking
    return false;
  }
}

export async function syncActivityLogToSupabase(log: TesterActivityLog): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    if (log.sessionId) {
      await waitForSessionSync(log.sessionId);
    }
    await fetchWithTimeout(`${SUPABASE_URL}/rest/v1/qa_activity_logs`, {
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
      fetchWithTimeout(`${SUPABASE_URL}/rest/v1/qa_sessions?order=started_at.desc&limit=300`, {
        headers,
      }),
      fetchWithTimeout(`${SUPABASE_URL}/rest/v1/qa_bugs?order=created_at.desc&limit=2000`, {
        headers,
      }),
      fetchWithTimeout(`${SUPABASE_URL}/rest/v1/qa_submissions?order=submitted_at.desc&limit=300`, {
        headers,
      }),
      fetchWithTimeout(`${SUPABASE_URL}/rest/v1/qa_activity_logs?order=created_at.desc&limit=500`, {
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

export async function purgeExpiredNoHireInSupabase(
  accessToken: string,
): Promise<{ deleted: number } | { unavailable: true } | { error: string }> {
  if (!isSupabaseConfigured() || !accessToken || !/^https?:\/\//i.test(SUPABASE_URL)) {
    return { unavailable: true };
  }
  try {
    const res = await fetchWithTimeout(
      `${SUPABASE_URL}/rest/v1/rpc/purge_expired_no_hire_sessions`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      },
    );
    if (res.status === 404) {
      // RPC not installed yet in Supabase SQL Editor
      return { unavailable: true };
    }
    if (!res.ok) {
      return { error: `Retention cleanup failed (HTTP ${res.status}).` };
    }
    const deleted = Number(await res.json().catch(() => 0));
    return { deleted: Number.isFinite(deleted) ? deleted : 0 };
  } catch {
    return { unavailable: true };
  }
}

export async function purgeExpiredAttachmentsInSupabase(
  accessToken: string,
): Promise<{ deleted: number } | { unavailable: true } | { error: string }> {
  if (!isSupabaseConfigured() || !accessToken || !/^https?:\/\//i.test(SUPABASE_URL)) {
    return { unavailable: true };
  }
  try {
    const res = await fetchWithTimeout(
      `${SUPABASE_URL}/rest/v1/rpc/purge_expired_bug_attachments`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      },
    );
    if (res.status === 404) {
      return { unavailable: true };
    }
    if (!res.ok) {
      return { error: `Attachment cleanup failed (HTTP ${res.status}).` };
    }
    const deleted = Number(await res.json().catch(() => 0));
    return { deleted: Number.isFinite(deleted) ? deleted : 0 };
  } catch {
    return { unavailable: true };
  }
}

export type RealtimeStatus = 'connecting' | 'live' | 'reconnecting';

export function subscribeToSupabaseRealtime(
  accessToken: string,
  onChange: () => void,
  onStatus?: (status: RealtimeStatus) => void,
): () => void {
  if (!isSupabaseConfigured() || !accessToken || !/^https?:\/\//i.test(SUPABASE_URL)) {
    return () => {};
  }

  let closed = false;
  let socket: WebSocket | null = null;
  let heartbeatTimer: number | null = null;
  let reconnectTimer: number | null = null;
  let attempt = 0;
  let refCounter = 1;

  const wsBase = SUPABASE_URL.replace(/^http/i, 'ws');
  const wsUrl = `${wsBase}/realtime/v1/websocket?apikey=${encodeURIComponent(
    SUPABASE_ANON_KEY,
  )}&vsn=1.0.0`;

  const clearTimers = () => {
    if (heartbeatTimer !== null) {
      window.clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const connect = () => {
    if (closed) return;
    onStatus?.(attempt === 0 ? 'connecting' : 'reconnecting');

    try {
      socket = new WebSocket(wsUrl);
    } catch {
      scheduleReconnect();
      return;
    }

    socket.onopen = () => {
      if (closed || !socket) return;
      attempt = 0;
      const joinRef = String(refCounter++);
      socket.send(
        JSON.stringify({
          topic: 'realtime:public',
          event: 'phx_join',
          payload: {
            config: {
              broadcast: { self: false },
              presence: { key: '' },
              postgres_changes: [
                { event: '*', schema: 'public', table: 'qa_sessions' },
                { event: '*', schema: 'public', table: 'qa_bugs' },
                { event: '*', schema: 'public', table: 'qa_submissions' },
                { event: '*', schema: 'public', table: 'qa_activity_logs' },
              ],
            },
            access_token: accessToken,
          },
          ref: joinRef,
        }),
      );

      heartbeatTimer = window.setInterval(() => {
        if (!socket || socket.readyState !== WebSocket.OPEN) return;
        socket.send(
          JSON.stringify({
            topic: 'phoenix',
            event: 'heartbeat',
            payload: {},
            ref: String(refCounter++),
          }),
        );
      }, 25000);
    };

    socket.onmessage = (event) => {
      if (closed) return;
      try {
        const msg = JSON.parse(String(event.data)) as {
          topic?: string;
          event?: string;
          payload?: { status?: string };
        };
        if (
          msg.topic === 'realtime:public' &&
          msg.event === 'phx_reply' &&
          msg.payload?.status === 'ok'
        ) {
          onStatus?.('live');
        } else if (msg.event === 'postgres_changes') {
          onChange();
        }
      } catch {
        // Ignore malformed frames
      }
    };

    socket.onclose = () => {
      clearTimers();
      if (!closed) scheduleReconnect();
    };

    socket.onerror = () => {
      // onclose will handle reconnect cleanly
    };
  };

  const scheduleReconnect = () => {
    if (closed) return;
    onStatus?.('reconnecting');
    const delay = Math.min(10000, 1500 * Math.pow(1.6, attempt++));
    reconnectTimer = window.setTimeout(connect, delay);
  };

  connect();

  return () => {
    closed = true;
    clearTimers();
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      socket.close();
    }
    socket = null;
  };
}

export async function syncLocalSessionsToSupabase(
  accessToken: string,
  sessions: TesterSessionRecord[],
  logs: TesterActivityLog[],
): Promise<{ synced: number } | { error: string }> {
  if (!isSupabaseConfigured() || !accessToken) {
    return { error: 'Supabase session is not active.' };
  }
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    Prefer: 'return=minimal',
  };

  try {
    let synced = 0;
    for (const s of sessions) {
      const sesRes = await fetch(`${SUPABASE_URL}/rest/v1/qa_sessions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id: s.id,
          full_name: s.fullName,
          email: s.email,
          track: s.track,
          batch_code: 'QA',
          started_at: s.startedAt,
          submitted_at: s.submittedAt || null,
          status: s.status,
        }),
      });
      if (!sesRes.ok && sesRes.status !== 409) {
        const body = await sesRes.text().catch(() => '');
        return {
          error: `Session sync failed (HTTP ${sesRes.status}): ${body || 'Check RLS policies.'}`,
        };
      }

      if (s.bugs.length > 0) {
        const bugRes = await fetch(`${SUPABASE_URL}/rest/v1/qa_bugs`, {
          method: 'POST',
          headers,
          body: JSON.stringify(
            s.bugs.map((bug) => ({
              id: bug.id,
              session_id: s.id,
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
            })),
          ),
        });
        if (!bugRes.ok && bugRes.status !== 409) {
          const body = await bugRes.text().catch(() => '');
          return { error: `Bug sync failed (HTTP ${bugRes.status}): ${body}` };
        }
      }

      if (s.submission) {
        const sub = s.submission;
        const tierPts = (tier: string) =>
          sub.byTier.find((t) => t.difficulty === tier)?.points || 0;
        const subRes = await fetch(`${SUPABASE_URL}/rest/v1/qa_submissions`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            id: ensureUniqueSubmissionId(sub.id, s.id),
            session_id: s.id,
            candidate_name: sub.candidateName,
            candidate_email: s.email,
            total_points: sub.totalPoints,
            max_points: sub.maxPoints,
            percentage: sub.percentage,
            exact_count: sub.exactCount,
            partial_count: sub.partialCount,
            unmatched_count: sub.unmatchedCount,
            missed_count: sub.missedCount,
            easy_points: tierPts('Easy'),
            medium_points: tierPts('Medium'),
            hard_points: tierPts('Hard'),
            super_hard_points: tierPts('Super Hard'),
            auto_submitted: Boolean(sub.autoSubmitted),
            note: s.note || '',
            items: sub.items,
            submitted_at: sub.submittedAt,
          }),
        });
        if (!subRes.ok && subRes.status !== 409) {
          const body = await subRes.text().catch(() => '');
          return { error: `Submission sync failed (HTTP ${subRes.status}): ${body}` };
        }
      }
      synced += 1;
    }

    const sessionIds = new Set(sessions.map((s) => s.id));
    const relatedLogs = logs.filter((l) => sessionIds.has(l.sessionId));
    if (relatedLogs.length > 0) {
      await fetch(`${SUPABASE_URL}/rest/v1/qa_activity_logs`, {
        method: 'POST',
        headers,
        body: JSON.stringify(
          relatedLogs.map((log) => ({
            id: log.id,
            session_id: log.sessionId,
            actor_name: log.actorName,
            actor_email: log.actorEmail,
            action: log.action,
            route: log.route,
            details: log.details,
            created_at: log.timestamp,
          })),
        ),
      });
    }

    return { synced };
  } catch {
    return { error: 'Unable to reach Supabase while syncing local sessions.' };
  }
}
