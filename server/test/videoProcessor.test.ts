import { test } from 'node:test';
import assert from 'node:assert/strict';
import { probeDurationSec } from '../src/video/videoProcessor.js';

test('probeDurationSec: olmayan/okunamayan dosya → null (graceful)', async () => {
  const result = await probeDurationSec('/tmp/yok-boyle-bir-dosya-12345.mp4');
  assert.equal(result, null);
});
