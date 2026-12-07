/** صفحهٔ «درباره مدرسه» — پورت‌شده از templates/about.html و about.css */
import { html, each, Html, mediaUrl } from '../lib/html';
import { layout } from '../lib/layout';
import { ABOUT_TIMELINE, ABOUT_VALUES } from '../data/about';
import type { PrincipalRow, SessionUser, SettingsRow } from '../types';

const INLINE_SCRIPT = `
(() => {
  const page = document.querySelector(".about-page");
  if (!page) return;
  const progress = page.querySelector(".ap-scroll-progress");
  let ticking = false;
  const updateScroll = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (progress) progress.style.transform = \`scaleX(\${max > 0 ? window.scrollY / max : 0})\`;
    const timeline = page.querySelector(".ap-timeline");
    if (timeline) {
      const r = timeline.getBoundingClientRect();
      const h = Math.max(1, r.height);
      const visible = Math.min(1, Math.max(0, (window.innerHeight * .78 - r.top) / h));
      timeline.style.setProperty("--timeline-fill", \`\${visible * 100}%\`);
    }
    ticking = false;
  };
  window.addEventListener("scroll", () => { if (!ticking) { requestAnimationFrame(updateScroll); ticking = true; } }, { passive: true });
  updateScroll();
  const items = document.querySelectorAll(".about-page .ap-reveal");
  if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    items.forEach(item => item.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add("is-visible"); observer.unobserve(entry.target); }
    });
  }, { threshold: 0.12 });
  items.forEach(item => observer.observe(item));
})();`;

export function aboutPage(opts: { settings: SettingsRow; user: SessionUser | null; principals?: PrincipalRow[] }): Html {
  const { settings, user } = opts;
  const principals = opts.principals || [];

  const body = html`
<div class="about-page">
  <div class="ap-scroll-progress" aria-hidden="true"></div>
  <section class="ap-hero">
    <div class="ap-orbit ap-orbit--one" aria-hidden="true"></div>
    <div class="ap-orbit ap-orbit--two" aria-hidden="true"></div>
    <div class="ap-container ap-hero__inner">
      <a class="ap-back" href="/">← بازگشت به صفحه اصلی</a>
      <span class="ap-kicker ap-hero__eyebrow">دبیرستان ماندگار شهدای ادب اصفهان</span>
      <span class="ap-hero__micro">EST. 1249 · ISFAHAN</span>
      <h1>ریشه در تاریخ،<br><em>نگاه به آینده</em></h1>
      <p>مدرسه فقط یک ساختمان نیست؛ جایی است برای آموختن، تجربه‌کردن و ساختن آینده. شهدای ادب، ادامه‌دهنده مسیری آموزشی با پیشینه‌ای ارزشمند در اصفهان است.</p>
      <a class="ap-hero__link" href="#history">با داستان مدرسه آشنا شو <span>↓</span></a>
      <div class="ap-hero__year"><strong>۱۲۴۹</strong><span>آغاز روایت تاریخی مدرسه</span></div>
    </div>
    <div class="ap-hero__line" aria-hidden="true"></div>
  </section>

  <section class="ap-intro ap-section ap-reveal">
    <div class="ap-container">
      <div class="ap-intro__grid">
        <div>
          <span class="ap-label">درباره ما</span>
          <h2>میراثی قدیمی،<br><em>مسئولیتی همیشگی</em></h2>
        </div>
        <div class="ap-copy">
          <p class="ap-lead">پیشینه دبیرستان ادب به سال ۱۲۴۹ خورشیدی و فعالیت‌های آموزشی در محله جلفای اصفهان بازمی‌گردد.</p>
          <p>${settings.about || 'این مجموعه در گذر زمان تغییر مکان، نام و ساختار را تجربه کرده است. امروز نام شهدای ادب یادآور پیوند میان تجربه نسل‌های گذشته و تلاش نسل امروز برای یادگیری، رشد و ساختن آینده‌ای بهتر است.'}</p>
        </div>
      </div>
      <div class="ap-stats ap-tilt-grid">
        <div class="ap-tilt"><strong data-count="1249">۱۲۴۹</strong><span>آغاز پیشینه آموزشی</span><i aria-hidden="true"></i></div>
        <div class="ap-tilt"><strong>اصفهان</strong><span>شهرِ میزبان مدرسه</span><i aria-hidden="true"></i></div>
        <div class="ap-tilt"><strong>ادب</strong><span>نامی ماندگار در آموزش</span><i aria-hidden="true"></i></div>
      </div>
    </div>
  </section>

  <section class="ap-history ap-section" id="history">
    <div class="ap-container">
      <div class="ap-section-head ap-reveal">
        <span class="ap-label">مرور تاریخ</span>
        <h2>چند ایستگاه از <em>یک مسیر بلند</em></h2>
        <p>رویدادهای مهمی که در شکل‌گیری هویت تاریخی مدرسه نقش داشته‌اند.</p>
      </div>
      <div class="ap-timeline">
        <span class="ap-timeline__progress" aria-hidden="true"></span>
        ${each(ABOUT_TIMELINE, (item) => html`
          <article class="ap-event ap-reveal">
            <span class="ap-event__year">${item.year}</span>
            <span class="ap-event__dot" aria-hidden="true"></span>
            <div class="ap-event__content">
              <span>${item.kind}</span>
              <h3>${item.title}</h3>
              <p>${item.text}</p>
            </div>
          </article>`)}
      </div>
      <p class="ap-note">تاریخ‌ها بر اساس اطلاعات اولیه موجود در پروژه درج شده‌اند و برای انتشار رسمی باید با اسناد مدرسه تطبیق داده شوند.</p>
    </div>
  </section>

  <section class="ap-values ap-section">
    <div class="ap-container">
      <div class="ap-section-head ap-reveal">
        <span class="ap-label ap-label--light">نگاه آموزشی</span>
        <h2>آنچه در مسیر رشد <em>اهمیت دارد</em></h2>
        <p>آموزش مؤثر، تنها به کتاب و کلاس محدود نمی‌شود.</p>
      </div>
      <div class="ap-value-grid ap-tilt-grid">
        ${each(ABOUT_VALUES, (value) => html`
          <article class="ap-value ap-reveal"><span>${value.n}</span><div class="ap-value__symbol">${value.symbol}</div><h3>${value.title}</h3><p>${value.text}</p></article>`)}
      </div>
    </div>
  </section>

  ${principals.length
    ? html`<section class="ap-principals ap-section" id="principals">
        <div class="ap-container">
          <div class="ap-section-head ap-reveal">
            <span class="ap-label">مدیران مدرسه</span>
            <h2>چهره‌هایی که <em>مسیر را ساختند</em></h2>
            <p>مدیران مدرسه از آغاز تا امروز، همراه با نام و تصویرشان.</p>
          </div>
          <div class="principal-grid">
            ${each(principals, (p) => html`<article class="principal-card ap-reveal">
              <div class="principal-card__photo">
                ${p.photo_key ? html`<img src="${mediaUrl(p.photo_key)}" alt="${p.full_name}" loading="lazy" width="320" height="320">` : html`<span aria-hidden="true">👤</span>`}
              </div>
              <div class="principal-card__body">
                <h3>${p.full_name}${p.is_current ? html` <span class="badge">مدیر فعلی</span>` : ''}</h3>
                <p class="principal-card__years">${[p.start_year, p.end_year].filter(Boolean).join(' — ') || 'دورهٔ فعالیت'}</p>
                ${p.bio ? html`<p>${p.bio}</p>` : ''}
              </div>
            </article>`)}
          </div>
        </div>
      </section>`
    : ''}

  <section class="ap-ending ap-reveal">
    <div class="ap-container ap-ending__inner">
      <span class="ap-label ap-label--light">شهدای ادب</span>
      <h2>ادامه یک مسیر،<br><em>با نگاه به فردا</em></h2>
      <p>هر دانش‌آموز، فصل تازه‌ای از داستان مدرسه را می‌سازد.</p>
      <a href="/">بازگشت به صفحه اصلی <span>←</span></a>
    </div>
  </section>
</div>`;

  return layout({
    title: 'درباره دبیرستان ماندگار شهدای ادب اصفهان',
    description: 'با تاریخچه، ارزش‌ها و مسیر آموزشی دبیرستان ماندگار شهدای ادب اصفهان آشنا شوید.',
    extraHead:
      '<link rel="stylesheet" href="/static/css/about.css">\n  <link rel="stylesheet" href="/static/css/pages.css">',
    body,
    extraJs: `<script>${INLINE_SCRIPT}</script>`,
    settings,
    user,
    active: 'about',
  });
}
