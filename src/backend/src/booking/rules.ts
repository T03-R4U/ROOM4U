export const minute = 60_000;
export const day = 24 * 60 * minute;
const libraryOffset = 7 * 60 * minute;
export const durations = new Set([30, 60, 90, 120]);
export const statuses = ['Pending', 'Approved', 'Rejected', 'Cancelled'] as const;
export type Status = typeof statuses[number];
export type Role = 'Student' | 'Administrator';
export type Actor = { userId: string; role: Role };

export const equipment = {
  WHITEBOARD: 'Bảng trắng',
  DISPLAY_SCREEN: 'Màn hình / TV',
  POWER_OUTLET: 'Ổ cắm điện',
  AIR_CONDITIONER: 'Điều hòa',
  WIFI: 'Wi-Fi',
};
export const purposes = ['GROUP_STUDY', 'PROJECT_DISCUSSION', 'ASSIGNMENT_WORK', 'ACADEMIC_RESEARCH', 'OTHER'];

export function bookingViolation(
  start: number, end: number, groupSize: number, capacity: number, now: number,
) {
  if (start <= now || start > now + 7 * day) return 'startAt';
  const localStart = start + libraryOffset;
  const localEnd = end + libraryOffset;
  if (localStart % (30 * minute) || Math.floor(localStart / day) !== Math.floor(localEnd / day) ||
      localStart % day < 8 * 60 * minute || localEnd % day > 20 * 60 * minute) return 'startAt';
  if (!durations.has((end - start) / minute)) return 'durationMinutes';
  if (!Number.isInteger(groupSize) || groupSize < 1 || groupSize > capacity) return 'groupSize';
  return null;
}

export function transitionAllowed(status: Status, to: Status, role: Role, start: Date, now: Date) {
  if (to === 'Rejected') return role === 'Administrator' && status === 'Pending';
  if (!(start > now)) return false;
  if (to === 'Approved') return role === 'Administrator' && status === 'Pending';
  return to === 'Cancelled' && (status === 'Approved' || (status === 'Pending' && role === 'Student'));
}

export function localDay(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const utc = Date.parse(date + 'T00:00:00Z');
  if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== date) return null;
  const start = utc - libraryOffset;
  return { start: new Date(start), end: new Date(start + day) };
}
