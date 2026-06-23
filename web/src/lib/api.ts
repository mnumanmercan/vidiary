import type { AuthResponse, LoginInput, RegisterInput, User } from './apiTypes';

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

  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiException(
      err?.message ?? 'İstek başarısız oldu.',
      err?.code ?? 'ERROR',
      res.status,
    );
  }
  return data as T;
}

export const api = {
  register: (input: RegisterInput) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: input }),
  login: (input: LoginInput) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: input }),
  me: (token: string) => request<User>('/auth/me', { token }),
};
