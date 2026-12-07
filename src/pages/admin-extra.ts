/** صفحه‌های تازهٔ پنل مدیریت: کاربران کامل، نتایج پذیرش، مدیران، مسابقات، آزمون‌ها */
import { html, each, Html, mediaUrl } from '../lib/html';
import { adminShell } from './admin';
import { faDate, faDigits } from '../lib/jalali';
import { formatBytes } from '../lib/media';
import type {
  AdmissionResultRow,
  ClassroomRow,
  ContestRow,
  ContestSubmissionRow,
  ExamRow,
  PrincipalRow,
  ReportCardRow,
  SessionUser,
  SettingsRow,
  SubjectRow,
} from '../types';

export interface AdminUserFull {
  id: number;
  username: string;
  full_name: string;
  email: string;
  phone: string;
  role: string;
  is_active: number;
  created_at: string;
  classroom_id: number | null;
  classroom_name: string | null;
  student_number: string | null;
  teacher_id: number | null;
  upload_limit_mb: number | null;
  classroom_ids: string;
  subject_ids: string;
}

const roleLabels: Record<string, string> = { admin: 'مدیر', teacher: 'دبیر', student: 'دانش‌آموز' };

export function adminUsersFull(opts: {
  settings: SettingsRow;
  user: SessionUser;
  items: AdminUserFull[];
  classrooms: ClassroomRow[];
  subjects: SubjectRow[];
  error?: string;
  ok?: string;
}): Html {
  const content = html`
    ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
    ${opts.ok ? html`<p class="alert alert--ok">${opts.ok}</p>` : ''}
    <section class="panel-card stack--sm">
      <div class="panel-head"><h2>کاربران سامانه</h2><span class="badge">${faDigits(opts.items.length)} کاربر</span></div>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>نام</th><th>نام کاربری</th><th>نقش</th><th>کلاس / درس</th><th>تماس</th><th>وضعیت</th><th>عملیات</th></tr></thead>
        <tbody>${each(opts.items, (u) => html`<tr>
          <td>${u.full_name || '—'}<div class="muted small">${u.student_number ? 'شماره: ' + faDigits(u.student_number) : ''}</div></td>
          <td class="ltr">${u.username}</td>
          <td><span class="badge">${roleLabels[u.role] || u.role}</span></td>
          <td class="small">${u.role === 'student'
            ? (u.classroom_name || 'بدون کلاس')
            : u.role === 'teacher'
              ? html`${u.classroom_ids ? html`<div>${u.classroom_ids.split(',').length} کلاس</div>` : html`<span class="muted">بدون کلاس</span>`}<div class="muted">سقف ${faDigits(u.upload_limit_mb ?? 20)} مگابایت</div>`
              : '—'}</td>
          <td class="small"><span class="ltr">${u.email || '—'}</span><br><span class="ltr">${u.phone || ''}</span></td>
          <td>${u.is_active ? html`<span class="status-pill status-pill--present">فعال</span>` : html`<span class="status-pill status-pill--absent">غیرفعال</span>`}</td>
          <td><div class="form-actions">
            <a href="/admin/users/${u.id}/edit">ویرایش</a>
            ${u.id === opts.user.id ? html`<span class="muted small">حساب شما</span>` : html`
              <form class="inline-form" method="post" action="/admin/users/${u.id}/toggle"><button class="link-danger" type="submit">${u.is_active ? 'غیرفعال' : 'فعال'}</button></form>
              <form class="inline-form" method="post" action="/admin/users/${u.id}/delete" onsubmit="return confirm('این کاربر حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>`}
          </div></td>
        </tr>`)}</tbody>
      </table></div>
    </section>

    <form class="panel-card stack" method="post" action="/admin/users" id="newUserForm" data-role-form>
      <h2>ساخت کاربر تازه</h2>
      <p class="form-hint">برای دانش‌آموز، کلاس و شماره دانش‌آموزی و برای دبیر، کلاس‌ها، درس‌ها و سقف بارگذاری را تعیین کن.</p>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="u-full_name">نام و نام خانوادگی</label><input id="u-full_name" name="full_name" required maxlength="150"></div>
        <div class="field"><label for="u-username">نام کاربری</label><input id="u-username" name="username" required maxlength="60" autocomplete="off"></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="u-role">نقش</label><select id="u-role" name="role" data-role-select>
          <option value="student">دانش‌آموز</option><option value="teacher">دبیر</option><option value="admin">مدیر</option>
        </select></div>
        <div class="field"><label for="u-password">رمز عبور</label><input id="u-password" name="password" type="password" required minlength="8" autocomplete="new-password"></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="u-email">ایمیل</label><input id="u-email" name="email" type="email" maxlength="120"></div>
        <div class="field"><label for="u-phone">تلفن</label><input id="u-phone" name="phone" maxlength="20"></div>
      </div>

      <fieldset class="role-box" data-role-box="student">
        <legend>مشخصات دانش‌آموز</legend>
        <div class="form-grid form-grid--2">
          <div class="field"><label for="u-classroom">کلاس</label><select id="u-classroom" name="classroom_id">
            <option value="">— بدون کلاس —</option>
            ${each(opts.classrooms, (c) => html`<option value="${c.id}">${c.name}</option>`)}
          </select></div>
          <div class="field"><label for="u-student_number">شماره دانش‌آموزی</label><input id="u-student_number" name="student_number" maxlength="30"></div>
        </div>
      </fieldset>

      <fieldset class="role-box" data-role-box="teacher" hidden>
        <legend>مشخصات دبیر</legend>
        <div class="field"><label for="u-classrooms">کلاس‌هایی که مدیریت می‌کند</label>
          <select id="u-classrooms" name="classrooms" multiple size="8">
            ${each(opts.classrooms, (c) => html`<option value="${c.id}">${c.name}</option>`)}
          </select><span class="form-hint">با Ctrl/Cmd چند کلاس را انتخاب کن.</span></div>
        <div class="field"><label for="u-subjects">درس‌ها</label>
          <select id="u-subjects" name="subjects" multiple size="6">
            ${each(opts.subjects, (s) => html`<option value="${s.id}">${s.name}${s.grade_id ? ' (پایه ' + faDigits(s.grade_id) + ')' : ''}</option>`)}
          </select></div>
        <div class="field" style="max-width:16rem"><label for="u-limit">سقف بارگذاری (مگابایت)</label>
          <input id="u-limit" name="upload_limit_mb" type="number" min="1" max="200" value="20"></div>
      </fieldset>

      <div class="form-actions"><button class="btn btn--dark" type="submit">ساخت کاربر</button></div>
    </form>`;
  return adminShell({ ...opts, path: 'users', title: 'مدیریت کاربران', description: 'دانش‌آموزان، دبیران و مدیران با مشخصات کامل', content, extraJs: '<script src="/static/js/admin.js" defer></script>' });
}

export function adminUserEdit(opts: {
  settings: SettingsRow;
  user: SessionUser;
  item: AdminUserFull;
  classrooms: ClassroomRow[];
  subjects: SubjectRow[];
  error?: string;
}): Html {
  const u = opts.item;
  const classIds = (u.classroom_ids || '').split(',').filter(Boolean);
  const subjectIds = (u.subject_ids || '').split(',').filter(Boolean);
  const content = html`
    ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
    <form class="panel-card stack" method="post" action="/admin/users/${u.id}">
      <h2>ویرایش ${u.full_name}</h2>
      <p class="muted small">نقش: <strong>${roleLabels[u.role]}</strong> · عضویت از ${faDate(u.created_at)}</p>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="e-full_name">نام و نام خانوادگی</label><input id="e-full_name" name="full_name" required value="${u.full_name}"></div>
        <div class="field"><label for="e-username">نام کاربری</label><input id="e-username" value="${u.username}" disabled></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="e-email">ایمیل</label><input id="e-email" name="email" type="email" value="${u.email}"></div>
        <div class="field"><label for="e-phone">تلفن</label><input id="e-phone" name="phone" value="${u.phone}"></div>
      </div>

      ${u.role === 'student'
        ? html`<fieldset class="role-box"><legend>مشخصات دانش‌آموز</legend>
            <div class="form-grid form-grid--2">
              <div class="field"><label for="e-classroom">کلاس</label><select id="e-classroom" name="classroom_id">
                <option value="">— بدون کلاس —</option>
                ${each(opts.classrooms, (c) => html`<option value="${c.id}"${u.classroom_id === c.id ? html` selected` : ''}>${c.name}</option>`)}
              </select></div>
              <div class="field"><label for="e-number">شماره دانش‌آموزی</label><input id="e-number" name="student_number" value="${u.student_number || ''}"></div>
            </div>
          </fieldset>`
        : u.role === 'teacher'
          ? html`<fieldset class="role-box"><legend>کلاس‌ها و درس‌های دبیر</legend>
              <div class="field"><label for="e-classrooms">کلاس‌ها</label>
                <select id="e-classrooms" name="classrooms" multiple size="8">
                  ${each(opts.classrooms, (c) => html`<option value="${c.id}"${classIds.includes(String(c.id)) ? html` selected` : ''}>${c.name}</option>`)}
                </select></div>
              <div class="field"><label for="e-subjects">درس‌ها</label>
                <select id="e-subjects" name="subjects" multiple size="6">
                  ${each(opts.subjects, (s) => html`<option value="${s.id}"${subjectIds.includes(String(s.id)) ? html` selected` : ''}>${s.name}</option>`)}
                </select></div>
              <div class="field" style="max-width:16rem"><label for="e-limit">سقف بارگذاری (مگابایت)</label>
                <input id="e-limit" name="upload_limit_mb" type="number" min="1" max="200" value="${u.upload_limit_mb ?? 20}"></div>
            </fieldset>`
          : ''}
      <div class="form-actions"><button class="btn btn--dark" type="submit">ذخیره تغییرات</button><a class="link-more" href="/admin/users">بازگشت</a></div>
    </form>
    <form class="panel-card stack--sm" method="post" action="/admin/users/${u.id}/password">
      <h2>تغییر رمز عبور</h2>
      <div class="field" style="max-width:20rem"><label for="e-pass">رمز تازه (حداقل ۸ کاراکتر)</label><input id="e-pass" name="password" type="password" minlength="8" required></div>
      <div class="form-actions"><button class="btn btn--dark" type="submit">تغییر رمز</button></div>
    </form>`;
  return adminShell({ ...opts, path: 'users', title: 'ویرایش کاربر', content });
}

/* ------------------------------------------------------------ نتایج پذیرش --- */

export function adminAdmissionResults(opts: {
  settings: SettingsRow;
  user: SessionUser;
  items: (AdmissionResultRow & { classroom: string | null })[];
  classrooms: ClassroomRow[];
  editing?: AdmissionResultRow & { classroom?: string | null };
  ok?: string;
  error?: string;
}): Html {
  const form = (item?: AdmissionResultRow & { classroom?: string | null }) => html`
    <form class="panel-card stack" method="post" action="${item ? `/admin/admission-results/${item.id}` : '/admin/admission-results'}">
      <h2>${item ? 'ویرایش نتیجهٔ پذیرش' : 'ثبت نتیجهٔ پذیرش تازه'}</h2>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="a-full_name">نام و نام خانوادگی</label><input id="a-full_name" name="full_name" required value="${item?.full_name || ''}"></div>
        <div class="field"><label for="a-username">نام کاربری اعلام‌شده به دانش‌آموز</label><input id="a-username" name="username" required value="${item?.username || ''}"></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="a-status">نتیجه</label><select id="a-status" name="status">
          <option value="accepted"${item?.status === 'accepted' ? html` selected` : ''}>پذیرفته‌شده</option>
          <option value="rejected"${item?.status === 'rejected' ? html` selected` : ''}>ردشده</option>
          <option value="waiting"${item?.status === 'waiting' ? html` selected` : ''}>در انتظار</option>
        </select></div>
        <div class="field"><label for="a-score">نمرهٔ آزمون</label><input id="a-score" name="exam_score" type="number" min="0" max="100" step="0.25" value="${item?.exam_score ?? 0}"></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="a-class">کلاس (پس از پذیرش)</label><select id="a-class" name="classroom_id">
          <option value="">— تعیین نشده —</option>
          ${each(opts.classrooms, (c) => html`<option value="${c.id}"${item?.classroom_id === c.id ? html` selected` : ''}>${c.name}</option>`)}
        </select></div>
        <div class="field"><label for="a-national">رمز عبور (کد ملی دانش‌آموز)</label><input id="a-national" name="national_code" required maxlength="20" value="${item?.national_code || ''}"></div>
      </div>
      <div class="field"><label for="a-note">توضیح برای دانش‌آموز</label><textarea id="a-note" name="note" maxlength="1000" style="min-height:3rem">${item?.note || ''}</textarea></div>
      <label class="checkbox-row"><input type="checkbox" name="is_published"${!item || item.is_published ? html` checked` : ''}> نتیجه قابل مشاهده باشد</label>
      <div class="form-actions"><button class="btn btn--dark" type="submit">${item ? 'ذخیره' : 'ثبت نتیجه'}</button><a class="link-more" href="/admin/admission-results">انصراف</a></div>
    </form>`;

  const content = html`
    ${opts.ok ? html`<p class="alert alert--ok">${opts.ok}</p>` : ''}
    ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
    <section class="panel-card stack--sm">
      <div class="panel-head"><h2>نتایج پذیرش دانش‌آموزان تازه‌وارد</h2><span class="badge">${faDigits(opts.items.length)} نتیجه</span></div>
      <p class="form-hint">دانش‌آموزان با «نام کاربری» و «رمز عبور» (همان کد ملی) در صفحهٔ «استعلام نتیجهٔ پذیرش» نتیجه را می‌بینند. برای نتیجهٔ دیده‌شدن، رمز عبور الزامی است.</p>
      ${opts.items.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>نام</th><th>نام کاربری</th><th>نمره</th><th>کلاس</th><th>نتیجه</th><th>نمایش</th><th>عملیات</th></tr></thead>
            <tbody>${each(opts.items, (r) => html`<tr>
              <td>${r.full_name}</td><td class="ltr">${r.username}</td><td class="ltr">${faDigits(r.exam_score)}</td>
              <td>${r.classroom || '—'}</td>
              <td><span class="status-pill status-pill--${r.status}">${r.status === 'accepted' ? 'پذیرفته' : r.status === 'rejected' ? 'ردشده' : 'در انتظار'}</span></td>
              <td>${r.is_published ? 'بله' : 'خیر'}</td>
              <td><div class="form-actions"><a href="/admin/admission-results/${r.id}/edit">ویرایش</a>
                <form class="inline-form" method="post" action="/admin/admission-results/${r.id}/delete" onsubmit="return confirm('این نتیجه حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>
              </div></td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">هنوز نتیجه‌ای ثبت نشده است.</p>`}
    </section>
    ${form(opts.editing)}`;
  return adminShell({ ...opts, path: 'admission-results', title: 'نتایج پذیرش', description: 'ثبت پذیرفته‌شدگان آزمون ورودی', content });
}

export function adminAdmissionResultEdit(opts: {
  settings: SettingsRow;
  user: SessionUser;
  item: AdmissionResultRow & { classroom?: string | null };
  classrooms: ClassroomRow[];
}): Html {
  return adminAdmissionResults({ ...opts, items: [], editing: opts.item });
}

/* ---------------------------------------------------------------- مدیران --- */

export function adminPrincipals(opts: {
  settings: SettingsRow;
  user: SessionUser;
  items: PrincipalRow[];
  ok?: string;
  error?: string;
  editing?: PrincipalRow;
}): Html {
  const e = opts.editing;
  const content = html`
    ${opts.ok ? html`<p class="alert alert--ok">${opts.ok}</p>` : ''}
    ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
    <section class="panel-card stack--sm">
      <div class="panel-head"><h2>مدیران مدرسه در گذر زمان</h2><span class="badge">${faDigits(opts.items.length)} مدیر</span></div>
      ${opts.items.length
        ? html`<div class="principal-admin-grid">${each(opts.items, (p) => html`<article class="principal-admin-card">
            ${p.photo_key
              ? html`<img src="${mediaUrl(p.photo_key)}" alt="${p.full_name}" loading="lazy">`
              : html`<span class="principal-admin-card__ph" aria-hidden="true">👤</span>`}
            <div><h3>${p.full_name}${p.is_current ? html` <span class="badge">مدیر فعلی</span>` : ''}</h3>
              <p class="small muted">${[p.start_year, p.end_year].filter(Boolean).join(' — ') || 'دوره نامشخص'}</p>
              <p class="small">${p.bio}</p></div>
            <div class="form-actions"><a href="/admin/principals/${p.id}/edit">ویرایش</a>
              <form class="inline-form" method="post" action="/admin/principals/${p.id}/delete" onsubmit="return confirm('این مدیر حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>
            </div>
          </article>`)}</div>`
        : html`<p class="muted">هنوز مدیری ثبت نشده است. از فرم پایین، مدیران دوره‌های مختلف را با نام و عکس اضافه کنید.</p>`}
    </section>

    <form class="panel-card stack" method="post" action="${e ? `/admin/principals/${e.id}` : '/admin/principals'}" enctype="multipart/form-data">
      <h2>${e ? 'ویرایش مدیر' : 'افزودن مدیر'}</h2>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="p-name">نام و نام خانوادگی</label><input id="p-name" name="full_name" required value="${e?.full_name || ''}"></div>
        <div class="field"><label for="p-current">مدیر فعلی است</label><div class="checkbox-row" style="min-height:2.875rem"><input id="p-current" type="checkbox" name="is_current"${e?.is_current ? html` checked` : ''}></div></div>
      </div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="p-start">سال شروع</label><input id="p-start" name="start_year" value="${e?.start_year || ''}" placeholder="۱۳۶۰"></div>
        <div class="field"><label for="p-end">سال پایان</label><input id="p-end" name="end_year" value="${e?.end_year || ''}" placeholder="تاکنون"></div>
      </div>
      <div class="field"><label for="p-bio">توضیح کوتاه</label><textarea id="p-bio" name="bio" maxlength="1000" style="min-height:3rem">${e?.bio || ''}</textarea></div>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="p-photo">عکس مدیر</label><input id="p-photo" name="photo" type="file" accept="image/*">${e?.photo_key ? html`<span class="form-hint">عکس فعلی ثبت شده است؛ انتخاب فایل تازه آن را جایگزین می‌کند.</span>` : ''}</div>
        <div class="field"><label for="p-order">ترتیب نمایش</label><input id="p-order" name="sort_order" type="number" value="${e?.sort_order ?? opts.items.length}"></div>
      </div>
      <label class="checkbox-row"><input type="checkbox" name="is_published"${!e || e.is_published ? html` checked` : ''}> نمایش در صفحهٔ درباره مدرسه</label>
      <div class="form-actions"><button class="btn btn--dark" type="submit">${e ? 'ذخیره' : 'افزودن مدیر'}</button><a class="link-more" href="/admin/principals">انصراف</a></div>
    </form>`;
  return adminShell({ ...opts, path: 'principals', title: 'مدیران مدرسه', description: 'ثبت مدیران از آغاز تا امروز', content });
}

/* --------------------------------------------------------------- مسابقات --- */

export function adminContests(opts: {
  settings: SettingsRow;
  user: SessionUser;
  contests: ContestRow[];
  submissions: ContestSubmissionRow[];
  ok?: string;
  error?: string;
}): Html {
  const content = html`
    ${opts.ok ? html`<p class="alert alert--ok">${opts.ok}</p>` : ''}
    ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
    <section class="panel-card stack--sm">
      <h2>مسابقات</h2>
      ${opts.contests.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>عنوان</th><th>مهلت</th><th>وضعیت</th><th>تعداد اثر</th><th>عملیات</th></tr></thead>
            <tbody>${each(opts.contests, (c) => html`<tr>
              <td>${c.title}<div class="muted small">${c.description.slice(0, 90)}</div></td>
              <td class="ltr">${c.deadline ? faDate(c.deadline) : '—'}</td>
              <td>${c.is_open ? html`<span class="status-pill status-pill--present">باز</span>` : html`<span class="status-pill status-pill--absent">بسته</span>`}</td>
              <td>${faDigits(opts.submissions.filter((s) => s.contest_id === c.id).length)}</td>
              <td><div class="form-actions">
                <form class="inline-form" method="post" action="/admin/contests/${c.id}/toggle"><button class="link-danger" type="submit">${c.is_open ? 'بستن' : 'بازکردن'}</button></form>
                <form class="inline-form" method="post" action="/admin/contests/${c.id}/delete" onsubmit="return confirm('این مسابقه حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form>
              </div></td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">هنوز مسابقه‌ای ثبت نشده است.</p>`}
      <form class="stack" method="post" action="/admin/contests">
        <div class="form-grid form-grid--2">
          <div class="field"><label for="c-title">عنوان مسابقه</label><input id="c-title" name="title" required maxlength="180"></div>
          <div class="field"><label for="c-deadline">مهلت (شمسی)</label><input id="c-deadline" name="deadline" inputmode="numeric" placeholder="۱۴۰۴/۱۰/۱۲"></div>
        </div>
        <div class="field"><label for="c-description">توضیح</label><textarea id="c-description" name="description" maxlength="2000" style="min-height:3rem"></textarea></div>
        <div class="form-actions"><button class="btn btn--dark" type="submit">افزودن مسابقه</button></div>
      </form>
    </section>

    <section class="panel-card stack--sm">
      <h2>آثار ارسال‌شده</h2>
      ${opts.submissions.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>مسابقه</th><th>دانش‌آموز</th><th>اثر</th><th>تاریخ</th><th>وضعیت</th><th>بررسی</th></tr></thead>
            <tbody>${each(opts.submissions, (s) => html`<tr>
              <td>${s.contest_title || '—'}</td><td>${s.student_name || '—'}</td>
              <td>${s.title}<div class="muted small">${s.description.slice(0, 80)}</div>${s.file_key ? html`<a class="small" href="/media/${s.file_key}" target="_blank" rel="noopener">فایل اثر</a>` : ''}</td>
              <td class="ltr">${faDate(s.created_at)}</td>
              <td><span class="status-pill status-pill--${s.status}">${s.status === 'approved' ? 'تأیید' : s.status === 'rejected' ? 'رد' : 'جدید'}</span></td>
              <td><form class="stack--sm" method="post" action="/admin/contest-submissions/${s.id}">
                <select name="status"><option value="new"${s.status === 'new' ? html` selected` : ''}>جدید</option>
                  <option value="approved"${s.status === 'approved' ? html` selected` : ''}>تأییدشده</option>
                  <option value="rejected"${s.status === 'rejected' ? html` selected` : ''}>ردشده</option></select>
                <input name="admin_note" value="${s.admin_note}" maxlength="300" placeholder="نظر برای دانش‌آموز">
                <button class="link-danger" type="submit">ثبت</button>
              </form></td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">هنوز اثری ارسال نشده است.</p>`}
    </section>`;
  return adminShell({ ...opts, path: 'contests', title: 'مسابقات', description: 'مدیریت مسابقات و آثار دانش‌آموزان', content });
}

/* ---------------------------------------------------------------- آزمون‌ها --- */

export function adminExams(opts: {
  settings: SettingsRow;
  user: SessionUser;
  items: (ExamRow & { question_count: number; attempt_count: number; teacher_name: string })[];
}): Html {
  const content = html`
    <section class="panel-card stack--sm">
      <h2>همهٔ آزمون‌های مدرسه</h2>
      ${opts.items.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>عنوان</th><th>دبیر</th><th>کلاس</th><th>درس</th><th>سؤال</th><th>پاسخ</th><th>وضعیت</th><th>زمان</th></tr></thead>
            <tbody>${each(opts.items, (e) => html`<tr>
              <td>${e.title}</td><td>${e.teacher_name || '—'}</td><td>${e.classroom || '—'}</td><td>${e.subject || '—'}</td>
              <td class="ltr">${faDigits(e.question_count)}</td><td class="ltr">${faDigits(e.attempt_count)}</td>
              <td><span class="status-pill status-pill--${e.status}">${e.status === 'published' ? 'منتشرشده' : e.status === 'closed' ? 'بسته' : 'پیش‌نویس'}</span></td>
              <td class="ltr">${faDigits(e.duration_minutes)} دقیقه</td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">هنوز آزمونی ساخته نشده است.</p>`}
    </section>
    <section class="panel-card">
      <h2>نکته</h2>
      <p class="muted small">ساخت و تصحیح آزمون در پنل دبیر انجام می‌شود. این صفحه فقط نمای نظارتی مدیر است. برای فعال‌کردن دستیار هوشمند تصحیح، کلید OPENAI_API_KEY را در بخش Secrets تنظیم کنید.</p>
    </section>`;
  return adminShell({ ...opts, path: 'exams', title: 'آزمون‌ها', description: 'نمای نظارتی آزمون‌های همهٔ دبیران', content });
}

/* --------------------------------------------------------------- کارنامه --- */

export function adminReportCards(opts: {
  settings: SettingsRow;
  user: SessionUser;
  students: { id: number; full_name: string; classroom: string | null }[];
  items: ReportCardRow[];
  ok?: string;
  error?: string;
}): Html {
  const content = html`
    ${opts.ok ? html`<p class="alert alert--ok">${opts.ok}</p>` : ''}
    ${opts.error ? html`<p class="alert alert--error">${opts.error}</p>` : ''}
    <section class="panel-card stack--sm">
      <div class="panel-head"><h2>کارنامه‌های بارگذاری‌شده</h2><span class="badge">${faDigits(opts.items.length)} فایل</span></div>
      ${opts.items.length
        ? html`<div class="table-wrap"><table class="data-table">
            <thead><tr><th>دانش‌آموز</th><th>کلاس</th><th>عنوان</th><th>ترم/دوره</th><th>حجم</th><th>تاریخ</th><th>فایل</th><th>عملیات</th></tr></thead>
            <tbody>${each(opts.items, (r) => html`<tr>
              <td>${r.student_name || '—'}</td><td>${r.classroom || '—'}</td>
              <td>${r.title}</td><td>${r.term || '—'}</td>
              <td class="ltr">${formatBytes(r.size)}</td><td class="ltr">${faDate(r.created_at)}</td>
              <td><a href="/media/${r.file_key}" target="_blank" rel="noopener">مشاهده</a></td>
              <td><form class="inline-form" method="post" action="/admin/report-cards/${r.id}/delete" onsubmit="return confirm('این کارنامه حذف شود؟')"><button class="link-danger" type="submit">حذف</button></form></td>
            </tr>`)}</tbody>
          </table></div>`
        : html`<p class="muted">هنوز کارنامه‌ای بارگذاری نشده است.</p>`}
    </section>

    <form class="panel-card stack" method="post" action="/admin/report-cards" enctype="multipart/form-data">
      <h2>بارگذاری کارنامه برای دانش‌آموز</h2>
      <p class="form-hint">فایل کارنامه را انتخاب کن؛ بعد از بارگذاری، همان دانش‌آموز می‌تواند آن را در پنل خودش ببیند.</p>
      <div class="form-grid form-grid--2">
        <div class="field"><label for="rc-student">دانش‌آموز</label><select id="rc-student" name="student_id" required>
          <option value="">— انتخاب دانش‌آموز —</option>
          ${each(opts.students, (s) => html`<option value="${s.id}">${s.full_name}${s.classroom ? ' — ' + s.classroom : ''}</option>`)}
        </select></div>
        <div class="field"><label for="rc-term">ترم / دوره (اختیاری)</label><input id="rc-term" name="term" maxlength="80" placeholder="نوبت اول ۱۴۰۴"></div>
      </div>
      <div class="field"><label for="rc-title">عنوان کارنامه</label><input id="rc-title" name="title" required maxlength="150" placeholder="کارنامهٔ نوبت اول"></div>
      <div class="field"><label for="rc-file">فایل کارنامه (PDF یا تصویر)</label><input id="rc-file" name="file" type="file" accept="application/pdf,image/*" required><span class="form-hint">بدون اتصال R2، سقف فایل ۲ مگابایت است.</span></div>
      <div class="form-actions"><button class="btn btn--dark" type="submit">بارگذاری کارنامه</button></div>
    </form>`;
  return adminShell({ ...opts, path: 'report-cards', title: 'کارنامه‌ها', description: 'بارگذاری و مدیریت کارنامه‌های دانش‌آموزان', content });
}
