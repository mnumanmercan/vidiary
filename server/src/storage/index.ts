import { env } from '../config/env.js';
import { LocalDiskProvider } from './local.js';
import { R2Provider } from './r2.js';
import type { StorageProvider } from './StorageProvider.js';

let instance: StorageProvider | null = null;

/** STORAGE_DRIVER env'ine göre tekil StorageProvider örneği döner. */
export function getStorage(): StorageProvider {
  if (!instance) {
    instance = env.STORAGE_DRIVER === 'r2' ? new R2Provider() : new LocalDiskProvider();
  }
  return instance;
}
