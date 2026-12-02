/** صفحهٔ ارتباط با ما — فرم پیام در D1 ذخیره می‌شود (جایگزین ایمیل Django) */
import { html, Html } from '../lib/html';
import { layout, pageHero } from '../lib/layout';
import type { SessionUser, SettingsRow } from '../types';

export function contactPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  sent?: boolean;
  error?: string;
  values?: Record<string, string>;
}): Html {
  const { settings, user, sent, error } = opts;
  const v = opts.values || {};

  const body = html`
${pageHero('ارتباط با ما', 'برای پرسش، پیشنهاد یا هماهنگی، از راه‌های زیر با مدرسه در تماس باشید.', 'در خدمت شما')}
<section class="section"><div class="container">
  <div class="list-grid">
    <div class="panel-card stack--sm">
      <h2>راه‌های ارتباطی</h2>
      <p class="muted"><strong style="color:var(--color-primary)">تلفن:</strong> ${settings.phone || 'در حال تکمیل'}</p>
      <p class="muted"><strong style="color:var(--color-primary)">نشانی:</strong> ${settings.address || 'در حال تکمیل'}</p>
      <p class="muted"><strong style="color:var(--color-primary)">ایمیل:</strong> ${settings.email || 'در حال تکمیل'}</p>
      <p class="form-hint">پیام‌های ارسالی از این فرم در پنل مدیریت مدرسه ثبت می‌شود.</p>
    </div>

    <form class="panel-card stack" method="post" action="/contact/">
      <h2>ارسال پیام</h2>
      ${sent ? html`<p class="alert alert--ok" role="status">پیام شما ثبت شد. به‌زودی پاسخ داده می‌شود.</p>` : ''}
      ${error ? html`<p class="alert alert--error" role="alert">${error}</p>` : ''}
      <div class="form-grid form-grid--2">
        <div class="field"><label for="c-name">نام و نام خانوادگی</label><input id="c-name" name="name" value="${v.name || ''}" required maxlength="120"></div>
        <div class="field"><label for="c-phone">شماره تماس</label><input id="c-phone" name="phone" value="${v.phone || ''}" inputmode="tel" maxlength="20"></div>
      </div>
      <div class="field"><label for="c-email">ایمیل (اختیاری)</label><input id="c-email" name="email" type="email" value="${v.email || ''}" maxlength="120"></div>
      <div class="field"><label for="c-subject">موضوع</label><input id="c-subject" name="subject" value="${v.subject || ''}" maxlength="150"></div>
      <div class="field"><label for="c-message">متن پیام</label><textarea id="c-message" name="message" required maxlength="4000">${v.message || ''}</textarea></div>
      <div class="form-actions"><button class="btn btn--dark" type="submit">ارسال پیام</button><span class="form-hint">با ارسال پیام، با تماس مدرسه موافقت می‌کنید.</span></div>
    </form>
  </div>
</div></section>`;

  return layout({
    title: 'ارتباط با ما | ' + settings.name,
    description: 'راه‌های ارتباطی و فرم پیام مدرسه شهدای ادب.',
    extraHead: '<link rel="stylesheet" href="/static/css/pages.css">',
    body,
    settings,
    user,
    active: 'contact',
  });
}
