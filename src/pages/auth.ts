/** صفحهٔ ورود و صفحهٔ راه‌اندازی نخستین مدیر */
import { html, Html } from '../lib/html';
import { layout } from '../lib/layout';
import type { SessionUser, SettingsRow } from '../types';

function authShell(settings: SettingsRow, title: string, content: Html, user: SessionUser | null): Html {
  return layout({
    title: `${title} | ${settings.name}`,
    description: 'ورود به پنل مدرسه شهدای ادب',
    extraHead: '<link rel="stylesheet" href="/static/css/pages.css">',
    body: html`<section class="section"><div class="container auth-wrap">${content}</div></section>`,
    settings,
    user,
    active: 'login',
  });
}

export function loginPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  error?: string;
  username?: string;
  registered?: boolean;
}): Html {
  const content = html`
    <div class="panel-card auth-card">
      <div>
        <span class="eyebrow">ورود به سامانه</span>
        <h1 class="section-title" style="margin-top:var(--space-1)">پنل مدرسه</h1>
        <p class="muted small">با نام کاربری و رمز عبور خود وارد شوید.</p>
      </div>
      ${opts.registered ? html`<p class="alert alert--ok">حساب مدیر ساخته شد. اکنون وارد شوید.</p>` : ''}
      ${opts.error ? html`<p class="alert alert--error" role="alert">${opts.error}</p>` : ''}
      <form method="post" action="/login/" class="stack">
        <div class="field"><label for="username">نام کاربری</label><input id="username" name="username" autocomplete="username" required value="${opts.username || ''}"></div>
        <div class="field"><label for="password">رمز عبور</label><input id="password" name="password" type="password" autocomplete="current-password" required></div>
        <button class="btn btn--dark" type="submit">ورود</button>
      </form>
      <p class="form-hint">اگر حساب کاربری ندارید، از مدیر مدرسه بخواهید برای شما حساب بسازد.</p>
      <a class="link-more" href="/">← بازگشت به صفحه اصلی</a>
    </div>`;
  return authShell(opts.settings, 'ورود', content, opts.user);
}

export function setupPage(opts: {
  settings: SettingsRow;
  error?: string;
  values?: Record<string, string>;
  tokenRequired?: boolean;
}): Html {
  const v = opts.values || {};
  const content = html`
    <div class="panel-card auth-card">
      <div>
        <span class="eyebrow">راه‌اندازی نخستین بار</span>
        <h1 class="section-title" style="margin-top:var(--space-1)">ساخت حساب مدیر</h1>
        <p class="muted small">این صفحه فقط زمانی فعال است که هیچ کاربری در پایگاه داده وجود نداشته باشد.</p>
      </div>
      ${opts.error ? html`<p class="alert alert--error" role="alert">${opts.error}</p>` : ''}
      <form method="post" action="/setup" class="stack">
        <div class="form-grid form-grid--2">
          <div class="field"><label for="full_name">نام و نام خانوادگی</label><input id="full_name" name="full_name" required value="${v.full_name || ''}"></div>
          <div class="field"><label for="username">نام کاربری</label><input id="username" name="username" required value="${v.username || ''}" autocomplete="username"></div>
        </div>
        <div class="field"><label for="email">ایمیل (اختیاری)</label><input id="email" name="email" type="email" value="${v.email || ''}"></div>
        <div class="field"><label for="password">رمز عبور (حداقل ۸ کاراکتر)</label><input id="password" name="password" type="password" required minlength="8" autocomplete="new-password"></div>
        ${opts.tokenRequired
          ? html`<div class="field"><label for="token">کد راه‌اندازی (SETUP_TOKEN)</label><input id="token" name="token" required autocomplete="off"></div>`
          : ''}
        <button class="btn btn--dark" type="submit">ساخت حساب مدیر</button>
      </form>
      <p class="form-hint">پس از ساخت حساب، این صفحه به‌طور خودکار غیرفعال می‌شود.</p>
    </div>`;
  return authShell(opts.settings, 'راه‌اندازی', content, null);
}

export function messagePage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  title: string;
  text: string;
  href?: string;
  hrefLabel?: string;
}): Html {
  const content = html`
    <div class="panel-card auth-card">
      <h1 class="section-title">${opts.title}</h1>
      <p class="muted">${opts.text}</p>
      <a class="btn btn--dark" href="${opts.href || '/'}">${opts.hrefLabel || 'بازگشت به صفحه اصلی'}</a>
    </div>`;
  return authShell(opts.settings, opts.title, content, opts.user);
}
