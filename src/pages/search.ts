/** صفحهٔ نتایج جستجو (نسخهٔ بدون جاوااسکریپت؛ API همان داده را می‌دهد) */
import { html, each, Html } from '../lib/html';
import { layout, pageHero } from '../lib/layout';
import { faDigits } from '../lib/jalali';
import type { SessionUser, SettingsRow } from '../types';

export interface SearchResult {
  title: string;
  url: string;
  type: string;
  summary: string;
}

export function searchPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  query: string;
  results: SearchResult[];
}): Html {
  const body = html`
${pageHero('جستجو در سایت', 'عبارت موردنظر را در اخبار، افتخارات، گالری و صفحات سایت جستجو کنید.', 'جستجو')}
<section class="section"><div class="container stack">
  <form method="get" action="/search/" class="panel-card stack--sm">
    <div class="field">
      <label for="q">عبارت جستجو</label>
      <input id="q" name="q" type="search" value="${opts.query}" placeholder="اخبار، اطلاعیه‌ها، صفحات…" autofocus>
    </div>
    <div class="form-actions"><button class="btn btn--dark" type="submit">جستجو</button></div>
  </form>

  ${opts.query
    ? html`<p class="muted small">${faDigits(opts.results.length)} نتیجه برای «${opts.query}»</p>
        ${opts.results.length
          ? html`<div class="results">${each(opts.results, (r) => html`
              <a class="result" href="${r.url}">
                <span class="result__type">${r.type}</span>
                <span class="result__title">${r.title}</span>
                <span class="result__summary">${r.summary}</span>
              </a>`)}</div>`
          : html`<div class="panel-card"><p class="muted">نتیجه‌ای پیدا نشد. عبارت دیگری را امتحان کنید.</p></div>`}`
    : html`<div class="panel-card"><p class="muted">برای شروع، عبارتی را در کادر بالا بنویسید.</p></div>`}
</div></section>`;

  return layout({
    title: opts.query ? `جستجو: ${opts.query} | ${opts.settings.name}` : `جستجو | ${opts.settings.name}`,
    description: 'جستجو در سایت مدرسه شهدای ادب',
    extraHead: '<link rel="stylesheet" href="/static/css/pages.css">',
    body,
    settings: opts.settings,
    user: opts.user,
    active: 'search',
  });
}
