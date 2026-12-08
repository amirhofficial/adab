/**
 * اعلان‌های Web Push بدون هیچ سرویس بیرونی.
 *
 * چرا این‌طور: اعلان‌های قبلی فقط با باز بودن تب کار می‌کردند (چون مرورگر
 * هر چند دقیقه /api/notify/feed را صدا می‌زد). حالا سرور خودش اعلان را به
 * سرویس پوش مرورگر می‌فرستد و گوشی کاربر حتی وقتی سایت بسته است خبر را
 * نشان می‌دهد.
 *
 * کلیدهای VAPID یک‌بار و خودکار ساخته و در جدول push_config نگه داشته
 * می‌شوند تا مدیر مدرسه مجبور نباشد خط فرمان باز کند یا کلیدی تنظیم کند.
 */
import { buildPushPayload, type PushSubscription } from '@block65/webcrypto-web-push';
import type { Env } from '../types';

export interface PushTarget {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushContent {
  title: string;
  body?: string;
  url?: string;
  tag?: string;
}

export type Audience = 'all' | 'students' | 'staff' | 'classroom';

/** سقف ارسال در یک درخواست تا Worker به محدودیت CPU نخورد. */
const MAX_TARGETS = 500;
const CONCURRENCY = 10;

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64url(value: string): Uint8Array {
  const s = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = s + '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function defaultSubject(origin: string): string {
  try {
    return `mailto:admin@${new URL(origin).host}`;
  } catch {
    return 'mailto:admin@example.com';
  }
}

interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

async function loadVapid(env: Env): Promise<VapidKeys | null> {
  const row = await env.DB
    .prepare('SELECT public_key, private_key, subject FROM push_config WHERE id = 1')
    .first<{ public_key: string; private_key: string; subject: string }>();
  if (!row || !row.public_key || !row.private_key) return null;
  return { publicKey: row.public_key, privateKey: row.private_key, subject: row.subject };
}

/** کلیدها را می‌خواند و اگر نبود یک‌بار می‌سازد (P-256). */
async function ensureVapid(env: Env, origin: string): Promise<VapidKeys | null> {
  const existing = await loadVapid(env);
  if (existing && existing.subject) return existing;

  const pair = (await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  // کلید عمومی «uncompressed» (۶۵ بایت) — همان چیزی که مرورگر انتظار دارد.
  const raw = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as unknown as JsonWebKey;
  if (!jwk.d) return null;
  const subject = defaultSubject(origin);
  await env.DB
    .prepare('INSERT OR IGNORE INTO push_config (id, public_key, private_key, subject) VALUES (1, ?, ?, ?)')
    .bind(b64url(raw), jwk.d, subject)
    .run();
  return (await loadVapid(env)) || { publicKey: b64url(raw), privateKey: jwk.d, subject };
}

/** کلید عمومی برای مرورگر (base64url). */
export async function pushPublicKey(env: Env, origin: string): Promise<string | null> {
  try {
    const keys = await ensureVapid(env, origin);
    return keys ? keys.publicKey : null;
  } catch (err) {
    console.error('push key failed', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function saveSubscription(
  env: Env,
  input: { endpoint?: string; keys?: { p256dh?: string; auth?: string } },
  userId: number | null,
  userAgent: string,
): Promise<boolean> {
  const endpoint = String(input?.endpoint || '').trim();
  const p256dh = String(input?.keys?.p256dh || '').trim();
  const auth = String(input?.keys?.auth || '').trim();
  if (!/^https:\/\//i.test(endpoint) || !p256dh || !auth) return false;
  await env.DB
    .prepare(
      `INSERT INTO push_subscriptions (endpoint, p256dh, auth, user_id, user_agent)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET
         p256dh = excluded.p256dh,
         auth = excluded.auth,
         user_id = excluded.user_id,
         user_agent = excluded.user_agent`,
    )
    .bind(endpoint.slice(0, 500), p256dh.slice(0, 200), auth.slice(0, 100), userId, userAgent.slice(0, 200))
    .run();
  return true;
}

export async function removeSubscription(env: Env, endpoint: string): Promise<void> {
  if (!endpoint) return;
  await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(endpoint).run();
}

export async function pushStats(
  env: Env,
): Promise<{ total: number; students: number; staff: number }> {
  try {
    const row = await env.DB
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN u.role = 'student' THEN 1 ELSE 0 END) AS students,
           SUM(CASE WHEN u.role IN ('teacher', 'admin') THEN 1 ELSE 0 END) AS staff
         FROM push_subscriptions s LEFT JOIN users u ON u.id = s.user_id`,
      )
      .first<{ total: number; students: number; staff: number }>();
    return {
      total: Number(row?.total || 0),
      students: Number(row?.students || 0),
      staff: Number(row?.staff || 0),
    };
  } catch {
    return { total: 0, students: 0, staff: 0 };
  }
}

async function resolveTargets(
  env: Env,
  audience: Audience,
  classroomId?: number,
): Promise<PushTarget[]> {
  let sql = 'SELECT s.id, s.endpoint, s.p256dh, s.auth FROM push_subscriptions s';
  const binds: unknown[] = [];
  if (audience === 'students') {
    sql += " JOIN users u ON u.id = s.user_id WHERE u.role = 'student'";
  } else if (audience === 'staff') {
    sql += " JOIN users u ON u.id = s.user_id WHERE u.role IN ('teacher', 'admin')";
  } else if (audience === 'classroom') {
    sql += ' JOIN users u ON u.id = s.user_id JOIN students st ON st.user_id = u.id WHERE st.classroom_id = ?';
    binds.push(Number(classroomId || 0));
  }
  sql += ' ORDER BY s.id DESC LIMIT ' + MAX_TARGETS;
  const rows = await env.DB.prepare(sql).bind(...binds).all<PushTarget>();
  return rows.results || [];
}

export interface PushResult {
  sent: number;
  failed: number;
  removed: number;
  targets: number;
}

/** ارسال به فهرست مشخصی از اشتراک‌ها. */
export async function sendPush(
  env: Env,
  origin: string,
  targets: PushTarget[],
  content: PushContent,
): Promise<PushResult> {
  const result: PushResult = { sent: 0, failed: 0, removed: 0, targets: targets.length };
  if (!targets.length) return result;

  const vapid = await ensureVapid(env, origin);
  if (!vapid) {
    result.failed = targets.length;
    return result;
  }

  const data = {
    title: content.title.slice(0, 120),
    body: (content.body || '').slice(0, 240),
    url: content.url || '/',
    tag: (content.tag || 'adab').slice(0, 40),
  };

  const gone: number[] = [];
  const ok: number[] = [];

  for (let i = 0; i < targets.length; i += CONCURRENCY) {
    const chunk = targets.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (target) => {
        try {
          const subscription: PushSubscription = {
            endpoint: target.endpoint,
            expirationTime: null,
            keys: { p256dh: target.p256dh, auth: target.auth },
          };
          const payload = await buildPushPayload(
            { data, options: { ttl: 86_400, urgency: 'normal' } },
            subscription,
            vapid,
          );
          const res = await fetch(target.endpoint, {
            method: 'POST',
            headers: {
              ...payload.headers,
              'content-length': String(payload.body.byteLength),
            },
            body: payload.body as unknown as BodyInit,
          });
          if (res.status === 404 || res.status === 410) {
            gone.push(target.id);
          } else if (res.ok) {
            ok.push(target.id);
          } else {
            result.failed += 1;
            console.error('push rejected', res.status, (await res.text().catch(() => '')).slice(0, 120));
          }
        } catch (err) {
          result.failed += 1;
          console.error('push send failed', err instanceof Error ? err.message : err);
        }
      }),
    );
  }

  result.sent = ok.length;
  result.removed = gone.length;
  if (ok.length) {
    await env.DB
      .prepare(
        `UPDATE push_subscriptions SET last_ok_at = datetime('now') WHERE id IN (${ok.map(() => '?').join(',')})`,
      )
      .bind(...ok)
      .run()
      .catch(() => undefined);
  }
  if (gone.length) {
    await env.DB
      .prepare(`DELETE FROM push_subscriptions WHERE id IN (${gone.map(() => '?').join(',')})`)
      .bind(...gone)
      .run()
      .catch(() => undefined);
  }
  return result;
}

/** ارسال به یک گروه (همه/دانش‌آموزان/کارمندان/یک کلاس). */
export async function broadcastPush(
  env: Env,
  origin: string,
  content: PushContent,
  audience: Audience = 'all',
  classroomId?: number,
): Promise<PushResult> {
  try {
    const targets = await resolveTargets(env, audience, classroomId);
    return await sendPush(env, origin, targets, content);
  } catch (err) {
    console.error('push broadcast failed', err instanceof Error ? err.message : err);
    return { sent: 0, failed: 0, removed: 0, targets: 0 };
  }
}

/** ارسال به همهٔ دستگاه‌های یک کاربر (برای پیام‌های شخصی). */
export async function pushToUser(
  env: Env,
  origin: string,
  userId: number,
  content: PushContent,
): Promise<PushResult> {
  try {
    const rows = await env.DB
      .prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?')
      .bind(userId)
      .all<PushTarget>();
    return await sendPush(env, origin, rows.results || [], content);
  } catch {
    return { sent: 0, failed: 0, removed: 0, targets: 0 };
  }
}
