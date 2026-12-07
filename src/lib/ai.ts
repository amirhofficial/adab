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

export function aiAvailable(env: Env): boolean {
  return !!env.OPENAI_API_KEY;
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
    try {
      const base = (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: env.OPENAI_MODEL || 'gpt-4o-mini',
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
