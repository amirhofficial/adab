/**
 * لایهٔ رسانه — سه پشتیبان به ترتیب اولویت:
 * ۱) R2 (binding با نام MEDIA) — اگر فعال باشد.
 * ۲) فضای ذخیره‌سازی بیرونی رایگان و بدون کارت بانکی (Supabase Storage) —
 *    با متغیرهای SUPABASE_URL / SUPABASE_KEY / SUPABASE_BUCKET.
 * ۳) D1 (جدول media_blobs) — فقط برای فایل‌های کوچک تا ۲ مگابایت،
 *    تا سایت در هر شرایطی بتواند تصویر/جزوه بگیرد.
 * همهٔ مسیرها یک شکل دارند: فایل با یک «کلید» ذخیره می‌شود و از /media/<key>
 * سرو می‌شود؛ پس تغییر پشتیبان هیچ‌جا در قالب‌ها لازم نیست.
 */
import type { Env } from '../types';

export const D1_MEDIA_LIMIT = 2 * 1024 * 1024; // ۲ مگابایت تا اتصال فضای ذخیره‌سازی
export const ABSOLUTE_LIMIT = 50 * 1024 * 1024;

export type MediaBackend = 'r2' | 'external' | 'd1';

export interface StoredMedia {
  key: string;
  mode: MediaBackend;
  size: number;
}

export function safeName(name: string): string {
  return (
    (name || 'file')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/^_+/, '')
      .slice(-90) || 'file'
  );
}

export function safePrefix(prefix: string): string {
  return (prefix || 'uploads').replace(/[^a-zA-Z0-9_\-/]/g, '').replace(/^\/+|\/+$/g, '') || 'uploads';
}

function makeKey(prefix: string, fileName: string): string {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${safePrefix(prefix)}/${stamp}-${rand}-${safeName(fileName)}`;
}

/* ------------------------------------------- ذخیره‌سازی بیرونی (Supabase) --- */

interface ExternalStore {
  url: string;
  key: string;
  bucket: string;
}

function externalStore(env: Env): ExternalStore | null {
  const url = (env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (env.SUPABASE_KEY || '').trim();
  if (!url || !key) return null;
  const bucket = (env.SUPABASE_BUCKET || 'adab-media').replace(/[^a-zA-Z0-9_-]/g, '') || 'adab-media';
  return { url, key, bucket };
}

function encodePath(key: string): string {
  return key
    .split('/')
    .filter(Boolean)
    .map((part) => encodeURIComponent(part))
    .join('/');
}

function externalObjectUrl(store: ExternalStore, key: string): string {
  return `${store.url}/storage/v1/object/${store.bucket}/${encodePath(key)}`;
}

/** پشتیبان فعال فعلی — برای نمایش وضعیت در پنل مدیریت. */
export function mediaBackend(env: Env): MediaBackend {
  if (env.MEDIA) return 'r2';
  if (externalStore(env)) return 'external';
  return 'd1';
}

/** بارگذاری فایل با سقف مشخص در اولین پشتیبان فعال. */
export async function storeUpload(
  env: Env,
  file: File,
  prefix: string,
  maxBytes: number,
): Promise<StoredMedia> {
  if (!file || !file.size) throw new Error('فایلی انتخاب نشده است.');
  const limit = Math.min(maxBytes, ABSOLUTE_LIMIT);
  if (file.size > limit) {
    throw new Error(`حجم فایل از سقف ${Math.round(limit / 1024 / 1024)} مگابایت بیشتر است.`);
  }
  const key = makeKey(prefix, file.name || 'file');

  if (env.MEDIA) {
    await env.MEDIA.put(key, file.stream(), {
      httpMetadata: { contentType: file.type || 'application/octet-stream' },
    });
    return { key, mode: 'r2', size: file.size };
  }

  const store = externalStore(env);
  if (store) {
    const res = await fetch(externalObjectUrl(store, key), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${store.key}`,
        apikey: store.key,
        'content-type': file.type || 'application/octet-stream',
        'x-upsert': 'true',
        'cache-control': 'max-age=31536000',
      },
      body: await file.arrayBuffer(),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(
        `آپلود به فضای ذخیره‌سازی بیرونی ناموفق بود (کد ${res.status}).` +
          (detail ? ` ${detail.slice(0, 140)}` : ''),
      );
    }
    return { key, mode: 'external', size: file.size };
  }

  if (file.size > D1_MEDIA_LIMIT) {
    throw new Error(
      'برای فایل‌های بیشتر از ۲ مگابایت باید فضای ذخیره‌سازی متصل شود: یا R2 (binding با نام MEDIA) ' +
        'یا Supabase Storage با متغیرهای SUPABASE_URL و SUPABASE_KEY. تنظیمات هر دو آماده است.',
    );
  }
  const buffer = await file.arrayBuffer();
  await env.DB.prepare('INSERT INTO media_blobs (key, mime, size, content) VALUES (?, ?, ?, ?)')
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
      /* در صورت خطای R2 مسیرهای بعدی را امتحان می‌کنیم */
    }
  }

  const store = externalStore(env);
  if (store) {
    try {
      const res = await fetch(externalObjectUrl(store, key), {
        headers: { authorization: `Bearer ${store.key}`, apikey: store.key },
      });
      if (res.ok) {
        const headers = new Headers();
        headers.set('content-type', res.headers.get('content-type') || 'application/octet-stream');
        headers.set('cache-control', 'public, max-age=31536000, immutable');
        return new Response(res.body, { headers });
      }
    } catch {
      /* ادامه به D1 */
    }
  }

  const row = await env.DB.prepare('SELECT mime, content FROM media_blobs WHERE key = ?')
    .bind(key)
    .first<{ mime: string; content: unknown }>();
  if (!row) return null;
  const headers = new Headers();
  headers.set('content-type', row.mime || 'application/octet-stream');
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  return new Response(toBytes(row.content), { headers });
}

/**
 * D1 مقدار BLOB را بسته به نسخه/مسیر اجرا به شکل ArrayBuffer، Uint8Array یا
 * آرایهٔ عددی برمی‌گرداند. اگر آرایهٔ عددی را مستقیم به Response بدهیم، به متن
 * تبدیل می‌شود و فایل خراب می‌شود؛ این تابع همهٔ حالت‌ها را به بایت واقعی
 * تبدیل می‌کند.
 */
function toBytes(value: unknown): Uint8Array {
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (value instanceof Uint8Array) return value;
  if (ArrayBuffer.isView(value)) {
    const view = value as ArrayBufferView;
    return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  }
  if (Array.isArray(value)) return new Uint8Array(value as number[]);
  if (typeof value === 'string') return new TextEncoder().encode(value);
  return new Uint8Array();
}

export function formatBytes(size: number): string {
  if (!size) return '۰';
  if (size < 1024) return `${size} بایت`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} کیلوبایت`;
  return `${(size / 1024 / 1024).toFixed(1)} مگابایت`;
}
