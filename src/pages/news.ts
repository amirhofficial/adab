/** فهرست و صفحهٔ جزئیات اخبار — جایگزین بخش خبر صفحهٔ اصلی و اطلاعیه‌ها */
import { html, each, Html } from '../lib/html';
import { layout, mediaImage, pageHero } from '../lib/layout';
import { faDate } from '../lib/jalali';
import type { NewsRow, SessionUser, SettingsRow } from '../types';

function paragraphs(body: string): Html {
  const blocks = (body || '')
    .split(/\n{2,}|\r\n\r\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (!blocks.length) return html`<p class="muted">متن این خبر هنوز کامل نشده است.</p>`;
  return html`${each(blocks, (p) => html`<p>${p}</p>`)}`;
}

export function newsListPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  items: NewsRow[];
}): Html {
  const { settings, user, items } = opts;
  const body = html`
${pageHero('اخبار و اطلاعیه‌ها', 'تازه‌ترین رویدادها، اطلاعیه‌ها و دستاوردهای مدرسه.', 'اطلاع‌رسانی')}
<section class="section"><div class="container">
  ${items.length
    ? html`<ul class="news__list">
        ${each(items, (item) => html`<li>
          <a class="news-card" href="/news/${item.id}/">
            ${mediaImage(item.image_key, item.image_alt || item.title, 640, 400, 'news-card__media')}
            <div class="news-card__body">
              <div class="news-card__meta">
                <span class="news-card__cat">${item.category}</span><span aria-hidden="true">•</span>
                <time class="ltr">${faDate(item.published_at)}</time>
                ${item.is_placeholder ? html`<span class="tag-placeholder">نمونه</span>` : ''}
              </div>
              <h2 class="news-card__title">${item.title}</h2>
              <p class="news-card__summary">${item.summary}</p>
              <span class="news-card__more">ادامه مطلب <svg class="icon icon--sm" aria-hidden="true"><use href="#i-arrow"/></svg></span>
            </div>
          </a>
        </li>`)}
      </ul>`
    : html`<div class="panel-card"><p class="muted">هنوز خبری منتشر نشده است. به‌زودی اخبار مدرسه در همین صفحه قرار می‌گیرد.</p></div>`}
</div></section>`;

  return layout({
    title: 'اخبار و اطلاعیه‌ها | ' + settings.name,
    description: 'آخرین اخبار، اطلاعیه‌ها و رویدادهای مدرسه شهدای ادب.',
    extraHead: '<link rel="stylesheet" href="/static/css/pages.css">',
    body,
    settings,
    user,
    active: 'news',
  });
}

export function newsDetailPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  item: NewsRow;
}): Html {
  const { settings, user, item } = opts;
  const body = html`
${pageHero(item.title, item.summary, item.category, '/news/')}
<section class="section"><div class="container">
  <article class="prose">
    <div class="article-meta">
      <span class="badge">${item.category}</span>
      <time class="ltr">${faDate(item.published_at)}</time>
      ${item.is_placeholder ? html`<span class="tag-placeholder">نمونه — با محتوای رسمی جایگزین شود</span>` : ''}
    </div>
    ${item.image_key ? html`<div class="article-media">${mediaImage(item.image_key, item.image_alt || item.title, 1200, 675)}</div>` : ''}
    ${paragraphs(item.body || item.summary)}
    <a class="btn btn--dark" href="/news/" style="justify-self:start">بازگشت به فهرست اخبار <svg class="icon icon--sm" aria-hidden="true"><use href="#i-arrow"/></svg></a>
  </article>
</div></section>`;

  return layout({
    title: `${item.title} | ${settings.name}`,
    description: item.summary,
    extraHead: '<link rel="stylesheet" href="/static/css/pages.css">',
    body,
    settings,
    user,
    active: 'news',
  });
}
