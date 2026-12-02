/** صفحهٔ برنامه هفتگی — پورت‌شده از templates/schedule.html و schedule.css */
import { html, each, Html } from '../lib/html';
import { layout } from '../lib/layout';
import {
  buildSchedule,
  CLASS_CHOICES,
  CLASS_NAMES,
  DEFAULT_CLASS,
  isValidClass,
  PERIODS,
} from '../data/schedule';
import type { SessionUser, SettingsRow } from '../types';

export function schedulePage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  selected?: string;
}): Html {
  const selected = isValidClass(opts.selected) ? (opts.selected as string) : DEFAULT_CLASS;
  const rows = buildSchedule(selected);

  const body = html`
<main class="schedule-page" dir="rtl">
  <section class="schedule-hero">
    <div class="schedule-kicker">${opts.settings.name} <span></span> برنامه آموزشی</div>
    <h1>برنامه هفتگی کلاس‌ها</h1>
    <p>کلاس خودت رو انتخاب کن تا برنامه هفتگی‌اش رو ببینی.</p>
  </section>
  <section class="schedule-panel" aria-label="انتخاب کلاس و برنامه هفتگی">
    <form method="get" class="schedule-picker">
      <label for="schedule-class">انتخاب کلاس</label>
      <div class="schedule-picker-row">
        <select name="class" id="schedule-class">
          ${each(CLASS_CHOICES, ([slug, name]) => html`<option value="${slug}"${slug === selected ? html` selected` : ''}>${name}</option>`)}
        </select>
        <button type="submit">نمایش برنامه <span aria-hidden="true">←</span></button>
      </div>
    </form>
    <div class="schedule-heading"><div><span>برنامه انتخاب‌شده</span><h2>${CLASS_NAMES[selected]}</h2></div><span class="schedule-count">۵ روز آموزشی</span></div>
    <div class="schedule-table-wrap">
      <table class="schedule-table">
        <thead><tr><th scope="col">روز هفته</th>${each(PERIODS, (period) => html`<th scope="col">${period}</th>`)}</tr></thead>
        <tbody>${each(rows, (day) => html`<tr><th scope="row">${day.title}</th>${each(day.lessons, (lesson) => html`<td><span>${lesson}</span></td>`)}</tr>`)}</tbody>
      </table>
    </div>
    <p class="schedule-note"><span aria-hidden="true">✦</span> این برنامه ممکن است در طول سال تحصیلی تغییر کند؛ آخرین تغییرات از طریق اطلاعیه‌های مدرسه اعلام می‌شود.</p>
  </section>
  <a class="schedule-back" href="/">← بازگشت به صفحه اصلی</a>
</main>`;

  return layout({
    title: 'برنامه هفتگی | ' + opts.settings.name,
    description: 'برنامه هفتگی کلاس‌های مدرسه شهدای ادب',
    extraHead: '<link rel="stylesheet" href="/static/css/schedule.css">',
    body,
    settings: opts.settings,
    user: opts.user,
    active: 'schedule',
  });
}
