/**
 * ورودی تاریخ شمسی با قسمت‌های جدا (سال / ماه / روز / ساعت / دقیقه).
 * مقدار نهایی در یک ورودی مخفی با نام مشخص ذخیره می‌شود تا سرور بدون تغییر
 * همان رشتهٔ «۱۴۰۴/۱۰/۱۲ ۰۸:۳۰» را دریافت کند.
 */
import { html, Html, each } from './html';
import { faDigits, toJalali } from './jalali';

export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

const pad = (n: number): string => String(n).padStart(2, '0');

interface Parts {
  y: string;
  m: string;
  d: string;
  h: string;
  i: string;
}

function splitIso(value: string): Parts {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?/.exec((value || '').trim());
  if (!m) return { y: '', m: '', d: '', h: '', i: '' };
  const [jy, jm, jd] = toJalali(Number(m[1]), Number(m[2]), Number(m[3]));
  return {
    y: faDigits(jy),
    m: String(jm),
    d: faDigits(jd),
    h: m[4] !== undefined ? faDigits(pad(Number(m[4]))) : '',
    i: m[5] !== undefined ? faDigits(pad(Number(m[5]))) : '',
  };
}

export interface JalaliFieldOptions {
  name: string;
  label: string;
  /** مقدار میلادی ISO؛ خالی یعنی بدون پیش‌فرض */
  value?: string;
  withTime?: boolean;
  hint?: string;
  /** پیش‌فرض: شناسه بر اساس name */
  id?: string;
}

export function jalaliDateField(opts: JalaliFieldOptions): Html {
  const id = opts.id || `jd-${opts.name.replace(/[^a-z0-9_-]/gi, '')}`;
  const parts = splitIso(opts.value || '');
  const hidden = [parts.y, parts.m, parts.d]
    .filter(Boolean)
    .join('/') + (opts.withTime && parts.h ? ` ${parts.h}:${parts.i || '00'}` : '');

  return html`<div class="field jdate" data-jdate${opts.withTime ? html` data-time="1"` : ''}>
  <label for="${id}-y">${opts.label}</label>
  <div class="jdate__row">
    <input class="jdate__part jdate__y" id="${id}-y" inputmode="numeric" maxlength="4" placeholder="سال" value="${parts.y}" aria-label="سال شمسی" autocomplete="off">
    <select class="jdate__part jdate__m" aria-label="ماه شمسی">
      <option value="">ماه</option>
      ${each(
        JALALI_MONTHS.map((name, index) => ({ name, value: String(index + 1) })),
        (item) =>
          html`<option value="${item.value}"${item.value === parts.m ? html` selected` : ''}>${item.name}</option>`,
      )}
    </select>
    <input class="jdate__part jdate__d" inputmode="numeric" maxlength="2" placeholder="روز" value="${parts.d}" aria-label="روز" autocomplete="off">
    ${opts.withTime
      ? html`<span class="jdate__sep" aria-hidden="true">ساعت</span>
    <input class="jdate__part jdate__h" inputmode="numeric" maxlength="2" placeholder="۰۰" value="${parts.h}" aria-label="ساعت" autocomplete="off">
    <span class="jdate__colon" aria-hidden="true">:</span>
    <input class="jdate__part jdate__i" inputmode="numeric" maxlength="2" placeholder="۰۰" value="${parts.i}" aria-label="دقیقه" autocomplete="off">`
      : ''}
  </div>
  <button class="jdate__today" type="button" data-jdate-today>امروز</button>
  <input type="hidden" name="${opts.name}" value="${hidden}">
  ${opts.hint ? html`<span class="form-hint">${opts.hint}</span>` : ''}
</div>`;
}
