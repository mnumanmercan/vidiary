/**
 * Tüm depolama erişimi bu arayüz arkasında. Geri kalan kod somut implementasyonu
 * (yerel disk / R2) bilmez. STORAGE_DRIVER env'i ile seçilir.
 */
export interface StorageProvider {
  save(key: string, data: Buffer | NodeJS.ReadableStream, contentType: string): Promise<void>;
  /** Anahtardaki içeriği bellek tamponu olarak okur (arka plan işleme için). */
  read(key: string): Promise<Buffer>;
  getSignedUrl(key: string, expiresInSeconds: number): Promise<string>;
  delete(key: string): Promise<void>;
}
