/**
 * رابط کاربری پنل دانش‌آموز، پنل دبیر، آزمون آنلاین، حضور و غیاب،
 * جزوه‌ها، مسابقات، پیام‌ها، آزمون خودشناسی و استعلام نتیجهٔ پذیرش.
 * طراحی ساده اما کاربردی، هم‌راستا با زبان طراحی سایت.
 */
import { html, each, Html, mediaUrl } from '../lib/html';
import { layout, pageHero } from '../lib/layout';
import { faDate, faDateTime, faDigits, faInputDate, faInputDateTime } from '../lib/jalali';
import { formatBytes } from '../lib/media';
import {
  DIMENSIONS,
  SELF_TEST_QUESTIONS,
  SELF_TEST_SCALE,
  type Dimension,
  type SelfTestResult,
} from '../data/self-test';
import type {
  AnnouncementRow,
  AttemptRow,
  ClassroomRow,
  ContestRow,
  ContestSubmissionRow,
  ExamRow,
  MaterialRow,
  MessageRow,
  QuestionRow,
  ReportCardRow,
  SessionUser,
  SettingsRow,
  SubjectRow,
} from '../types';

const PAGES_CSS = '<link rel="stylesheet" href="/static/css/pages.css">';

/* ---------------------------------------------------------- پوستهٔ پنل --- */

const STUDENT_NAV = [
  { href: '/panel/', label: 'داشبورد', key: 'home', icon: '🏠' },
  { href: '/panel/grades/', label: 'کارنامه و پیشرفت', key: 'grades', icon: '📈' },
  { href: '/panel/exams/', label: 'آزمون‌ها', key: 'exams', icon: '📝' },
  { href: '/panel/report-cards/', label: 'کارنامه‌های بارگذاری‌شده', key: 'report-cards', icon: '📄' },
  { href: '/panel/materials/', label: 'جزوه و فایل درسی', key: 'materials', icon: '📚' },
  { href: '/panel/attendance/', label: 'حضور و غیاب', key: 'attendance', icon: '🗓️' },
  { href: '/panel/contests/', label: 'مسابقات و آثار', key: 'contests', icon: '🏆' },
  { href: '/panel/messages/', label: 'پیام به دبیر', key: 'messages', icon: '✉️' },
  { href: '/self-knowledge/', label: 'خودشناسی و مسیر آینده', key: 'selftest', icon: '🧭' },
];

const TEACHER_NAV = [
  { href: '/teacher/', label: 'داشبورد', key: 'home', icon: '🏠' },
  { href: '/teacher/exams/', label: 'آزمون‌ها', key: 'exams', icon: '📝' },
  { href: '/teacher/attendance/', label: 'حضور و غیاب', key: 'attendance', icon: '🗓️' },
  { href: '/teacher/materials/', label: 'جزوه و فایل', key: 'materials', icon: '📚' },
  { href: '/teacher/messages/', label: 'پیام‌ها', key: 'messages', icon: '✉️' },
];

export function portalShell(opts: {
  settings: SettingsRow;
  user: SessionUser;
  role: 'student' | 'teacher';
  active: string;
  title: string;
  subtitle?: string;
  actions?: Html | string;
  content: Html;
  extraHead?: string;
  extraJs?: string;
  bodyClass?: string;
}): Html {
  const nav = opts.role === 'student' ? STUDENT_NAV : TEACHER_NAV;
  const roleText = opts.role === 'student' ? 'پنل دانش‌آموزی' : 'پنل دبیران';
  const body = html`
${pageHero(opts.title, opts.subtitle || '', roleText, '/')}
<section class="section" style="padding-top:var(--space-5)"><div class="container portal-shell">
  <nav class="portal-nav" aria-label="بخش‌های پنل">
    <div class="portal-nav__user">
      <span class="portal-nav__avatar" aria-hidden="true">${(opts.user.full_name || opts.user.username).trim().charAt(0)}</span>
      <div><strong>${opts.user.full_name || opts.user.username}</strong><small>${roleText}</small></div>
    </div>
    ${each(nav, (item) => html`<a href="${item.href}"${item.key === opts.active ? html` aria-current="page"` : ''}><span aria-hidden="true">${item.icon}</span>${item.label}</a>`)}
    <form method="post" action="/logout"><button class="portal-nav__logout" type="submit">خروج از حساب</button></form>
  </nav>
  <div class="stack">
    ${opts.actions ? html`<div class="panel-head">${opts.actions}</div>` : ''}
    ${opts.content}
  </div>
</div></section>`;

  return layout({
    title: `${opts.title} | ${opts.settings.name}`,
    description: `${roleText} — ${opts.settings.name}`,
    extraHead: PAGES_CSS + (opts.extraHead || ''),
    extraJs: opts.extraJs,
    body,
    settings: opts.settings,
    user: opts.user,
    active: 'panel',
    bodyClass: opts.bodyClass,
  });
}

const empty = (text: string, href?: string, label?: string): Html =>
  html`<div class="empty-state"><span aria-hidden="true">✦</span><p>${text}</p>${href ? html`<a class="link-more" href="${href}">${label || 'اینجا'} ←</a>` : ''}</div>`;

function stat(value: string | number, label: string, note?: string, tone = ''): Html {
  return html`<div class="stat ${tone}"><strong>${faDigits(value)}</strong><span>${label}</span>${note ? html`<small>${note}</small>` : ''}</div>`;
}

/* ====================================================  داشبورد دانش‌آموز === */

export interface StudentHomeData {
  profile: {
    classroom: string | null;
    grade: string | null;
    field: string | null;
    studentNumber: string | null;
  };
  stats: {
    average: number | null;
    attendance: number | null;
    openExams: number;
    unread: number;
    gradedExams: number;
    materials: number;
  };
  announcements: AnnouncementRow[];
  upcomingExams: ExamRow[];
}

export function studentHomePage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  data: StudentHomeData;
  admissionOpen: boolean;
}): Html {
  const s = opts.data.stats;
  const content = html`
    <div class="welcome-banner">
      <div>
        <span class="eyebrow">خوش برگشتی</span>
        <h2>${opts.user.full_name || opts.user.username}</h2>
        <p class="muted">${[opts.data.profile.grade, opts.data.profile.field, opts.data.profile.classroom].filter(Boolean).join(' · ') || 'کلاس هنوز تعیین نشده است — با دفتر مدرسه در تماس باش.'}</p>
      </div>
      <span class="welcome-banner__mark" aria-hidden="true">🎓</span>
    </div>

    <div class="stat-grid">
      ${stat(s.average ?? '—', 'میانگین نمرات', 'از آخرین نمرات', 'stat--gold')}
      ${stat(s.attendance ?? '—', 'درصد حضور', 'در کلاس‌های ثبت‌شده')}
      ${stat(s.openExams, 'آزمون در دسترس', 'اکنون یا به‌زودی')}
      ${stat(s.unread, 'پیام خوانده‌نشده', 'از دبیران')}
    </div>

    <div class="portal-grid">
      <section class="panel-card">
        <div class="panel-head"><h2>کارت‌های سریع</h2></div>
        <div class="action-grid">
          <a class="action-tile" href="/panel/grades/"><span>📈</span><strong>کارنامه من</strong><small>نمرات و نمودار پیشرفت</small></a>
          <a class="action-tile" href="/panel/exams/"><span>📝</span><strong>آزمون‌ها</strong><small>${faDigits(s.openExams)} آزمون در دسترس</small></a>
          <a class="action-tile" href="/panel/materials/"><span>📚</span><strong>جزوه‌ها</strong><small>${faDigits(s.materials)} فایل کلاس</small></a>
          <a class="action-tile" href="/panel/report-cards/"><span>📄</span><strong>کارنامه‌های من</strong><small>فایل‌های بارگذاری‌شدهٔ مدیر</small></a>
          <a class="action-tile" href="/panel/attendance/"><span>🗓️</span><strong>حضور و غیاب</strong><small>وضعیت روزهای کلاس</small></a>
          <a class="action-tile" href="/panel/contests/"><span>🏆</span><strong>مسابقات</strong><small>ارسال اثر برای مدرسه</small></a>
          <a class="action-tile" href="/career/"><span>🧭</span><strong>مسیر آینده</strong><small>رشته، دانشگاه و شغل</small></a>
        </div>
      </section>

      <section class="panel-card">
        <div class="panel-head"><h2>آزمون‌های پیش‌رو</h2><a class="link-more" href="/panel/exams/">همه آزمون‌ها ←</a></div>
        ${opts.data.upcomingExams.length
          ? html`<ul class="timeline-list">${each(opts.data.upcomingExams, (e) => html`<li>
              <span class="timeline-list__dot" aria-hidden="true"></span>
              <div><a href="/panel/exams/${e.id}/">${e.title}</a>
              <small>${e.subject || 'آزمون'} · ${e.exam_mode === 'descriptive' ? 'تشریحی' : 'تستی'} · ${e.duration_minutes ? faDigits(e.duration_minutes) + ' دقیقه' : 'بدون تایمر'}${e.starts_at ? ' · شروع ' + faDateTime(e.starts_at) : ''}</small></div>
            </li>`)}</ul>`
          : empty('آزمونی برای کلاس تو در این بازه ثبت نشده است.', '/panel/exams/', 'بخش آزمون‌ها')}
      </section>
    </div>

    <section class="panel-card">
      <div class="panel-head"><h2>اطلاعیه‌های مدرسه</h2></div>
      ${opts.data.announcements.length
        ? html`<div class="notice-list">${each(opts.data.announcements, (a) => html`<article>
            <div class="article-meta"><span class="badge">اطلاعیه</span><time class="ltr">${faDate(a.created_at)}</time></div>
            <h3>${a.title}</h3><p class="muted">${a.content}</p>
          </article>`)}</div>`
        : empty('اطلاعیهٔ تازه‌ای ثبت نشده است.')}
    </section>

    ${opts.admissionOpen
      ? html`<div class="promo-strip">
          <div><strong>دانش‌آموز تازه‌وارد هستی؟</strong><p class="muted small">با نام و نام کاربری، نتیجهٔ آزمون ورودی خودت را ببین.</p></div>
          <a class="btn btn--dark" href="/admission-result">استعلام نتیجهٔ پذیرش</a>
        </div>`
      : ''}`;

  return portalShell({
    ...opts,
    role: 'student',
    active: 'home',
    title: 'داشبورد من',
    subtitle: 'نمای کلی نمرات، آزمون‌ها و پیام‌های تو',
    content,
  });
}

/* ================================================  کارنامه و نمودار === */

export interface GradeRow {
  subject: string;
  score: number;
  description: string;
  exam_type: string;
  term: string;
  created_at: string;
}

export function studentGradesPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  rows: GradeRow[];
  average: number | null;
}): Html {
  const bySubject = new Map<string, number[]>();
  opts.rows.forEach((r) => {
    const list = bySubject.get(r.subject) || [];
    list.push(Number(r.score));
    bySubject.set(r.subject, list);
  });
  const subjects = [...bySubject.entries()]
    .map(([name, list]) => ({ name, avg: list.reduce((a, b) => a + b, 0) / list.length }))
    .sort((a, b) => b.avg - a.avg);

  // نمودار پیشرفت: میانگین نمرات به ترتیب تاریخ
  const chronological = [...opts.rows].reverse();
  const points = chronological.map((r, i) => ({ x: i, y: Number(r.score) }));
  const chart = svgLine(points, 20);

  const content = html`
    <div class="stat-grid">
      ${stat(opts.average ?? '—', 'میانگین کل', 'از همهٔ نمرات ثبت‌شده', 'stat--gold')}
      ${stat(opts.rows.length, 'نمره ثبت‌شده', 'در کارنامه')}
      ${stat(subjects.length, 'درس', 'دارای نمره')}
      ${stat(subjects.length ? subjects[0].avg.toFixed(1) : '—', 'قوی‌ترین درس', subjects[0]?.name)}
    </div>

    <section class="panel-card">
      <div class="panel-head"><h2>نمودار پیشرفت تحصیلی</h2><span class="badge">روند نمرات</span></div>
      ${opts.rows.length > 2 ? chart : empty('برای رسم نمودار پیشرفت به دست‌کم سه نمره نیاز است.')}
      <p class="form-hint">هر نقطه یک نمرهٔ ثبت‌شده است؛ شیب صعودی یعنی روند رو به بهبود.</p>
    </section>

    <section class="panel-card">
      <h2>میانگین هر درس</h2>
      ${subjects.length
        ? html`<div class="bar-list">${each(subjects, (s) => html`<div class="bar-row">
            <span class="bar-row__label">${s.name}</span>
            <span class="bar-row__track"><i style="width:${Math.max(2, Math.min(100, s.avg * 5))}%"></i></span>
            <strong>${faDigits(s.avg.toFixed(1))}</strong>
          </div>`)}</div>`
        : empty('هنوز نمره‌ای ثبت نشده است.')}
    </section>

    <section class="panel-card">
      <h2>کارنامهٔ کامل</h2>
      ${opts.rows.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>درس</th><th>نمره</th><th>نوع</th><th>ترم</th><th>توضیح</th><th>تاریخ</th></tr></thead>
            <tbody>${each(opts.rows, (r) => html`<tr>
              <td>${r.subject}</td><td class="ltr"><strong>${faDigits(r.score)}</strong></td>
              <td>${r.exam_type || '—'}</td><td>${r.term || '—'}</td>
              <td class="muted">${r.description || '—'}</td><td class="ltr">${faDate(r.created_at)}</td>
            </tr>`)}</tbody>
          </table></div>`
        : empty('کارنامه‌ای برای نمایش وجود ندارد.')}
    </section>`;

  return portalShell({
    ...opts,
    role: 'student',
    active: 'grades',
    title: 'کارنامه و پیشرفت تحصیلی',
    subtitle: 'نمرات، میانگین هر درس و روند پیشرفت تو',
    content,
  });
}

function svgLine(points: { x: number; y: number }[], maxScore = 20): Html {
  const width = 720;
  const height = 240;
  const pad = 30;
  const n = points.length;
  const scaleX = (i: number) => pad + (n <= 1 ? 0 : (i / (n - 1)) * (width - pad * 2));
  const scaleY = (y: number) => height - pad - (Math.max(0, Math.min(maxScore, y)) / maxScore) * (height - pad * 2);
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${scaleX(i).toFixed(1)},${scaleY(p.y).toFixed(1)}`).join(' ');
  const area = `${path} L${scaleX(n - 1).toFixed(1)},${height - pad} L${scaleX(0).toFixed(1)},${height - pad} Z`;
  return html`<div class="chart-wrap"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="نمودار روند نمرات" class="line-chart">
    <defs><linearGradient id="gradeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#D5AB6E" stop-opacity=".45"/><stop offset="100%" stop-color="#D5AB6E" stop-opacity="0"/></linearGradient></defs>
    ${[0, 5, 10, 15, 20].map((v) => html`<line x1="${pad}" x2="${width - pad}" y1="${scaleY(v)}" y2="${scaleY(v)}" class="chart-grid"/><text x="${width - pad + 4}" y="${scaleY(v) + 4}" class="chart-label">${faDigits(v)}</text>`)}
    <path d="${area}" fill="url(#gradeFill)"/>
    <path d="${path}" fill="none" stroke="#0B2A21" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${points.map((p, i) => html`<circle cx="${scaleX(i)}" cy="${scaleY(p.y)}" r="3.5" fill="#D5AB6E" stroke="#0B2A21" stroke-width="1.5"/>`)}
  </svg></div>`;
}

/* ============================================================ آزمون‌ها === */

export function studentExamsPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  open: { exam: ExamRow; attempt: AttemptRow | null }[];
  past: { exam: ExamRow; attempt: AttemptRow }[];
}): Html {
  const content = html`
    <section class="panel-card">
      <div class="panel-head"><h2>آزمون‌های در دسترس</h2><span class="badge">${faDigits(opts.open.length)} آزمون</span></div>
      ${opts.open.length
        ? html`<div class="exam-grid">${each(opts.open, ({ exam, attempt }) => html`<a class="exam-card" href="/panel/exams/${exam.id}/">
            <span class="exam-card__subject">${exam.subject || 'آزمون'}</span>
            <h3>${exam.title}</h3>
            <p class="muted small">${exam.description || 'بدون توضیح'}</p>
            <div class="exam-card__meta">
              <span class="badge">${exam.exam_mode === 'descriptive' ? 'تشریحی' : 'تستی'}</span>
              <span>⏱ ${exam.duration_minutes ? faDigits(exam.duration_minutes) + ' دقیقه' : 'بدون تایمر'}</span>
              <span>🏫 ${exam.classroom || ''}</span>
            </div>
            <span class="exam-card__cta">${attempt ? 'ادامهٔ آزمون' : 'شروع آزمون'} ←</span>
          </a>`)}</div>`
        : empty('در حال حاضر آزمونی برای کلاس تو باز نیست.')}
    </section>

    <section class="panel-card">
      <h2>آزمون‌های گذشته</h2>
      ${opts.past.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>آزمون</th><th>کلاس</th><th>تاریخ ارسال</th><th>وضعیت</th><th>نمره</th><th></th></tr></thead>
            <tbody>${each(opts.past, ({ exam, attempt }) => html`<tr>
              <td>${exam.title}</td><td>${exam.classroom || '—'}</td>
              <td class="ltr">${attempt.submitted_at ? faDate(attempt.submitted_at) : '—'}</td>
              <td>${attempt.status === 'graded' ? html`<span class="badge">تصحیح‌شده</span>` : html`<span class="badge badge--wait">در انتظار تصحیح</span>`}</td>
              <td class="ltr">${attempt.status === 'graded' ? html`<strong>${faDigits(attempt.score)}</strong> از ${faDigits(attempt.max_score)}` : '—'}</td>
              <td><a href="/panel/exams/${exam.id}/result/">مشاهده</a></td>
            </tr>`)}</tbody>
          </table></div>`
        : empty('هنوز آزمونی ارسال نکرده‌ای.')}
    </section>`;

  return portalShell({
    ...opts,
    role: 'student',
    active: 'exams',
    title: 'آزمون‌های آنلاین',
    subtitle: 'آزمون‌های کلاس تو، با تایمر و ثبت خودکار پاسخ‌ها',
    content,
  });
}

/* ---------------------------------------------------------- صفحهٔ آزمون --- */

export interface ExamQuestionView {
  id: number;
  kind: QuestionRow['kind'];
  prompt: string;
  image_key: string;
  options: string[];
  points: number;
}

export function examTakePage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  exam: ExamRow;
  attempt: AttemptRow;
  questions: ExamQuestionView[];
  remainingSeconds: number;
  allowBack: boolean;
}): Html {
  const qCount = opts.questions.length;
  const content = html`
    <div class="exam-runner" data-exam-runner data-exam-id="${opts.exam.id}">
      <div class="exam-runner__bar">
        <div>
          <span class="eyebrow">${opts.exam.subject || 'آزمون'}</span>
          <h2>${opts.exam.title}</h2>
        </div>
        <div class="exam-timer" data-exam-timer="${opts.remainingSeconds}" aria-live="polite">
          <span data-timer-text>${faDigits(Math.floor(opts.remainingSeconds / 60))}:${faDigits(String(opts.remainingSeconds % 60).padStart(2, '0'))}</span>
          <small>زمان باقی‌مانده</small>
        </div>
      </div>
      ${opts.exam.instructions ? html`<p class="alert alert--info">${opts.exam.instructions}</p>` : ''}
      <p class="form-hint">پاسخ‌ها فقط پس از زدن دکمهٔ «ارسال نهایی» ثبت می‌شوند. از صفحه خارج نشو؛ خروج از صفحه ثبت می‌شود.</p>
      <form method="post" action="/panel/exams/${opts.exam.id}/submit" class="exam-form" data-exam-form>
        <input type="hidden" name="attempt" value="${opts.attempt.id}">
        <div class="exam-progress"><span data-exam-progress>${faDigits(1)}</span> از ${faDigits(qCount)} سؤال</div>
        ${each(opts.questions, (q, index) => html`
          <fieldset class="exam-question" data-question-index="${index}"${index === 0 ? '' : html` hidden`}>
            <legend>
              <span class="exam-question__no">${faDigits(index + 1)}</span>
              <span>${q.prompt}</span>
              <span class="badge">${faDigits(q.points)} نمره</span>
            </legend>
            ${q.image_key ? html`<img class="exam-question__image" src="${mediaUrl(q.image_key)}" alt="تصویر صورت سؤال" loading="lazy">` : ''}
            ${q.kind === 'mcq'
              ? html`<div class="exam-options">${each(q.options, (opt, i) => html`<label class="exam-option">
                  <input type="radio" name="q_${q.id}" value="${i}">
                  <span>${opt}</span>
                </label>`)}</div>`
              : html`<textarea name="q_${q.id}" rows="6" placeholder="پاسخ خود را بنویس…" maxlength="8000"></textarea>`}
          </fieldset>`)}
        <div class="exam-nav">
          <button class="btn btn--dark" type="button" data-exam-prev ${opts.allowBack ? '' : 'hidden'}>سؤال قبلی</button>
          <button class="btn btn--dark" type="button" data-exam-next>سؤال بعدی</button>
          <button class="btn btn--primary" type="submit" data-exam-submit>ارسال نهایی آزمون</button>
        </div>
      </form>
    </div>`;

  return portalShell({
    ...opts,
    role: 'student',
    active: 'exams',
    title: 'در حال آزمون',
    subtitle: 'پاسخ‌ها را با دقت وارد کن؛ زمان به‌صورت خودکار محاسبه می‌شود.',
    content,
    bodyClass: 'exam-mode',
    extraJs: '<script src="/static/js/exam.js" defer></script>',
  });
}

export function examResultPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  exam: ExamRow;
  attempt: AttemptRow;
  answers: { question: QuestionRow; answer: string; selected: number | null; awarded: number; feedback: string }[];
}): Html {
  const graded = opts.attempt.status === 'graded';
  const content = html`
    <div class="result-hero ${graded ? 'result-hero--ok' : ''}">
      <span aria-hidden="true">${graded ? '🎉' : '⏳'}</span>
      <h2>${graded ? 'آزمون تصحیح شد' : 'پاسخ‌ها ثبت شد'}</h2>
      ${graded
        ? html`<p class="result-score">${faDigits(opts.attempt.score)} <small>از ${faDigits(opts.attempt.max_score)}</small></p>`
        : html`<p class="muted">پاسخ‌های تشریحی در انتظار تصحیح دبیر است. نمره پس از تصحیح نمایش داده می‌شود.</p>`}
      ${opts.attempt.ai_feedback ? html`<p class="alert alert--info">${opts.attempt.ai_feedback}</p>` : ''}
    </div>
    <section class="panel-card">
      <h2>پاسخ‌ها</h2>
      ${each(opts.answers, (item, i) => html`<article class="answer-review">
        <h3><span>${faDigits(i + 1)}.</span> ${item.question.prompt}</h3>
        <p class="muted">پاسخ تو: ${item.answer || '—'}</p>
        <p class="small">${item.awarded > 0 ? 'نمرهٔ این سؤال: ' + faDigits(item.awarded) : ''} ${item.feedback ? ' · ' + item.feedback : ''}</p>
      </article>`)}
      <div class="form-actions"><a class="btn btn--dark" href="/panel/exams/">بازگشت به آزمون‌ها</a></div>
    </section>`;
  return portalShell({
    ...opts,
    role: 'student',
    active: 'exams',
    title: opts.exam.title,
    content,
  });
}

/* ============================================================== جزوه‌ها === */

export function studentMaterialsPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  items: MaterialRow[];
}): Html {
  const content = html`
    <section class="panel-card">
      <div class="panel-head"><h2>فایل‌ها و جزوه‌های کلاس</h2><span class="badge">${faDigits(opts.items.length)} فایل</span></div>
      ${opts.items.length
        ? html`<div class="file-grid">${each(opts.items, (m) => html`<article class="file-card">
            <span class="file-card__icon" aria-hidden="true">${/pdf$/i.test(m.mime) ? '📄' : /^image/.test(m.mime) ? '🖼️' : '📎'}</span>
            <div>
              <h3>${m.title}</h3>
              <p class="muted small">${m.description || ''}</p>
              <p class="small">${m.subject || 'عمومی'} · ${formatBytes(m.size)} · ${m.teacher_name || ''}</p>
            </div>
            <a class="btn btn--dark" href="/media/${m.file_key}" target="_blank" rel="noopener">دانلود</a>
          </article>`)}</div>`
        : empty('هنوز جزوه‌ای برای کلاس تو بارگذاری نشده است.')}
    </section>`;
  return portalShell({ ...opts, role: 'student', active: 'materials', title: 'جزوه و فایل درسی', subtitle: 'فایل‌هایی که دبیران برای کلاس تو بارگذاری کرده‌اند', content });
}

/* ======================================================== کارنامه‌ها === */

export function studentReportCardsPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  rows: ReportCardRow[];
}): Html {
  const content = html`
    <section class="panel-card">
      <div class="panel-head"><h2>کارنامه‌های بارگذاری‌شده</h2><span class="badge">${faDigits(opts.rows.length)} فایل</span></div>
      <p class="muted small">این فایل‌ها را مدیر مدرسه برای تو بارگذاری کرده است. برای دیدن یا دانلود، روی دکمه بزن.</p>
      ${opts.rows.length
        ? html`<div class="file-grid">${each(opts.rows, (r) => html`<article class="file-card">
            <span class="file-card__icon" aria-hidden="true">${/pdf$/i.test(r.mime) ? '📄' : /^image/.test(r.mime) ? '🖼️' : '📎'}</span>
            <div>
              <h3>${r.title}</h3>
              <p class="small">${[r.term, r.file_name].filter(Boolean).join(' · ')}</p>
              <p class="small muted">${formatBytes(r.size)} · ${faDate(r.created_at)}</p>
            </div>
            <a class="btn btn--dark" href="/media/${r.file_key}" target="_blank" rel="noopener">مشاهده / دانلود</a>
          </article>`)}</div>`
        : empty('هنوز کارنامه‌ای برای تو بارگذاری نشده است.')}
    </section>`;
  return portalShell({
    ...opts,
    role: 'student',
    active: 'report-cards',
    title: 'کارنامه‌های من',
    subtitle: 'فایل‌های کارنامه که مدرسه برایت بارگذاری کرده است',
    content,
  });
}

/* =========================================================== حضور و غیاب === */

export interface AttendanceSummary {
  present: number;
  absent: number;
  late: number;
  excused: number;
  percent: number | null;
}

export function studentAttendancePage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  rows: { date: string; status: string; note: string; classroom: string }[];
  summary: AttendanceSummary;
}): Html {
  const labels: Record<string, string> = { present: 'حاضر', absent: 'غایب', late: 'تأخیر', excused: 'موجه' };
  const content = html`
    <div class="stat-grid">
      ${stat(opts.summary.percent ?? '—', 'درصد حضور', 'در روزهای ثبت‌شده', 'stat--gold')}
      ${stat(opts.summary.present, 'حاضر')}
      ${stat(opts.summary.absent, 'غایب', '', 'stat--danger')}
      ${stat(opts.summary.late + opts.summary.excused, 'تأخیر / موجه')}
    </div>
    <section class="panel-card">
      <h2>ریز حضور و غیاب</h2>
      ${opts.rows.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>تاریخ</th><th>کلاس</th><th>وضعیت</th><th>توضیح</th></tr></thead>
            <tbody>${each(opts.rows, (r) => html`<tr><td class="ltr">${faDate(r.date)}</td><td>${r.classroom}</td>
              <td><span class="status-pill status-pill--${r.status}">${labels[r.status] || r.status}</span></td>
              <td class="muted">${r.note || '—'}</td></tr>`)}</tbody>
          </table></div>`
        : empty('حضور و غیاب تو هنوز ثبت نشده است.')}
    </section>`;
  return portalShell({ ...opts, role: 'student', active: 'attendance', title: 'حضور و غیاب من', subtitle: 'وضعیت حضور در کلاس‌ها', content });
}

/* ============================================================== مسابقات === */

export function studentContestsPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  contests: ContestRow[];
  submissions: ContestSubmissionRow[];
  error?: string;
  ok?: string;
}): Html {
  const content = html`
    ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
    ${opts.ok ? html`<p class="alert alert--ok">${opts.ok}</p>` : ''}
    <section class="panel-card">
      <div class="panel-head"><h2>مسابقات باز</h2><span class="badge">${faDigits(opts.contests.length)}</span></div>
      ${opts.contests.length
        ? html`<div class="exam-grid">${each(opts.contests, (c) => html`<article class="exam-card exam-card--static">
            <span class="exam-card__subject">مسابقه</span>
            <h3>${c.title}</h3>
            <p class="muted small">${c.description}</p>
            <div class="exam-card__meta"><span>⏳ مهلت: ${c.deadline ? faDate(c.deadline) : 'نامشخص'}</span></div>
            <form method="post" action="/panel/contests" enctype="multipart/form-data" class="stack--sm">
              <input type="hidden" name="contest_id" value="${c.id}">
              <div class="field"><label>عنوان اثر</label><input name="title" required maxlength="150"></div>
              <div class="field"><label>توضیح کوتاه</label><textarea name="description" maxlength="1000" style="min-height:4rem"></textarea></div>
              <div class="field"><label>فایل اثر (اختیاری — تا ۲ مگابایت تا اتصال R2)</label><input type="file" name="file" accept="image/*,application/pdf,video/*"></div>
              <button class="btn btn--dark" type="submit">ارسال اثر</button>
            </form>
          </article>`)}</div>`
        : empty('در حال حاضر مسابقه‌ای باز نیست.')}
    </section>

    <section class="panel-card">
      <h2>آثار ارسال‌شدهٔ من</h2>
      ${opts.submissions.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>مسابقه</th><th>عنوان اثر</th><th>تاریخ</th><th>وضعیت</th><th>نظر مدرسه</th><th></th></tr></thead>
            <tbody>${each(opts.submissions, (s) => html`<tr>
              <td>${s.contest_title || '—'}</td><td>${s.title}</td><td class="ltr">${faDate(s.created_at)}</td>
              <td><span class="status-pill status-pill--${s.status}">${s.status === 'approved' ? 'تأییدشده' : s.status === 'rejected' ? 'ردشده' : 'در بررسی'}</span></td>
              <td class="muted">${s.admin_note || '—'}</td>
              <td>${s.file_key ? html`<a href="/media/${s.file_key}" target="_blank" rel="noopener">فایل</a>` : '—'}</td>
            </tr>`)}</tbody>
          </table></div>`
        : empty('هنوز اثری ارسال نکرده‌ای.')}
    </section>`;
  return portalShell({ ...opts, role: 'student', active: 'contests', title: 'مسابقات و آثار من', subtitle: 'اثر خودت را برای مدرسه بفرست و نتیجه را ببین', content });
}

/* ================================================================ پیام‌ها === */

export function studentMessagesPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  teachers: { id: number; full_name: string; subjects: string }[];
  inbox: MessageRow[];
  sent: MessageRow[];
  ok?: string;
  error?: string;
}): Html {
  const content = html`
    ${opts.ok ? html`<p class="alert alert--ok">${opts.ok}</p>` : ''}
    ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
    <section class="panel-card">
      <h2>پیام تازه به یکی از دبیران</h2>
      ${opts.teachers.length
        ? html`<form method="post" action="/panel/messages" class="stack">
            <div class="form-grid form-grid--2">
              <div class="field"><label for="receiver">دبیر</label><select id="receiver" name="receiver_id" required>
                ${each(opts.teachers, (t) => html`<option value="${t.id}">${t.full_name}${t.subjects ? ' — ' + t.subjects : ''}</option>`)}
              </select></div>
              <div class="field"><label for="subject">موضوع</label><input id="subject" name="subject" maxlength="150" placeholder="مثلاً سؤال دربارهٔ آزمون"></div>
            </div>
            <div class="field"><label for="body">متن پیام</label><textarea id="body" name="body" required maxlength="4000"></textarea></div>
            <div class="form-actions"><button class="btn btn--dark" type="submit">ارسال پیام</button></div>
          </form>`
        : empty('دبیری برای کلاس تو ثبت نشده است؛ با دفتر مدرسه تماس بگیر.')}
    </section>
    <section class="panel-card">
      <h2>صندوق دریافت</h2>
      ${opts.inbox.length
        ? html`<div class="message-list">${each(opts.inbox, (m) => html`<article class="message-item${m.is_read ? '' : ' message-item--new'}">
            <div class="message-item__head"><strong>${m.sender_name || 'دبیر'}</strong><time class="ltr">${faDate(m.created_at)}</time></div>
            <h3>${m.subject || 'بدون موضوع'}</h3><p>${m.body}</p>
          </article>`)}</div>`
        : empty('پیامی دریافت نکرده‌ای.')}
    </section>
    <section class="panel-card">
      <h2>پیام‌های ارسالی من</h2>
      ${opts.sent.length
        ? html`<div class="message-list">${each(opts.sent, (m) => html`<article class="message-item">
            <div class="message-item__head"><strong>به ${m.receiver_name || 'دبیر'}</strong><time class="ltr">${faDate(m.created_at)}</time></div>
            <h3>${m.subject || 'بدون موضوع'}</h3><p>${m.body}</p>
          </article>`)}</div>`
        : empty('هنوز پیامی نفرستاده‌ای.')}
    </section>`;
  return portalShell({ ...opts, role: 'student', active: 'messages', title: 'پیام به دبیران', subtitle: 'سؤال یا درخواستت را مستقیم با دبیر در میان بگذار', content });
}

/* ============================================== داشبورد و پنل دبیر === */

export interface TeacherHomeData {
  classrooms: ClassroomRow[];
  subjects: SubjectRow[];
  stats: { exams: number; submissions: number; unread: number; materials: number; students: number };
  exams: ExamRow[];
  unread: MessageRow[];
}

export function teacherHomePage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  data: TeacherHomeData;
  uploadLimit: number;
}): Html {
  const d = opts.data;
  const content = html`
    <div class="welcome-banner">
      <div>
        <span class="eyebrow">پنل دبیر</span>
        <h2>${opts.user.full_name || opts.user.username}</h2>
        <p class="muted">${d.classrooms.map((c) => c.name).join('، ') || 'کلاسی به تو اختصاص داده نشده است.'}</p>
      </div>
      <span class="welcome-banner__mark" aria-hidden="true">🧑‍🏫</span>
    </div>
    <div class="stat-grid">
      ${stat(d.stats.students, 'دانش‌آموز', 'در کلاس‌های تو', 'stat--gold')}
      ${stat(d.stats.exams, 'آزمون', 'ساخته‌شده')}
      ${stat(d.stats.submissions, 'پاسخ در انتظار', 'برای تصحیح')}
      ${stat(d.stats.unread, 'پیام تازه', 'از دانش‌آموزان')}
    </div>
    <div class="portal-grid">
      <section class="panel-card">
        <div class="panel-head"><h2>میان‌بُرها</h2></div>
        <div class="action-grid">
          <a class="action-tile" href="/teacher/exams/new"><span>➕</span><strong>طراحی آزمون</strong><small>چهارگزینه‌ای، تشریحی و تصویری</small></a>
          <a class="action-tile" href="/teacher/attendance/"><span>🗓️</span><strong>ثبت حضور و غیاب</strong><small>برای کلاس امروز</small></a>
          <a class="action-tile" href="/teacher/materials/"><span>📚</span><strong>بارگذاری جزوه</strong><small>سقف ${faDigits(opts.uploadLimit)} مگابایت</small></a>
          <a class="action-tile" href="/teacher/messages/"><span>✉️</span><strong>پیام‌ها</strong><small>${faDigits(d.stats.unread)} خوانده‌نشده</small></a>
        </div>
      </section>
      <section class="panel-card">
        <div class="panel-head"><h2>آزمون‌های اخیر</h2><a class="link-more" href="/teacher/exams/">همه ←</a></div>
        ${d.exams.length
          ? html`<ul class="timeline-list">${each(d.exams, (e) => html`<li><span class="timeline-list__dot"></span>
              <div><a href="/teacher/exams/${e.id}">${e.title}</a><small>${e.classroom || ''} · ${e.status === 'published' ? 'منتشرشده' : e.status === 'closed' ? 'بسته' : 'پیش‌نویس'}</small></div></li>`)}</ul>`
          : empty('هنوز آزمونی نساخته‌ای.', '/teacher/exams/new', 'طراحی آزمون')}
      </section>
    </div>
    <section class="panel-card">
      <div class="panel-head"><h2>کلاس‌ها و درس‌های من</h2><span class="badge">${faDigits(d.classrooms.length)} کلاس</span></div>
      <div class="chip-row">${each(d.classrooms, (c) => html`<span class="chip chip--static">${c.name}</span>`)}</div>
      <div class="chip-row">${each(d.subjects, (s) => html`<span class="chip chip--static chip--soft">${s.name}</span>`)}</div>
    </section>`;
  return portalShell({ ...opts, role: 'teacher', active: 'home', title: 'داشبورد دبیر', subtitle: 'کلاس‌ها، آزمون‌ها و کارهای امروز', content });
}

/* ---------------------------------------------------------- آزمون‌های دبیر --- */

export function teacherExamsPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  exams: ExamRow[];
  classrooms: ClassroomRow[];
  subjects: SubjectRow[];
}): Html {
  const content = html`
    <section class="panel-card">
      <div class="panel-head"><h2>آزمون‌های من</h2><a class="btn btn--dark" href="/teacher/exams/new">طراحی آزمون تازه</a></div>
      ${opts.exams.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>عنوان</th><th>کلاس</th><th>درس</th><th>زمان</th><th>وضعیت</th><th>پاسخ‌ها</th><th>عملیات</th></tr></thead>
            <tbody>${each(opts.exams, (e) => html`<tr>
              <td>${e.title}</td><td>${e.classroom || '—'}</td><td>${e.subject || '—'}</td>
              <td class="ltr">${faDigits(e.duration_minutes)} دقیقه${e.starts_at ? html`<div class="small muted">${faDateTime(e.starts_at)}</div>` : ''}</td>
              <td><span class="status-pill status-pill--${e.status}">${e.status === 'published' ? 'منتشرشده' : e.status === 'closed' ? 'بسته' : 'پیش‌نویس'}</span></td>
              <td><a href="/teacher/exams/${e.id}/grading">${faDigits((e as ExamRow & { attempt_count?: number }).attempt_count || 0)} پاسخ</a></td>
              <td><div class="form-actions"><a href="/teacher/exams/${e.id}">ویرایش</a>
                <form class="inline-form" method="post" action="/teacher/exams/${e.id}/delete" onsubmit="return confirm('این آزمون و پاسخ‌هایش حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>
              </div></td>
            </tr>`)}</tbody>
          </table></div>`
        : empty('هنوز آزمونی نساخته‌ای.')}
    </section>
    <section class="panel-card">
      <h2>راهنمای سریع طراحی آزمون</h2>
      <ol class="guide-steps">
        <li><strong>۱. مشخصات آزمون:</strong> عنوان، کلاس هدف، درس، مدت و بازهٔ برگزاری را تعیین کن.</li>
        <li><strong>۲. سؤال‌ها:</strong> چهارگزینه‌ای (با پاسخ درست)، تشریحی/کوتاه‌پاسخ (با کلید تصحیح) یا تصویری اضافه کن.</li>
        <li><strong>۳. انتشار:</strong> آزمون فقط برای دانش‌آموزان کلاس انتخاب‌شده نمایش داده می‌شود.</li>
        <li><strong>۴. تصحیح:</strong> سؤالات چهارگزینه‌ای خودکار و تشریحی با کمک «دستیار هوشمند» و بازبینی خودت نمره می‌گیرند.</li>
      </ol>
    </section>`;
  return portalShell({ ...opts, role: 'teacher', active: 'exams', title: 'آزمون‌های من', subtitle: 'ساخت، ویرایش و تصحیح آزمون‌های کلاس', content });
}

export function teacherExamFormPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  exam?: ExamRow;
  classrooms: ClassroomRow[];
  subjects: SubjectRow[];
  error?: string;
}): Html {
  const e = opts.exam;
  const content = html`
    <form method="post" action="${e ? `/teacher/exams/${e.id}` : '/teacher/exams'}" class="panel-card stack">
      <h2>${e ? 'ویرایش مشخصات آزمون' : 'آزمون تازه'}</h2>
      ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
      <div class="field"><label for="title">عنوان آزمون</label><input id="title" name="title" required maxlength="200" value="${e?.title || ''}"></div>
      <div class="field"><label for="description">توضیح کوتاه</label><textarea id="description" name="description" maxlength="1000" style="min-height:4rem">${e?.description || ''}</textarea></div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="classroom_id">کلاس هدف</label><select id="classroom_id" name="classroom_id" required>
          ${each(opts.classrooms, (c) => html`<option value="${c.id}"${e?.classroom_id === c.id ? html` selected` : ''}>${c.name}</option>`)}
        </select></div>
        <div class="field"><label for="subject_id">درس</label><select id="subject_id" name="subject_id">
          <option value="">— بدون درس —</option>
          ${each(opts.subjects, (s) => html`<option value="${s.id}"${e?.subject_id === s.id ? html` selected` : ''}>${s.name}</option>`)}
        </select></div>
      </div>
      <div class="field"><label for="exam_mode">نوع آزمون</label><select id="exam_mode" name="exam_mode">
          <option value="mcq"${!e || e.exam_mode !== 'descriptive' ? html` selected` : ''}>تستی (چهارگزینه‌ای)</option>
          <option value="descriptive"${e?.exam_mode === 'descriptive' ? html` selected` : ''}>تشریحی (دانش‌آموز پاسخ را تایپ می‌کند)</option>
        </select><span class="form-hint">در آزمون تشریحی، پاسخ‌ها متنی‌اند و بعد از ارسال در بخش تصحیح نمره می‌گیرند.</span></div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="duration_minutes">مدت آزمون (دقیقه)</label><input id="duration_minutes" name="duration_minutes" type="number" min="1" max="300" value="${e?.duration_minutes ?? 30}"></div>
        <div class="field"><label for="starts_at">شروع (شمسی، به وقت تهران)</label><input id="starts_at" name="starts_at" inputmode="numeric" placeholder="۱۴۰۴/۱۰/۱۲ ۰۸:۳۰" value="${faInputDateTime(e?.starts_at || '')}"><span class="form-hint">اگر خالی بماند، آزمون از لحظهٔ انتشار باز است.</span></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="ends_at">پایان (شمسی، به وقت تهران)</label><input id="ends_at" name="ends_at" inputmode="numeric" placeholder="۱۴۰۴/۱۰/۱۲ ۱۲:۰۰" value="${faInputDateTime(e?.ends_at || '')}"><span class="form-hint">تا این تاریخ و ساعت، دانش‌آموزان می‌توانند آزمون را شروع کنند.</span></div>
        <div class="field"><label for="status">وضعیت</label><select id="status" name="status">
          <option value="draft"${e?.status === 'draft' ? html` selected` : ''}>پیش‌نویس</option>
          <option value="published"${e?.status === 'published' ? html` selected` : ''}>منتشرشده (برای کلاس)</option>
          <option value="closed"${e?.status === 'closed' ? html` selected` : ''}>بسته</option>
        </select></div>
      </div>
      <div class="field"><label for="instructions">راهنمای آزمون برای دانش‌آموز</label><textarea id="instructions" name="instructions" maxlength="2000" style="min-height:4rem">${e?.instructions || ''}</textarea></div>
      <div class="check-grid">
        <label class="checkbox-row"><input type="checkbox" name="allow_back" ${!e || e.allow_back ? html` checked` : ''}> امکان بازگشت به سؤال قبلی</label>
        <label class="checkbox-row"><input type="checkbox" name="shuffle_questions" ${e?.shuffle_questions ? html` checked` : ''}> نمایش تصادفی ترتیب سؤال‌ها</label>
        <label class="checkbox-row"><input type="checkbox" name="show_result" ${!e || e.show_result ? html` checked` : ''}> نمایش نمرهٔ آزمون چهارگزینه‌ای در پایان</label>
      </div>
      <div class="form-actions"><button class="btn btn--dark" type="submit">${e ? 'ذخیرهٔ مشخصات' : 'ساخت آزمون و افزودن سؤال'}</button><a class="link-more" href="/teacher/exams/">انصراف</a></div>
    </form>
    ${e ? examQuestionsEditor(e) : ''}`;
  return portalShell({ ...opts, role: 'teacher', active: 'exams', title: e ? e.title : 'طراحی آزمون', content });
}

function examQuestionsEditor(exam: ExamRow): Html {
  return html`<section class="panel-card">
    <div class="panel-head"><h2>سؤال‌های آزمون</h2><a class="btn btn--dark" href="/teacher/exams/${exam.id}/grading">پاسخ‌ها و تصحیح</a></div>
    <p class="muted small">برای افزودن سؤال، فرم پایین را پر کن. سؤال چهارگزینه‌ای: گزینه‌ها و پاسخ درست. سؤال تشریحی: کلید/نمونهٔ پاسخ برای کمک به تصحیح.</p>
  </section>
  <form class="panel-card stack" method="post" action="/teacher/exams/${exam.id}/questions" enctype="multipart/form-data">
    <h2>افزودن سؤال</h2>
    <div class="form-grid form-grid--2">
      <div class="field"><label>نوع سؤال</label><select name="kind">
        ${exam.exam_mode === 'descriptive'
          ? html`<option value="essay">تشریحی</option><option value="short">کوتاه‌پاسخ</option><option value="image">تصویری (پاسخ تشریحی)</option>`
          : html`<option value="mcq">چهارگزینه‌ای</option><option value="image">تصویری (پاسخ تشریحی)</option>`}
      </select><span class="form-hint">${exam.exam_mode === 'descriptive' ? 'در آزمون تشریحی، دانش‌آموز پاسخ را تایپ می‌کند؛ گزینه‌ها لازم نیست.' : 'پاسخ درست را از بین گزینه‌ها انتخاب کن.'}</span></div>
      <div class="field"><label>نمره</label><input name="points" type="number" min="0.25" step="0.25" value="1"></div>
    </div>
    <div class="field"><label>متن سؤال</label><textarea name="prompt" required maxlength="3000" style="min-height:4rem"></textarea></div>
    <div class="form-grid form-grid--2">
      <div class="field"><label>گزینه ۱</label><input name="opt1" maxlength="300"></div>
      <div class="field"><label>گزینه ۲</label><input name="opt2" maxlength="300"></div>
      <div class="field"><label>گزینه ۳</label><input name="opt3" maxlength="300"></div>
      <div class="field"><label>گزینه ۴</label><input name="opt4" maxlength="300"></div>
    </div>
    <div class="form-grid form-grid--2">
      <div class="field"><label>شمارهٔ گزینهٔ درست (۱ تا ۴)</label><input name="correct_option" type="number" min="1" max="4"></div>
      <div class="field"><label>تصویر صورت سؤال (اختیاری)</label><input type="file" name="image" accept="image/*"><span class="form-hint">برای سؤال تصویری یا وقتی صورت سؤال عکس دارد.</span></div>
    </div>
    <div class="field"><label>پاسخ نمونه / کلید تصحیح (برای تشریحی)</label><textarea name="correct_answer" maxlength="3000" style="min-height:3rem"></textarea></div>
    <div class="form-actions"><button class="btn btn--dark" type="submit">افزودن سؤال</button></div>
  </form>`;
}

export function examQuestionsList(opts: {
  settings: SettingsRow;
  user: SessionUser;
  exam: ExamRow;
  questions: QuestionRow[];
}): Html {
  const content = html`
    <section class="panel-card">
      <div class="panel-head"><h2>سؤال‌های ثبت‌شده</h2><span class="badge">${faDigits(opts.questions.length)} سؤال</span></div>
      ${opts.questions.length
        ? each(opts.questions, (q, i) => {
            const options: string[] = JSON.parse(q.options_json || '[]');
            return html`<article class="question-item">
              <div class="question-item__head">
                <strong>${faDigits(i + 1)}. ${q.prompt}</strong>
                <div class="form-actions"><span class="badge">${faDigits(q.points)} نمره</span>
                  <form class="inline-form" method="post" action="/teacher/exams/${opts.exam.id}/questions/${q.id}/delete" onsubmit="return confirm('این سؤال حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>
                </div>
              </div>
              ${q.image_key ? html`<img class="thumb" src="${mediaUrl(q.image_key)}" alt="" loading="lazy">` : ''}
              ${options.length ? html`<ol class="options-preview">${each(options, (o, idx) => html`<li class="${idx === q.correct_option ? 'is-correct' : ''}">${o}</li>`)}</ol>` : ''}
              ${q.correct_answer ? html`<p class="form-hint">کلید: ${q.correct_answer}</p>` : ''}
            </article>`;
          })
        : empty('هنوز سؤالی اضافه نشده است.')}
      <div class="form-actions"><a class="btn btn--dark" href="/teacher/exams/${opts.exam.id}">افزودن سؤال دیگر</a><a class="btn btn--dark" href="/teacher/exams/${opts.exam.id}/grading">مشاهدهٔ پاسخ‌ها</a></div>
    </section>`;
  return portalShell({ ...opts, role: 'teacher', active: 'exams', title: opts.exam.title, subtitle: 'سؤال‌ها و تنظیمات آزمون', content });
}

/* --------------------------------------------------------------- تصحیح --- */

export function teacherGradingList(opts: {
  settings: SettingsRow;
  user: SessionUser;
  exam: ExamRow;
  attempts: AttemptRow[];
}): Html {
  const content = html`
    <section class="panel-card">
      <div class="panel-head"><h2>پاسخ‌های دریافتی</h2><a class="link-more" href="/teacher/exams/${opts.exam.id}">ویرایش آزمون ←</a></div>
      ${opts.attempts.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>دانش‌آموز</th><th>شماره</th><th>ارسال</th><th>خروج از صفحه</th><th>وضعیت</th><th>نمره</th><th></th></tr></thead>
            <tbody>${each(opts.attempts, (a) => html`<tr>
              <td>${a.full_name || '—'}</td><td class="ltr">${a.student_number || '—'}</td>
              <td class="ltr">${a.submitted_at ? faDate(a.submitted_at) : '—'}</td>
              <td class="ltr">${faDigits(a.focus_lost)}</td>
              <td><span class="status-pill status-pill--${a.status}">${a.status === 'graded' ? 'تصحیح‌شده' : a.status === 'submitted' ? 'در انتظار' : 'در حال آزمون'}</span></td>
              <td class="ltr">${faDigits(a.score)} / ${faDigits(a.max_score)}</td>
              <td><a href="/teacher/grading/${a.id}">تصحیح و بازبینی</a></td>
            </tr>`)}</tbody>
          </table></div>`
        : empty('هنوز پاسخی دریافت نشده است.')}
    </section>`;
  return portalShell({ ...opts, role: 'teacher', active: 'exams', title: 'تصحیح آزمون', subtitle: opts.exam.title, content });
}

export function teacherGradingPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  exam: ExamRow;
  attempt: AttemptRow;
  items: { question: QuestionRow; answer: string; selected: number | null; awarded: number; feedback: string }[];
  aiEnabled: boolean;
  ok?: string;
}): Html {
  const content = html`
    ${opts.ok ? html`<p class="alert alert--ok">${opts.ok}</p>` : ''}
    <section class="panel-card">
      <div class="panel-head">
        <div><h2>${opts.attempt.full_name || 'دانش‌آموز'}</h2><p class="muted small">ارسال: ${opts.attempt.submitted_at ? faDate(opts.attempt.submitted_at) : '—'} · خروج از صفحه: ${faDigits(opts.attempt.focus_lost)} بار</p></div>
        <div class="result-score result-score--sm">${faDigits(opts.attempt.score)} <small>/ ${faDigits(opts.attempt.max_score)}</small></div>
      </div>
      <form method="post" action="/teacher/grading/${opts.attempt.id}/ai" class="form-actions">
        <button class="btn btn--dark" type="submit">${opts.aiEnabled ? '🤖 کمک هوش مصنوعی در تصحیح' : '🤖 ارزیابی خودکار محلی'}</button>
        <span class="form-hint">${opts.aiEnabled ? 'با کلید هوش مصنوعی فعال؛ پیشنهاد نمره و بازخورد را می‌توانی اصلاح کنی.' : 'بدون کلید بیرونی، با کلید تصحیح و تحلیل پاسخ ارزیابی می‌شود.'}</span>
      </form>
      ${opts.attempt.ai_feedback ? html`<p class="alert alert--info">${opts.attempt.ai_feedback}</p>` : ''}
    </section>

    <form method="post" action="/teacher/grading/${opts.attempt.id}" class="panel-card stack">
      <h2>نمره‌دهی سؤال‌ها</h2>
      ${each(opts.items, (item, i) => html`<article class="grading-item">
        <div class="grading-item__head">
          <h3>${faDigits(i + 1)}. ${item.question.prompt}</h3>
          <span class="badge">حداکثر ${faDigits(item.question.points)}</span>
        </div>
        ${item.question.image_key ? html`<img class="thumb" src="${mediaUrl(item.question.image_key)}" alt="" loading="lazy">` : ''}
        <div class="grading-item__answer"><strong>پاسخ دانش‌آموز:</strong><p>${item.answer || '—'}</p></div>
        ${item.question.correct_answer ? html`<p class="form-hint">کلید/نمونهٔ پاسخ: ${item.question.correct_answer}</p>` : ''}
        <div class="form-grid form-grid--2">
          <div class="field"><label>نمرهٔ این سؤال</label><input type="number" name="points_${item.question.id}" min="0" max="${item.question.points}" step="0.25" value="${item.awarded}"></div>
          <div class="field"><label>بازخورد برای دانش‌آموز</label><input name="feedback_${item.question.id}" maxlength="500" value="${item.feedback}"></div>
        </div>
      </article>`)}
      <div class="form-actions"><button class="btn btn--primary" type="submit">ذخیره و نهایی‌کردن نمره</button></div>
    </form>`;
  return portalShell({ ...opts, role: 'teacher', active: 'exams', title: 'تصحیح پاسخ', subtitle: opts.exam.title, content });
}

/* ---------------------------------------------------------- حضور و غیاب دبیر --- */

export function teacherAttendancePage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  classrooms: ClassroomRow[];
  selected: ClassroomRow | null;
  date: string;
  students: { id: number; full_name: string; student_number: string | null; status: string; note: string }[];
  saved?: boolean;
  error?: string;
}): Html {
  const statuses = [
    { key: 'present', label: 'حاضر' },
    { key: 'absent', label: 'غایب' },
    { key: 'late', label: 'تأخیر' },
    { key: 'excused', label: 'موجه' },
  ];
  const content = html`
    ${opts.saved ? html`<p class="alert alert--ok">حضور و غیاب ذخیره شد.</p>` : ''}
    ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
    <section class="panel-card">
      <h2>انتخاب کلاس و تاریخ</h2>
      <form method="get" action="/teacher/attendance/" class="form-grid form-grid--2">
        <div class="field"><label for="class">کلاس</label><select id="class" name="class">
          ${each(opts.classrooms, (c) => html`<option value="${c.id}"${opts.selected?.id === c.id ? html` selected` : ''}>${c.name}</option>`)}
        </select></div>
        <div class="field"><label for="date">تاریخ (شمسی)</label><input id="date" name="date" inputmode="numeric" placeholder="۱۴۰۴/۱۰/۱۲" value="${faInputDate(opts.date)}"></div>
        <div class="form-actions"><button class="btn btn--dark" type="submit">نمایش فهرست</button></div>
      </form>
    </section>
    ${opts.selected
      ? html`<form method="post" action="/teacher/attendance" class="panel-card stack">
          <input type="hidden" name="classroom_id" value="${opts.selected.id}">
          <input type="hidden" name="date" value="${opts.date}">
          <div class="panel-head"><h2>${opts.selected.name} — ${faDate(opts.date)}</h2><span class="badge">${faDigits(opts.students.length)} دانش‌آموز</span></div>
          ${opts.students.length
            ? html`<div class="table-wrap"><table class="data-table attendance-table">
                <thead><tr><th>دانش‌آموز</th><th>شماره</th>${each(statuses, (s) => html`<th>${s.label}</th>`)}<th>توضیح</th></tr></thead>
                <tbody>${each(opts.students, (st) => html`<tr>
                  <td>${st.full_name}</td><td class="ltr">${st.student_number || '—'}</td>
                  ${each(statuses, (s) => html`<td><label class="radio-dot"><input type="radio" name="status_${st.id}" value="${s.key}"${(st.status || 'present') === s.key ? html` checked` : ''}><span>${s.label}</span></label></td>`)}
                  <td><input class="input-inline" name="note_${st.id}" maxlength="150" value="${st.note || ''}" placeholder="اختیاری"></td>
                </tr>`)}</tbody>
              </table></div>
              <div class="form-actions"><button class="btn btn--primary" type="submit">ذخیرهٔ حضور و غیاب</button></div>`
            : empty('دانش‌آموزی در این کلاس ثبت نشده است.')}
        </form>`
      : empty('کلاسی به تو اختصاص داده نشده است.')}`;
  return portalShell({ ...opts, role: 'teacher', active: 'attendance', title: 'حضور و غیاب', subtitle: 'ثبت سریع حضور دانش‌آموزان کلاس خودت', content });
}

/* ------------------------------------------------------------- جزوهٔ دبیر --- */

export function teacherMaterialsPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  items: MaterialRow[];
  classrooms: ClassroomRow[];
  subjects: SubjectRow[];
  limitMb: number;
  ok?: string;
  error?: string;
}): Html {
  const content = html`
    ${opts.ok ? html`<p class="alert alert--ok">${opts.ok}</p>` : ''}
    ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
    <form class="panel-card stack" method="post" action="/teacher/materials" enctype="multipart/form-data">
      <h2>بارگذاری جزوه یا فایل</h2>
      <p class="form-hint">سقف مجاز تو: ${faDigits(opts.limitMb)} مگابایت. مدیر می‌تواند این سقف را برایت بیشتر کند.</p>
      <div class="field"><label for="m-title">عنوان</label><input id="m-title" name="title" required maxlength="200"></div>
      <div class="field"><label for="m-description">توضیح</label><textarea id="m-description" name="description" maxlength="1000" style="min-height:3rem"></textarea></div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="m-class">کلاس</label><select id="m-class" name="classroom_id">
          ${each(opts.classrooms, (c) => html`<option value="${c.id}">${c.name}</option>`)}
        </select></div>
        <div class="field"><label for="m-subject">درس</label><select id="m-subject" name="subject_id"><option value="">—</option>
          ${each(opts.subjects, (s) => html`<option value="${s.id}">${s.name}</option>`)}
        </select></div>
      </div>
      <div class="field"><label for="m-file">فایل (PDF، تصویر، ویدیو کوتاه، …)</label><input id="m-file" name="file" type="file" required></div>
      <div class="form-actions"><button class="btn btn--dark" type="submit">بارگذاری</button></div>
    </form>
    <section class="panel-card">
      <h2>فایل‌های من</h2>
      ${opts.items.length
        ? html`<div class="file-grid">${each(opts.items, (m) => html`<article class="file-card">
            <span class="file-card__icon">📎</span>
            <div><h3>${m.title}</h3><p class="small">${m.classroom || 'همه'} · ${formatBytes(m.size)} · ${faDate(m.created_at)}</p></div>
            <div class="form-actions"><a href="/media/${m.file_key}" target="_blank" rel="noopener">دانلود</a>
              <form class="inline-form" method="post" action="/teacher/materials/${m.id}/delete" onsubmit="return confirm('این فایل حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>
            </div>
          </article>`)}</div>`
        : empty('هنوز فایلی بارگذاری نکرده‌ای.')}
    </section>`;
  return portalShell({ ...opts, role: 'teacher', active: 'materials', title: 'جزوه و فایل درسی', subtitle: 'بارگذاری فایل برای دانش‌آموزان کلاس', content });
}

/* ------------------------------------------------------------ پیام دبیر --- */

export function teacherMessagesPage(opts: {
  settings: SettingsRow;
  user: SessionUser;
  inbox: MessageRow[];
  sent: MessageRow[];
  ok?: string;
  error?: string;
}): Html {
  const content = html`
    ${opts.ok ? html`<p class="alert alert--ok">${opts.ok}</p>` : ''}
    ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
    <section class="panel-card">
      <h2>پیام‌های دریافتی</h2>
      ${opts.inbox.length
        ? html`<div class="message-list">${each(opts.inbox, (m) => html`<article class="message-item${m.is_read ? '' : ' message-item--new'}">
            <div class="message-item__head"><strong>${m.sender_name || 'دانش‌آموز'}</strong><time class="ltr">${faDate(m.created_at)}</time></div>
            <h3>${m.subject || 'بدون موضوع'}</h3><p>${m.body}</p>
            <form method="post" action="/teacher/messages" class="stack--sm reply-form">
              <input type="hidden" name="receiver_id" value="${m.sender_id}">
              <input type="hidden" name="reply_to" value="${m.id}">
              <textarea name="body" required rows="2" maxlength="4000" placeholder="پاسخ…"></textarea>
              <button class="btn btn--dark" type="submit">ارسال پاسخ</button>
            </form>
          </article>`)}</div>`
        : empty('پیامی دریافت نکرده‌ای.')}
    </section>
    <section class="panel-card">
      <h2>پیام‌های ارسالی</h2>
      ${opts.sent.length
        ? html`<div class="message-list">${each(opts.sent, (m) => html`<article class="message-item">
            <div class="message-item__head"><strong>به ${m.receiver_name || 'دانش‌آموز'}</strong><time class="ltr">${faDate(m.created_at)}</time></div>
            <h3>${m.subject || 'بدون موضوع'}</h3><p>${m.body}</p>
          </article>`)}</div>`
        : empty('هنوز پیامی نفرستاده‌ای.')}
    </section>`;
  return portalShell({ ...opts, role: 'teacher', active: 'messages', title: 'پیام‌های من', subtitle: 'گفت‌وگو با دانش‌آموزان', content });
}

/* ==================================================== آزمون خودشناسی === */

export function selfTestPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  result?: SelfTestResult;
  answers?: number[];
  saved?: boolean;
}): Html {
  const body = opts.result
    ? html`
<section class="section"><div class="container narrow">
  <div class="self-result">
    <span class="eyebrow">نتیجهٔ آزمون خودشناسی</span>
    <h1>${opts.result.headline}</h1>
    ${each(opts.result.paragraphs, (p) => html`<p>${p}</p>`)}
    ${opts.saved ? html`<p class="alert alert--ok">نتیجه در پنل تو ذخیره شد.</p>` : ''}
    <div class="score-grid">${each(opts.result.top, (dim) => {
      const key = dim as Dimension;
      return html`<div class="score-card"><span>${DIMENSIONS[key].icon}</span><strong>${faDigits(opts.result!.scores[key].percent)}٪</strong><h3>${DIMENSIONS[key].title}</h3><p>${DIMENSIONS[key].summary}</p></div>`;
    })}</div>
    <div class="portal-grid">
      <div class="panel-card"><h2>رشته‌های پیشنهادی</h2><div class="chip-row">${each(opts.result.majors, (m) => html`<span class="chip chip--static">${m}</span>`)}</div>
        <h2 style="margin-top:1rem">مسیرهای شغلی</h2><div class="chip-row">${each(opts.result.jobs, (j) => html`<span class="chip chip--static chip--soft">${j}</span>`)}</div></div>
      <div class="panel-card"><h2>پیشنهادهای مطالعه</h2><ul class="tip-list">${each(opts.result.studyTips, (t) => html`<li>${t}</li>`)}</ul></div>
    </div>
    <div class="form-actions" style="margin-top:1rem">
      <a class="btn btn--dark" href="/career/">دیدن راهنمای کامل مسیر آینده</a>
      <a class="btn btn--dark" href="/self-knowledge/?again=1">آزمون دوباره</a>
      ${opts.user ? html`<a class="btn btn--dark" href="/panel/">بازگشت به پنل</a>` : ''}
    </div>
  </div>
</div></section>`
    : html`
<section class="section"><div class="container narrow">
  <div class="panel-card self-intro">
    <span class="eyebrow">۳۰ پرسش · حدود ۵ دقیقه</span>
    <h1>خودت را بهتر بشناس</h1>
    <p class="muted">این آزمون بر پایهٔ مدل علاقه‌های شغلی هلند و هوش‌های چندگانه طراحی شده است. صادقانه پاسخ بده تا تحلیل دقیق‌تری از استعدادها، رشته‌های پیشنهادی و مسیر شغلی‌ات بگیری.</p>
    <form method="post" action="/self-knowledge/" class="self-form">
      ${each(SELF_TEST_QUESTIONS, (q, i) => html`<fieldset class="self-q">
        <legend><span>${faDigits(i + 1)}</span> ${q.text}</legend>
        <div class="scale">${each(SELF_TEST_SCALE, (label, idx) => html`<label><input type="radio" name="q${i + 1}" value="${idx + 1}"${idx === 2 ? html` checked` : ''} required><span>${label}</span></label>`)}</div>
      </fieldset>`)}
      <div class="form-actions"><button class="btn btn--primary" type="submit">دیدن تحلیل من</button></div>
    </form>
  </div>
</div></section>`;

  return layout({
    title: 'آزمون خودشناسی و مسیر آینده | ' + opts.settings.name,
    description: 'آزمون خودشناسی ۳۰ سؤالی برای شناخت علاقه‌ها، استعدادها و انتخاب مسیر تحصیلی و شغلی.',
    extraHead: PAGES_CSS,
    body,
    settings: opts.settings,
    user: opts.user,
    active: 'career',
  });
}

/* ==================================================== نتیجهٔ پذیرش === */

export function admissionResultPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  result?: {
    full_name: string;
    username: string;
    status: 'accepted' | 'rejected' | 'waiting';
    exam_score: number;
    note: string;
    classroom: string | null;
  };
  values?: { username: string };
  error?: string;
  open: boolean;
}): Html {
  const body = html`
${pageHero('استعلام نتیجهٔ پذیرش', 'دانش‌آموزان تازه‌وارد با نام کاربری و رمز عبوری که مدرسه به آن‌ها داده است، نتیجهٔ آزمون ورودی را می‌بینند.', 'پذیرش', '/')}
<section class="section"><div class="container narrow">
  ${!opts.open
    ? html`<div class="panel-card">${empty('سامانهٔ استعلام نتیجه در حال حاضر بسته است.')}</div>`
    : html`
    <form class="panel-card stack" method="post" action="/admission-result">
      <h2>نام کاربری و رمز عبور خود را وارد کن</h2>
      ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
      <div class="form-grid form-grid--2">
        <div class="field"><label for="username">نام کاربری</label><input id="username" name="username" required maxlength="60" autocomplete="username" value="${opts.values?.username || ''}"></div>
        <div class="field"><label for="password">رمز عبور</label><input id="password" name="password" type="password" required autocomplete="current-password"></div>
      </div>
      <div class="form-actions"><button class="btn btn--primary" type="submit">مشاهدهٔ نتیجه</button></div>
      <p class="form-hint">نام کاربری و رمز عبور را مدرسه در اختیارت گذاشته است.</p>
    </form>`}
  ${opts.result
    ? html`<div class="result-hero ${opts.result.status === 'accepted' ? 'result-hero--ok' : opts.result.status === 'rejected' ? 'result-hero--no' : ''}" style="margin-top:1rem">
        <span aria-hidden="true">${opts.result.status === 'accepted' ? '🎉' : opts.result.status === 'rejected' ? '📄' : '⏳'}</span>
        <h2>${opts.result.full_name}</h2>
        ${opts.result.status === 'accepted'
          ? html`<p class="result-badge">پذیرفته شدی!</p><p class="muted">${opts.result.classroom ? 'کلاس: ' + opts.result.classroom : 'کلاس پس از ثبت‌نام مشخص می‌شود.'}</p>`
          : opts.result.status === 'rejected'
            ? html`<p class="result-badge result-badge--no">در این مرحله پذیرفته نشدی</p>`
            : html`<p class="result-badge result-badge--wait">نتیجه هنوز نهایی نشده است</p>`}
        ${opts.result.exam_score ? html`<p>نمرهٔ آزمون: <strong>${faDigits(opts.result.exam_score)}</strong></p>` : ''}
        ${opts.result.note ? html`<p class="alert alert--info">${opts.result.note}</p>` : ''}
        <p class="small ltr">${opts.result.username}</p>
        <p class="muted small">این نتیجه فقط با نام کاربری و رمز عبور شما قابل مشاهده است.</p>
      </div>`
    : ''}
</div></section>`;
  return layout({
    title: 'استعلام نتیجهٔ پذیرش | ' + opts.settings.name,
    description: 'استعلام نتیجهٔ آزمون ورودی و پذیرش مدرسه شهدای ادب.',
    extraHead: PAGES_CSS,
    body,
    settings: opts.settings,
    user: opts.user,
    active: 'admission',
  });
}
