/** صفحهٔ اصلی — پورت‌شده از templates/home.html بدون تغییر در چیدمان و طراحی */
import { html, each, Html, mediaUrl } from '../lib/html';
import { layout, mediaImage } from '../lib/layout';
import { faNum } from '../lib/html';
import { faDate } from '../lib/jalali';
import type { AchievementRow, GalleryRow, NewsRow, PrincipalRow, SessionUser, SettingsRow } from '../types';

export interface HomeData {
  news: NewsRow[];
  gallery: GalleryRow[];
  achievementCounts: Record<string, number>;
  achievements?: AchievementRow[];
  principals?: PrincipalRow[];
}

const SPECIFIC_CATEGORIES = [
  { title: 'علمی', icon: 'flask' },
  { title: 'فرهنگی', icon: 'landmark' },
  { title: 'ورزشی', icon: 'trophy' },
  { title: 'هنری', icon: 'palette' },
];

const FALLBACK_NEWS: NewsRow[] = [
  {
    id: 0,
    title: 'عنوان نمونه برای یک اطلاعیه آموزشی',
    summary: 'این متن فقط برای نمایش چیدمان است و با خلاصهٔ واقعی خبر جایگزین می‌شود.',
    body: '',
    category: 'اطلاعیه',
    image_key: 'static/images/news/photo_21228767723_y.jpg',
    image_alt: 'تصویر خبر نمونه ۱',
    published_at: '',
    is_published: 1,
    is_placeholder: 1,
    created_at: '',
  },
  {
    id: 0,
    title: 'عنوان نمونه برای خبر یک مراسم یا رویداد',
    summary: 'این متن فقط برای نمایش چیدمان است و با خلاصهٔ واقعی خبر جایگزین می‌شود.',
    body: '',
    category: 'رویداد',
    image_key: 'static/images/news/photo_31791216441_x.jpg',
    image_alt: 'تصویر خبر نمونه ۲',
    published_at: '',
    is_published: 1,
    is_placeholder: 1,
    created_at: '',
  },
  {
    id: 0,
    title: 'عنوان نمونه برای یک خبر موفقیت دانش‌آموزی',
    summary: 'این متن فقط برای نمایش چیدمان است و با خلاصهٔ واقعی خبر جایگزین می‌شود.',
    body: '',
    category: 'افتخارات',
    image_key: 'static/images/news/photo_31794664114_x.jpg',
    image_alt: 'تصویر خبر نمونه ۳',
    published_at: '',
    is_published: 1,
    is_placeholder: 1,
    created_at: '',
  },
];

const FALLBACK_GALLERY: GalleryRow[] = [
  'محیط مدرسه|environment',
  'فعالیت‌های آموزشی|education',
  'مراسم و رویدادها|events',
  'پروژه‌های دانش‌آموزی|projects',
  'فرهنگی و ورزشی|activities',
].map((pair, index) => {
  const [title, file] = pair.split('|');
  return {
    id: 0,
    title,
    image_key: `static/images/gallery/${file}.jpg`,
    album: 'عمومی',
    sort_order: index,
    is_published: 1,
    created_at: '',
  };
});

function newsCard(item: NewsRow): Html {
  const href = item.id ? `/news/${item.id}/` : '#news';
  return html`<li>
    <a class="news-card" href="${href}">
      ${mediaImage(item.image_key, item.image_alt || item.title, 640, 400, 'news-card__media')}
      <div class="news-card__body">
        <div class="news-card__meta">
          <span class="news-card__cat">${item.category}</span><span aria-hidden="true">•</span>
          <time class="ltr">${item.published_at ? faDate(item.published_at) : '۱۴۰۴/۰۰/۰۰'}</time>
          ${item.is_placeholder ? html`<span class="tag-placeholder">نمونه</span>` : ''}
        </div>
        <h3 class="news-card__title">${item.title}</h3>
        <p class="news-card__summary">${item.summary}</p>
        <span class="news-card__more">ادامه مطلب <svg class="icon icon--sm" aria-hidden="true"><use href="#i-arrow"/></svg></span>
      </div>
    </a>
  </li>`;
}

export function homePage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  data: HomeData;
}): Html {
  const { settings, user, data } = opts;
  const news = data.news.length ? data.news.slice(0, 3) : FALLBACK_NEWS;
  const gallery = data.gallery.length ? data.gallery.slice(0, 5) : FALLBACK_GALLERY;
  const panelUrl = user ? '/panel/' : '/login/';

  const body = html`
<!-- ============ HERO ============ -->
<section class="hero" id="top" aria-labelledby="hero-title">
  <div class="media hero__media">
    ${settings.hero_image ? html`<img src="${mediaUrl(settings.hero_image)}" alt="نمای ساختمان ${settings.name}" width="1600" height="1000" fetchpriority="high" decoding="async">` : html`<img src="/static/images/hero/school-building.jpg" alt="نمای ساختمان مدرسه شهدای ادب" width="1600" height="1000" fetchpriority="high" decoding="async">`}
    <div class="media__ph"><svg class="icon" aria-hidden="true"><use href="#i-image"/></svg><span>جای تصویر اصلی مدرسه</span><code>static/images/herophoto_31791224657_x.jpg</code></div>
  </div>
  <span class="hero__arc" aria-hidden="true"></span>
  <div class="container hero__inner">
    <div class="hero__content">
      <span class="eyebrow">${settings.name}</span>
      <h1 class="hero__title" id="hero-title"><span>آینده‌ای روشن،</span> <span>از امروز آغاز می‌شود</span></h1>
      <span class="gold-rule" aria-hidden="true"></span>
      <p class="hero__text">محیطی برای یادگیری، رشد و ساختن فردایی بهتر</p>
      <div class="hero__actions">
        <a class="btn btn--primary" href="${panelUrl}">
          <svg class="icon icon--sm" aria-hidden="true"><use href="#i-login"/></svg>
          ورود به پنل دانش‌آموزی
        </a>
        <a class="btn btn--ghost" href="/about/">آشنایی با مدرسه</a>
      </div>
    </div>
  </div>
  <span class="hero__curve" aria-hidden="true"></span>
</section>

<!-- ============ QUICK ACCESS ============ -->
<section class="quick" aria-label="دسترسی سریع">
  <div class="container">
    <ul class="quick__grid reveal">
      <li>
        <a class="quick-card" href="#admission-result">
          <span class="quick-card__icon"><svg class="icon" aria-hidden="true"><use href="#i-user"/></svg></span>
          <div><span class="quick-card__title">استعلام نتیجهٔ پذیرش</span><p class="quick-card__desc">بدون نیاز به ورود به پنل</p></div>
        </a>
      </li>
      <li>
        <a class="quick-card" href="/schedule/">
          <span class="quick-card__icon"><svg class="icon" aria-hidden="true"><use href="#i-calendar"/></svg></span>
          <div><span class="quick-card__title">برنامه هفتگی</span><p class="quick-card__desc">برنامه کلاس‌ها و رویدادها</p></div>
        </a>
      </li>
      <li>
        <a class="quick-card" href="/panel/#homework">
          <span class="quick-card__icon"><svg class="icon" aria-hidden="true"><use href="#i-book"/></svg></span>
          <div><span class="quick-card__title">تکالیف و دروس</span><p class="quick-card__desc">تکالیف و منابع آموزشی</p></div>
        </a>
      </li>
      <li>
        <a class="quick-card" href="/news/">
          <span class="quick-card__icon"><svg class="icon" aria-hidden="true"><use href="#i-bell"/></svg></span>
          <div><span class="quick-card__title">اخبار و اطلاعیه‌ها</span><p class="quick-card__desc">تازه‌ترین اطلاع‌رسانی‌ها</p></div>
        </a>
      </li>
    </ul>
  </div>
</section>

<!-- ============ ABOUT ============ -->
<section class="section" id="about" aria-labelledby="about-title">
  <div class="container about">
    <div class="about__frame reveal">
      ${settings.about_image
        ? html`<div class="media about__media"><img src="${mediaUrl(settings.about_image)}" alt="حیاط و فضای آموزشی ${settings.name}" width="1200" height="900" loading="lazy" decoding="async"></div>`
        : mediaImage('static/images/about/photo_31791224657_x.jpg', 'حیاط و فضای آموزشی مدرسه شهدای ادب', 1200, 900, 'about__media')}
    </div>
    <div class="about__body reveal">
      <div>
        <span class="eyebrow">درباره مدرسه</span>
        <h2 class="section-title" id="about-title">آموزش، تعهد، تعالی</h2>
      </div>
      <p>${settings.about || 'مدرسه شهدای ادب می‌کوشد محیطی منظم، امن و دلگرم‌کننده برای یادگیری فراهم کند؛ جایی که دانش‌آموز در کنار آموزش درسی، به رشد اخلاقی و فردی نیز می‌اندیشد و خانواده‌ها در مسیر تربیت فرزندشان همراه مدرسه‌اند.'}</p>
      <ul class="values" aria-label="ارزش‌های مدرسه">
        <li><strong>آموزش</strong><span>یادگیری مستمر و برنامه‌ریزی‌شده در کنار پرورش تفکر.</span></li>
        <li><strong>تعهد</strong><span>مسئولیت‌پذیری در برابر دانش‌آموز، خانواده و جامعه.</span></li>
        <li><strong>تعالی</strong><span>تلاش برای رشد پیوسته در علم، اخلاق و مهارت.</span></li>
      </ul>
      <a class="btn btn--dark" href="/about/">بیشتر درباره مدرسه <svg class="icon icon--sm" aria-hidden="true"><use href="#i-arrow"/></svg></a>
    </div>
  </div>
</section>

<!-- ============ NEWS ============ -->
<section class="section" id="news" aria-labelledby="news-title" style="padding-top:0">
  <div class="container">
    <div class="section-head reveal">
      <div>
        <span class="eyebrow">اطلاع‌رسانی</span>
        <h2 class="section-title" id="news-title">آخرین اخبار و اطلاعیه‌ها</h2>
      </div>
      <a class="link-more" href="/news/">مشاهده همه <svg class="icon icon--sm" aria-hidden="true"><use href="#i-arrow"/></svg></a>
    </div>
    <ul class="news__list reveal">${each(news, (item) => newsCard(item))}</ul>
  </div>
</section>

<!-- ============ ACHIEVEMENTS ============ -->
<section class="section section--dark" id="achievements" aria-labelledby="ach-title">
  <div class="container">
    <div class="section-head reveal">
      <div>
        <span class="eyebrow">افتخارات</span>
        <h2 class="section-title" id="ach-title">مسیر رشد و موفقیت دانش‌آموزان</h2>
      </div>
      <a class="link-more" href="/achievements/">همه افتخارات <svg class="icon icon--sm" aria-hidden="true"><use href="#i-arrow"/></svg></a>
    </div>
    <p class="ach__intro reveal">دستاوردهای علمی، فرهنگی، ورزشی و هنری دانش‌آموزان در این بخش ثبت و معرفی می‌شود.</p>
    <ul class="ach-compact reveal">
      ${each(SPECIFIC_CATEGORIES, (cat) => {
        const count = data.achievementCounts[cat.title] || 0;
        return html`<li>
          <svg class="icon" aria-hidden="true"><use href="#i-${cat.icon}"/></svg>
          <strong>${count > 0 ? faNum(count) : '—'}</strong>
          <span>${cat.title}</span>
        </li>`;
      })}
    </ul>
    ${data.achievements && data.achievements.length
      ? html`<ul class="ach-highlights reveal">${each(data.achievements.slice(0, 3), (a) => html`<li>
          <span class="badge badge--dark">${a.category}</span>
          <div><strong>${a.title}</strong><small>${[a.student_name, a.year_label].filter(Boolean).join(' · ') || 'دانش‌آموزان مدرسه'}</small></div>
        </li>`)}</ul>`
      : ''}
    <p class="ach__foot reveal">آمار این بخش از افتخارات ثبت‌شده در پنل مدیریت ساخته می‌شود.</p>
  </div>
</section>

<!-- ============ CAREER GUIDANCE ============ -->
<section class="section career-home-entry" id="career-guidance" aria-labelledby="career-entry-title">
  <div class="container">
    <div class="section-head reveal">
      <div><span class="eyebrow">راهنمای مسیر آینده</span><h2 class="section-title" id="career-entry-title">مسیر آینده من</h2></div>
      <a class="link-more" href="/career/">ورود به راهنمای کامل <svg class="icon icon--sm" aria-hidden="true"><use href="#i-arrow"/></svg></a>
    </div>
    <p class="career-home-intro reveal">استعدادها و علاقه‌هایت را بهتر بشناس؛ با رشته‌های دبیرستان، مسیرهای دانشگاهی، مهارت‌ها و فرصت‌های شغلی آشنا شو.</p>
    <div class="career-home-grid reveal">
      <a class="career-home-card career-home-card--math" href="/career/field/math/"><span>مسیر اول</span><h3>ریاضی و فیزیک</h3><p>از فناوری و مهندسی تا علوم پایه و حل مسئله.</p><b>کشف این مسیر <i>←</i></b></a>
      <a class="career-home-card career-home-card--science" href="/career/field/science/"><span>مسیر دوم</span><h3>علوم تجربی</h3><p>از پزشکی و سلامت تا زیست‌شناسی و محیط زیست.</p><b>کشف این مسیر <i>←</i></b></a>
      <a class="career-home-card career-home-card--humanities" href="/career/field/humanities/"><span>مسیر سوم</span><h3>علوم انسانی</h3><p>از حقوق و روان‌شناسی تا مدیریت و علوم اجتماعی.</p><b>کشف این مسیر <i>←</i></b></a>
    </div>
    <div class="career-home-action"><a class="btn btn--dark" href="/career/">مشاهده راهنمای کامل رشته‌ها و مشاغل <svg class="icon icon--sm" aria-hidden="true"><use href="#i-arrow"/></svg></a></div>
  </div>
</section>

<!-- ============ GALLERY ============ -->
<section class="section" id="gallery" aria-labelledby="gallery-title">
  <div class="container">
    <div class="section-head reveal">
      <div>
        <span class="eyebrow">گالری</span>
        <h2 class="section-title" id="gallery-title">گالری تصاویر</h2>
      </div>
      <a class="link-more" href="/gallery/">مشاهده همه <svg class="icon icon--sm" aria-hidden="true"><use href="#i-arrow"/></svg></a>
    </div>
    <div class="gallery__grid reveal">
      ${each(gallery, (item) => html`
        <a class="gallery__item" href="/gallery/">
          ${mediaImage(item.image_key, item.title, 1000, 800)}
          <span class="gallery__cap">${item.title}</span>
        </a>`)}
    </div>
  </div>
</section>

<!-- ============ ADMISSION RESULT (پایین صفحه، جدا از پنل) ============ -->
${settings.admission_open === 0
  ? ''
  : html`<section class="section admission-home" id="admission-result" aria-labelledby="admission-home-title">
  <div class="container">
    <div class="panel-card admission-home__card reveal">
      <div>
        <span class="eyebrow">پذیرش</span>
        <h2 class="section-title" id="admission-home-title">استعلام نتیجهٔ پذیرش</h2>
        <p class="muted">دانش‌آموزان تازه‌وارد با نام کاربری و رمز عبوری که مدرسه به آن‌ها داده است، نتیجهٔ آزمون ورودی را می‌بینند.</p>
        <p class="form-hint">این بخش مستقل از پنل دانش‌آموزی است و نیازی به ورود به حساب کاربری ندارد.</p>
      </div>
      <form class="admission-home__form" method="post" action="/admission-result">
        <div class="field"><label for="home-username">نام کاربری</label><input id="home-username" name="username" required maxlength="60" autocomplete="username"></div>
        <div class="field"><label for="home-password">رمز عبور</label><input id="home-password" name="password" type="password" required autocomplete="current-password"></div>
        <button class="btn btn--primary" type="submit">مشاهدهٔ نتیجه</button>
      </form>
    </div>
  </div>
</section>`}`;

  return layout({
    title: `${settings.name} | آینده‌ای روشن، از امروز آغاز می‌شود`,
    description:
      'وب‌سایت رسمی مدرسه شهدای ادب؛ محیطی برای یادگیری، رشد و ساختن فردایی بهتر. اخبار، اطلاعیه‌ها، افتخارات و دسترسی به پنل دانش‌آموزی.',
    extraHead:
      '<link rel="stylesheet" href="/static/css/pages.css">\n  <link rel="stylesheet" href="/static/career/career.css">',
    body,
    settings,
    user,
    active: 'home',
  });
}
