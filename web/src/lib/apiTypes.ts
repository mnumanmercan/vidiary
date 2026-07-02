/**
 * API DTO tipleri. Şimdilik @vidieary/shared'ın aynası (web henüz shared'ı bundle
 * etmiyor). Backend, zod şemalarıyla tek doğruluk kaynağı olmayı sürdürür; bu tipler
 * yalnızca derleme zamanı sözleşmesidir.
 */
export interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface RegisterInput {
  email: string;
  name: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export type VideoStatus = 'processing' | 'ready' | 'failed';
export type TranscriptStatus = 'pending' | 'done' | 'failed';

export interface DiaryEntry {
  id: string;
  userId: string;
  date: string;
  durationSec: number;
  pausedOnce: boolean;
  videoStatus: VideoStatus;
  transcript: string | null;
  transcriptStatus: TranscriptStatus;
  language: string | null;
  createdAt: string;
}

export interface EntrySummary {
  id: string;
  date: string;
  durationSec: number;
  videoStatus: VideoStatus;
  transcriptStatus: TranscriptStatus;
}

export interface CreateEntryMeta {
  date: string;
  durationSec: number;
  pausedOnce: boolean;
}

export interface StreakResponse {
  currentStreak: number;
  totalEntries: number;
}
