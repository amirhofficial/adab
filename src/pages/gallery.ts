/** گالری تصاویر — چیدمان آلبومی، فیلتر و نمایش تمام‌صفحه */
import { html, each, Html } from '../lib/html';
import { layout, mediaImage, pageHero } from '../lib/layout';
import { mediaUrl } from '../lib/html';
import { faDigits } from '../lib/jalali';
import type { GalleryRow, SessionUser, SettingsRow } from '../types';

interface Album {
  slug: string;
  name: string;
  items: GalleryRow[];
}

function groupByAlbum(items: GalleryRow[]): Album[] {
  const map = new Map<string, Album>();
  items.forEach((item) => {
    const name = (item.album || 'عمومی').trim() || 'عمومی';
    const current = map.get(name);
    if (current) current.items.push(item);
    else map.set(name, { slug: `album-${map.size}`, name, items: [item] });
  });
  return [...map.values()];
}

export function galleryPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  items: GalleryRow[];
}): Html {
  const { settings, user, items } = opts;
  const albums = groupByAlbum(items);

  const body = html`
${pageHero('گالری تصاویر', 'نگاهی به محیط، فعالیت‌ها و رویدادهای مدرسه.', 'گالری')}
<section class="section"><div class="container">
  ${albums.length
    ? html`<div class="albums" data-albums role="tablist" aria-label="آلبوم‌های تصویر">
        <button class="album-chip is-active" type="button" role="tab" aria-selected="true" data-album-filter="all">
          همهٔ تصاویر <span class="album-chip__n">${faDigits(items.length)}</span>
        </button>
        ${each(
          albums,
          (album) => html`<button class="album-chip" type="button" role="tab" aria-selected="false" data-album-filter="${album.slug}">
            ${album.name} <span class="album-chip__n">${faDigits(album.items.length)}</span>
          </button>`,
        )}
      </div>
      ${each(
        albums,
        (album) => html`<section class="album-block" data-album="${album.slug}">
          <div class="album-block__head">
            <h2>${album.name}</h2>
            <span class="muted small">${faDigits(album.items.length)} تصویر</span>
          </div>
          <div class="gallery-all">
            ${each(album.items, (item) => {
              const href = mediaUrl(item.image_key) || '/gallery/';
              return html`<a class="gallery__item" href="${href}" data-lightbox data-src="${href}" data-caption="${item.title}" target="_blank" rel="noopener">
                ${mediaImage(item.image_key, item.title, 1000, 800)}
                <span class="gallery__cap">${item.title}</span>
              </a>`;
            })}
          </div>
        </section>`,
      )}`
    : html`<div class="panel-card"><p class="muted">هنوز تصویری در گالری ثبت نشده است.</p></div>`}
</div></section>

<div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="نمایش تصویر" aria-hidden="true">
  <button class="lightbox__close" type="button" data-lb-close aria-label="بستن تصویر"><svg class="icon" aria-hidden="true"><use href="#i-close"/></svg></button>
  <button class="lightbox__nav lightbox__nav--prev" type="button" data-lb-prev aria-label="تصویر قبلی">‹</button>
  <figure class="lightbox__figure">
    <img id="lightboxImg" alt="" decoding="async">
    <figcaption id="lightboxCap"></figcaption>
  </figure>
  <button class="lightbox__nav lightbox__nav--next" type="button" data-lb-next aria-label="تصویر بعدی">›</button>
</div>`;

  return layout({
    title: 'گالری تصاویر | ' + settings.name,
    description: 'گالری تصاویر مدرسه شهدای ادب؛ محیط مدرسه، فعالیت‌های آموزشی و رویدادها به‌صورت آلبومی.',
    extraHead: '<link rel="stylesheet" href="/static/css/pages.css">',
    body,
    settings,
    user,
    active: 'gallery',
  });
}
