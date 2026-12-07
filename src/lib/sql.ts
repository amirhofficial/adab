/** توابع کوتاه و امن برای دسترسی به D1 */
import type { D1Database } from '@cloudflare/workers-types';

export async function query<T>(
  db: D1Database,
  sql: string,
  ...params: unknown[]
): Promise<T[]> {
  const stmt = params.length ? db.prepare(sql).bind(...params) : db.prepare(sql);
  const res = await stmt.all<T>();
  return res.results ?? [];
}

export async function one<T>(
  db: D1Database,
  sql: string,
  ...params: unknown[]
): Promise<T | null> {
  const stmt = params.length ? db.prepare(sql).bind(...params) : db.prepare(sql);
  return (await stmt.first<T>()) ?? null;
}

export async function count(
  db: D1Database,
  sql: string,
  ...params: unknown[]
): Promise<number> {
  const row = await one<{ n: number }>(db, sql, ...params);
  return Number(row?.n ?? 0);
}

export async function run(
  db: D1Database,
  sql: string,
  ...params: unknown[]
): Promise<D1Result> {
  const stmt = params.length ? db.prepare(sql).bind(...params) : db.prepare(sql);
  return stmt.run();
}

export function intOrNull(value: string | undefined | null): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : null;
}

export function gradeLabel(level: number | null | undefined): string {
  if (level === 10) return 'دهم';
  if (level === 11) return 'یازدهم';
  if (level === 12) return 'دوازدهم';
  return '';
}

/** رشتهٔ JSON را با خروجی پیش‌فرض امن تبدیل می‌کند. */
export function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** تاریخ و ساعت محلی ایران (برای مقایسهٔ بازهٔ آزمون) به شکل YYYY-MM-DD HH:MM */
export function nowLocal(): string {
  const d = new Date(Date.now() + 3.5 * 3600_000);
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

export function todayLocal(): string {
  return nowLocal().slice(0, 10);
}

export function minutesBetween(from: string, to: string): number {
  const a = Date.parse(from.replace(' ', 'T'));
  const b = Date.parse(to.replace(' ', 'T'));
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((b - a) / 60000));
}
