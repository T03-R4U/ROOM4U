import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookingViolation, day, localDay, minute, transitionAllowed } from '../dist/booking/rules.js';

const ts = value => Date.parse(value);
const now = ts('2030-07-01T08:00:00+07:00');
const at = value => ts('2030-07-02T' + value + '+07:00');
const check = (start, duration, group = 4, clock = now) =>
  bookingViolation(start, start + duration * minute, group, 6, clock);

test('BR-04 uses a strict lower bound and inclusive seven-day bound at decision time', () => {
  assert.equal(check(now, 30), 'startAt');
  assert.equal(check(now - minute, 30), 'startAt');
  assert.equal(check(now + 7 * day, 30), null);
  assert.equal(check(now + 7 * day, 30, 4, now - 1000), 'startAt'); // TC-15 A4b
  assert.equal(check(now + 7 * day, 30, 4, now + 1000), null);
});

test('booking grid, library hours, durations and group size', () => {
  for (const length of [30, 60, 90, 120]) assert.equal(check(at('08:00:00'), length), null);
  assert.equal(check(at('19:30:00'), 30), null);
  assert.equal(check(at('07:30:00'), 60), 'startAt');
  assert.equal(check(at('08:01:00'), 60), 'startAt');
  assert.equal(check(at('19:30:00'), 60), 'startAt');
  assert.equal(check(at('23:30:00'), 60), 'startAt');
  assert.equal(check(at('10:00:00'), 45), 'durationMinutes');
  for (const group of [0, 1.5, 7]) assert.equal(check(at('08:00:00'), 30, group), 'groupSize');
  assert.equal(check(at('08:00:00'), 30, 1), null);
  assert.equal(check(at('08:00:00'), 30, 6), null);
});

test('Student and Administrator transition matrix, including a late rejection', () => {
  const states = ['Pending', 'Approved', 'Rejected', 'Cancelled'];
  const roles = ['Student', 'Administrator'];
  const before = {
    Student: { Pending: ['Cancelled'], Approved: ['Cancelled'] },
    Administrator: { Pending: ['Approved', 'Rejected'], Approved: ['Cancelled'] },
  };
  for (const role of roles) for (const from of states) for (const to of states) {
    assert.equal(transitionAllowed(from, to, role, new Date(now + 1), new Date(now)),
      (before[role][from] ?? []).includes(to), [role, from, to].join(':'));
    assert.equal(transitionAllowed(from, to, role, new Date(now), new Date(now)),
      role === 'Administrator' && from === 'Pending' && to === 'Rejected');
  }
});

test('local day is a real Vietnamese calendar date', () => {
  for (const value of ['2030-02-30', '2030-xx-01', '2030-13-01']) assert.equal(localDay(value), null);
  assert.deepEqual(localDay('2030-07-02'), {
    start: new Date('2030-07-01T17:00:00Z'), end: new Date('2030-07-02T17:00:00Z'),
  });
});
