/**
 * دستیار هوشمند سایت — پاسخ بر پایهٔ محتوای واقعی مدرسه
 *
 * سرویس به‌صورت «سازگار با OpenAI» فراخوانی می‌شود تا با Gemini (پیش‌فرض)،
 * OpenAI، OpenRouter یا Groq فقط با تغییر متغیرهای محیطی کار کند:
 *   AI_API_KEY  (الزامی، به‌صورت secret)
 *   AI_MODEL    (اختیاری، پیش‌فرض gemini-3.8-flash)
 *   AI_BASE_URL (اختیاری، پیش‌فرض endpoint سازگار Gemini)
 */
import type { Env, SettingsRow } from '../types';
import { CLASS_CHOICES, CLASS_NAMES, buildSchedule } from '../data/schedule';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

const MAX_TURNS = 10;
const MAX_CHARS_PER_TURN = 1500;
const MAX_TOTAL_CHARS = 6000;
const MAX_OUTPUT_TOKENS = 700;

export const DAILY_LIMIT = 40;

const DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai';
const DEFAULT_MODEL = 'gemini-3.8-flash';

export function assistantEnabled(env: Env): boolean {
  return typeof env.AI_API_KEY === 'string' && env.AI_API_KEY.length > 0;
}

/** فقط پیام‌های معتبر، محدود و پایان‌یافته با پیام کاربر پذیرفته می‌شوند. */
export function sanitizeTurns(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];

  const turns: ChatTurn[] = [];
  for (const item of raw.slice(-MAX_TURNS)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if (role !== 'user' && role !== 'assistant') continue;
    if (typeof content !== 'string') continue;
    const text = content.trim().slice(0, MAX_CHARS_PER_TURN);
    if (text) turns.push({ role, content: text });
  }

  while (turns.length && turns[0].role !== 'user') turns.shift();
  while (turns.length && turns[turns.length - 1].role !== 'user') turns.pop();

  let total = 0;
  const limited: ChatTurn[] = [];
  for (let i = turns.length - 1; i >= 0; i--) {
    total += turns[i].content.length;
    if (total > MAX_TOTAL_CHARS) break;
    limited.unshift(turns[i]);
  }
  return limited;
}

async function safeQuery<T>(env: Env, sql: string): Promise<T[]> {
  try {
    const result = await env.DB.prepare(sql).all<T>();
    return result.results ?? [];
  } catch {
    return [];
  }
}

async function safeCount(env: Env, sql: string): Promise<number> {
  try {
    const row = await env.DB.prepare(sql).first<{ n: number }>();
    return row?.n ?? 0;
  } catch {
    return 0;
  }
}

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function normalize(text: string): string {
  return text
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim();
}

/** اگر کاربر نام یک کلاس را در سؤال آورده باشد، برنامهٔ همان کلاس در پرامپت قرار می‌گیرد. */
function matchClass(question: string): string | null {
  const q = normalize(question);
  for (const [slug, name] of CLASS_CHOICES) {
    if (q.includes(normalize(name))) return slug;
  }
  return null;
}

function scheduleSection(question: string): string {
  const slug = matchClass(question);
  const list = CLASS_CHOICES.map(([, name]) => name).join('، ');

  if (!slug) {
    return [
      `صفحهٔ برنامه هفتگی: /schedule/ (کلاس‌ها: ${list})`,
      'اگر کاربر برنامهٔ یک کلاس مشخص را خواست و نام کلاس دقیقاً مشخص نبود، از او بخواه کلاس را از فهرست بالا انتخاب کند یا به /schedule/ برود.',
    ].join('\n');
  }

  const rows = buildSchedule(slug);
  const lines = rows.map((row) => `  • ${row.title}: ${row.lessons.join('، ')}`);
  return [`برنامهٔ هفتگی «${CLASS_NAMES[slug] || slug}»:`, ...lines].join('\n');
}

export async function buildSystemPrompt(
  env: Env,
  settings: SettingsRow,
  question: string,
): Promise<string> {
  const [news, achievements, announcements, galleryCount] = await Promise.all([
    safeQuery<{ id: number; title: string; summary: string; published_at: string }>(
      env,
      'SELECT id, title, summary, published_at FROM news WHERE is_published = 1 ORDER BY published_at DESC, id DESC LIMIT 6',
    ),
    safeQuery<{ title: string; category: string; year_label: string }>(
      env,
      'SELECT title, category, year_label FROM achievements WHERE is_published = 1 ORDER BY created_at DESC LIMIT 5',
    ),
    safeQuery<{ title: string; content: string }>(
      env,
      'SELECT title, content FROM announcements WHERE is_published = 1 AND classroom_id IS NULL ORDER BY created_at DESC LIMIT 3',
    ),
    safeCount(env, 'SELECT COUNT(*) AS n FROM gallery_items WHERE is_published = 1'),
  ]);

  const clip = (value: string, max: number) => {
    const text = (value || '').replace(/\s+/g, ' ').trim();
    return text.length > max ? text.slice(0, max) + '…' : text;
  };

  const lines: string[] = [
    'تو «دستیار مدرسه شهدای ادب» هستی؛ دستیار پاسخگوی وب‌سایت رسمی این دبیرستان.',
    '',
    'قواعد پاسخ:',
    '- همیشه فارسی، روان و محترمانه پاسخ بده.',
    '- فقط بر اساس «اطلاعات سایت» در همین پرامپت پاسخ بده. اگر پاسخ در این اطلاعات نبود، صریح بگو که آن را در سایت پیدا نکردی و کاربر را به صفحهٔ /contact/ یا تلفن مدرسه ارجاع بده. هیچ اطلاعی از خودت نساز.',
    '- پاسخ کوتاه باشد: حداکثر ۴ جمله یا ۴ بولت. برای فهرست‌ها هر مورد را در یک خط جدا بنویس.',
    '- اطلاعات شخصی دانش‌آموزان، نمرات، شماره تلفن افراد و رمزها را هرگز بیان نکن.',
    '- دربارهٔ پذیرش، ثبت‌نام، شهریه یا شرایط خاص قطعیت نده؛ کاربر را به دفتر مدرسه ارجاع بده.',
    '- مسیر صفحه‌ها را کامل بنویس، مثل /news/ یا /schedule/.',
    '- اگر کاربر سلام کرد یا احوال‌پرسی کرد، کوتاه پاسخ بده و بپرس چه کمکی می‌توانی بکنی.',
    '',
    'اطلاعات سایت:',
    `- نام مدرسه: ${settings.name}`,
    `- شعار: ${settings.slogan || '—'}`,
    `- سال تحصیلی: ${settings.academic_year || '—'}`,
    `- تلفن: ${settings.phone || 'هنوز در سایت ثبت نشده'}`,
    `- نشانی: ${settings.address || 'هنوز در سایت ثبت نشده'}`,
    `- ایمیل: ${settings.email || 'هنوز در سایت ثبت نشده'}`,
  ];

  if (settings.about) lines.push(`- دربارهٔ مدرسه: ${clip(settings.about, 500)}`);

  lines.push(
    '- صفحه‌های سایت: خانه /، درباره /about/، اخبار /news/، افتخارات /achievements/، مسیر آینده /career/، گالری /gallery/، برنامه هفتگی /schedule/، ارتباط با ما /contact/.',
  );

  if (news.length) {
    lines.push('- آخرین اخبار و اطلاعیه‌ها:');
    for (const item of news) {
      const date = (item.published_at || '').slice(0, 10);
      lines.push(
        `  • «${clip(item.title, 90)}»${date ? ` (${date})` : ''} — ${clip(item.summary, 220)} — /news/${item.id}/`,
      );
    }
  } else {
    lines.push('- آخرین اخبار: در حال حاضر خبر منتشرشده‌ای در سایت نیست.');
  }

  if (achievements.length) {
    lines.push('- افتخارات اخیر:');
    for (const item of achievements) {
      lines.push(
        `  • ${clip(item.title, 90)} (${item.category || 'عمومی'}${item.year_label ? `، ${item.year_label}` : ''}) — /achievements/`,
      );
    }
  }

  if (announcements.length) {
    lines.push('- اطلاعیه‌های عمومی:');
    for (const item of announcements) {
      lines.push(`  • ${clip(item.title, 90)} — ${clip(item.content, 180)}`);
    }
  }

  lines.push(`- گالری تصاویر: ${galleryCount} تصویر — /gallery/`);
  lines.push('- مسیر آینده: راهنمای رشته‌های دبیرستان، رشته‌های دانشگاهی و مشاغل — /career/');
  lines.push('');
  lines.push(scheduleSection(question));

  return lines.join('\n');
}

function jsonError(code: string, status: number): Response {
  return new Response(JSON.stringify({ error: code }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

async function sha256(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * سقف روزانهٔ پیام برای هر IP. اگر جدول مهاجرت نشده باشد، محدودیت اعمال نمی‌شود
 * تا سایت به‌خاطر یک migration از کار نیفتد.
 */
export async function checkRateLimit(
  env: Env,
  ip: string,
): Promise<{ allowed: boolean; used: number }> {
  const day = new Date().toISOString().slice(0, 10);
  try {
    const hash = await sha256(ip || 'unknown');
    await env.DB.prepare(
      `INSERT INTO assistant_usage (ip_hash, day, count) VALUES (?, ?, 1)
       ON CONFLICT(ip_hash, day) DO UPDATE SET count = count + 1`,
    )
      .bind(hash, day)
      .run();
    const row = await env.DB.prepare(
      'SELECT count FROM assistant_usage WHERE ip_hash = ? AND day = ?',
    )
      .bind(hash, day)
      .first<{ count: number }>();
    const used = row?.count ?? 1;
    return { allowed: used <= DAILY_LIMIT, used };
  } catch {
    return { allowed: true, used: 0 };
  }
}

/** پاسخ استریم‌شدهٔ سرویس هوش مصنوعی را بدون تغییر به مرورگر می‌فرستد. */
export async function streamAssistant(
  env: Env,
  system: string,
  turns: ChatTurn[],
): Promise<Response> {
  const key = env.AI_API_KEY;
  if (!key) return jsonError('not_configured', 503);

  const base = (env.AI_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const model = env.AI_MODEL || DEFAULT_MODEL;

  let upstream: Response;
  try {
    upstream = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        stream: true,
        temperature: 0.35,
        max_tokens: MAX_OUTPUT_TOKENS,
        messages: [{ role: 'system', content: system }, ...turns],
      }),
    });
  } catch {
    return jsonError('upstream_unreachable', 502);
  }

  if (!upstream.ok || !upstream.body) {
    try {
      const detail = (await upstream.text()).slice(0, 300);
      console.warn('assistant upstream error', upstream.status, detail);
    } catch {
      /* متن خطا در دسترس نیست */
    }
    return jsonError('upstream_error', 502);
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no',
    },
  });
}
