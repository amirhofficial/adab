/**
 * لایهٔ رسانه — آمادهٔ اتصال به R2.
 * اگر binding با نام MEDIA وجود داشته باشد، فایل در R2 ذخیره می‌شود.
 * تا زمان اتصال R2، فایل‌های کوچک در جدول media_blobs داخل D1 نگه‌داری می‌شوند
 * تا بارگذاری تصویر/جزوه از همان روز اول کار کند.
 */
import type { Env } from '../types';

export const D1_MEDIA_LIMIT = 2 * 1024 * 1024; // ۲ مگابایت تا اتصال R2
export const ABSOLUTE_LIMIT = 50 * 1024 * 1024;

export interface StoredMedia {
  key: string;
  mode: 'r2' | 'd1' | 'link';
  size: number;
}

export function safeName(name: string): string {
  return (name || 'file')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^_+/, '')
    .slice(-90) || 'file';
}

export function safePrefix(prefix: string): string {
  return (prefix || 'uploads').replace(/[^a-zA-Z0-9_\-/]/g, '').replace(/^\/+|\/+$/g, '') || 'uploads';
}

function makeKey(prefix: string, fileName: string): string {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${safePrefix(prefix)}/${stamp}-${rand}-${safeName(fileName)}`;
}

/** بارگذاری فایل با سقف مشخص؛ در صورت نبود R2 فقط فایل کوچک در D1 ذخیره می‌شود. */
export async function storeUpload(
  env: Env,
  file: File,
  prefix: string,
  maxBytes: number,
): Promise<StoredMedia> {
  if (!file || !file.size) throw new Error('فایلی انتخاب نشده است.');
  if (file.size > Math.min(maxBytes, ABSOLUTE_LIMIT)) {
    throw new Error(`حجم فایل از سقف ${Math.round(Math.min(maxBytes, ABSOLUTE_LIMIT) / 1024 / 1024)} مگابایت بیشتر است.`);
  }
  const key = makeKey(prefix, file.name || 'file');
  if (env.MEDIA) {
    await env.MEDIA.put(key, file.stream(), {
      httpMetadata: { contentType: file.type || 'application/octet-stream' },
    });
    return { key, mode: 'r2', size: file.size };
  }
  if (file.size > D1_MEDIA_LIMIT) {
    throw new Error('برای فایل‌های بیشتر از ۲ مگابایت باید اتصال R2 (binding با نام MEDIA) فعال شود. تنظیمات آماده است و پس از اتصال، همان فرم کار می‌کند.');
  }
  const buffer = await file.arrayBuffer();
  await env.DB.prepare(
    'INSERT INTO media_blobs (key, mime, size, content) VALUES (?, ?, ?, ?)',
  )
    .bind(key, file.type || 'application/octet-stream', file.size, buffer)
    .run();
  return { key, mode: 'd1', size: file.size };
}

/** اگر فایل مستقیم انتخاب نشده باشد، لینک یا کلید دستی را همان‌طور برمی‌گرداند. */
export function resolveKey(file: File | undefined, manual: string): string {
  if (file instanceof File && file.size > 0) return '';
  return manual.trim();
}

export async function readStoredMedia(env: Env, key: string): Promise<Response | null> {
  if (env.MEDIA) {
    try {
      const object = await env.MEDIA.get(key);
      if (object) {
        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set('etag', object.httpEtag);
        headers.set('cache-control', 'public, max-age=31536000, immutable');
        return new Response(object.body, { headers });
      }
    } catch {
      /* در صورت خطای R2 سراغ D1 می‌رویم */
    }
  }
  const row = await env.DB.prepare('SELECT mime, content FROM media_blobs WHERE key = ?')
    .bind(key)
    .first<{ mime: string; content: ArrayBuffer }>();
  if (!row) return null;
  const headers = new Headers();
  headers.set('content-type', row.mime || 'application/octet-stream');
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  return new Response(row.content, { headers });
}

export function formatBytes(size: number): string {
  if (!size) return '۰';
  if (size < 1024) return `${size} بایت`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} کیلوبایت`;
  return `${(size / 1024 / 1024).toFixed(1)} مگابایت`;
}
