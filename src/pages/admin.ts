/**
 * پنل مدیریت — جایگزین django.contrib.admin
 * مدیریت اخبار، افتخارات، گالری، اطلاعیه‌ها، پیام‌ها، درخواست‌های ثبت‌نام،
 * کاربران، رسانهٔ R2 و تنظیمات مدرسه.
 */
import { html, each, Html, mediaUrl } from '../lib/html';
import { layout, mediaImage, pageHero } from '../lib/layout';
import { roleLabel } from '../lib/auth';
import { faDate, faDigits } from '../lib/jalali';
import { jalaliDateField } from '../lib/dateInput';
import type {
  AchievementRow,
  AnnouncementRow,
  GalleryRow,
  NewsRow,
  SessionUser,
  SettingsRow,
} from '../types';

export type FormBody = Record<string, string | File>;
export const formStr = (b: FormBody, key: string, fallback = ''): string =>
  typeof b[key] === 'string' ? (b[key] as string).trim() : fallback;
export const formNum = (b: FormBody, key: string, fallback = 0): number => {
  const n = Number(formStr(b, key, ''));
  return Number.isFinite(n) ? n : fallback;
};
export const formBool = (b: FormBody, key: string): boolean => {
  const v = formStr(b, key, '');
  return v === 'on' || v === '1' || v === 'true';
};

const NAV: { href: string; label: string; key: string; group?: string; icon?: string }[] = [
  { href: '/admin/', label: 'داشبورد', key: 'dashboard', group: 'نمای کلی', icon: '▦' },
  { href: '/admin/news', label: 'اخبار', key: 'news', group: 'محتوای سایت', icon: '📰' },
  { href: '/admin/achievements', label: 'افتخارات', key: 'achievements', group: 'محتوای سایت', icon: '🏆' },
  { href: '/admin/gallery', label: 'گالری', key: 'gallery', group: 'محتوای سایت', icon: '🖼️' },
  { href: '/admin/announcements', label: 'اطلاعیه‌ها', key: 'announcements', group: 'محتوای سایت', icon: '📣' },
  { href: '/admin/media', label: 'فایل‌ها و تصاویر', key: 'media', group: 'محتوای سایت', icon: '📁' },
  { href: '/admin/users', label: 'کاربران', key: 'users', group: 'مدرسه', icon: '👥' },
  { href: '/admin/report-cards', label: 'کارنامه‌ها', key: 'report-cards', group: 'مدرسه', icon: '📄' },
  { href: '/admin/admission-results', label: 'نتایج پذیرش', key: 'admission-results', group: 'مدرسه', icon: '✅' },
  { href: '/admin/admissions', label: 'درخواست‌های ثبت‌نام', key: 'admissions', group: 'مدرسه', icon: '📝' },
  { href: '/admin/principals', label: 'مدیران مدرسه', key: 'principals', group: 'مدرسه', icon: '🎓' },
  { href: '/admin/contests', label: 'مسابقات', key: 'contests', group: 'مدرسه', icon: '🥇' },
  { href: '/admin/exams', label: 'آزمون‌ها', key: 'exams', group: 'مدرسه', icon: '🧪' },
  { href: '/admin/push', label: 'اعلان‌ها', key: 'push', group: 'ارتباطات', icon: '🔔' },
  { href: '/admin/messages', label: 'پیام‌های تماس', key: 'messages', group: 'ارتباطات', icon: '✉️' },
  { href: '/admin/settings', label: 'تنظیمات مدرسه', key: 'settings', group: 'سامانه', icon: '⚙️' },
];

export function adminShell(opts: {
  settings: SettingsRow;
  user: SessionUser;
  path: string;
  title: string;
  description?: string;
  actions?: Html | string;
  content: Html;
  extraJs?: string;
}): Html {
  let group = '';
  const body = html`
${pageHero(opts.title, opts.description || '', 'پنل مدیریت مدرسه', '/admin/')}
<section class="section" style="padding-top:var(--space-5)"><div class="container admin-shell">
  <nav class="admin-nav" aria-label="بخش‌های مدیریت">
    ${each(NAV, (item) => {
      const heading = item.group && item.group !== group ? (group = item.group) : '';
      return html`${heading ? html`<span class="admin-nav__group">${heading}</span>` : ''}<a href="${item.href}"${item.key === opts.path ? html` aria-current="page"` : ''}><span aria-hidden="true">${item.icon || '·'}</span>${item.label}</a>`;
    })}
    <a href="/" target="_blank" rel="noopener">مشاهده سایت ↗</a>
    <form method="post" action="/logout"><button class="link-danger" type="submit" style="padding:.65rem .75rem;text-align:start">خروج از حساب</button></form>
  </nav>
  <div class="stack">
    <div class="panel-head">
      <p class="muted small">وارد شده به‌عنوان <strong>${opts.user.full_name || opts.user.username}</strong> (${roleLabel(opts.user.role)})</p>
      ${opts.actions || ''}
    </div>
    ${opts.content}
  </div>
</div></section>`;

  return layout({
    title: `${opts.title} | مدیریت ${opts.settings.name}`,
    description: 'پنل مدیریت مدرسه شهدای ادب',
    extraHead: '<link rel="stylesheet" href="/static/css/pages.css">',
    body,
    extraJs: opts.extraJs,
    settings: opts.settings,
    user: opts.user,
    active: 'admin',
  });
}

/* ------------------------------------------------------------------ داشبورد */

export interface DashboardAnalytics {
  days: { day: string; n: number }[];
  top: { path: string; n: number }[];
  today: number;
  total: number;
}

/** کارت آمار بازدید — نمودار سبک ۱۴ روز + صفحه‌های پربازدید. */
function analyticsCard(a: DashboardAnalytics): Html {
  const max = Math.max(1, ...a.days.map((d) => d.n));
  return html`<div class="panel-card stack--sm">
    <div class="panel-head">
      <h2>آمار بازدید سایت</h2>
      <span class="badge">امروز: ${faDigits(a.today)} · کل: ${faDigits(a.total)}</span>
    </div>
    ${a.days.length
      ? html`<div class="vchart" role="img" aria-label="نمودار بازدید ۱۴ روز اخیر">
          ${each(a.days, (d) => {
            const pct = Math.max(3, Math.round((d.n / max) * 100));
            const label = faDate(d.day).split('/').pop() || '';
            return html`<div class="vchart__col" title="${faDate(d.day)} — ${faDigits(d.n)} بازدید">
              <span class="vchart__bar" style="height:${pct}%"><b>${faDigits(d.n)}</b></span>
              <em>${label}</em>
            </div>`;
          })}
        </div>`
      : html`<p class="muted small">هنوز داده‌ای ثبت نشده است؛ آمار از همین لحظه جمع‌آوری می‌شود.</p>`}
    ${a.top.length
      ? html`<details class="vchart-details">
          <summary>پربازدیدترین صفحه‌های هفته</summary>
          <ol class="rank-list">
            ${each(a.top, (t) => html`<li><span class="ltr">${t.path}</span><b>${faDigits(t.n)}</b></li>`)}
          </ol>
        </details>`
      : ''}
  </div>`;
}

export function adminDashboard(opts: {
  settings: SettingsRow;
  user: SessionUser;
  counts: {
    news: number;
    achievements: number;
    gallery: number;
    announcements: number;
    admissions: number;
    messages: number;
    users: number;
  };
  latestNews: NewsRow[];
  analytics: DashboardAnalytics;
}): Html {
  const c = opts.counts;
  const content = html`
    <div class="kpi-row">
      <div class="kpi"><strong>${faDigits(c.news)}</strong><span>خبر منتشرشده</span></div>
      <div class="kpi"><strong>${faDigits(c.achievements)}</strong><span>افتخار ثبت‌شده</span></div>
      <div class="kpi"><strong>${faDigits(c.gallery)}</strong><span>تصویر گالری</span></div>
      <div class="kpi"><strong>${faDigits(c.users)}</strong><span>کاربر سامانه</span></div>
    </div>
    <div class="kpi-row">
      <div class="kpi"><strong>${faDigits(c.admissions)}</strong><span>درخواست ثبت‌نام</span></div>
      <div class="kpi"><strong>${faDigits(c.messages)}</strong><span>پیام تماس</span></div>
      <div class="kpi"><strong>${faDigits(c.announcements)}</strong><span>اطلاعیه</span></div>
      <div class="kpi"><strong>${faDigits(c.news)}</strong><span>محتوای خبری</span></div>
    </div>
    ${analyticsCard(opts.analytics)}
    <div class="panel-card stack--sm">
      <h2>آخرین اخبار</h2>
      ${opts.latestNews.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>عنوان</th><th>دسته</th><th>تاریخ</th><th>وضعیت</th><th></th></tr></thead>
            <tbody>${each(opts.latestNews, (n) => html`<tr>
              <td>${n.title}</td><td>${n.category}</td><td class="ltr">${faDate(n.published_at)}</td>
              <td>${n.is_published ? 'منتشرشده' : 'پیش‌نویس'}${n.is_placeholder ? ' (نمونه)' : ''}</td>
              <td><a href="/admin/news/${n.id}/edit">ویرایش</a></td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">هنوز خبری ثبت نشده است.</p>`}
    </div>
    <div class="panel-card stack--sm">
      <h2>کارهای پیشنهادی</h2>
      <p class="muted small">برای شروع، اطلاعات تماس مدرسه را در «تنظیمات مدرسه» تکمیل کنید و سه خبر نمونه را با محتوای واقعی جایگزین یا حذف کنید.</p>
      <div class="form-actions">
        <a class="btn btn--dark" href="/admin/settings">تنظیمات مدرسه</a>
        <a class="btn btn--dark" href="/admin/news/new">خبر تازه</a>
        <a class="btn btn--dark" href="/admin/media">بارگذاری تصویر</a>
      </div>
    </div>`;
  return adminShell({ ...opts, path: 'dashboard', title: 'داشبورد', description: 'نمای کلی وضعیت سایت', content });
}

/* --------------------------------------------------------------------- خبر */
export function adminNewsList(opts: { settings: SettingsRow; user: SessionUser; items: NewsRow[] }): Html {
  const content = html`
    <div class="panel-card stack--sm">
      <div class="panel-head"><h2>اخبار</h2><a class="btn btn--dark" href="/admin/news/new">خبر تازه</a></div>
      ${opts.items.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>تصویر</th><th>عنوان</th><th>دسته</th><th>تاریخ</th><th>وضعیت</th><th>عملیات</th></tr></thead>
            <tbody>${each(opts.items, (n) => html`<tr>
              <td>${n.image_key ? html`<img class="thumb" src="${mediaUrl(n.image_key)}" alt="" loading="lazy">` : '—'}</td>
              <td>${n.title}<div class="muted small">${n.summary}</div></td>
              <td>${n.category}</td>
              <td class="ltr">${faDate(n.published_at)}</td>
              <td>${n.is_published ? 'منتشرشده' : 'پیش‌نویس'}${n.is_placeholder ? html`<div><span class="tag-placeholder">نمونه</span></div>` : ''}</td>
              <td><div class="form-actions">
                <a href="/admin/news/${n.id}/edit">ویرایش</a>
                <a href="/news/${n.id}/" target="_blank" rel="noopener">نمایش</a>
                <form class="inline-form" method="post" action="/admin/news/${n.id}/delete" onsubmit="return confirm('این خبر حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>
              </div></td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">هنوز خبری ثبت نشده است.</p>`}
    </div>`;
  return adminShell({ ...opts, path: 'news', title: 'مدیریت اخبار', description: 'افزودن، ویرایش و حذف اخبار و اطلاعیه‌ها', content });
}

export function adminNewsForm(opts: {
  settings: SettingsRow;
  user: SessionUser;
  item?: NewsRow;
  error?: string;
}): Html {
  const n = opts.item;
  const content = html`
    <form class="panel-card stack" method="post" action="${n ? `/admin/news/${n.id}` : '/admin/news'}" enctype="multipart/form-data">
      <h2>${n ? 'ویرایش خبر' : 'خبر تازه'}</h2>
      ${opts.error ? html`<p class="alert alert--error" role="alert">${opts.error}</p>` : ''}
      <div class="field"><label for="title">عنوان</label><input id="title" name="title" required maxlength="200" value="${n?.title || ''}"></div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="category">دسته</label><input id="category" name="category" maxlength="50" value="${n?.category || 'اطلاعیه'}" list="news-categories">
          <datalist id="news-categories"><option value="اطلاعیه"><option value="رویداد"><option value="افتخارات"><option value="آموزشی"></datalist>
        </div>
        ${jalaliDateField({
          name: 'published_at',
          label: 'تاریخ انتشار (شمسی)',
          value: n?.published_at || '',
          hint: 'سال، ماه و روز را جدا وارد کنید یا «امروز» را بزنید.',
        })}
      </div>
      <div class="field"><label for="summary">خلاصه</label><textarea id="summary" name="summary" maxlength="400" style="min-height:4.5rem">${n?.summary || ''}</textarea></div>
      <div class="field"><label for="body">متن کامل</label><textarea id="body" name="body" maxlength="20000" style="min-height:12rem">${n?.body || ''}</textarea></div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="image">تصویر خبر (بارگذاری مستقیم)</label><input id="image" name="image" type="file" accept="image/*"><span class="form-hint">فقط تصویر را انتخاب کن؛ خودِ سایت آن را ذخیره و به خبر وصل می‌کند.</span></div>
        <div class="field"><label for="image_key">یا کلید/نشانی تصویر موجود</label><input id="image_key" name="image_key" value="${n?.image_key || ''}" placeholder="news/....jpg"></div>
      </div>
      <div class="field"><label for="image_alt">متن جایگزین تصویر</label><input id="image_alt" name="image_alt" value="${n?.image_alt || ''}" maxlength="150"></div>
      <label class="checkbox-row"><input type="checkbox" name="is_published" ${!n || n.is_published ? html` checked` : ''}> منتشر شود</label>
      <label class="checkbox-row"><input type="checkbox" name="is_placeholder" ${n?.is_placeholder ? html` checked` : ''}> این محتوا نمونه است (برچسب «نمونه» نمایش داده می‌شود)</label>
      <div class="form-actions">
        <button class="btn btn--dark" type="submit">${n ? 'ذخیره تغییرات' : 'ثبت خبر'}</button>
        <a class="link-more" href="/admin/news">انصراف</a>
      </div>
    </form>`;
  return adminShell({ ...opts, path: 'news', title: n ? 'ویرایش خبر' : 'خبر تازه', content });
}

/* ---------------------------------------------------------------- افتخارات */
export function adminAchievementsList(opts: {
  settings: SettingsRow;
  user: SessionUser;
  items: AchievementRow[];
}): Html {
  const content = html`
    <div class="panel-card stack--sm">
      <div class="panel-head"><h2>افتخارات</h2><a class="btn btn--dark" href="/admin/achievements/new">ثبت افتخار</a></div>
      ${opts.items.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>عنوان</th><th>دسته</th><th>دانش‌آموز</th><th>سال</th><th>وضعیت</th><th>عملیات</th></tr></thead>
            <tbody>${each(opts.items, (a) => html`<tr>
              <td>${a.title}</td><td>${a.category}</td><td>${a.student_name || '—'}</td><td>${a.year_label || '—'}</td>
              <td>${a.is_published ? 'منتشرشده' : 'پیش‌نویس'}</td>
              <td><div class="form-actions">
                <a href="/admin/achievements/${a.id}/edit">ویرایش</a>
                <form class="inline-form" method="post" action="/admin/achievements/${a.id}/delete" onsubmit="return confirm('این افتخار حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>
              </div></td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">هنوز افتخاری ثبت نشده است.</p>`}
    </div>`;
  return adminShell({ ...opts, path: 'achievements', title: 'مدیریت افتخارات', content });
}

export function adminAchievementForm(opts: {
  settings: SettingsRow;
  user: SessionUser;
  item?: AchievementRow;
  error?: string;
}): Html {
  const a = opts.item;
  const cats = ['علمی', 'فرهنگی', 'ورزشی', 'هنری'];
  const content = html`
    <form class="panel-card stack" method="post" action="${a ? `/admin/achievements/${a.id}` : '/admin/achievements'}" enctype="multipart/form-data">
      <h2>${a ? 'ویرایش افتخار' : 'ثبت افتخار'}</h2>
      ${opts.error ? html`<p class="alert alert--error" role="alert">${opts.error}</p>` : ''}
      <div class="field"><label for="title">عنوان</label><input id="title" name="title" required maxlength="200" value="${a?.title || ''}"></div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="category">دسته</label><select id="category" name="category">${each(cats, (c) => html`<option value="${c}"${a?.category === c ? html` selected` : ''}>${c}</option>`)}</select></div>
        <div class="field"><label for="year_label">سال / دوره</label><input id="year_label" name="year_label" maxlength="60" value="${a?.year_label || ''}" placeholder="۱۴۰۴"></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="student_name">نام دانش‌آموز</label><input id="student_name" name="student_name" maxlength="120" value="${a?.student_name || ''}"></div>
        <div class="field"><label for="image">تصویر (اختیاری — بارگذاری مستقیم)</label><input id="image" name="image" type="file" accept="image/*"></div>
      </div>
      <div class="field"><label for="image_key">یا کلید/نشانی تصویر موجود</label><input id="image_key" name="image_key" value="${a?.image_key || ''}"></div>
      <div class="field"><label for="description">توضیحات</label><textarea id="description" name="description" maxlength="5000">${a?.description || ''}</textarea></div>
      <label class="checkbox-row"><input type="checkbox" name="is_published" ${!a || a.is_published ? html` checked` : ''}> منتشر شود</label>
      <div class="form-actions"><button class="btn btn--dark" type="submit">${a ? 'ذخیره تغییرات' : 'ثبت'}</button><a class="link-more" href="/admin/achievements">انصراف</a></div>
    </form>`;
  return adminShell({ ...opts, path: 'achievements', title: a ? 'ویرایش افتخار' : 'ثبت افتخار', content });
}

/* ------------------------------------------------------------------- گالری */
export function adminGalleryList(opts: { settings: SettingsRow; user: SessionUser; items: GalleryRow[] }): Html {
  const content = html`
    <div class="panel-card stack--sm">
      <div class="panel-head"><h2>گالری</h2><a class="btn btn--dark" href="/admin/gallery/new">تصویر تازه</a></div>
      ${opts.items.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>تصویر</th><th>عنوان</th><th>آلبوم</th><th>ترتیب</th><th>وضعیت</th><th>عملیات</th></tr></thead>
            <tbody>${each(opts.items, (g) => html`<tr>
              <td><img class="thumb" src="${mediaUrl(g.image_key)}" alt="" loading="lazy"></td>
              <td>${g.title}</td><td>${g.album}</td><td class="ltr">${faDigits(g.sort_order)}</td>
              <td>${g.is_published ? 'منتشرشده' : 'پیش‌نویس'}</td>
              <td><div class="form-actions">
                <a href="/admin/gallery/${g.id}/edit">ویرایش</a>
                <form class="inline-form" method="post" action="/admin/gallery/${g.id}/delete" onsubmit="return confirm('این تصویر حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>
              </div></td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">هنوز تصویری ثبت نشده است.</p>`}
    </div>`;
  return adminShell({ ...opts, path: 'gallery', title: 'مدیریت گالری', content });
}

export function adminGalleryForm(opts: {
  settings: SettingsRow;
  user: SessionUser;
  item?: GalleryRow;
  error?: string;
}): Html {
  const g = opts.item;
  const content = html`
    <form class="panel-card stack" method="post" action="${g ? `/admin/gallery/${g.id}` : '/admin/gallery'}">
      <h2>${g ? 'ویرایش تصویر' : 'تصویر تازه'}</h2>
      ${opts.error ? html`<p class="alert alert--error" role="alert">${opts.error}</p>` : ''}
      <div class="field"><label for="title">عنوان</label><input id="title" name="title" required maxlength="150" value="${g?.title || ''}"></div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="album">آلبوم</label><input id="album" name="album" maxlength="80" value="${g?.album || 'عمومی'}"></div>
        <div class="field"><label for="sort_order">ترتیب نمایش</label><input id="sort_order" name="sort_order" type="number" value="${g?.sort_order ?? 0}"></div>
      </div>
      <div class="field"><label for="image_key">کلید تصویر</label><input id="image_key" name="image_key" required value="${g?.image_key || ''}" placeholder="media/gallery/....jpg"><span class="form-hint">تصویر را در بخش «فایل‌ها و تصاویر» بارگذاری کنید و کلید آن را اینجا قرار دهید.</span></div>
      <label class="checkbox-row"><input type="checkbox" name="is_published" ${!g || g.is_published ? html` checked` : ''}> منتشر شود</label>
      <div class="form-actions"><button class="btn btn--dark" type="submit">${g ? 'ذخیره تغییرات' : 'ثبت تصویر'}</button><a class="link-more" href="/admin/gallery">انصراف</a></div>
    </form>`;
  return adminShell({ ...opts, path: 'gallery', title: g ? 'ویرایش تصویر' : 'تصویر تازه', content });
}

/* --------------------------------------------------------------- اطلاعیه‌ها */
export function adminAnnouncementsList(opts: {
  settings: SettingsRow;
  user: SessionUser;
  items: AnnouncementRow[];
}): Html {
  const content = html`
    <div class="panel-card stack--sm">
      <div class="panel-head"><h2>اطلاعیه‌ها</h2><a class="btn btn--dark" href="/admin/announcements/new">اطلاعیه تازه</a></div>
      ${opts.items.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>عنوان</th><th>متن</th><th>تاریخ</th><th>وضعیت</th><th>عملیات</th></tr></thead>
            <tbody>${each(opts.items, (a) => html`<tr>
              <td>${a.title}</td><td class="muted">${a.content.slice(0, 80)}</td><td class="ltr">${faDate(a.created_at)}</td>
              <td>${a.is_published ? 'منتشرشده' : 'پیش‌نویس'}</td>
              <td><div class="form-actions">
                <a href="/admin/announcements/${a.id}/edit">ویرایش</a>
                <form class="inline-form" method="post" action="/admin/announcements/${a.id}/delete" onsubmit="return confirm('این اطلاعیه حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>
              </div></td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">هنوز اطلاعیه‌ای ثبت نشده است.</p>`}
    </div>`;
  return adminShell({ ...opts, path: 'announcements', title: 'مدیریت اطلاعیه‌ها', content });
}

export function adminAnnouncementForm(opts: {
  settings: SettingsRow;
  user: SessionUser;
  item?: AnnouncementRow;
  error?: string;
}): Html {
  const a = opts.item;
  const content = html`
    <form class="panel-card stack" method="post" action="${a ? `/admin/announcements/${a.id}` : '/admin/announcements'}">
      <h2>${a ? 'ویرایش اطلاعیه' : 'اطلاعیه تازه'}</h2>
      ${opts.error ? html`<p class="alert alert--error" role="alert">${opts.error}</p>` : ''}
      <div class="field"><label for="title">عنوان</label><input id="title" name="title" required maxlength="200" value="${a?.title || ''}"></div>
      <div class="field"><label for="content">متن اطلاعیه</label><textarea id="content" name="content" required maxlength="10000" style="min-height:10rem">${a?.content || ''}</textarea></div>
      <div class="field"><label for="classroom_id">کلاس مقصد (اختیاری — خالی یعنی همه)</label><input id="classroom_id" name="classroom_id" type="number" min="1" value="${a?.classroom_id ?? ''}"></div>
      <label class="checkbox-row"><input type="checkbox" name="is_published" ${!a || a.is_published ? html` checked` : ''}> منتشر شود</label>
      <div class="form-actions"><button class="btn btn--dark" type="submit">${a ? 'ذخیره تغییرات' : 'ثبت اطلاعیه'}</button><a class="link-more" href="/admin/announcements">انصراف</a></div>
    </form>`;
  return adminShell({ ...opts, path: 'announcements', title: a ? 'ویرایش اطلاعیه' : 'اطلاعیه تازه', content });
}

/* ------------------------------------------------------------- فایل‌ها R2 */
export function adminMedia(opts: {
  settings: SettingsRow;
  user: SessionUser;
  objects: { key: string; size: number; uploaded?: string }[];
  uploadedKey?: string;
  error?: string;
  backend: 'r2' | 'external' | 'd1';
}): Html {
  const backendNote =
    opts.backend === 'r2'
      ? html`<p class="alert alert--ok">فضای ذخیره‌سازی متصل است: <strong>Cloudflare R2</strong>.</p>`
      : opts.backend === 'external'
        ? html`<p class="alert alert--ok">فضای ذخیره‌سازی متصل است: <strong>Supabase Storage</strong>.</p>`
        : html`<p class="alert alert--error">هنوز فضای ذخیره‌سازی متصل نیست؛ فایل‌ها فقط تا ۲ مگابایت و داخل دیتابیس ذخیره می‌شوند. برای فایل بزرگ‌تر، یا R2 (binding با نام MEDIA) را فعال کنید یا Supabase Storage را با متغیرهای <code class="ltr">SUPABASE_URL</code> و <code class="ltr">SUPABASE_KEY</code> تنظیم کنید.</p>`;
  const content = html`
    <div class="panel-card stack">
      <h2>بارگذاری فایل</h2>
      ${opts.error ? html`<p class="alert alert--error" role="alert">${opts.error}</p>` : ''}
      ${backendNote}
      ${opts.uploadedKey ? html`<p class="alert alert--ok">فایل بارگذاری شد. کلید آن: <code class="ltr">${opts.uploadedKey}</code></p>` : ''}
      <form method="post" action="/admin/media" enctype="multipart/form-data" class="stack">
        <div class="field"><label for="file">انتخاب فایل (تصویر، PDF، …)</label><input id="file" name="file" type="file" accept="image/*,application/pdf" required></div>
        <div class="field"><label for="prefix">پوشه (اختیاری)</label><input id="prefix" name="prefix" placeholder="gallery" maxlength="60"><span class="form-hint">مثال: gallery یا news یا documents</span></div>
        <div class="form-actions"><button class="btn btn--dark" type="submit">بارگذاری</button><span class="form-hint">حداکثر حجم پیشنهادی: ۱۰ مگابایت</span></div>
      </form>
    </div>
    <div class="panel-card stack--sm">
      <h2>فایل‌های موجود</h2>
      ${opts.objects.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>پیش‌نمایش</th><th>کلید</th><th>حجم</th><th></th></tr></thead>
            <tbody>${each(opts.objects, (o) => html`<tr>
              <td>${/\.(png|jpe?g|webp|gif|avif)$/i.test(o.key) ? html`<img class="thumb" src="/media/${o.key}" alt="" loading="lazy">` : '—'}</td>
              <td class="ltr">${o.key}</td><td class="ltr">${faDigits(Math.max(1, Math.round(o.size / 1024)))} KB</td>
              <td><div class="form-actions"><a href="/media/${o.key}" target="_blank" rel="noopener">نمایش</a>
                <form class="inline-form" method="post" action="/admin/media/delete" onsubmit="return confirm('این فایل حذف شود؟')">
                  <input type="hidden" name="key" value="${o.key}"><button class="link-danger" type="submit">حذف</button>
                </form></div></td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">هنوز فایلی بارگذاری نشده است.</p>`}
    </div>`;
  return adminShell({ ...opts, path: 'media', title: 'فایل‌ها و تصاویر', description: 'مدیریت رسانهٔ R2', content });
}

/* ------------------------------------------------------- درخواست‌های ثبت‌نام */
export interface AdmissionRow {
  id: number;
  full_name: string;
  phone: string;
  grade: string;
  field: string;
  message: string;
  status: string;
  created_at: string;
}

export function adminAdmissions(opts: {
  settings: SettingsRow;
  user: SessionUser;
  items: AdmissionRow[];
}): Html {
  const statusLabel: Record<string, string> = {
    new: 'جدید',
    reviewing: 'در حال بررسی',
    accepted: 'پذیرفته‌شده',
    rejected: 'رد شده',
  };
  const content = html`
    <div class="panel-card stack--sm">
      <h2>درخواست‌های ثبت‌نام</h2>
      ${opts.items.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>نام</th><th>تلفن</th><th>پایه/رشته</th><th>پیام</th><th>تاریخ</th><th>وضعیت</th></tr></thead>
            <tbody>${each(opts.items, (r) => html`<tr>
              <td>${r.full_name}</td><td class="ltr">${r.phone}</td><td>${[r.grade, r.field].filter(Boolean).join(' — ')}</td>
              <td class="muted">${r.message}</td><td class="ltr">${faDate(r.created_at)}</td>
              <td><form method="post" action="/admin/admissions/${r.id}/status" class="stack--sm">
                <select name="status" aria-label="وضعیت">
                  ${each(Object.entries(statusLabel), ([value, label]) => html`<option value="${value}"${r.status === value ? html` selected` : ''}>${label}</option>`)}
                </select>
                <button class="link-danger" type="submit">ثبت</button>
              </form></td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">درخواستی ثبت نشده است.</p>`}
    </div>`;
  return adminShell({ ...opts, path: 'admissions', title: 'درخواست‌های ثبت‌نام', content });
}

/* ---------------------------------------------------------- پیام‌های تماس */
export interface MessageRow {
  id: number;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  is_read: number;
  created_at: string;
}

export function adminMessages(opts: { settings: SettingsRow; user: SessionUser; items: MessageRow[] }): Html {
  const content = html`
    <div class="panel-card stack--sm">
      <h2>پیام‌های فرم تماس</h2>
      ${opts.items.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>فرستنده</th><th>موضوع</th><th>متن</th><th>تاریخ</th><th>وضعیت</th><th></th></tr></thead>
            <tbody>${each(opts.items, (m) => html`<tr>
              <td>${m.name}<div class="muted small ltr">${m.phone} ${m.email}</div></td>
              <td>${m.subject || '—'}</td><td class="muted">${m.message}</td><td class="ltr">${faDate(m.created_at)}</td>
              <td>${m.is_read ? 'خوانده‌شده' : 'جدید'}</td>
              <td><div class="form-actions">
                ${m.is_read ? '' : html`<form class="inline-form" method="post" action="/admin/messages/${m.id}/read"><button class="link-danger" type="submit">خوانده شد</button></form>`}
                <form class="inline-form" method="post" action="/admin/messages/${m.id}/delete" onsubmit="return confirm('این پیام حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>
              </div></td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">پیامی ثبت نشده است.</p>`}
    </div>`;
  return adminShell({ ...opts, path: 'messages', title: 'پیام‌های تماس', content });
}

/* ----------------------------------------------------------------- کاربران */
export interface AdminUserRow {
  id: number;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  role: string;
  is_active: number;
  created_at: string;
}

export function adminUsers(opts: {
  settings: SettingsRow;
  user: SessionUser;
  items: AdminUserRow[];
  error?: string;
  ok?: string;
}): Html {
  const content = html`
    ${opts.error ? html`<p class="alert alert--error" role="alert">${opts.error}</p>` : ''}
    ${opts.ok ? html`<p class="alert alert--ok">${opts.ok}</p>` : ''}
    <div class="panel-card stack--sm">
      <h2>کاربران سامانه</h2>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>نام</th><th>نام کاربری</th><th>نقش</th><th>تماس</th><th>وضعیت</th><th>عملیات</th></tr></thead>
        <tbody>${each(opts.items, (u) => html`<tr>
          <td>${u.full_name || '—'}</td><td class="ltr">${u.username}</td>
          <td><form method="post" action="/admin/users/${u.id}/role" class="form-actions">
            <select name="role" aria-label="نقش کاربر">
              <option value="student"${u.role === 'student' ? html` selected` : ''}>دانش‌آموز</option>
              <option value="teacher"${u.role === 'teacher' ? html` selected` : ''}>دبیر</option>
              <option value="admin"${u.role === 'admin' ? html` selected` : ''}>مدیر</option>
            </select>
            <button class="link-danger" type="submit">ثبت</button>
          </form></td>
          <td class="small"><span class="ltr">${u.email}</span><br><span class="ltr">${u.phone}</span></td>
          <td>${u.is_active ? 'فعال' : 'غیرفعال'}</td>
          <td>${u.id === opts.user.id
            ? html`<span class="muted small">حساب شما</span>`
            : html`<form class="inline-form" method="post" action="/admin/users/${u.id}/delete" onsubmit="return confirm('این کاربر حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>`}</td>
        </tr>`)}</tbody>
      </table></div>
    </div>

    <form class="panel-card stack" method="post" action="/admin/users">
      <h2>کاربر تازه</h2>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="u-full_name">نام و نام خانوادگی</label><input id="u-full_name" name="full_name" required maxlength="150"></div>
        <div class="field"><label for="u-username">نام کاربری</label><input id="u-username" name="username" required maxlength="60" autocomplete="off"></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="u-role">نقش</label><select id="u-role" name="role"><option value="student">دانش‌آموز</option><option value="teacher">دبیر</option><option value="admin">مدیر</option></select></div>
        <div class="field"><label for="u-password">رمز عبور</label><input id="u-password" name="password" type="password" required minlength="8" autocomplete="new-password"></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="u-email">ایمیل</label><input id="u-email" name="email" type="email" maxlength="120"></div>
        <div class="field"><label for="u-phone">تلفن</label><input id="u-phone" name="phone" maxlength="20"></div>
      </div>
      <div class="form-actions"><button class="btn btn--dark" type="submit">ساخت کاربر</button></div>
    </form>`;
  return adminShell({ ...opts, path: 'users', title: 'مدیریت کاربران', content });
}

/* ----------------------------------------------------------------- تنظیمات */
export function adminSettings(opts: {
  settings: SettingsRow;
  user: SessionUser;
  saved?: boolean;
  error?: string;
}): Html {
  const s = opts.settings;
  const content = html`
    <form class="panel-card stack" method="post" action="/admin/settings">
      <h2>تنظیمات مدرسه</h2>
      ${opts.saved ? html`<p class="alert alert--ok">تنظیمات ذخیره شد.</p>` : ''}
      ${opts.error ? html`<p class="alert alert--error" role="alert">${opts.error}</p>` : ''}
      <div class="form-grid form-grid--2">
        <div class="field"><label for="name">نام مدرسه</label><input id="name" name="name" required maxlength="150" value="${s.name}"></div>
        <div class="field"><label for="slogan">شعار</label><input id="slogan" name="slogan" maxlength="250" value="${s.slogan}"></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="phone">تلفن</label><input id="phone" name="phone" maxlength="30" value="${s.phone}"></div>
        <div class="field"><label for="email">ایمیل</label><input id="email" name="email" type="email" maxlength="120" value="${s.email}"></div>
      </div>
      <div class="field"><label for="address">نشانی</label><input id="address" name="address" maxlength="300" value="${s.address}"></div>
      <div class="field"><label for="academic_year">سال تحصیلی</label><input id="academic_year" name="academic_year" maxlength="20" value="${s.academic_year}"></div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="instagram">اینستاگرام (نشانی کامل)</label><input id="instagram" name="instagram" maxlength="200" value="${s.instagram || ''}" placeholder="https://instagram.com/..."></div>
        <div class="field"><label for="telegram">تلگرام (نشانی کامل)</label><input id="telegram" name="telegram" maxlength="200" value="${s.telegram || ''}" placeholder="https://t.me/..."></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="hero_image">کلید تصویر هدر صفحه اصلی</label><input id="hero_image" name="hero_image" maxlength="300" value="${s.hero_image || ''}" placeholder="media/hero.jpg"></div>
        <div class="field"><label for="about_image">کلید تصویر بخش دربارهٔ مدرسه</label><input id="about_image" name="about_image" maxlength="300" value="${s.about_image || ''}" placeholder="static/images/about/campus.jpg"></div>
        <div class="field"><label for="teacher_upload_mb">سقف پیش‌فرض بارگذاری دبیر (مگابایت)</label><input id="teacher_upload_mb" name="teacher_upload_mb" type="number" min="1" max="200" value="${s.teacher_upload_mb ?? 20}"></div>
      </div>
      <div class="field"><label for="map_embed">نشانی نقشهٔ گوگل (src یا لینک embed)</label><input id="map_embed" name="map_embed" maxlength="1000" value="${s.map_embed || ''}" placeholder="https://maps.google.com/maps?...&output=embed"><span class="form-hint">خالی بگذارید تا از روی نشانی مدرسه ساخته شود.</span></div>
      <div class="field"><label for="footer_note">یادداشت فوتر</label><input id="footer_note" name="footer_note" maxlength="200" value="${s.footer_note || ''}"></div>
      <div class="field"><label for="about">درباره مدرسه (متن صفحه اصلی)</label><textarea id="about" name="about" maxlength="5000">${s.about}</textarea></div>
      <label class="checkbox-row"><input type="checkbox" name="admission_open"${s.admission_open === 0 ? '' : html` checked`}> صفحهٔ استعلام نتیجهٔ پذیرش فعال باشد</label>
      <div class="form-actions"><button class="btn btn--dark" type="submit">ذخیره تنظیمات</button></div>
    </form>`;
  return adminShell({ ...opts, path: 'settings', title: 'تنظیمات مدرسه', content });
}
