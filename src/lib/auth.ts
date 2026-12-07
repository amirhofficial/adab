/**
 * احراز هویت سبک و بدون وابستگی برای Workers:
 * PBKDF2-SHA256 (WebCrypto) برای رمز عبور + نشست‌های تصادفی در D1 + کوکی HttpOnly.
 */
import type { Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Env, Role, SessionUser } from '../types';

// Workers WebCrypto حداکثر ۱۰۰٬۰۰۰ تکرار PBKDF2 را می‌پذیرد؛ بیشتر از آن
// با NotSupportedError شکست می‌خورد و ساخت مدیر/ورود را ۵۰۰ می‌کند.
const ITERATIONS = 100_000;
const COOKIE = 'sa_session';
const SESSION_DAYS = 7;

const enc = new TextEncoder();

function b64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function unb64(value: string): Uint8Array {
  const s = atob(value);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256,
  );
  return new Uint8Array(bits);
}

/** قالب ذخیره: pbkdf2$<iterations>$<salt>$<hash> */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${b64(salt)}$${b64(hash)}`;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = (stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations <= 0) return false;
  try {
    const salt = unb64(parts[2]);
    const expected = unb64(parts[3]);
    const actual = await derive(password, salt, iterations);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export async function createSession(env: Env, userId: number): Promise<string> {
  const token = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/[+/=]/g, '');
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(token, userId, expires.toISOString())
    .run();
  return token;
}

export function setSessionCookie(c: Context, token: string): void {
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    path: '/',
    sameSite: 'Lax',
    secure: new URL(c.req.url).protocol === 'https:',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, COOKIE, { path: '/' });
}

export async function destroySession(c: Context, env: Env): Promise<void> {
  const token = getCookie(c, COOKIE);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(token).run();
  clearSessionCookie(c);
}

/** کاربر جاری را از کوکی می‌خواند؛ در صورت نبود/انقضا null برمی‌گرداند. */
export async function readSession(c: Context, env: Env): Promise<SessionUser | null> {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const row = await env.DB.prepare(
    `SELECT u.id, u.username, u.full_name, u.role, u.email, u.phone, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND u.is_active = 1`,
  )
    .bind(token)
    .first<SessionUser & { expires_at: string }>();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(token).run();
    return null;
  }
  const { expires_at: _expires, ...user } = row;
  return user;
}

/** پاک‌سازی نشست‌های منقضی (فراخوانی گاه‌به‌گاه در ورود). */
export async function pruneSessions(env: Env): Promise<void> {
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < datetime('now')").run();
}

export function isStaff(user: SessionUser | null): boolean {
  return !!user && (user.role === 'admin' || user.role === 'teacher');
}

export function isAdmin(user: SessionUser | null): boolean {
  return !!user && user.role === 'admin';
}

export function roleLabel(role: Role | string): string {
  return role === 'admin' ? 'مدیر' : role === 'teacher' ? 'دبیر' : 'دانش‌آموز';
}

/** کاربر ادمین را برای گیت‌های مدیریتی برمی‌گرداند (redirect در مسیر انجام می‌شود). */
export function requireAdmin(c: Context): SessionUser | null {
  const user = c.get('user');
  return isAdmin(user) ? user : null;
}
