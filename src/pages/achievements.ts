/** صفحهٔ افتخارات — نمایش دستاوردهای ثبت‌شده در D1 */
import { html, each, Html, faNum } from '../lib/html';
import { layout, mediaImage, pageHero } from '../lib/layout';
import type { AchievementRow, SessionUser, SettingsRow } from '../types';

export function achievementsPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  items: AchievementRow[];
}): Html {
  const { settings, user, items } = opts;
  const categories = ['علمی', 'فرهنگی', 'ورزشی', 'هنری'];
  const counts = categories.map((c) => ({ title: c, count: items.filter((i) => i.category === c).length }));

  const body = html`
${pageHero('افتخارات دانش‌آموزان', 'دستاوردهای علمی، فرهنگی، ورزشی و هنری دانش‌آموزان شهدای ادب.', 'مسیر رشد و موفقیت')}
<section class="section"><div class="container stack">
  <div class="kpi-row">
    ${each(counts, (c) => html`<div class="kpi"><strong>${c.count > 0 ? faNum(c.count) : '—'}</strong><span>${c.title}</span></div>`)}
  </div>

  ${items.length
    ? html`<div class="list-grid">
        ${each(items, (item) => html`<article class="panel-card stack--sm">
          ${item.image_key ? html`<div class="article-media">${mediaImage(item.image_key, item.title, 800, 450)}</div>` : ''}
          <div class="article-meta">
            <span class="badge">${item.category}</span>
            ${item.year_label ? html`<span>${item.year_label}</span>` : ''}
            ${item.student_name ? html`<span class="muted">${item.student_name}</span>` : ''}
          </div>
          <h2>${item.title}</h2>
          <p class="muted">${item.description}</p>
        </article>`)}
      </div>`
    : html`<div class="panel-card">
        <h2>هنوز افتخاری ثبت نشده است</h2>
        <p class="muted">دستاوردهای تأییدشدهٔ دانش‌آموزان پس از ثبت در پنل مدیریت، در این صفحه نمایش داده می‌شوند. آمار تأییدنشده نمایش داده نمی‌شود.</p>
      </div>`}
</div></section>`;

  return layout({
    title: 'افتخارات | ' + settings.name,
    description: 'دستاوردهای علمی، فرهنگی، ورزشی و هنری دانش‌آموزان مدرسه شهدای ادب.',
    extraHead: '<link rel="stylesheet" href="/static/css/pages.css">',
    body,
    settings,
    user,
    active: 'achievements',
  });
}
