/**
 * چیدمان مشترک همهٔ صفحات — پورت‌شده از templates/base.html
 * ظاهر، نشانه‌ها (SVG sprite)، هدر، فوتر، ناوبری موبایل و پنل جستجو
 * بدون هیچ تغییری در طراحی حفظ شده‌اند.
 */
import { html, Html, each, mediaUrl } from './html';
import type { SessionUser, SettingsRow } from '../types';

const SPRITE = `
  <svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
    <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></symbol>
    <symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>
    <symbol id="i-close" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></symbol>
    <symbol id="i-login" viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="m10 17 5-5-5-5"/><path d="M15 12H4"/></symbol>
    <symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></symbol>
    <symbol id="i-home" viewBox="0 0 24 24"><path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></symbol>
    <symbol id="i-newspaper" viewBox="0 0 24 24"><path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2"/><path d="M7 9h7M7 13h7"/></symbol>
    <symbol id="i-grid" viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></symbol>
    <symbol id="i-calendar" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></symbol>
    <symbol id="i-book" viewBox="0 0 24 24"><path d="M2 5.5C4 4.5 8 4 12 6.5c4-2.5 8-2 10-1V19c-2-1-6-1.5-10 1-4-2.5-8-2-10-1z"/><path d="M12 6.5V20"/></symbol>
    <symbol id="i-bell" viewBox="0 0 24 24"><path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/></symbol>
    <symbol id="i-bell-off" viewBox="0 0 24 24"><path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/><path d="m5.5 5.5 13 13"/></symbol>
    <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M19 12H5m6-6-6 6 6 6"/></symbol>
    <symbol id="i-flask" viewBox="0 0 24 24"><path d="M9 3h6M10 3v6l-5.5 9.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3"/><path d="M7.5 15h9"/></symbol>
    <symbol id="i-landmark" viewBox="0 0 24 24"><path d="M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M3 10l9-6 9 6z"/></symbol>
    <symbol id="i-trophy" viewBox="0 0 24 24"><path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 14v4M8 21h8M10 18h4"/></symbol>
    <symbol id="i-palette" viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.5-1 0-2 1.5-2h2a4 4 0 0 0 4-4c0-5-4.5-10-9-10z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/></symbol>
    <symbol id="i-phone" viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></symbol>
    <symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></symbol>
    <symbol id="i-mail" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></symbol>
    <symbol id="i-send" viewBox="0 0 24 24"><path d="m21 3-9 18-2.5-7.5L3 11z"/><path d="M21 3 9.5 13.5"/></symbol>
    <symbol id="i-camera" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6"/></symbol>
    <symbol id="i-play" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/></symbol>
    <symbol id="i-image" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m21 16-5-5-9 9"/></symbol>
    <symbol id="i-logo" viewBox="0 0 48 48"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18c6-3 14-3 20 2 6-5 14-5 20-2v22c-6-3-14-3-20 2-6-5-14-5-20-2z"/><path d="M24 20v22"/><path d="m24 4 2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z"/></g></symbol>
  </svg>`;

export interface NavItem {
  label: string;
  href: string;
  key: string;
  section: string;
}

const NAV: NavItem[] = [
  { label: 'صفحه اصلی', href: '/', key: 'home', section: 'top' },
  { label: 'درباره مدرسه', href: '/about/', key: 'about', section: 'about' },
  { label: 'اخبار و اطلاعیه‌ها', href: '/news/', key: 'news', section: 'news' },
  { label: 'افتخارات', href: '/achievements/', key: 'achievements', section: 'achievements' },
  { label: 'مسیر آینده من', href: '/career/', key: 'career', section: 'career' },
  { label: 'گالری تصاویر', href: '/gallery/', key: 'gallery', section: 'gallery' },
  { label: 'ارتباط با ما', href: '/contact/', key: 'contact', section: 'contact' },
];

export interface LayoutOptions {
  title: string;
  description?: string;
  extraHead?: string;
  body: Html;
  extraJs?: string;
  settings: SettingsRow;
  user: SessionUser | null;
  active?: string;
  bodyClass?: string;
}

export function layout(opts: LayoutOptions): Html {
  const { settings, user } = opts;
  const panelUrl = user ? '/panel/' : '/login/';
  const panelLabel = user ? 'پنل من' : 'پنل دانش‌آموزی';
  const siteName = settings?.name || 'مدرسه شهدای ادب';
  const slogan = settings?.slogan || 'دانش، اخلاق، آینده‌ای روشن';

  const isActive = (item: NavItem) => (opts.active === item.key ? html` aria-current="page"` : '');

  const desktopNav = html`<nav class="nav-desktop" aria-label="منوی اصلی">
      <ul>
        ${each(NAV, (item) => html`<li><a href="${item.href}" data-spy${isActive(item)}>${item.label}</a></li>`)}
      </ul>
    </nav>`;

  const sheetLinks = html`<ul>
      <li><a href="/#top" data-spy>صفحه اصلی <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></li>
      <li><a href="/admission-result">استعلام نتیجهٔ پذیرش <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></li>
      <li><a href="/#about" data-spy>درباره مدرسه <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></li>
      <li><a href="/news/">اخبار و اطلاعیه‌ها <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></li>
      <li><a href="/achievements/">افتخارات <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></li>
      <li><a href="/career/">مسیر آینده من <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></li>
      <li><a href="/gallery/">گالری تصاویر <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></li>
      <li><a href="/schedule/">برنامه هفتگی <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></li>
      <li><a href="/contact/">ارتباط با ما <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></li>
      <li><a href="${panelUrl}">${panelLabel} <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></li>
    </ul>`;

  const contactItems = html`
      <li><svg class="icon icon--sm" aria-hidden="true"><use href="#i-phone"/></svg><span class="${settings?.phone ? '' : 'ph-text'}">${settings?.phone || '[شماره تلفن مدرسه]'}</span></li>
      <li><svg class="icon icon--sm" aria-hidden="true"><use href="#i-pin"/></svg><span class="${settings?.address ? '' : 'ph-text'}">${settings?.address || '[نشانی مدرسه]'}</span></li>
      <li><svg class="icon icon--sm" aria-hidden="true"><use href="#i-mail"/></svg><span class="${settings?.email ? '' : 'ph-text'}">${settings?.email || '[نشانی ایمیل]'}</span></li>`;

  const showBoot = opts.active !== 'admin';
  const showAssistant = opts.active !== 'admin';

  const seoDescription =
    opts.description ||
    'وب‌سایت رسمی مدرسه شهدای ادب؛ محیطی برای یادگیری، رشد و ساختن فردایی بهتر.';
  const social = (value: string | undefined, fallback: string) =>
    value && /^https?:\/\//i.test(value) ? value : fallback;
  const mapSrc = settings.map_embed?.trim()
    ? settings.map_embed.trim()
    : settings.address
      ? `https://maps.google.com/maps?q=${encodeURIComponent(settings.address)}&output=embed&z=15`
      : '';
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: siteName,
    description: seoDescription,
    slogan: settings.slogan || undefined,
    address: settings.address ? { '@type': 'PostalAddress', streetAddress: settings.address } : undefined,
    telephone: settings.phone || undefined,
    email: settings.email || undefined,
    url: '/',
  }).replace(/</g, '\\u003c');

  return html`<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${opts.title}</title>
  <meta name="description" content="${seoDescription}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <meta name="theme-color" content="#0B2A21">
  <meta name="author" content="${siteName}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="fa_IR">
  <meta property="og:site_name" content="${siteName}">
  <meta property="og:title" content="${opts.title}">
  <meta property="og:description" content="${seoDescription}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${opts.title}">
  <meta name="twitter:description" content="${seoDescription}">
  <link rel="preload" href="/static/fonts/Vazirmatn-Regular.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/static/fonts/Vazirmatn-Bold.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="icon" href="/static/icons/icon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/static/icons/icon.svg">
  <link rel="stylesheet" href="/static/css/style.css">
  <link rel="stylesheet" href="/static/css/features.css">
  <script>(function(){try{if(localStorage.getItem('adab.boot')||sessionStorage.getItem('adab.boot')){document.documentElement.classList.add('no-boot');}}catch(e){}})();</script>
  <style>
    .boot{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.9rem;background:radial-gradient(120% 120% at 50% 0%,#12463a 0%,#0B2A21 55%,#071c16 100%);color:#F6E7C1;text-align:center;padding:2rem;animation:bootAutoHide .4s ease 2s forwards}
    .no-boot .boot{display:none}
    .boot__spark{position:relative;width:6.5rem;height:6.5rem;display:grid;place-items:center}
    .boot__spark::before,.boot__spark::after{content:"";position:absolute;border-radius:50%;border:1px solid rgba(201,162,39,.55)}
    .boot__spark::before{inset:0;animation:bootPulse 2.4s ease-out infinite}
    .boot__spark::after{inset:.85rem;border-style:dashed;animation:bootSpin 9s linear infinite}
    .boot__spark svg{width:3rem;height:3rem;color:#C9A227;animation:bootFloat 2.6s ease-in-out infinite}
    .boot__name{font-size:1.25rem;font-weight:800;letter-spacing:.01em;margin:0}
    .boot__tag{margin:0;font-size:.8125rem;color:rgba(246,231,193,.7)}
    .boot__bar{width:min(14rem,60vw);height:3px;border-radius:99px;background:rgba(246,231,193,.18);overflow:hidden}
    .boot__bar i{display:block;height:100%;width:40%;border-radius:99px;background:linear-gradient(90deg,#C9A227,#F3D9A4);animation:bootLoad 1.15s ease-in-out infinite}
    .boot.is-done{opacity:0;visibility:hidden;transition:opacity .25s ease,visibility .25s}
    @keyframes bootPulse{0%{transform:scale(.75);opacity:0}45%{opacity:.9}100%{transform:scale(1.12);opacity:0}}
    @keyframes bootSpin{to{transform:rotate(360deg)}}
    @keyframes bootFloat{0%,100%{transform:translateY(-2px)}50%{transform:translateY(2px)}}
    @keyframes bootLoad{0%{transform:translateX(-120%)}100%{transform:translateX(320%)}}
    @keyframes bootAutoHide{to{opacity:0;visibility:hidden;pointer-events:none}}
    @media (prefers-reduced-motion:reduce){.boot__spark::before,.boot__spark::after,.boot__spark svg,.boot__bar i{animation:none}}
  </style>
  <script type="application/ld+json">${rawHead(jsonLd)}</script>
  ${rawHead(opts.extraHead)}
</head>
<body data-search-endpoint="/api/search"${opts.bodyClass ? html` class="${opts.bodyClass}"` : ''}>

  ${rawHead(SPRITE)}

  ${showBoot
    ? html`<div class="boot" id="bootLoader" role="status" aria-live="polite" aria-label="در حال بارگذاری">
        <div class="boot__spark">
          <svg aria-hidden="true"><use href="#i-logo"/></svg>
        </div>
        <p class="boot__name">${siteName}</p>
        <p class="boot__tag">${slogan}</p>
        <div class="boot__bar"><i></i></div>
      </div>
      <script>
        (function () {
          var b = document.getElementById('bootLoader');
          if (!b) return;
          var done = function () {
            if (b.classList.contains('is-done')) return;
            b.classList.add('is-done');
            // برای بازدیدهای بعدی دیگر نشان داده نمی‌شود؛ همین باعث می‌شد
            // هر بار ورود به سایت چند ثانیه پشت این پرده بماند.
            try { localStorage.setItem('adab.boot', '1'); } catch (e) {}
            try { sessionStorage.setItem('adab.boot', '1'); } catch (e) {}
            setTimeout(function () { b.remove(); }, 400);
          };
          // به‌جای انتظار برای load (که تا آمدن همهٔ فونت‌ها و تصاویر طول می‌کشد)
          // به‌محض آماده‌شدن HTML، پرده کنار می‌رود.
          var soon = function () { requestAnimationFrame(done); };
          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', soon);
          } else soon();
          setTimeout(done, 900);
        })();
      </script>`
    : ''}

  <a class="skip-link" href="#main">پرش به محتوای اصلی</a>

  <header class="site-header" id="siteHeader">
    <div class="container site-header__bar">
      <a class="brand" href="/" aria-label="${siteName} — صفحه اصلی">
        <svg class="brand__mark" aria-hidden="true"><use href="#i-logo"/></svg>
        <span class="brand__text">
          <span class="brand__name">${siteName}</span>
          <span class="brand__tag">${slogan}</span>
        </span>
      </a>

      ${desktopNav}

      <button class="search-trigger" type="button" data-search-open aria-haspopup="dialog">
        <svg class="icon icon--sm" aria-hidden="true"><use href="#i-search"/></svg>
        <span>جستجو در سایت…</span>
      </button>
      <button class="icon-btn search-icon-btn" type="button" data-search-open aria-haspopup="dialog" aria-label="جستجو در سایت">
        <svg class="icon" aria-hidden="true"><use href="#i-search"/></svg>
      </button>

      <button class="icon-btn notify-btn" type="button" data-notify-toggle aria-pressed="false" aria-label="فعال‌سازی اعلان‌های مرورگر" title="اعلان‌های سایت" hidden>
        <svg class="icon notify-btn__icon" aria-hidden="true"><use href="#i-bell-off"/></svg>
        <span class="notify-btn__dot" aria-hidden="true"></span>
      </button>

      <a class="btn btn--primary btn-student" href="${panelUrl}">
        <svg class="icon icon--sm" aria-hidden="true"><use href="#i-login"/></svg>
        ${panelLabel}
      </a>

      <button class="icon-btn nav-toggle" type="button" data-menu-toggle aria-expanded="false" aria-controls="menuSheet" aria-label="باز و بسته کردن منو">
        <svg class="icon icon-open" aria-hidden="true"><use href="#i-menu"/></svg>
        <svg class="icon icon-close" aria-hidden="true"><use href="#i-close"/></svg>
      </button>
    </div>
  </header>

  <main id="main">
    ${opts.body}
  </main>

  <footer class="site-footer" id="contact">
    <div class="container footer__grid">
      <div class="footer__about">
        <a class="brand" href="/" aria-label="${siteName}">
          <svg class="brand__mark" aria-hidden="true" style="width:2.75rem;height:2.75rem"><use href="#i-logo"/></svg>
          <span class="brand__text"><span class="brand__name">${siteName}</span><span class="brand__tag">${slogan}</span></span>
        </a>
        <p>محیطی برای یادگیری، رشد و ساختن فردایی بهتر.</p>
        <div class="social">
          <a href="${social(settings.telegram, '#social-telegram')}" aria-label="تلگرام مدرسه"${settings.telegram ? ' target="_blank" rel="noopener"' : ''}><svg class="icon" aria-hidden="true"><use href="#i-send"/></svg></a>
          <a href="${social(settings.instagram, '#social-instagram')}" aria-label="اینستاگرام مدرسه"${settings.instagram ? ' target="_blank" rel="noopener"' : ''}><svg class="icon" aria-hidden="true"><use href="#i-camera"/></svg></a>
          <a href="#social-youtube" aria-label="یوتیوب (به‌زودی)"><svg class="icon" aria-hidden="true"><use href="#i-play"/></svg></a>
        </div>
      </div>

      <nav class="footer__links" aria-label="پیوندهای مهم">
        <h2 class="footer__title">پیوندهای مهم</h2>
        <ul>
          <li><a href="/about/">درباره مدرسه</a></li>
          <li><a href="/news/">اخبار و اطلاعیه‌ها</a></li>
          <li><a href="/achievements/">افتخارات</a></li>
          <li><a href="/gallery/">گالری تصاویر</a></li>
          <li><a href="/schedule/">برنامه هفتگی</a></li>
          <li><a href="${panelUrl}">${panelLabel}</a></li>
        </ul>
      </nav>

      <div>
        <h2 class="footer__title">راه‌های ارتباطی</h2>
        <ul class="footer__contact">${contactItems}</ul>
      </div>
      ${mapSrc
        ? html`<div class="footer__map">
            <h2 class="footer__title">نشانی مدرسه روی نقشه</h2>
            <div class="map-embed"><iframe src="${mapSrc}" title="نقشهٔ نشانی ${siteName}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>
            ${settings.address ? html`<a class="footer__map-link" href="https://maps.google.com/?q=${encodeURIComponent(settings.address)}" target="_blank" rel="noopener">مسیریابی در گوگل مپ ←</a>` : ''}
          </div>`
        : ''}
    </div>
    <div class="footer__bottom">
      <div class="container">© <span id="year">۱۴۰۴</span> ${siteName}${settings.footer_note ? html` · ${settings.footer_note}` : ''} · تمامی حقوق مادی و معنوی محفوظ است.</div>
    </div>
  </footer>

  <nav class="bottom-nav" aria-label="ناوبری سریع">
    <ul>
      <li><a class="bottom-nav__item" href="/#top" data-spy aria-current="page"><span class="bottom-nav__icon"><svg class="icon" aria-hidden="true"><use href="#i-home"/></svg></span>خانه</a></li>
      <li><a class="bottom-nav__item" href="/news/"${opts.active === 'news' ? html` aria-current="page"` : ''}><span class="bottom-nav__icon"><svg class="icon" aria-hidden="true"><use href="#i-newspaper"/></svg></span>اخبار</a></li>
      <li><a class="bottom-nav__item bottom-nav__item--accent" href="${panelUrl}"><span class="bottom-nav__icon"><svg class="icon" aria-hidden="true"><use href="#i-user"/></svg></span>${panelLabel}</a></li>
      <li><button class="bottom-nav__item" type="button" data-menu-toggle aria-expanded="false" aria-controls="menuSheet"><span class="bottom-nav__icon"><svg class="icon" aria-hidden="true"><use href="#i-grid"/></svg></span>بیشتر</button></li>
    </ul>
  </nav>

  <div class="sheet" id="menuSheet" aria-hidden="true">
    <div class="sheet__backdrop" data-menu-close></div>
    <nav class="sheet__panel" aria-label="منوی اصلی">
      <span class="sheet__grip" aria-hidden="true"></span>
      <p class="sheet__title">منوی سایت</p>
      ${sheetLinks}
    </nav>
  </div>

  <div class="search" id="search" role="dialog" aria-modal="true" aria-labelledby="searchLabel" aria-hidden="true">
    <div class="search__panel">
      <form class="search__top" role="search" id="searchForm" action="/search/" method="get">
        <label class="sr-only" id="searchLabel" for="searchInput">جستجو در سایت</label>
        <div class="search__field">
          <svg class="icon icon--sm" aria-hidden="true"><use href="#i-search"/></svg>
          <input class="search__input" id="searchInput" name="q" type="search" placeholder="اخبار، اطلاعیه‌ها، صفحات…" autocomplete="off" enterkeyhint="search">
          <button class="search__clear" id="searchClear" type="button" aria-label="پاک کردن عبارت جستجو"><svg class="icon icon--sm" aria-hidden="true"><use href="#i-close"/></svg></button>
        </div>
        <button class="icon-btn" type="button" id="searchClose" aria-label="بستن جستجو"><svg class="icon" aria-hidden="true"><use href="#i-close"/></svg></button>
      </form>
      <div class="search__body">
        <div id="searchSuggest">
          <p class="search__label">جستجوهای پیشنهادی</p>
          <div class="chips">
            <button class="chip" type="button" data-suggest="اخبار">اخبار</button>
            <button class="chip" type="button" data-suggest="اطلاعیه">اطلاعیه</button>
            <button class="chip" type="button" data-suggest="برنامه هفتگی">برنامه هفتگی</button>
            <button class="chip" type="button" data-suggest="افتخارات">افتخارات</button>
            <button class="chip" type="button" data-suggest="گالری">گالری</button>
          </div>
        </div>
        <div class="search__state" id="stLoading" role="status"><span class="spinner" aria-hidden="true"></span><span>در حال جستجو…</span></div>
        <div class="search__state" id="stEmpty"><strong>نتیجه‌ای پیدا نشد</strong><span>عبارت دیگری را امتحان کنید.</span></div>
        <div class="search__state" id="stError"><strong>جستجو در دسترس نیست</strong><span id="stErrorText">سرویس جستجو هنوز به سایت متصل نشده است.</span></div>
        <div class="results" id="searchResults" aria-live="polite"></div>
      </div>
    </div>
  </div>

  ${showAssistant
    ? html`<div class="assist" id="assistant" data-assist data-endpoint="/api/assistant">
        <button class="assist__fab" type="button" data-assist-toggle aria-expanded="false" aria-controls="assistPanel" aria-label="گفت‌وگو با ادب‌یار، دستیار هوشمند مدرسه">
          <svg class="icon" aria-hidden="true"><use href="#i-book"/></svg>
          <span class="assist__fab-text">ادب‌یار</span>
        </button>
        <section class="assist__panel" id="assistPanel" aria-label="دستیار هوشمند مدرسه" aria-hidden="true">
          <header class="assist__head">
            <div>
              <strong>ادب‌یار</strong>
              <span class="assist__status" data-assist-status>دستیار سایت</span>
            </div>
            <button class="icon-btn assist__close" type="button" data-assist-close aria-label="بستن دستیار">
              <svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>
            </button>
          </header>
          <div class="assist__log" data-assist-log role="log" aria-live="polite">
            <div class="assist__msg assist__msg--bot">سلام! من <strong>ادب‌یار</strong> هستم، دستیار سایت مدرسه. دربارهٔ اخبار، برنامهٔ هفتگی، رشته‌ها، ثبت‌نام یا پنل بپرس.</div>
          </div>
          <div class="assist__chips">
            <button type="button" data-assist-q="برنامه هفتگی کلاس‌ها را چطور ببینم؟">برنامه هفتگی</button>
            <button type="button" data-assist-q="شرایط ثبت‌نام و استعلام پذیرش چطور است؟">ثبت‌نام</button>
            <button type="button" data-assist-q="رشته‌های دبیرستان و مسیر آینده را توضیح بده">رشته‌ها</button>
          </div>
          <form class="assist__form" data-assist-form>
            <input class="assist__input" data-assist-input type="text" placeholder="پرسشت را بنویس…" maxlength="600" autocomplete="off" aria-label="متن پرسش">
            <button class="assist__send" type="submit" aria-label="ارسال پرسش">
              <svg class="icon icon--sm" aria-hidden="true"><use href="#i-send"/></svg>
            </button>
          </form>
        </section>
      </div>`
    : ''}

  <script src="/static/js/main.js" defer></script>
  ${rawHead(opts.extraJs)}
</body>
</html>`;
}

function rawHead(value: string | undefined): Html {
  return new Html(value || '');
}

/** بلوک سرصفحهٔ یکسان برای صفحات داخلی (سربرگ سادهٔ سبز تیره) */
export function pageHero(title: string, subtitle: string, eyebrow: string, backHref = '/'): Html {
  return html`
  <section class="page-head">
    <div class="container">
      <a class="link-more" href="${backHref}">← بازگشت</a>
      <span class="eyebrow">${eyebrow}</span>
      <h1>${title}</h1>
      <p>${subtitle}</p>
    </div>
  </section>`;
}

/** کارت تصویر با جای‌نگهدار خودکار (همان رفتار .media در طراحی اصلی) */
export function mediaImage(key: string, alt: string, width: number, height: number, cls = '', lazy = true): Html {
  const src = mediaUrl(key);
  const label = key.replace(/^static\//, '');
  return html`<div class="media ${cls}">
    ${src ? html`<img src="${src}" alt="${alt}" width="${width}" height="${height}"${lazy ? html` loading="lazy"` : ''} decoding="async">` : ''}
    <div class="media__ph"><svg class="icon" aria-hidden="true"><use href="#i-image"/></svg><span>جای تصویر</span><code>${label}</code></div>
  </div>`;
}
