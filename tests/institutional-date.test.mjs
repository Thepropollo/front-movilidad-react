import test from 'node:test';
import assert from 'node:assert/strict';
import { institutionalToday } from '../src/lib/datetime.ts';
test('uses Ecuador calendar date before and after local midnight', () => {
  assert.equal(institutionalToday(new Date('2026-12-28T04:59:59Z')), '2026-12-27');
  assert.equal(institutionalToday(new Date('2026-12-28T05:00:00Z')), '2026-12-28');
  assert.equal(institutionalToday(new Date('2027-01-01T02:00:00Z')), '2026-12-31');
});
