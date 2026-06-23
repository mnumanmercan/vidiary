import { z } from 'zod';
import { UserSchema } from './user.js';
import { DiaryEntrySchema } from './entry.js';

/** Giriş/kayıt yanıtı: Bearer token + güvenli kullanıcı. */
export const AuthResponseSchema = z.object({
  token: z.string(),
  user: UserSchema,
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

/** Takvim/streak için hafif entry özeti (transcript gövdesi taşınmaz). */
export const EntrySummarySchema = DiaryEntrySchema.pick({
  id: true,
  date: true,
  durationSec: true,
  videoStatus: true,
  transcriptStatus: true,
});
export type EntrySummary = z.infer<typeof EntrySummarySchema>;

export const StreakResponseSchema = z.object({
  currentStreak: z.number().int().nonnegative(),
  totalEntries: z.number().int().nonnegative(),
});
export type StreakResponse = z.infer<typeof StreakResponseSchema>;

/** Tutarlı hata response formatı. */
export const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
