import { invalid } from './api-error.js';

export function uuid(value: unknown, field: string) {
  if (typeof value !== 'string' || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value)) throw invalid(field);
  return value.toLowerCase();
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('body');
  return value as Record<string, unknown>;
}

export function integer(value: unknown, field: string, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw invalid(field);
  return value;
}

export function text(value: unknown, field: string, max: number) {
  if (typeof value !== 'string') throw invalid(field);
  const result = value.trim();
  if (!result || [...result].length > max || result.includes('\0')) throw invalid(field);
  return result;
}

export function optionalText(value: unknown, field: string, max: number) {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return null;
  return text(value, field, max);
}

export function instant(value: unknown, field: string) {
  const match = typeof value === 'string'
    ? /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value)
    : null;
  if (!match) throw invalid(field);
  const calendarDay = new Date(match[1] + 'T00:00:00Z');
  const date = new Date(match[0]);
  if (!Number.isFinite(+calendarDay) || calendarDay.toISOString().slice(0, 10) !== match[1] ||
      !Number.isFinite(+date) || match[1].startsWith('0000-')) throw invalid(field);
  return date;
}

export function choice<T extends string>(value: unknown, field: string, values: readonly T[]): T {
  if (typeof value !== 'string' || !values.includes(value as T)) throw invalid(field);
  return value as T;
}

export function queryInt(value: unknown, field: string, fallback: number, max: number) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw invalid(field);
  return integer(Number(value), field, 1, max);
}
