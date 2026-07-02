import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { env } from '../config/env.js';
import type { StorageProvider } from './StorageProvider.js';
import { localFilePath, signLocalUrl } from './localFiles.js';

/** Geliştirme/test için: dosyaları yerel diske yazar, imzalı /files URL'i servis eder. */
export class LocalDiskProvider implements StorageProvider {
  async save(key: string, data: Buffer | NodeJS.ReadableStream): Promise<void> {
    const path = localFilePath(key);
    await mkdir(dirname(path), { recursive: true });
    if (Buffer.isBuffer(data)) {
      await writeFile(path, data);
    } else {
      await pipeline(data, createWriteStream(path));
    }
  }

  async read(key: string): Promise<Buffer> {
    return readFile(localFilePath(key));
  }

  async getSignedUrl(key: string, expiresInSeconds: number): Promise<string> {
    return signLocalUrl(key, expiresInSeconds || env.FILE_URL_TTL_SEC);
  }

  async delete(key: string): Promise<void> {
    await rm(localFilePath(key), { force: true });
  }
}
