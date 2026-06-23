import { type HydratedDocument, Types } from 'mongoose';
import { DiaryEntryModel, type DiaryEntryAttrs } from '../models/DiaryEntry.js';
import type { EntryRecord, EntryRepoPort } from '../services/entryService.js';

function toRecord(doc: HydratedDocument<DiaryEntryAttrs>): EntryRecord {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    date: doc.date,
    storageKey: doc.storageKey,
    durationSec: doc.durationSec,
    pausedOnce: doc.pausedOnce,
    videoStatus: doc.videoStatus,
    transcript: doc.transcript,
    transcriptStatus: doc.transcriptStatus,
    language: doc.language,
    createdAt: doc.createdAt,
  };
}

function isValidObjectId(id: string): boolean {
  return Types.ObjectId.isValid(id);
}

/** Mongoose tabanlı EntryRepoPort. Mongoose detayı buraya hapsedilir. */
export const entryRepo: EntryRepoPort = {
  async findByUserAndDate(userId, date) {
    const doc = await DiaryEntryModel.findOne({ userId, date });
    return doc ? toRecord(doc) : null;
  },
  async create(data) {
    const doc = await DiaryEntryModel.create({
      userId: new Types.ObjectId(data.userId),
      date: data.date,
      durationSec: data.durationSec,
      pausedOnce: data.pausedOnce,
    });
    return toRecord(doc);
  },
  async setStorageKey(id, storageKey, videoStatus) {
    await DiaryEntryModel.updateOne({ _id: id }, { storageKey, videoStatus });
  },
  async listByUser(userId) {
    const docs = await DiaryEntryModel.find({ userId }).sort({ date: -1 });
    return docs.map(toRecord);
  },
  async findByIdForUser(id, userId) {
    if (!isValidObjectId(id)) return null;
    const doc = await DiaryEntryModel.findOne({ _id: id, userId });
    return doc ? toRecord(doc) : null;
  },
};
