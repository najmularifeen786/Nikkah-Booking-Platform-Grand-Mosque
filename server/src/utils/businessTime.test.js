import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCalendarDays,
  buildSlots,
  getEarliestBookableDate,
  getKarachiDate,
  isDateWithinAdvanceRule,
  isValidIsoDate
} from './businessTime.js';

test('calendar advance uses the Asia/Karachi date boundary', () => {
  const now = new Date('2026-12-02T19:30:00.000Z');
  assert.equal(getKarachiDate(now), '2026-12-03');
  assert.equal(getEarliestBookableDate(now), '2026-12-18');
  assert.equal(isDateWithinAdvanceRule('2026-12-18', now), true);
  assert.equal(isDateWithinAdvanceRule('2026-12-17', now), false);
});

test('date validation rejects impossible dates and supports leap days', () => {
  assert.equal(isValidIsoDate('2028-02-29'), true);
  assert.equal(isValidIsoDate('2027-02-29'), false);
  assert.equal(addCalendarDays('2028-02-28', 1), '2028-02-29');
});

test('slot generation creates sorted, exact 30-minute slots without partial periods', () => {
  assert.deepEqual(buildSlots([
    { startTime: '13:00', endTime: '14:00' },
    { startTime: '09:00', endTime: '10:20' }
  ]), [
    { startTime: '09:00', endTime: '09:30' },
    { startTime: '09:30', endTime: '10:00' },
    { startTime: '13:00', endTime: '13:30' },
    { startTime: '13:30', endTime: '14:00' }
  ]);
});

test('Sunday operating periods generate available half-hour choices', () => {
  const slots = buildSlots([
    { startTime: '17:00', endTime: '18:00' },
    { startTime: '18:00', endTime: '18:30' },
    { startTime: '19:00', endTime: '22:00' }
  ]);
  assert.deepEqual(slots.slice(0, 3), [
    { startTime: '17:00', endTime: '17:30' },
    { startTime: '17:30', endTime: '18:00' },
    { startTime: '18:00', endTime: '18:30' }
  ]);
  assert.equal(slots.length, 9);
  assert.equal(slots.at(-1).endTime, '22:00');
});
