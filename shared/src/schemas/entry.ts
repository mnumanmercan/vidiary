import { z } from 'zod';

/** Ürün kuralı: video en fazla 3 dakika (180 sn). Tek kaynak burada. */
export const MAX_DURATION_SEC = 180;

/** "YYYY-MM-DD" — kullanıcının yerel günü (client üretir, server doğrular). */
export const DateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'date "YYYY-MM-DD" formatında olmalı');

export const VideoStatusSchema = z.enum(['processing', 'ready', 'failed']);
export type VideoStatus = z.infer<typeof VideoStatusSchema>;

export const TranscriptStatusSchema = z.enum(['pending', 'done', 'failed']);
export type TranscriptStatus = z.infer<typeof TranscriptStatusSchema>;

export const DiaryEntrySchema = z.object({
  id: z.string(),
  userId: z.string(),
  date: DateStringSchema,
  durationSec: z.number().int().positive().max(MAX_DURATION_SEC),
  pausedOnce: z.boolean(),
  videoStatus: VideoStatusSchema,
  transcript: z.string().nullable(),
  transcriptStatus: TranscriptStatusSchema,
  language: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type DiaryEntry = z.infer<typeof DiaryEntrySchema>;

/** İstemcinin POST /entries ile (video multipart yanında) gönderdiği metadata. */
export const CreateEntryMetaSchema = z.object({
  date: DateStringSchema,
  durationSec: z.number().int().positive().max(MAX_DURATION_SEC),
  pausedOnce: z.boolean(),
});
export type CreateEntryMeta = z.infer<typeof CreateEntryMetaSchema>;
