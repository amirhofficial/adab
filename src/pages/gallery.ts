/** گالری تصاویر — تصاویر از R2 یا فایل‌های استاتیک */
import { html, each, Html } from '../lib/html';
import { layout, mediaImage, pageHero } from '../lib/layout';
import { mediaUrl } from '../lib/html';
import type { GalleryRow, SessionUser, SettingsRow } from '../types';

export function galleryPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  items: GalleryRow[];
}): Html {
  const { settings, user, items } = opts;

  const body = html`
${pageHero('گالری تصاویر', 'نگاهی به محیط، فعالیت‌ها و رویدادهای مدرسه.', 'گالری')}
<section class="section"><div class="container">
  ${items.length
    ? html`<div class="gallery-all">
        ${each(items, (item) => {
          const href = mediaUrl(item.image_key) || '/gallery/';
          return html`<a class="gallery__item" href="${href}" target="_blank" rel="noopener">
            ${mediaImage(item.image_key, item.title, 1000, 800)}
            <span class="gallery__cap">${item.title}</span>
          </a>`;
        })}
      </div>`
    : html`<div class="panel-card"><p class="muted">هنوز تصویری در گالری ثبت نشده است.</p></div>`}
</div></section>`;

  return layout({
    title: 'گالری تصاویر | ' + settings.name,
    description: 'گالری تصاویر مدرسه شهدای ادب؛ محیط مدرسه، فعالیت‌های آموزشی و رویدادها.',
    extraHead: '<link rel="stylesheet" href="/static/css/pages.css">',
    body,
    settings,
    user,
    active: 'gallery',
  });
}
