/**
 * دستیار هوشمند سایت — «ادب‌یار»
 * پاسخ‌ها با کلید OPENAI_API_KEY (Sites → Secrets) ساخته می‌شوند و همیشه
 * به اطلاعات همین مدرسه محدود می‌مانند.
 */
import type { Hono } from 'hono';
import type { Env } from '../types';
import { getSettings } from '../lib/db';
import { aiAvailable, assistantReply, type ChatTurn } from '../lib/ai';

/** محدودیت نرخ ساده در حافظهٔ هر isolate (به‌ازای هر IP). */
const buckets = new Map<string, number[]>();

function isLimited(key: string, max = 12, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= max) {
    buckets.set(key, hits);
    return true;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 500) {
    for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  }
  return false;
}

async function safeRows<T>(db: D1Database, sql: string): Promise<T[]> {
  try {
    const res = await db.prepare(sql).all<T>();
    return res.results ?? [];
  } catch {
    return [];
  }
}

function clip(value: string | undefined | null, max = 300): string {
  return (value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** متن مرجع کوتاه از محتوای واقعی سایت برای پاسخ‌های دقیق. */
async function buildContext(env: Env): Promise<string> {
  const settings = await getSettings(env);
  const lines: string[] = [];

  lines.push(`نام مدرسه: ${settings.name}`);
  lines.push(`شعار: ${settings.slogan}`);
  if (settings.academic_year) lines.push(`سال تحصیلی: ${settings.academic_year}`);
  if (settings.phone) lines.push(`تلفن: ${settings.phone}`);
  if (settings.email) lines.push(`ایمیل: ${settings.email}`);
  if (settings.address) lines.push(`نشانی: ${settings.address}`);
  lines.push(
    `ثبت‌نام آنلاین: ${settings.admission_open ? 'باز است' : 'در حال حاضر بسته است'}`,
  );

  const news = await safeRows<{ title: string; summary: string; published_at: string }>(
    env.DB,
    'SELECT title, summary, published_at FROM news WHERE is_published = 1 ORDER BY published_at DESC LIMIT 6',
  );
  if (news.length) {
    lines.push('آخرین اخبار:');
    for (const n of news) lines.push(`- ${clip(n.title, 120)} (${n.published_at}) ${clip(n.summary, 160)}`);
  }

  const announcements = await safeRows<{ title: string; content: string }>(
    env.DB,
    'SELECT title, content FROM announcements WHERE is_published = 1 ORDER BY created_at DESC LIMIT 4',
  );
  if (announcements.length) {
    lines.push('اطلاعیه‌های تازه:');
    for (const a of announcements) lines.push(`- ${clip(a.title, 120)}: ${clip(a.content, 200)}`);
  }

  const classrooms = await safeRows<{ name: string }>(
    env.DB,
    'SELECT name FROM classrooms ORDER BY name LIMIT 12',
  );
  if (classrooms.length) lines.push(`کلاس‌ها: ${classrooms.map((r) => r.name).join('، ')}`);

  const albums = await safeRows<{ album: string; n: number }>(
    env.DB,
    'SELECT album, COUNT(*) AS n FROM gallery_items WHERE is_published = 1 GROUP BY album LIMIT 8',
  );
  if (albums.length) {
    lines.push(`آلبوم‌های گالری: ${albums.map((a) => `${a.album} (${a.n} تصویر)`).join('، ')}`);
  }

  const achievements = await safeRows<{ title: string; category: string }>(
    env.DB,
    'SELECT title, category FROM achievements WHERE is_published = 1 ORDER BY created_at DESC LIMIT 5',
  );
  if (achievements.length) {
    lines.push('افتخارات اخیر:');
    for (const a of achievements) lines.push(`- ${clip(a.title, 100)} (${a.category})`);
  }

  lines.push(
    'صفحه‌های سایت: / (خانه)، /about/ (درباره)، /news/ (اخبار)، /schedule/ (برنامه هفتگی)، /career/ (رشته‌ها و مشاغل)، /achievements/ (افتخارات)، /gallery/ (گالری)، /contact/ (ارتباط)، /admission-result (استعلام پذیرش)، /self-knowledge (آزمون خودشناسی)، /login (ورود به پنل).',
  );

  return lines.join('\n');
}

export function registerAssistant(app: Hono<any>): void {
  app.get('/api/assistant', async (c) =>
    c.json({ ready: aiAvailable(c.env), name: 'ادب‌یار' }),
  );

  app.post('/api/assistant', async (c) => {
    const ip =
      c.req.header('cf-connecting-ip') || c.req.header('x-real-ip') || c.req.header('x-forwarded-for') || 'local';
    if (isLimited(ip)) {
      return c.json(
        { error: 'rate', message: 'تعداد پیام‌ها زیاد شده است؛ چند دقیقهٔ دیگر دوباره تلاش کنید.' },
        429,
      );
    }
    if (!aiAvailable(c.env)) {
      return c.json(
        {
          error: 'ai_off',
          message:
            'دستیار هوشمند هنوز فعال نشده است. مدیر سایت باید یک کلید هوش مصنوعی را با دستور «npx wrangler secret put OPENAI_API_KEY» ذخیره کند.',
        },
        503,
      );
    }

    let payload: unknown;
    try {
      payload = await c.req.json();
    } catch {
      return c.json({ error: 'bad_request' }, 400);
    }

    const raw = (payload as { messages?: unknown })?.messages;
    const turns: ChatTurn[] = (Array.isArray(raw) ? raw : [])
      .filter(
        (m): m is ChatTurn =>
          !!m &&
          typeof m === 'object' &&
          ((m as ChatTurn).role === 'user' || (m as ChatTurn).role === 'assistant') &&
          typeof (m as ChatTurn).content === 'string',
      )
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));

    if (!turns.length || turns[turns.length - 1].role !== 'user') {
      return c.json({ error: 'empty' }, 400);
    }

    const context = await buildContext(c.env);
    const result = await assistantReply(c.env, turns, context);
    if (result.mode !== 'ai' || !result.reply) {
      if (result.detail) console.error('[assistant]', result.detail);
      return c.json(
        {
          error: 'ai_failed',
          message: 'دستیار الان پاسخ نداد؛ لطفاً دوباره تلاش کنید.',
          detail: result.detail,
        },
        502,
      );
    }
    return c.json({ reply: result.reply, mode: 'ai' });
  });
}
