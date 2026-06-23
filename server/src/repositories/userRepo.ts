import type { HydratedDocument } from 'mongoose';
import { UserModel, type UserAttrs } from '../models/User.js';
import type { UserRecord, UserRepoPort } from '../services/authService.js';

function toRecord(doc: HydratedDocument<UserAttrs>): UserRecord {
  return {
    id: doc._id.toString(),
    email: doc.email,
    name: doc.name,
    passwordHash: doc.passwordHash,
    createdAt: doc.createdAt,
  };
}

/** Mongoose tabanlı UserRepoPort implementasyonu. Mongoose detayı buraya hapsedilir. */
export const userRepo: UserRepoPort = {
  async findByEmail(email) {
    const doc = await UserModel.findOne({ email: email.toLowerCase() });
    return doc ? toRecord(doc) : null;
  },
  async findById(id) {
    const doc = await UserModel.findById(id).catch(() => null);
    return doc ? toRecord(doc) : null;
  },
  async create(data) {
    const doc = await UserModel.create(data);
    return toRecord(doc);
  },
};
