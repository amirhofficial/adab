/** مسیرهای تازهٔ پنل مدیریت: کاربران کامل، نتایج پذیرش، مدیران، مسابقات، آزمون‌ها */
import type { Context, Hono } from 'hono';
import type {
  AdmissionResultRow,
  ClassroomRow,
  ContestRow,
  ContestSubmissionRow,
  Env,
  ExamRow,
  PrincipalRow,
  ReportCardRow,
  SessionUser,
  SubjectRow,
} from '../types';
import { hashPassword } from '../lib/auth';
import { getSettings } from '../lib/db';
import { count, one, query, run } from '../lib/sql';
import { storeUpload } from '../lib/media';
import { parseJalaliDate } from '../lib/jalali';
import {
  adminAdmissionResultEdit,
  adminAdmissionResults,
  adminContests,
  adminExams,
  adminPrincipals,
  adminReportCards,
  adminUserEdit,
  adminUsersFull,
  type AdminUserFull,
} from '../pages/admin-extra';

type App = Hono<{ Bindings: Env }>;
type Ctx = Context<{ Bindings: Env }>;

const formText = (fd: FormData, key: string, fallback = ''): string => {
  const v = fd.get(key);
  return typeof v === 'string' ? v.trim() : fallback;
};
const formNum = (fd: FormData, key: string, fallback = 0): number => {
  const n = Number(formText(fd, key, ''));
  return Number.isFinite(n) ? n : fallback;
};
const formIds = (fd: FormData, key: string): number[] =>
  fd.getAll(key).map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0);

async function classrooms(env: Env): Promise<ClassroomRow[]> {
  return query<ClassroomRow>(
    env.DB,
    `SELECT c.*, g.level AS grade_level, f.name AS field_name FROM classrooms c
       LEFT JOIN grades g ON g.id = c.grade_id LEFT JOIN fields_of_study f ON f.id = c.field_id
      ORDER BY g.level, c.name`,
  );
}

async function subjects(env: Env): Promise<SubjectRow[]> {
  return query<SubjectRow>(env.DB, 'SELECT * FROM subjects ORDER BY grade_id, name');
}

async function ensureStudentProfile(env: Env, userId: number, classroomId: number | null, studentNumber: string) {
  const existing = await one<{ id: number }>(env.DB, 'SELECT id FROM students WHERE user_id = ?', userId);
  if (existing) {
    await env.DB.prepare('UPDATE students SET classroom_id = ?, student_number = ? WHERE id = ?')
      .bind(classroomId, studentNumber || null, existing.id)
      .run();
    return;
  }
  await env.DB.prepare('INSERT INTO students (user_id, classroom_id, student_number) VALUES (?, ?, ?)')
    .bind(userId, classroomId, studentNumber || null)
    .run();
}

async function ensureTeacherProfile(env: Env, userId: number, limitMb: number) {
  const existing = await one<{ id: number }>(env.DB, 'SELECT id FROM teachers WHERE user_id = ?', userId);
  if (existing) {
    await env.DB.prepare('UPDATE teachers SET upload_limit_mb = ? WHERE id = ?').bind(limitMb, existing.id).run();
    return existing.id;
  }
  const res = await run(env.DB, 'INSERT INTO teachers (user_id, upload_limit_mb) VALUES (?, ?)', userId, limitMb);
  return Number(res.meta.last_row_id || 0);
}

async function setTeacherAssignments(env: Env, teacherId: number, classroomIds: number[], subjectIds: number[]) {
  await env.DB.prepare('DELETE FROM teacher_classrooms WHERE teacher_id = ?').bind(teacherId).run();
  await env.DB.prepare('DELETE FROM teacher_subjects WHERE teacher_id = ?').bind(teacherId).run();
  for (const classId of classroomIds) {
    await env.DB.prepare('INSERT OR IGNORE INTO teacher_classrooms (teacher_id, classroom_id) VALUES (?, ?)')
      .bind(teacherId, classId)
      .run();
  }
  for (const subjectId of subjectIds) {
    await env.DB.prepare('INSERT OR IGNORE INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)')
      .bind(teacherId, subjectId)
      .run();
  }
}

async function fullUsers(env: Env): Promise<AdminUserFull[]> {
  return query<AdminUserFull>(
    env.DB,
    `SELECT u.id, u.username, u.full_name, u.email, u.phone, u.role, u.is_active, u.created_at,
            s.classroom_id, c.name AS classroom_name, s.student_number,
            t.id AS teacher_id, t.upload_limit_mb,
            COALESCE((SELECT GROUP_CONCAT(tc.classroom_id) FROM teacher_classrooms tc WHERE tc.teacher_id = t.id), '') AS classroom_ids,
            COALESCE((SELECT GROUP_CONCAT(ts.subject_id) FROM teacher_subjects ts WHERE ts.teacher_id = t.id), '') AS subject_ids
       FROM users u
       LEFT JOIN students s ON s.user_id = u.id
       LEFT JOIN classrooms c ON c.id = s.classroom_id
       LEFT JOIN teachers t ON t.user_id = u.id
      ORDER BY u.id ASC`,
  );
}

export function registerAdminExtra(app: App): void {
  /* =============================================================== کاربران */
  app.get('/admin/users', async (c) => {
    const settings = await getSettings(c.env);
    const [items, classList, subjectList] = await Promise.all([fullUsers(c.env), classrooms(c.env), subjects(c.env)]);
    return c.html(
      adminUsersFull({
        settings,
        user: c.get('user') as SessionUser,
        items,
        classrooms: classList,
        subjects: subjectList,
        error: c.req.query('error'),
        ok: c.req.query('ok'),
      }).value,
    );
  });

  app.post('/admin/users', async (c) => {
    const fd = await c.req.formData();
    const username = formText(fd, 'username');
    const fullName = formText(fd, 'full_name');
    const password = formText(fd, 'password');
    const role = formText(fd, 'role', 'student');
    const fail = (msg: string) => c.redirect('/admin/users?error=' + encodeURIComponent(msg));
    if (!username || !fullName || password.length < 8) return fail('نام، نام کاربری و رمز عبور (حداقل ۸ کاراکتر) الزامی است.');
    if (!['student', 'teacher', 'admin'].includes(role)) return fail('نقش نامعتبر است.');
    const exists = await one<{ id: number }>(c.env.DB, 'SELECT id FROM users WHERE username = ?', username);
    if (exists) return fail('این نام کاربری قبلاً ثبت شده است.');
    const hash = await hashPassword(password);
    const inserted = await run(
      c.env.DB,
      'INSERT INTO users (username, email, password_hash, full_name, role, phone) VALUES (?, ?, ?, ?, ?, ?)',
      username,
      formText(fd, 'email'),
      hash,
      fullName,
      role,
      formText(fd, 'phone'),
    );
    const userId = Number(inserted.meta.last_row_id || 0);
    if (!userId) return fail('ساخت کاربر ناموفق بود.');
    try {
      if (role === 'student') {
        await ensureStudentProfile(c.env, userId, formNum(fd, 'classroom_id') || null, formText(fd, 'student_number'));
      } else if (role === 'teacher') {
        const teacherId = await ensureTeacherProfile(c.env, userId, Math.min(200, Math.max(1, formNum(fd, 'upload_limit_mb', 20))));
        await setTeacherAssignments(c.env, teacherId, formIds(fd, 'classrooms'), formIds(fd, 'subjects'));
      }
    } catch {
      return fail('کاربر ساخته شد اما اطلاعات کلاس/درس ثبت نشد. از صفحهٔ ویرایش کامل کنید.');
    }
    return c.redirect('/admin/users?ok=' + encodeURIComponent('کاربر ساخته شد.'));
  });

  app.get('/admin/users/:id/edit', async (c) => {
    const settings = await getSettings(c.env);
    const item = (await fullUsers(c.env)).find((u) => u.id === Number(c.req.param('id')));
    if (!item) return c.redirect('/admin/users');
    const [classList, subjectList] = await Promise.all([classrooms(c.env), subjects(c.env)]);
    return c.html(
      adminUserEdit({
        settings,
        user: c.get('user') as SessionUser,
        item,
        classrooms: classList,
        subjects: subjectList,
        error: c.req.query('error'),
      }).value,
    );
  });

  app.post('/admin/users/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const fd = await c.req.formData();
    const item = await one<{ id: number; role: string }>(c.env.DB, 'SELECT id, role FROM users WHERE id = ?', id);
    if (!item) return c.redirect('/admin/users');
    await c.env.DB.prepare('UPDATE users SET full_name = ?, email = ?, phone = ? WHERE id = ?')
      .bind(formText(fd, 'full_name'), formText(fd, 'email'), formText(fd, 'phone'), id)
      .run();
    if (item.role === 'student') {
      await ensureStudentProfile(c.env, id, formNum(fd, 'classroom_id') || null, formText(fd, 'student_number'));
    } else if (item.role === 'teacher') {
      const teacherId = await ensureTeacherProfile(c.env, id, Math.min(200, Math.max(1, formNum(fd, 'upload_limit_mb', 20))));
      await setTeacherAssignments(c.env, teacherId, formIds(fd, 'classrooms'), formIds(fd, 'subjects'));
    }
    return c.redirect('/admin/users?ok=' + encodeURIComponent('تغییرات کاربر ذخیره شد.'));
  });

  app.post('/admin/users/:id/password', async (c) => {
    const id = Number(c.req.param('id'));
    const fd = await c.req.formData();
    const password = formText(fd, 'password');
    if (password.length < 8) {
      return c.redirect(`/admin/users/${id}/edit?error=` + encodeURIComponent('رمز باید حداقل ۸ کاراکتر باشد.'));
    }
    await c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .bind(await hashPassword(password), id)
      .run();
    return c.redirect(`/admin/users/${id}/edit?error=` + encodeURIComponent('رمز عبور تغییر کرد.'));
  });

  app.post('/admin/users/:id/role', async (c) => {
    const me = c.get('user') as SessionUser;
    const id = Number(c.req.param('id'));
    const fd = await c.req.formData();
    const role = formText(fd, 'role', 'student');
    if (!['student', 'teacher', 'admin'].includes(role)) return c.redirect('/admin/users');
    if (id === me.id) return c.redirect('/admin/users?error=' + encodeURIComponent('نقش حساب خودتان را تغییر ندهید.'));
    await c.env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(role, id).run();
    if (role === 'student') await ensureStudentProfile(c.env, id, null, '');
    if (role === 'teacher') await ensureTeacherProfile(c.env, id, 20);
    return c.redirect('/admin/users?ok=' + encodeURIComponent('نقش کاربر تغییر کرد.'));
  });

  app.post('/admin/users/:id/toggle', async (c) => {
    const me = c.get('user') as SessionUser;
    const id = Number(c.req.param('id'));
    if (id === me.id) return c.redirect('/admin/users?error=' + encodeURIComponent('حساب خودتان را غیرفعال نکنید.'));
    await c.env.DB.prepare('UPDATE users SET is_active = 1 - is_active WHERE id = ?').bind(id).run();
    return c.redirect('/admin/users?ok=' + encodeURIComponent('وضعیت کاربر تغییر کرد.'));
  });

  app.post('/admin/users/:id/delete', async (c) => {
    const me = c.get('user') as SessionUser;
    const id = Number(c.req.param('id'));
    if (id === me.id) return c.redirect('/admin/users?error=' + encodeURIComponent('حساب خودتان را حذف نکنید.'));
    await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
    return c.redirect('/admin/users?ok=' + encodeURIComponent('کاربر حذف شد.'));
  });

  /* ======================================================= نتایج پذیرش */
  const admissionList = async (env: Env) =>
    query<AdmissionResultRow & { classroom: string | null }>(
      env.DB,
      `SELECT ar.*, c.name AS classroom FROM admission_results ar
         LEFT JOIN classrooms c ON c.id = ar.classroom_id ORDER BY ar.created_at DESC`,
    );

  app.get('/admin/admission-results', async (c) => {
    const settings = await getSettings(c.env);
    const [items, classList] = await Promise.all([admissionList(c.env), classrooms(c.env)]);
    return c.html(
      adminAdmissionResults({
        settings,
        user: c.get('user') as SessionUser,
        items,
        classrooms: classList,
        ok: c.req.query('ok'),
        error: c.req.query('error'),
      }).value,
    );
  });

  app.post('/admin/admission-results', async (c) => {
    const fd = await c.req.formData();
    const fullName = formText(fd, 'full_name');
    const username = formText(fd, 'username');
    if (!fullName || !username) {
      return c.redirect('/admin/admission-results?error=' + encodeURIComponent('نام و نام کاربری الزامی است.'));
    }
    const exists = await one<{ id: number }>(c.env.DB, 'SELECT id FROM admission_results WHERE username = ?', username);
    if (exists) {
      return c.redirect('/admin/admission-results?error=' + encodeURIComponent('این نام کاربری قبلاً ثبت شده است.'));
    }
    await c.env.DB.prepare(
      `INSERT INTO admission_results (full_name, username, national_code, status, exam_score, note, classroom_id, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        fullName,
        username,
        formText(fd, 'national_code'),
        ['accepted', 'rejected', 'waiting'].includes(formText(fd, 'status')) ? formText(fd, 'status') : 'waiting',
        Math.max(0, Math.min(100, formNum(fd, 'exam_score'))),
        formText(fd, 'note'),
        formNum(fd, 'classroom_id') || null,
        fd.get('is_published') ? 1 : 0,
      )
      .run();
    return c.redirect('/admin/admission-results?ok=' + encodeURIComponent('نتیجه ثبت شد.'));
  });

  app.get('/admin/admission-results/:id/edit', async (c) => {
    const settings = await getSettings(c.env);
    const items = await admissionList(c.env);
    const item = items.find((r) => r.id === Number(c.req.param('id')));
    if (!item) return c.redirect('/admin/admission-results');
    const classList = await classrooms(c.env);
    return c.html(
      adminAdmissionResultEdit({
        settings,
        user: c.get('user') as SessionUser,
        item,
        classrooms: classList,
      }).value,
    );
  });

  app.post('/admin/admission-results/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const fd = await c.req.formData();
    await c.env.DB.prepare(
      `UPDATE admission_results SET full_name = ?, username = ?, national_code = ?, status = ?, exam_score = ?,
         note = ?, classroom_id = ?, is_published = ?, updated_at = datetime('now') WHERE id = ?`,
    )
      .bind(
        formText(fd, 'full_name'),
        formText(fd, 'username'),
        formText(fd, 'national_code'),
        ['accepted', 'rejected', 'waiting'].includes(formText(fd, 'status')) ? formText(fd, 'status') : 'waiting',
        Math.max(0, Math.min(100, formNum(fd, 'exam_score'))),
        formText(fd, 'note'),
        formNum(fd, 'classroom_id') || null,
        fd.get('is_published') ? 1 : 0,
        id,
      )
      .run();
    return c.redirect('/admin/admission-results?ok=' + encodeURIComponent('نتیجه ذخیره شد.'));
  });

  app.post('/admin/admission-results/:id/delete', async (c) => {
    await c.env.DB.prepare('DELETE FROM admission_results WHERE id = ?').bind(Number(c.req.param('id'))).run();
    return c.redirect('/admin/admission-results?ok=' + encodeURIComponent('نتیجه حذف شد.'));
  });

  /* ============================================================= مدیران */
  app.get('/admin/principals', async (c) => {
    const settings = await getSettings(c.env);
    const items = await query<PrincipalRow>(c.env.DB, 'SELECT * FROM principals ORDER BY sort_order ASC, id ASC');
    return c.html(
      adminPrincipals({ settings, user: c.get('user') as SessionUser, items, ok: c.req.query('ok'), error: c.req.query('error') }).value,
    );
  });

  app.get('/admin/principals/:id/edit', async (c) => {
    const settings = await getSettings(c.env);
    const items = await query<PrincipalRow>(c.env.DB, 'SELECT * FROM principals ORDER BY sort_order ASC, id ASC');
    const editing = items.find((p) => p.id === Number(c.req.param('id')));
    if (!editing) return c.redirect('/admin/principals');
    return c.html(
      adminPrincipals({ settings, user: c.get('user') as SessionUser, items, editing }).value,
    );
  });

  async function principalPayload(env: Env, fd: FormData, currentPhoto?: string) {
    let photoKey = currentPhoto || '';
    const file = fd.get('photo');
    if (file instanceof File && file.size > 0) {
      const stored = await storeUpload(env, file, 'principals', 2 * 1024 * 1024);
      photoKey = stored.key;
    }
    return {
      full_name: formText(fd, 'full_name'),
      photo_key: photoKey,
      start_year: formText(fd, 'start_year'),
      end_year: formText(fd, 'end_year'),
      bio: formText(fd, 'bio'),
      sort_order: formNum(fd, 'sort_order'),
      is_current: fd.get('is_current') ? 1 : 0,
      is_published: fd.get('is_published') ? 1 : 0,
    };
  }

  app.post('/admin/principals', async (c) => {
    const fd = await c.req.formData();
    try {
      const p = await principalPayload(c.env, fd);
      if (!p.full_name) return c.redirect('/admin/principals?error=' + encodeURIComponent('نام مدیر الزامی است.'));
      if (p.is_current) await c.env.DB.prepare('UPDATE principals SET is_current = 0').run();
      await c.env.DB.prepare(
        `INSERT INTO principals (full_name, photo_key, start_year, end_year, bio, sort_order, is_current, is_published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(p.full_name, p.photo_key, p.start_year, p.end_year, p.bio, p.sort_order, p.is_current, p.is_published)
        .run();
      return c.redirect('/admin/principals?ok=' + encodeURIComponent('مدیر ثبت شد.'));
    } catch (err) {
      return c.redirect('/admin/principals?error=' + encodeURIComponent((err as Error).message));
    }
  });

  app.post('/admin/principals/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const fd = await c.req.formData();
    const current = await one<PrincipalRow>(c.env.DB, 'SELECT * FROM principals WHERE id = ?', id);
    if (!current) return c.redirect('/admin/principals');
    try {
      const p = await principalPayload(c.env, fd, current.photo_key);
      if (p.is_current) await c.env.DB.prepare('UPDATE principals SET is_current = 0').run();
      await c.env.DB.prepare(
        `UPDATE principals SET full_name = ?, photo_key = ?, start_year = ?, end_year = ?, bio = ?,
           sort_order = ?, is_current = ?, is_published = ? WHERE id = ?`,
      )
        .bind(p.full_name, p.photo_key, p.start_year, p.end_year, p.bio, p.sort_order, p.is_current, p.is_published, id)
        .run();
      return c.redirect('/admin/principals?ok=' + encodeURIComponent('تغییرات ذخیره شد.'));
    } catch (err) {
      return c.redirect('/admin/principals?error=' + encodeURIComponent((err as Error).message));
    }
  });

  app.post('/admin/principals/:id/delete', async (c) => {
    await c.env.DB.prepare('DELETE FROM principals WHERE id = ?').bind(Number(c.req.param('id'))).run();
    return c.redirect('/admin/principals?ok=' + encodeURIComponent('مدیر حذف شد.'));
  });

  /* ============================================================ مسابقات */
  const contestData = async (env: Env) => {
    const [contests, submissions] = await Promise.all([
      query<ContestRow>(env.DB, 'SELECT * FROM contests ORDER BY created_at DESC'),
      query<ContestSubmissionRow>(
        env.DB,
        `SELECT cs.*, c.title AS contest_title, u.full_name AS student_name
           FROM contest_submissions cs JOIN contests c ON c.id = cs.contest_id
           JOIN students st ON st.id = cs.student_id JOIN users u ON u.id = st.user_id
          ORDER BY cs.created_at DESC`,
      ),
    ]);
    return { contests, submissions };
  };

  app.get('/admin/contests', async (c) => {
    const settings = await getSettings(c.env);
    const { contests, submissions } = await contestData(c.env);
    return c.html(
      adminContests({
        settings,
        user: c.get('user') as SessionUser,
        contests,
        submissions,
        ok: c.req.query('ok'),
        error: c.req.query('error'),
      }).value,
    );
  });

  app.post('/admin/contests', async (c) => {
    const fd = await c.req.formData();
    const title = formText(fd, 'title');
    if (!title) return c.redirect('/admin/contests?error=' + encodeURIComponent('عنوان مسابقه الزامی است.'));
    await c.env.DB.prepare('INSERT INTO contests (title, description, deadline, is_open) VALUES (?, ?, ?, 1)')
      .bind(title, formText(fd, 'description'), parseJalaliDate(formText(fd, 'deadline')))
      .run();
    return c.redirect('/admin/contests?ok=' + encodeURIComponent('مسابقه ساخته شد.'));
  });

  app.post('/admin/contests/:id/toggle', async (c) => {
    await c.env.DB.prepare('UPDATE contests SET is_open = 1 - is_open WHERE id = ?')
      .bind(Number(c.req.param('id')))
      .run();
    return c.redirect('/admin/contests?ok=' + encodeURIComponent('وضعیت مسابقه تغییر کرد.'));
  });

  app.post('/admin/contests/:id/delete', async (c) => {
    await c.env.DB.prepare('DELETE FROM contests WHERE id = ?').bind(Number(c.req.param('id'))).run();
    return c.redirect('/admin/contests?ok=' + encodeURIComponent('مسابقه حذف شد.'));
  });

  app.post('/admin/contest-submissions/:id', async (c) => {
    const fd = await c.req.formData();
    const status = formText(fd, 'status', 'new');
    await c.env.DB.prepare('UPDATE contest_submissions SET status = ?, admin_note = ? WHERE id = ?')
      .bind(['new', 'approved', 'rejected'].includes(status) ? status : 'new', formText(fd, 'admin_note'), Number(c.req.param('id')))
      .run();
    return c.redirect('/admin/contests?ok=' + encodeURIComponent('بررسی اثر ذخیره شد.'));
  });

  /* ============================================================ کارنامه‌ها */
  async function reportCardData(env: Env) {
    const [students, items] = await Promise.all([
      query<{ id: number; full_name: string; classroom: string | null }>(
        env.DB,
        `SELECT s.id, u.full_name, c.name AS classroom FROM students s
           JOIN users u ON u.id = s.user_id LEFT JOIN classrooms c ON c.id = s.classroom_id
          WHERE u.is_active = 1 ORDER BY c.name, u.full_name`,
      ),
      query<ReportCardRow>(
        env.DB,
        `SELECT rc.*, u.full_name AS student_name, c.name AS classroom
           FROM report_cards rc JOIN students s ON s.id = rc.student_id
           JOIN users u ON u.id = s.user_id LEFT JOIN classrooms c ON c.id = s.classroom_id
          ORDER BY rc.created_at DESC, rc.id DESC`,
      ),
    ]);
    return { students, items };
  }

  app.get('/admin/report-cards', async (c) => {
    const settings = await getSettings(c.env);
    const { students, items } = await reportCardData(c.env);
    return c.html(
      adminReportCards({
        settings,
        user: c.get('user') as SessionUser,
        students,
        items,
        ok: c.req.query('ok'),
        error: c.req.query('error'),
      }).value,
    );
  });

  app.post('/admin/report-cards', async (c) => {
    const fd = await c.req.formData();
    const studentId = formNum(fd, 'student_id');
    const title = formText(fd, 'title');
    const file = fd.get('file');
    if (!studentId || !title) {
      return c.redirect('/admin/report-cards?error=' + encodeURIComponent('دانش‌آموز و عنوان کارنامه الزامی است.'));
    }
    if (!(file instanceof File) || !file.size) {
      return c.redirect('/admin/report-cards?error=' + encodeURIComponent('فایل کارنامه را انتخاب کن.'));
    }
    const settings = await getSettings(c.env);
    try {
      const stored = await storeUpload(c.env, file, `report-cards/${studentId}`, Math.max(5, Number(settings.teacher_upload_mb) || 20) * 1024 * 1024);
      const user = c.get('user') as SessionUser;
      await c.env.DB.prepare(
        `INSERT INTO report_cards (student_id, title, term, file_key, file_name, size, mime, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(studentId, title, formText(fd, 'term'), stored.key, file.name, stored.size, file.type || '', user.id)
        .run();
    } catch (err) {
      return c.redirect('/admin/report-cards?error=' + encodeURIComponent((err as Error).message));
    }
    return c.redirect('/admin/report-cards?ok=' + encodeURIComponent('کارنامه بارگذاری شد و برای دانش‌آموز قابل مشاهده است.'));
  });

  app.post('/admin/report-cards/:id/delete', async (c) => {
    await c.env.DB.prepare('DELETE FROM report_cards WHERE id = ?').bind(Number(c.req.param('id'))).run();
    return c.redirect('/admin/report-cards?ok=' + encodeURIComponent('کارنامه حذف شد.'));
  });

  /* ============================================================= آزمون‌ها */
  app.get('/admin/exams', async (c) => {
    const settings = await getSettings(c.env);
    const items = await query<ExamRow & { question_count: number; attempt_count: number; teacher_name: string }>(
      c.env.DB,
      `SELECT e.*, c.name AS classroom, s.name AS subject, u.full_name AS teacher_name,
              (SELECT COUNT(*) FROM exam_questions q WHERE q.exam_id = e.id) AS question_count,
              (SELECT COUNT(*) FROM exam_attempts a WHERE a.exam_id = e.id AND a.status != 'in_progress') AS attempt_count
         FROM exams e LEFT JOIN classrooms c ON c.id = e.classroom_id
         LEFT JOIN subjects s ON s.id = e.subject_id LEFT JOIN users u ON u.id = e.teacher_id
        ORDER BY e.created_at DESC`,
    );
    return c.html(adminExams({ settings, user: c.get('user') as SessionUser, items }).value);
  });
}
