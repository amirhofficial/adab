/** سه صفحهٔ راهنمای مسیر آینده — پورت‌شده از career/templates */
import { html, each, Html, escapeHtml, faNum } from '../lib/html';
import { layout, pageHero } from '../lib/layout';
import {
  career,
  getField,
  getJob,
  getMajor,
  jobsOfField,
  majorsOfField,
  majorsOfJob,
} from '../data/career';
import type { SessionUser, SettingsRow } from '../types';

const CAREER_CSS = '/static/career/career.css';

export function careerIndexPage(opts: { settings: SettingsRow; user: SessionUser | null }): Html {
  const { settings, user } = opts;
  const quizJson = escapeHtml(JSON.stringify(career.QUIZ));
  const fieldsJson = escapeHtml(JSON.stringify(career.FIELDS));
  const note = career.GENERAL_NOTE;

  const body = html`
<section class="career-head"><div class="container"><a class="career-back" href="/">← بازگشت به صفحه اصلی</a><span class="eyebrow">راهنمای دانش‌آموزان شهدای ادب</span><h1>مسیر آینده من</h1><p>از شناخت علاقه‌ها تا آشنایی با رشته‌های دانشگاهی و دنیای مشاغل.</p></div></section>
<section class="section career-page"><div class="container">
  <header class="career-intro"><span class="eyebrow">راهنمای مسیر آینده</span><h2>آینده‌ات را از امروز بساز</h2><span class="gold-rule"></span><p>هر مسیر موفقی با شناخت شروع می‌شود. اینجا می‌توانی رشته‌های دبیرستان، فرصت‌های دانشگاهی و مشاغل مرتبط را بررسی کنی و قدم بعدی را آگاهانه‌تر انتخاب کنی.</p></header>

  <nav class="career-quicknav" aria-label="دسترسی سریع به بخش‌های راهنما">
    <a href="#career-fields">سه مسیر دبیرستان</a>
    <a href="#career-majors">رشته‌های دانشگاهی</a>
    <a href="#career-jobs">مشاغل</a>
    <a href="#career-quiz">آزمون کوتاه</a>
    <a class="career-quicknav__accent" href="/self-knowledge/">آزمون خودشناسی ۳۰ سؤالی ←</a>
  </nav>

  <section class="career-block" id="career-fields">
    <div class="career-section-heading"><span class="eyebrow">سه مسیر دبیرستان</span><h2>کدام مسیر به علاقه‌هایت نزدیک‌تر است؟</h2></div>
    <div class="career-fields">
      ${each(career.FIELDS, (f) => html`<a class="career-field-card career-field-${f.id}" href="/career/field/${f.id}/"><span class="career-field-short">${f.short}</span><h3>${f.title}</h3><strong>${f.slogan}</strong><p>${f.intro}</p><span class="career-card-link">بررسی مسیر این رشته <span>←</span></span></a>`)}
    </div>
  </section>

  <details class="career-fold" id="career-roadmap">
    <summary><span class="eyebrow">از دبیرستان تا شغل آینده</span><h2>مسیر رسیدن به آینده چگونه است؟</h2><span class="career-fold__hint">برای دیدن مراحل باز کن</span></summary>
    <ol class="career-roadmap">
      ${each(career.ROADMAP, (step, i) => html`<li><span class="roadmap-number">${String(i + 1).padStart(2, '0')}</span><div><h3>${step.title}</h3><p>${step.desc}</p></div></li>`)}
    </ol>
  </details>

  <section class="career-block" id="career-majors">
    <div class="career-section-heading"><span class="eyebrow">رشته‌های دانشگاهی</span><h2>در دانشگاه چه مسیرهایی پیش روی توست؟</h2><p>رشته دبیرستانی را انتخاب کن تا فهرست رشته‌های مرتبط را ببینی. برای جزئیات روی هر مورد بزن.</p></div>
    <div class="career-filter" role="group" aria-label="فیلتر رشته‌های دانشگاهی"><button type="button" data-career-filter="all" aria-pressed="true">همه</button>${each(career.FIELDS, (f) => html`<button type="button" data-career-filter="${f.id}" aria-pressed="false">${f.short}</button>`)}</div>
    <p class="career-count" id="major-count" aria-live="polite"></p>
    <div class="career-list-grid" id="major-list">
      ${each(career.MAJORS, (m, i) => html`<a class="career-list-card" data-field="${m.field}" href="/career/major/${m.id}/"><span>${String(i + 1).padStart(2, '0')}</span><strong>${m.title}</strong><i>←</i></a>`)}
    </div>
  </section>

  <section class="career-block" id="career-jobs">
    <div class="career-section-heading"><span class="eyebrow">دنیای مشاغل</span><h2>شغل‌هایی که می‌توانی بیشتر درباره‌شان بدانی</h2><p>مشاغل را بر اساس مسیر دبیرستانی فیلتر کن و جزئیات هر شغل را بخوان.</p></div>
    <div class="career-filter" role="group" aria-label="فیلتر مشاغل"><button type="button" data-job-filter="all" aria-pressed="true">همه</button>${each(career.FIELDS, (f) => html`<button type="button" data-job-filter="${f.id}" aria-pressed="false">${f.short}</button>`)}</div>
    <p class="career-count" id="job-count" aria-live="polite"></p>
    <div class="career-list-grid" id="job-list">
      ${each(career.JOBS, (j) => html`<a class="career-list-card" data-fields="${j.fields.join(' ')}" href="/career/job/${j.id}/"><span>✦</span><strong>${j.title}</strong><i>←</i></a>`)}
    </div>
  </section>

  <details class="career-fold">
    <summary><span class="eyebrow">مهارت‌های کلیدی</span><h2>مهارت‌هایی که در هر مسیری به کارت می‌آیند</h2><span class="career-fold__hint">۴ مهارت پایه</span></summary>
    <div class="career-skills">${each(career.SKILLS, (skill) => html`<article><h3>${skill.title}</h3><p>${skill.desc}</p></article>`)}</div>
  </details>

  <section class="career-quiz" id="career-quiz">
    <span class="eyebrow">خودشناسی</span><h2>کدام مسیر با علاقه‌هایت هم‌خوانی بیشتری دارد؟</h2>
    <p>برای یک تحلیل دقیق‌تر، <a href="/self-knowledge/">آزمون خودشناسی ۳۰ سؤالی</a> را هم بده؛ نتیجهٔ این آزمون کوتاه فقط یک پیشنهاد اولیه برای گفت‌وگو با مشاور است.</p>
    <div class="quiz-progress"><span id="quiz-progress-text">پرسش ۱ از ${faNum(career.QUIZ.length)}</span><div><i id="quiz-progress-bar"></i></div></div>
    <div id="career-quiz-app" data-questions='${quizJson}' data-fields='${fieldsJson}'>
      <p class="quiz-question" id="quiz-question">در حال آماده‌سازی آزمون...</p>
      <div class="quiz-options" id="quiz-options"></div>
      <div class="quiz-controls"><button type="button" id="quiz-prev" disabled>قبلی</button><button type="button" id="quiz-next" disabled>بعدی</button></div>
      <div id="quiz-result" hidden></div>
    </div>
  </section>

  <p class="career-note">${note}</p>
</div></section>
<script src="/static/career/career.js" defer></script>`;

  return layout({
    title: 'مسیر آینده من | ' + settings.name,
    description: 'راهنمای رشته‌های دبیرستان، رشته‌های دانشگاهی، مشاغل، مهارت‌ها و آزمون علاقه‌سنجی مدرسه شهدای ادب.',
    extraHead: `<link rel="stylesheet" href="${CAREER_CSS}">`,
    body,
    settings,
    user,
    active: 'career',
  });
}

export function careerFieldPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  fieldId: string;
}): Html | null {
  const field = getField(opts.fieldId);
  if (!field) return null;
  const majors = majorsOfField(field.id);
  const jobs = jobsOfField(field.id);

  const body = html`
${pageHero(field.title, field.slogan, 'معرفی رشته دبیرستان', '/career/')}
<section class="section career-page"><div class="container">
  <div class="field-detail-intro"><p>${field.intro}</p></div>
  <div class="career-two-col">
    <section class="career-panel"><h2>توانایی‌ها و علاقه‌های مرتبط</h2><ul>${each(field.abilities, (x) => html`<li>${x}</li>`)}</ul></section>
    <section class="career-panel"><h2>مهارت‌های مفید</h2><div class="career-tags">${each(field.skills, (x) => html`<span>${x}</span>`)}</div></section>
  </div>

  <section class="career-block">
    <div class="career-section-heading"><span class="eyebrow">فرصت‌های ادامه تحصیل</span><h2>رشته‌های دانشگاهی مرتبط</h2><p>برای مشاهده توضیحات، زمینه‌های درسی و مهارت‌های هر رشته وارد صفحه آن شو.</p></div>
    <div class="career-list-grid">
      ${majors.length
        ? each(majors, (m, i) => html`<a class="career-list-card" href="/career/major/${m.id}/"><span>${String(i + 1).padStart(2, '0')}</span><strong>${m.title}</strong><i>←</i></a>`)
        : html`<p>هنوز اطلاعاتی ثبت نشده است.</p>`}
    </div>
  </section>

  <section class="career-block">
    <div class="career-section-heading"><span class="eyebrow">دنیای مشاغل</span><h2>نمونه مسیرهای شغلی</h2></div>
    <div class="career-list-grid">
      ${jobs.length
        ? each(jobs, (j) => html`<a class="career-list-card" href="/career/job/${j.id}/"><span>✦</span><strong>${j.title}</strong><i>←</i></a>`)
        : html`<p>هنوز اطلاعاتی ثبت نشده است.</p>`}
    </div>
  </section>

  <p class="career-note">${career.GENERAL_NOTE}</p>
</div></section>`;

  return layout({
    title: `${field.title} | مسیر شغلی ${opts.settings.name}`,
    description: field.intro,
    extraHead: `<link rel="stylesheet" href="${CAREER_CSS}">`,
    body,
    settings: opts.settings,
    user: opts.user,
    active: 'career',
  });
}

export function careerMajorPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  majorId: string;
}): Html | null {
  const major = getMajor(opts.majorId);
  if (!major) return null;
  const field = getField(major.field);
  const jobs = career.JOBS.filter((j) => major.id ? j.majors.includes(major.id) : false);

  const body = html`
${pageHero(major.title, major.intro, 'رشته دانشگاهی', field ? `/career/field/${field.id}/` : '/career/')}
<section class="section career-page"><div class="container">
  <article class="career-detail-card">
    <h2>درباره این مسیر</h2><p>${major.about || major.intro}</p>
    ${field ? html`<div class="career-detail-group"><h3>رشته دبیرستان مرتبط</h3><a class="career-chip" href="/career/field/${field.id}/">${field.title}</a></div>` : ''}
    <div class="career-detail-group"><h3>موضوعات و درس‌های مهم</h3><div class="career-tags">${each(major.topics, (x) => html`<span>${x}</span>`)}</div></div>
    <div class="career-detail-group"><h3>توانایی‌های مفید</h3><ul>${each(major.abilities, (x) => html`<li>${x}</li>`)}</ul></div>
    <div class="career-detail-group"><h3>زمینه‌های شغلی</h3><div class="career-tags">${each(major.careers, (x) => html`<span>${x}</span>`)}</div></div>
    <div class="career-detail-group"><h3>مهارت‌های موردنیاز</h3><div class="career-tags">${each(major.skills, (x) => html`<span>${x}</span>`)}</div></div>
    ${jobs.length ? html`<div class="career-detail-group"><h3>مشاغل مرتبط</h3><div class="career-tags">${each(jobs, (j) => html`<a href="/career/job/${j.id}/">${j.title}</a>`)}</div></div>` : ''}
    ${major.note ? html`<p class="career-note">${major.note}</p>` : ''}
  </article>
  <p class="career-note">${career.GENERAL_NOTE}</p>
</div></section>`;

  return layout({
    title: `${major.title} | مسیر آینده ${opts.settings.name}`,
    description: major.intro,
    extraHead: `<link rel="stylesheet" href="${CAREER_CSS}">`,
    body,
    settings: opts.settings,
    user: opts.user,
    active: 'career',
  });
}

export function careerJobPage(opts: {
  settings: SettingsRow;
  user: SessionUser | null;
  jobId: string;
}): Html | null {
  const job = getJob(opts.jobId);
  if (!job) return null;
  const fields = job.fields.map((id) => getField(id)).filter((f): f is NonNullable<typeof f> => !!f);
  const majors = majorsOfJob(job);

  const body = html`
${pageHero(job.title, job.intro, 'آشنایی با شغل', '/career/')}
<section class="section career-page"><div class="container">
  <article class="career-detail-card">
    <h2>درباره این مسیر</h2><p>${job.about || job.intro}</p>
    <div class="career-detail-group"><h3>رشته‌های دبیرستان مرتبط</h3><div class="career-tags">${each(fields, (f) => html`<a href="/career/field/${f.id}/">${f.title}</a>`)}</div></div>
    <div class="career-detail-group"><h3>رشته‌های دانشگاهی مرتبط</h3><div class="career-tags">${each(majors, (m) => html`<a href="/career/major/${m.id}/">${m.title}</a>`)}</div></div>
    <div class="career-detail-group"><h3>مهارت‌های موردنیاز</h3><div class="career-tags">${each(job.skills, (x) => html`<span>${x}</span>`)}</div></div>
    ${job.note ? html`<p class="career-note">${job.note}</p>` : ''}
  </article>
  <p class="career-note">${career.GENERAL_NOTE}</p>
</div></section>`;

  return layout({
    title: `${job.title} | مسیر آینده ${opts.settings.name}`,
    description: job.intro,
    extraHead: `<link rel="stylesheet" href="${CAREER_CSS}">`,
    body,
    settings: opts.settings,
    user: opts.user,
    active: 'career',
  });
}
