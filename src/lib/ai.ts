/**
 * دستیار هوشمند تصحیح.
 * اگر کلید OPENAI_API_KEY تنظیم شده باشد از مدل زبانی استفاده می‌شود؛
 * در غیر این صورت یک ارزیابی محلی بر پایهٔ کلید تصحیح و کیفیت پاسخ انجام می‌شود
 * تا این قابلیت هرگز «بی‌فایده» و خالی نماند.
 */
import type { Env } from '../types';

export interface GradeSuggestion {
  points: number;
  feedback: string;
  mode: 'ai' | 'local';
}

const STOPWORDS = new Set([
  'و', 'در', 'به', 'از', 'که', 'این', 'آن', 'را', 'با', 'برای', 'است', 'هست', 'می', 'شود',
  'شد', 'کار', 'چیز', 'یک', 'دو', 'هم', 'یا', 'اگر', 'اما', 'بر', 'تا', 'چه', 'چون', 'بود',
]);

function normalize(text: string): string {
  return text
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function tokens(text: string): string[] {
  return normalize(text)
    .split(' ')
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

/** شباهت واژگانی پاسخ با کلید تصحیح (۰ تا ۱). */
export function keywordOverlap(answer: string, rubric: string): number {
  const key = new Set(tokens(rubric));
  if (!key.size) return 0;
  const words = new Set(tokens(answer));
  let hit = 0;
  key.forEach((w) => {
    if (words.has(w)) hit += 1;
  });
  return hit / key.size;
}

/**
 * پیکربندی سرویس هوش مصنوعی. فاصله و کوتیشن‌های اضافی (موقع paste شدن در
 * secret) حذف می‌شوند، چون یک کوتیشن اشتباه کل نشانی را خراب می‌کند.
 */
function providerConfig(env: Env): { base: string; model: string; key: string } {
  const clean = (value: string | undefined, fallback = '') =>
    (value || fallback).trim().replace(/^[\s"']+|[\s"']+$/g, '');
  return {
    base: clean(env.OPENAI_BASE_URL, 'https://api.openai.com/v1').replace(/\/+$/, ''),
    model: clean(env.OPENAI_MODEL, 'gpt-4o-mini'),
    key: clean(env.OPENAI_API_KEY),
  };
}

export function aiAvailable(env: Env): boolean {
  return !!providerConfig(env).key || !!env.AI;
}

export async function suggestGrade(
  env: Env,
  input: { prompt: string; answer: string; rubric: string; maxPoints: number; kind: string },
): Promise<GradeSuggestion> {
  const answer = (input.answer || '').trim();
  if (!answer) {
    return { points: 0, feedback: 'پاسخی ثبت نشده است.', mode: 'local' };
  }
  if (aiAvailable(env)) {
    const cfg = providerConfig(env);
    try {
      const res = await fetch(`${cfg.base}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${cfg.key}`,
        },
        body: JSON.stringify({
          model: cfg.model,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'تو دستیار تصحیح یک دبیرستان ایرانی هستی. پاسخ دانش‌آموز را فقط بر اساس کلید تصحیح ارزیابی کن. خروجی JSON با کلیدهای points (عدد بین ۰ و حداکثر) و feedback (فارسی، حداکثر ۳۰۰ کاراکتر، سازنده و مشخص) بده.',
            },
            {
              role: 'user',
              content: `صورت سؤال: ${input.prompt}\nکلید/نمونهٔ پاسخ: ${input.rubric || 'در دسترس نیست؛ پاسخ را از نظر درستی علمی و ساختار ارزیابی کن.'}\nحداکثر نمره: ${input.maxPoints}\nپاسخ دانش‌آموز: ${answer.slice(0, 6000)}\nنوع سؤال: ${input.kind}`,
            },
          ],
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) {
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        const content = data.choices?.[0]?.message?.content || '';
        const parsed = JSON.parse(content) as { points?: number; feedback?: string };
        const points = Math.max(0, Math.min(input.maxPoints, Number(parsed.points) || 0));
        const feedback = String(parsed.feedback || '').slice(0, 500);
        if (feedback) return { points: Math.round(points * 4) / 4, feedback, mode: 'ai' };
      }
    } catch {
      /* در خطا به ارزیابی محلی برمی‌گردیم */
    }
  }
  return localGrade(answer, input.rubric, input.maxPoints);
}

export function localGrade(answer: string, rubric: string, maxPoints: number): GradeSuggestion {
  const words = tokens(answer).length;
  const overlap = rubric ? keywordOverlap(answer, rubric) : 0;
  let ratio: number;
  if (rubric) {
    // ۷۰٪ پوشش کلید + ۳۰٪ کفایت طول پاسخ
    ratio = overlap * 0.7 + Math.min(1, words / 60) * 0.3;
    if (words < 6) ratio = Math.min(ratio, 0.2);
  } else {
    ratio = Math.min(1, words / 80);
    if (/زیرا|بنابراین|نتیجه|مثال|اول|دوم|سوم/.test(answer)) ratio = Math.min(1, ratio + 0.15);
  }
  const points = Math.round(ratio * maxPoints * 4) / 4;
  const feedback =
    ratio >= 0.8
      ? 'پاسخ کامل و نزدیک به کلید تصحیح است؛ ساختار و واژگان علمی خوبی دارد.'
      : ratio >= 0.5
        ? 'بخش‌های اصلی پاسخ درست است؛ برای کامل‌شدن، به جزئیات کلید تصحیح و مثال دقیق‌تر نیاز دارد.'
        : 'پاسخ به نکات کلیدی کلید تصحیح نرسیده است؛ پیشنهاد می‌شود تعریف‌ها و مثال‌های درس را مرور کند.';
  return { points, feedback, mode: 'local' };
}

/* ------------------------------------------------------- دستیار سایت --- */

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

const ASSISTANT_SYSTEM = [
  'تو «ادب‌یار» هستی، دستیار هوشمند وب‌سایت دبیرستان شهدای ادب.',
  'فقط دربارهٔ همین مدرسه و موضوع‌های مرتبط با دانش‌آموز و والدین پاسخ بده: اخبار، اطلاعیه‌ها، برنامهٔ هفتگی، رشته‌ها و مسیر آینده، افتخارات، گالری، تماس، ثبت‌نام و استعلام پذیرش، آزمون خودشناسی و راهنمای استفاده از پنل.',
  'اگر پرسش کاملاً بی‌ربط بود، در یک جملهٔ کوتاه بگو که فقط دربارهٔ مدرسه کمک می‌کنی و یک پیشنهاد مرتبط بده.',
  'فقط از اطلاعات «متن مرجع» استفاده کن. هیچ عدد، تاریخ، نام، نمره یا شرط ثبت‌نامی از خودت نساز؛ اگر اطلاعات در متن مرجع نبود صادقانه بگو که در سایت نیست و کاربر را به صفحهٔ مرتبط یا تماس با مدرسه راهنمایی کن.',
  'پاسخ‌ها فارسی، محترمانه، کوتاه و کاربردی باشند (حداکثر حدود ۱۲۰ کلمه). در صورت نیاز از فهرست نقطه‌ای استفاده کن.',
  'هرگز لینک بیرونی نساز؛ فقط مسیرهای همین سایت را نام ببر.',
].join('\n');

/**
 * پاسخ دستیار سایت بر پایهٔ مدل زبانی و متن مرجع مدرسه.
 * در صورت نبود کلید یا خطای سرویس، mode = 'off' برمی‌گردد تا مسیر API
 * پیام روشن به کاربر بدهد.
 */
export interface AssistantResult {
  reply: string;
  mode: 'ai' | 'off';
  /** علت خطا برای مدیر سایت (بدون هیچ بخشی از کلید) */
  detail?: string;
}

/**
 * پاسخ با Workers AI خود کلودفلر: نیاز به کلید بیرونی ندارد، رایگان است و
 * درخواست هیچ‌وقت از شبکهٔ کلودفلر بیرون نمی‌رود (پس فیلتر و تحریم سرویس‌های
 * دیگر روی آن اثر ندارد).
 */
async function workersAiReply(
  env: Env,
  messages: ChatTurn[],
  context: string,
): Promise<AssistantResult> {
  if (!env.AI) return { reply: '', mode: 'off', detail: 'Workers AI متصل نیست.' };
  const model = (env.WORKERS_AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast').trim();
  try {
    const out = (await env.AI.run(model as never, {
      messages: [
        { role: 'system', content: ASSISTANT_SYSTEM },
        { role: 'system', content: `متن مرجع (اطلاعات واقعی سایت):\n${context.slice(0, 5000)}` },
        ...messages,
      ],
      max_tokens: 700,
      temperature: 0.4,
    })) as { response?: string; choices?: { message?: { content?: string } }[] };
    const reply = (out?.response || out?.choices?.[0]?.message?.content || '').trim().slice(0, 2000);
    if (!reply) return { reply: '', mode: 'off', detail: `پاسخ خالی از Workers AI (${model}).` };
    return { reply, mode: 'ai' };
  } catch (err) {
    return {
      reply: '',
      mode: 'off',
      detail: `خطای Workers AI (${model}): ${(err as Error).message}`.slice(0, 300),
    };
  }
}

export async function assistantReply(
  env: Env,
  messages: ChatTurn[],
  context: string,
): Promise<AssistantResult> {
  const cfg = providerConfig(env);
  if (!cfg.key) {
    if (env.AI) return workersAiReply(env, messages, context);
    return {
      reply: '',
      mode: 'off',
      detail: 'نه کلید هوش مصنوعی تنظیم شده و نه Workers AI وصل است.',
    };
  }
  try {
    const res = await fetch(`${cfg.base}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${cfg.key}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.4,
        max_tokens: 1500,
        messages: [
          { role: 'system', content: ASSISTANT_SYSTEM },
          {
            role: 'system',
            content: `متن مرجع (اطلاعات واقعی سایت):\n${context.slice(0, 5000)}`,
          },
          ...messages,
        ],
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        reply: '',
        mode: 'off',
        detail: `کد ${res.status} از ${new URL(cfg.base).host} با مدل ${cfg.model}: ${text.slice(0, 220)}`,
      };
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string }; finish_reason?: string }[];
    };
    const choice = data.choices?.[0];
    const reply = (choice?.message?.content || '').trim().slice(0, 2000);
    if (!reply) {
      return {
        reply: '',
        mode: 'off',
        detail: `پاسخ خالی از مدل ${cfg.model} (finish_reason: ${choice?.finish_reason || 'نامشخص'})`,
      };
    }
    return { reply, mode: 'ai' };
  } catch (err) {
    return {
      reply: '',
      mode: 'off',
      detail: `خطای شبکه/نشانی: ${cfg.base} — ${(err as Error).message}`.slice(0, 300),
    };
  }
}
