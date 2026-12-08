/**
 * راه‌اندازی خودکار طرح D1 در محیط‌هایی که migration از بیرون اجرا نمی‌شود
 * (مانند Freebuff Sites). فقط یک‌بار در هر isolate بررسی می‌کند که جدول
 * اصلی وجود دارد یا نه و در صورت نیاز طرح کامل + دادهٔ پایه را می‌سازد.
 *
 * دستورها یکی‌یکی با batch اجرا می‌شوند تا با محدودیت exec در D1
 * (تک‌دستوری‌بودن/خط‌به‌خط) سازگار باشند.
 */
import type { Env } from '../types';
import { FULL_SCHEMA, FULL_SCHEMA_EXTRA } from './schema';

let ready = false;

/** با هر ستون/جدول تازه در FULL_SCHEMA_EXTRA یک عدد بالا می‌رود. */
const EXTRAS_VERSION = '1';

/** تقسیم SQL به دستورهای مستقل با احترام به رشته‌های تک‌کوتیشن. */
export function splitSql(sql: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuote = false;
  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      if (inQuote && sql[i + 1] === "'") {
        current += "''";
        i += 1;
        continue;
      }
      inQuote = !inQuote;
      current += ch;
      continue;
    }
    if (ch === ';' && !inQuote) {
      const stmt = current.trim();
      if (stmt) out.push(stmt);
      current = '';
      continue;
    }
    current += ch;
  }
  const last = current.trim();
  if (last) out.push(last);
  return out;
}

async function applySchema(env: Env): Promise<void> {
  const statements = splitSql(FULL_SCHEMA);
  for (let i = 0; i < statements.length; i += 40) {
    const chunk = statements.slice(i, i + 40);
    await env.DB.batch(chunk.map((sql) => env.DB.prepare(sql)));
  }
}

/** جدول/ستون‌های تازه‌ای که باید روی پایگاه دادهٔ موجود هم اعمال شوند. */
async function ensureExtras(env: Env): Promise<void> {
  for (const sql of FULL_SCHEMA_EXTRA) {
    try {
      await env.DB.prepare(sql).run();
    } catch (err) {
      // ستون موجود بودن یا خطای تکراری، اجرای بقیهٔ دستورها را متوقف نمی‌کند.
      const message = err instanceof Error ? err.message : String(err);
      if (!/duplicate column|already exists/i.test(message)) {
        console.error('schema extra failed', message);
      }
    }
  }
  try {
    await env.DB.prepare(
      "INSERT INTO schema_meta (key, value) VALUES ('extras_version', ?)\n       ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
      .bind(EXTRAS_VERSION)
      .run();
  } catch (err) {
    console.error('schema version failed', err instanceof Error ? err.message : err);
  }
}

export async function ensureSchema(env: Env): Promise<void> {
  if (ready) return;
  // یک کوئری برای هر دو پرسش: جدول‌ها ساخته شده‌اند؟ ستون‌های تازه اعمال شده‌اند؟
  // پیش‌تر در هر نمونهٔ تازهٔ Worker، ۱۲ دستور D1 پشت‌سرهم اجرا می‌شد و
  // اولین بازدید هر نمونه همین‌جا منتظر می‌ماند.
  try {
    const row = await env.DB.prepare(
      `SELECT
         (SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users') AS users_table,
         (SELECT value FROM schema_meta WHERE key = 'extras_version') AS extras_version`,
    ).first<{ users_table: string | null; extras_version: string | null }>();
    if (!row || !row.users_table) {
      await applySchema(env);
      await ensureExtras(env);
    } else if (row.extras_version !== EXTRAS_VERSION) {
      await ensureExtras(env);
    }
    ready = true;
    return;
  } catch {
    // پایگاه دادهٔ تازه: جدول schema_meta هنوز نیست؛ طرح کامل ساخته می‌شود.
  }
  try {
    await applySchema(env);
    await ensureExtras(env);
    ready = true;
  } catch (err) {
    console.error('schema bootstrap failed', err instanceof Error ? err.message : err);
  }
}
