import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeStreak } from '../src/services/statsService.js';

test('computeStreak: bugün dahil ardışık seri', () => {
  const r = computeStreak(['2026-06-24', '2026-06-25', '2026-06-26'], '2026-06-26');
  assert.equal(r.currentStreak, 3);
  assert.equal(r.totalEntries, 3);
});

test('computeStreak: bugün boş ama dün dolu → seri canlı', () => {
  const r = computeStreak(['2026-06-24', '2026-06-25'], '2026-06-26');
  assert.equal(r.currentStreak, 2);
});

test('computeStreak: iki gün kaçırılmış → seri 0, toplam korunur', () => {
  const r = computeStreak(['2026-06-20', '2026-06-21'], '2026-06-26');
  assert.equal(r.currentStreak, 0);
  assert.equal(r.totalEntries, 2);
});

test('computeStreak: aradaki boşluk seriyi keser', () => {
  const r = computeStreak(['2026-06-26', '2026-06-25', '2026-06-23'], '2026-06-26');
  assert.equal(r.currentStreak, 2);
  assert.equal(r.totalEntries, 3);
});

test('computeStreak: hiç kayıt yok', () => {
  const r = computeStreak([], '2026-06-26');
  assert.equal(r.currentStreak, 0);
  assert.equal(r.totalEntries, 0);
});
