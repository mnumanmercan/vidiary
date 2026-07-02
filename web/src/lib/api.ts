import type {
  AuthResponse,
  CreateEntryMeta,
  DiaryEntry,
  EntrySummary,
  LoginInput,
  RegisterInput,
  StreakResponse,
  User,
} from './apiTypes';

const BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';

/** Backend'in { error: { code, message } } formatını taşıyan istisna. */
export class ApiException extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiException';
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string | null;
}

function parseError(data: unknown, status: number): ApiException {
  const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
  return new ApiException(err?.message ?? 'İstek başarısız oldu.', err?.code ?? 'ERROR', status);
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const res = await fetch(`${BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  const data: unknown = text ? JSON.parse(text) : null;
  if (!res.ok) throw parseError(data, res.status);
  return data as T;
}

export const api = {
  register: (input: RegisterInput) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: input }),
  login: (input: LoginInput) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: input }),
  me: (token: string) => request<User>('/auth/me', { token }),

  entriesToday: (date: string, token: string) =>
    request<{ entry: DiaryEntry | null }>(`/entries/today?date=${encodeURIComponent(date)}`, {
      token,
    }),
  entries: (token: string) => request<{ entries: EntrySummary[] }>('/entries', { token }),
  entry: (id: string, token: string) => request<DiaryEntry>(`/entries/${id}`, { token }),
  entryVideoUrl: (id: string, token: string) =>
    request<{ url: string }>(`/entries/${id}/video-url`, { token }),
  stats: (token: string, today: string) =>
    request<StreakResponse>(`/stats/streak?today=${encodeURIComponent(today)}`, { token }),

  /** Video + metadata'yı multipart olarak yükler (one-per-day backend'de zorlanır). */
  async uploadEntry(blob: Blob, meta: CreateEntryMeta, token: string): Promise<DiaryEntry> {
    const form = new FormData();
    form.append('date', meta.date);
    form.append('durationSec', String(meta.durationSec));
    form.append('pausedOnce', String(meta.pausedOnce));
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    form.append('video', blob, `diary.${ext}`);

    const res = await fetch(`${BASE}/entries`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const text = await res.text();
    const data: unknown = text ? JSON.parse(text) : null;
    if (!res.ok) throw parseError(data, res.status);
    return data as DiaryEntry;
  },
};
