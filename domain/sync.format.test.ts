import assert from 'node:assert/strict';
import test from 'node:test';
import { formatLastSync, formatSyncDateTime } from './sync';

test('formatSyncDateTime renders local YYYY/MM/DD HH:mm with zero padding', () => {
  assert.equal(formatSyncDateTime(new Date(2025, 5, 8, 0, 3).getTime()), '2025/06/08 00:03');
  assert.equal(formatSyncDateTime(new Date(2026, 11, 20, 17, 21).getTime()), '2026/12/20 17:21');
});

test('formatLastSync uses the same datetime for older timestamps', () => {
  const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
  assert.equal(formatLastSync(twoHoursAgo), formatSyncDateTime(twoHoursAgo));
});
