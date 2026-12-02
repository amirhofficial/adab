/**
 * یک موتور قالب‌بندی بسیار کوچک و امن.
 * همهٔ مقادیر درون‌ریزی‌شده به‌صورت پیش‌فرض escape می‌شوند و فقط Html/آرایه‌ها
 * به‌صورت خام درج می‌گردند؛ بنابراین هیچ رشتهٔ کاربری نمی‌تواند HTML تزریق کند.
 */

export class Html {
  constructor(readonly value: string) {}

  toString(): string {
    return this.value;
  }
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ESCAPES[ch] ?? ch);
}

/** نشان‌دادن رشتهٔ HTML آماده به‌عنوان محتوای خام */
export function raw(value: string): Html {
  return new Html(value);
}

function render(value: unknown): string {
  if (value instanceof Html) return value.value;
  if (Array.isArray(value)) return value.map(render).join('');
  if (value === null || value === undefined || value === false) return '';
  return escapeHtml(value);
}

/** برچسب قالب: محتوای خام نوشته می‌شود، مقادیر درون‌ریزی‌شده escape می‌شوند. */
export function html(
  strings: TemplateStringsArray,
  ...values: unknown[]
): Html {
  let out = '';
  for (let i = 0; i < strings.length; i++) {
    out += strings[i];
    if (i < values.length) out += render(values[i]);
  }
  return new Html(out);
}

/** فهرست را به HTML تبدیل می‌کند و مقادیر خالی را حذف می‌کند. */
export function each<T>(items: T[], fn: (item: T, index: number) => unknown): Html {
  return new Html(items.map((item, index) => render(fn(item, index))).join(''));
}

/** آدرس تصویر: کلیدهای static/ از فایل‌های استاتیک و بقیه از R2 سرو می‌شوند. */
export function mediaUrl(key: string): string {
  const value = (key || '').trim();
  if (!value) return '';
  if (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('/')) return value;
  if (value.startsWith('static/')) return '/' + value;
  return '/media/' + value;
}

/** تاریخ ISO را به شکل خوانا و لاتین‌نویسی‌شده (برای <time>) برمی‌گرداند. */
export function isoDate(value: string): string {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toISOString().slice(0, 10);
}

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

/** ارقام لاتین را به فارسی تبدیل می‌کند. */
export function faNum(value: string | number): string {
  return String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}
