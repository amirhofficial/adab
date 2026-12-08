import { html, Html } from '../lib/html';
import type { SessionUser, SettingsRow } from '../types';
import { adminShell } from './admin';

export function adminPushPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  stats: { total: number; students: number; staff: number };
  result?: { sent: number; failed: number; removed: number; targets: number };
  error?: string;
}): Html {
  const fa = (n: number) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  const result = opts.result
    ? html`<p class="alert ${opts.result.sent ? 'alert--ok' : 'alert--error'}" role="status">
        ${opts.result.targets === 0
          ? html`هیچ دستگاهی برای این گروه ثبت نشده است.`
          : html`به ${fa(opts.result.sent)} دستگاه ارسال شد${opts.result.failed ? html` — ${fa(opts.result.failed)} مورد ناموفق` : ''}${opts.result.removed ? html` — ${fa(opts.result.removed)} اشتراک منقضی پاک شد` : ''}.`}
      </p>`
    : '';

  const content = html`
    <div class="panel-card stack">
      <h2>اعلان روی گوشی، حتی وقتی سایت بسته است</h2>
      <p class="muted small">
        کاربر یک‌بار دکمهٔ «🔔 اعلان‌ها» را در سایت روشن می‌کند؛ از آن به بعد اعلان‌ها از طرف سرور
        به گوشی او می‌رسد و لازم نیست سایت باز باشد. در آیفون، سایت باید اول به صفحهٔ اصلی اضافه شود
        (iOS ۱۶.۴ به بعد).
      </p>
      <div class="stat-grid">
        <div class="stat-card"><span class="stat-card__value">${fa(opts.stats.total)}</span><span class="stat-card__label">کل دستگاه‌های ثبت‌شده</span></div>
        <div class="stat-card"><span class="stat-card__value">${fa(opts.stats.students)}</span><span class="stat-card__label">دانش‌آموز</span></div>
        <div class="stat-card"><span class="stat-card__value">${fa(opts.stats.staff)}</span><span class="stat-card__label">دبیر/مدیر</span></div>
      </div>
      <p><button class="btn btn--dark" type="button" data-notify-toggle aria-pressed="false" hidden>
        <svg class="icon icon--sm notify-btn__icon" aria-hidden="true"><use href="#i-bell-off"/></svg>
        <span data-notify-text>روشن‌کردن اعلان روی این دستگاه</span>
      </button></p>
      ${result}
      ${opts.error ? html`<p class="alert alert--error" role="alert">${opts.error}</p>` : ''}
    </div>

    <div class="panel-card stack">
      <h2>ارسال اعلان</h2>
      <form method="post" action="/admin/push" class="stack">
        <div class="field"><label for="title">عنوان</label>
          <input id="title" name="title" maxlength="100" required placeholder="مثلاً: فردا کلاس‌ها ساعت ۹ شروع می‌شود"></div>
        <div class="field"><label for="body">متن کوتاه (اختیاری)</label>
          <textarea id="body" name="body" rows="2" maxlength="200" placeholder="یک جملهٔ توضیحی"></textarea></div>
        <div class="field"><label for="url">لینک (اختیاری)</label>
          <input id="url" name="url" class="ltr" placeholder="/news/12/"> <!-- مسیر داخل سایت --></div>
        <div class="field"><label for="audience">مخاطب</label>
          <select id="audience" name="audience">
            <option value="all">همه (دانش‌آموز و دبیر و مدیر)</option>
            <option value="students">فقط دانش‌آموزان</option>
            <option value="staff">فقط دبیران و مدیر</option>
          </select></div>
        <div class="form-actions">
          <button class="btn btn--dark" type="submit">ارسال اعلان</button>
          <span class="form-hint">حداکثر ۵۰۰ دستگاه در هر ارسال؛ ارسال چند ثانیه طول می‌کشد.</span>
        </div>
      </form>
    </div>

    <div class="panel-card stack--sm">
      <h2>اعلان‌های خودکار</h2>
      <ul class="muted small">
        <li>انتشار خبر تازه → اعلان به همه.</li>
        <li>ثبت اطلاعیه برای یک کلاس → اعلان به دانش‌آموزان همان کلاس.</li>
      </ul>
    </div>`;

  return adminShell({
    ...opts,
    path: 'push',
    title: 'اعلان‌ها',
    description: 'ارسال اعلان به گوشی کاربران، بدون نیاز به باز بودن سایت',
    content,
  });
}
