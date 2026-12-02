/** پنل دانش‌آموز و دبیر — جایگزین بخش‌های کاربری پروژه Django */
import { html, each, Html } from '../lib/html';
import { layout, pageHero } from '../lib/layout';
import { roleLabel } from '../lib/auth';
import { faDate } from '../lib/jalali';
import type { AnnouncementRow, SessionUser, SettingsRow } from '../types';
import { faDigits } from '../lib/jalali';

export interface PanelData {
  student?: {
    classroom: string | null;
    studentNumber: string | null;
    grade: string | null;
    field: string | null;
  };
  teacher?: {
    subjects: string[];
    classrooms: string[];
  };
  assignments: {
    id: number;
    title: string;
    description: string;
    due_date: string;
    subject: string;
    classroom: string;
  }[];
  grades: { subject: string; score: number; description: string; created_at: string }[];
  announcements: AnnouncementRow[];
}

export function panelPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  data: PanelData;
}): Html {
  const { settings, user, data } = opts;

  const profile = data.student
    ? html`<div class="panel-card stack--sm">
        <h2>پرونده دانش‌آموزی</h2>
        <p class="muted">کلاس: <strong>${data.student.classroom || 'تعیین نشده'}</strong></p>
        <p class="muted">پایه و رشته: <strong>${[data.student.grade, data.student.field].filter(Boolean).join(' — ') || 'تعیین نشده'}</strong></p>
        <p class="muted">شماره دانش‌آموزی: <strong class="ltr">${data.student.studentNumber || '—'}</strong></p>
      </div>`
    : html`<div class="panel-card stack--sm">
        <h2>پرونده دبیر</h2>
        <p class="muted">دروس: <strong>${data.teacher?.subjects.length ? data.teacher.subjects.join('، ') : 'تعیین نشده'}</strong></p>
        <p class="muted">کلاس‌ها: <strong>${data.teacher?.classrooms.length ? data.teacher.classrooms.join('، ') : 'تعیین نشده'}</strong></p>
      </div>`;

  const body = html`
${pageHero(`سلام ${user.full_name || user.username}`, 'اینجا تکالیف، نمرات و اطلاعیه‌های مربوط به شما نمایش داده می‌شود.', roleLabel(user.role), '/')}
<section class="section"><div class="container stack">
  <div class="panel-head">
    <div class="panel-tabs">
      <a href="#homework" aria-current="page">تکالیف</a>
      <a href="#grades">نمرات</a>
      <a href="#announcements">اطلاعیه‌ها</a>
      <a href="/schedule/">برنامه هفتگی</a>
    </div>
    <form method="post" action="/logout"><button class="btn btn--dark" type="submit">خروج از حساب</button></form>
  </div>

  <div class="list-grid">
    ${profile}
    <div class="panel-card stack--sm">
      <h2>اطلاعات حساب</h2>
      <p class="muted">نام کاربری: <strong class="ltr">${user.username}</strong></p>
      <p class="muted">نقش: <strong>${roleLabel(user.role)}</strong></p>
      <p class="muted">ایمیل: <strong class="ltr">${user.email || '—'}</strong></p>
      <p class="muted">تلفن: <strong class="ltr">${user.phone || '—'}</strong></p>
    </div>
  </div>

  <section id="homework" class="panel-card stack--sm">
    <h2>تکالیف</h2>
    ${data.assignments.length
      ? html`<div class="table-wrap"><table class="data-table">
          <thead><tr><th>عنوان</th><th>درس</th><th>کلاس</th><th>مهلت</th><th>توضیحات</th></tr></thead>
          <tbody>${each(data.assignments, (a) => html`<tr>
            <td>${a.title}</td><td>${a.subject}</td><td>${a.classroom}</td>
            <td class="ltr">${faDate(a.due_date)}</td><td class="muted">${a.description}</td>
          </tr>`)}</tbody>
        </table></div>`
      : html`<p class="muted">در حال حاضر تکلیفی ثبت نشده است.</p>`}
  </section>

  <section id="grades" class="panel-card stack--sm">
    <h2>نمرات</h2>
    ${data.grades.length
      ? html`<div class="table-wrap"><table class="data-table">
          <thead><tr><th>درس</th><th>نمره</th><th>توضیحات</th><th>تاریخ</th></tr></thead>
          <tbody>${each(data.grades, (g) => html`<tr><td>${g.subject}</td><td class="ltr">${faDigits(g.score)}</td><td class="muted">${g.description}</td><td class="ltr">${faDate(g.created_at)}</td></tr>`)}</tbody>
        </table></div>`
      : html`<p class="muted">هنوز نمره‌ای ثبت نشده است.</p>`}
  </section>

  <section id="announcements" class="panel-card stack--sm">
    <h2>اطلاعیه‌ها</h2>
    ${data.announcements.length
      ? each(data.announcements, (a) => html`<article class="stack--sm" style="border-top:1px solid var(--color-border);padding-top:var(--space-3)">
          <div class="article-meta"><span class="badge">اطلاعیه</span><time class="ltr">${faDate(a.created_at)}</time></div>
          <h3>${a.title}</h3>
          <p class="muted">${a.content}</p>
        </article>`)
      : html`<p class="muted">اطلاعیه‌ای برای نمایش وجود ندارد.</p>`}
  </section>
</div></section>`;

  return layout({
    title: 'پنل من | ' + settings.name,
    description: 'پنل کاربری مدرسه شهدای ادب',
    extraHead: '<link rel="stylesheet" href="/static/css/pages.css">',
    body,
    settings,
    user,
    active: 'panel',
  });
}
