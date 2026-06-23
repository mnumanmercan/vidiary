import { Schema, model, Types } from 'mongoose';

export interface DiaryEntryAttrs {
  userId: Types.ObjectId;
  date: string; // "YYYY-MM-DD" (kullanıcının yerel günü)
  storageKey: string;
  durationSec: number;
  pausedOnce: boolean;
  videoStatus: 'processing' | 'ready' | 'failed';
  transcript: string | null;
  transcriptStatus: 'pending' | 'done' | 'failed';
  language: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const diaryEntrySchema = new Schema<DiaryEntryAttrs>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: true },
    storageKey: { type: String, default: '' },
    durationSec: { type: Number, required: true },
    pausedOnce: { type: Boolean, required: true },
    videoStatus: {
      type: String,
      enum: ['processing', 'ready', 'failed'],
      default: 'processing',
    },
    transcript: { type: String, default: null },
    transcriptStatus: {
      type: String,
      enum: ['pending', 'done', 'failed'],
      default: 'pending',
    },
    language: { type: String, default: null },
  },
  { timestamps: true },
);

// Ürün kuralı (DB seviyesinde): kullanıcı başına gün başına en fazla bir entry.
diaryEntrySchema.index({ userId: 1, date: 1 }, { unique: true });

export const DiaryEntryModel = model<DiaryEntryAttrs>('DiaryEntry', diaryEntrySchema);
