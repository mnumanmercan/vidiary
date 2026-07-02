import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Modülleri dinamik import etmeden ÖNCE env'i ayarla (localFiles baseDir'i
// import anında hesaplar).
const dir = mkdtempSync(join(tmpdir(), 'vid-store-'));
process.env.UPLOAD_DIR = dir;
process.env.JWT_SECRET = 'test-secret';
process.env.PUBLIC_API_URL = 'http://localhost:3000';

test('LocalDiskProvider: save → dosya yazılır, getSignedUrl imzalı, verify çalışır, delete siler', async () => {
  const { LocalDiskProvider } = await import('../src/storage/local.js');
  const { verifyLocalUrl } = await import('../src/storage/localFiles.js');

  const provider = new LocalDiskProvider();
  const key = 'entries/u1/e1.webm';

  await provider.save(key, Buffer.from('merhaba-baytlar'), 'video/webm');
  assert.ok(existsSync(join(dir, key)), 'dosya diske yazılmalı');

  const url = await provider.getSignedUrl(key, 60);
  const u = new URL(url);
  assert.equal(u.pathname, `/files/${key}`);
  const exp = Number(u.searchParams.get('exp'));
  const sig = u.searchParams.get('sig') ?? '';

  assert.ok(verifyLocalUrl(key, exp, sig), 'geçerli imza doğrulanmalı');
  assert.equal(verifyLocalUrl(key, exp, 'deadbeef'), false, 'yanlış imza reddedilmeli');
  assert.equal(verifyLocalUrl(key, 1, sig), false, 'süresi geçmiş bağlantı reddedilmeli');

  await provider.delete(key);
  assert.equal(existsSync(join(dir, key)), false, 'dosya silinmeli');
});
