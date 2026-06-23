/**
 * IndexedDB tabanlı GEÇİCİ tampon (harici kütüphane yok).
 * Amaç: backend gelene kadar (Faz 3) çekilen günlüğü kazara yenilemelere karşı
 * korumak. Offline-first DEĞİL; başarılı yüklemeden sonra temizlenir.
 */

export interface PendingEntry {
  date: string; // "YYYY-MM-DD" (keyPath)
  blob: Blob;
  mimeType: string;
  durationSec: number;
  pausedOnce: boolean;
  createdAt: string; // ISO
}

const DB_NAME = 'vidieary';
const DB_VERSION = 1;
const STORE = 'pendingEntries';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'date' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB açılamadı'));
  });
}

function runTx<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB işlemi başarısız'));
        tx.oncomplete = () => db.close();
      }),
  );
}

export function savePendingEntry(entry: PendingEntry): Promise<IDBValidKey> {
  return runTx('readwrite', (store) => store.put(entry));
}

export function getPendingEntry(date: string): Promise<PendingEntry | undefined> {
  return runTx('readonly', (store) => store.get(date) as IDBRequest<PendingEntry | undefined>);
}

export function deletePendingEntry(date: string): Promise<undefined> {
  return runTx('readwrite', (store) => store.delete(date) as IDBRequest<undefined>);
}
