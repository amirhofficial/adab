/** تبدیل تاریخ شمسی/میلادی، بدون وابستگی خارجی. */
const G_DAYS_MONTH = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

export function toJalali(gy: number, gm: number, gd: number): [number, number, number] {
  let jy = gy <= 1600 ? 0 : 979;
  gy -= gy <= 1600 ? 621 : 1600;
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) -
    80 +
    gd +
    G_DAYS_MONTH[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

/** تبدیل تاریخ شمسی به میلادی. */
export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  let gy = jy <= 979 ? 621 : 1600;
  const j = jy - (jy <= 979 ? 0 : 979);
  let days =
    365 * j +
    Math.floor(j / 33) * 8 +
    Math.floor(((j % 33) + 3) / 4) +
    78 +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  gy += 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days += 1;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 1;
  while (gm <= 12 && gd > monthDays[gm - 1]) {
    gd -= monthDays[gm - 1];
    gm += 1;
  }
  return [gy, gm, gd];
}

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
export const faDigits = (value: string | number): string =>
  String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);

const pad = (n: number): string => String(n).padStart(2, '0');

/** ارقام فارسی/عربی را به لاتین تبدیل می‌کند تا ورودی‌ها قابل تجزیه باشند. */
export function toLatinDigits(value: string): string {
  return (value || '')
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

function normalizeInput(value: string): RegExpExecArray | null {
  const clean = toLatinDigits(value || '')
    .trim()
    .replace(/[/.\\-]/g, '-')
    .replace(/\s+/g, ' ');
  return /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{1,2}))?$/.exec(clean);
}

/**
 * ورودی تاریخ (شمسی یا میلادی) را به تاریخ میلادی YYYY-MM-DD تبدیل می‌کند.
 * تاریخ شمسی با اعتبارسنجی رفت‌وبرگشتی بررسی می‌شود.
 */
export function parseJalaliDate(input: string): string {
  const m = normalizeInput(input);
  if (!m) return '';
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  if (y >= 1700) return `${y}-${pad(mo)}-${pad(d)}`;
  if (y < 1200 || y > 1600) return '';
  const [gy, gm, gd] = jalaliToGregorian(y, mo, d);
  const back = toJalali(gy, gm, gd);
  if (back[0] !== y || back[1] !== mo || back[2] !== d) return '';
  return `${gy}-${pad(gm)}-${pad(gd)}`;
}

/**
 * ورودی تاریخ و ساعت (شمسی یا میلادی) را به شکل YYYY-MM-DD HH:MM میلادی
 * (به وقت تهران) تبدیل می‌کند. ساعت اختیاری است و پیش‌فرض ۰۰:۰۰ است.
 */
export function parseJalaliDateTime(input: string): string {
  const m = normalizeInput(input);
  if (!m) return '';
  const date = parseJalaliDate(`${m[1]}/${m[2]}/${m[3]}`);
  if (!date) return '';
  const hh = m[4] === undefined ? 0 : Number(m[4]);
  const mm = m[5] === undefined ? 0 : Number(m[5]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
  return `${date} ${pad(hh)}:${pad(mm)}`;
}

/** "2026-01-02" → "۱۴۰۴/۱۰/۱۲" */
export function faDate(iso: string): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const [jy, jm, jd] = toJalali(Number(m[1]), Number(m[2]), Number(m[3]));
  return faDigits(`${jy}/${pad(jm)}/${pad(jd)}`);
}

/** "2026-01-02 08:30" → "۱۴۰۴/۱۰/۱۲ ساعت ۰۸:۳۰" */
export function faDateTime(iso: string): string {
  const date = faDate(iso);
  const t = /[ T](\d{2}):(\d{2})/.exec(iso || '');
  return date && t ? `${date} ساعت ${faDigits(`${t[1]}:${t[2]}`)}` : date;
}

/** مقدار آماده برای ورودی تاریخ شمسی: "2026-01-02" → "۱۴۰۴/۱۰/۱۲" */
export function faInputDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return '';
  const [jy, jm, jd] = toJalali(Number(m[1]), Number(m[2]), Number(m[3]));
  return faDigits(`${jy}/${pad(jm)}/${pad(jd)}`);
}

/** مقدار آماده برای ورودی تاریخ و ساعت شمسی: "2026-01-02 08:30" → "۱۴۰۴/۱۰/۱۲ ۰۸:۳۰" */
export function faInputDateTime(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec((iso || '').replace(' ', 'T'));
  if (!m) return '';
  const [jy, jm, jd] = toJalali(Number(m[1]), Number(m[2]), Number(m[3]));
  const time = m[4] !== undefined ? ` ${m[4]}:${m[5] || '00'}` : '';
  return faDigits(`${jy}/${pad(jm)}/${pad(jd)}${time}`);
}
