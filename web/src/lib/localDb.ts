/**
 * IndexedDB tabanlı GEÇİCİ tampon (harici kütüphane yok).
 * Amaç: çekilen günlüğü, backend'e başarıyla yüklenene kadar kazara yenileme/ağ
 * hatalarına karşı korumak. Anahtar KULLANICIYA göredir (`${userId}:${date}`),
 * böylece farklı hesaplar birbirinin kaydını görmez. Yükleme başarılı olunca silinir.
 */

export interface PendingEntry {
  key: string; // `${userId}:${date}`
  userId: string;
  date: string;
  blob: Blob;
  mimeType: string;
  durationSec: number;
  pausedOnce: boolean;
  createdAt: string;
}

const DB_NAME = 'vidieary';
const DB_VERSION = 2;
const STORE = 'pendingEntries';

function bufferKey(userId: string, date: string): string {
  return `${userId}:${date}`;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      // v1'de keyPath 'date' idi (kullanıcıdan bağımsız). v2'de kullanıcıya göre
      // anahtarlamak için store'u yeniden oluştururuz (eski tampon temizlenir).
      if (db.objectStoreNames.contains(STORE)) db.deleteObjectStore(STORE);
      db.createObjectStore(STORE, { keyPath: 'key' });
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

export function savePendingEntry(entry: Omit<PendingEntry, 'key'>): Promise<IDBValidKey> {
  const full: PendingEntry = { ...entry, key: bufferKey(entry.userId, entry.date) };
  return runTx('readwrite', (store) => store.put(full));
}

export function getPendingEntry(userId: string, date: string): Promise<PendingEntry | undefined> {
  return runTx(
    'readonly',
    (store) => store.get(bufferKey(userId, date)) as IDBRequest<PendingEntry | undefined>,
  );
}

export function deletePendingEntry(userId: string, date: string): Promise<undefined> {
  return runTx('readwrite', (store) => store.delete(bufferKey(userId, date)) as IDBRequest<undefined>);
}
