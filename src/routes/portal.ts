/**
 * مسیرهای پنل دانش‌آموز و دبیر، آزمون آنلاین، حضور و غیاب،
 * مسابقات، پیام‌ها، آزمون خودشناسی و استعلام نتیجهٔ پذیرش.
 */
import type { Context, Hono } from 'hono';
import type {
  AdmissionResultRow,
  AnnouncementRow,
  AnswerRow,
  AttemptRow,
  ClassroomRow,
  ContestRow,
  ContestSubmissionRow,
  Env,
  ExamRow,
  MaterialRow,
  MessageRow,
  QuestionRow,
  ReportCardRow,
  SessionUser,
  StudentProfile,
  SubjectRow,
} from '../types';
import { isAdmin } from '../lib/auth';
import { getSettings } from '../lib/db';
import { count, minutesBetween, nowLocal, one, parseJson, query, run, todayLocal } from '../lib/sql';
import { formatBytes, storeUpload } from '../lib/media';
import { parseJalaliDate, parseJalaliDateTime } from '../lib/jalali';
import { analyzeSelfTest, SELF_TEST_QUESTIONS } from '../data/self-test';
import { aiAvailable, suggestGrade } from '../lib/ai';
import {
  admissionResultPage,
  examQuestionsList,
  examResultPage,
  examTakePage,
  selfTestPage,
  studentAttendancePage,
  studentContestsPage,
  studentExamsPage,
  studentGradesPage,
  studentHomePage,
  studentMaterialsPage,
  studentReportCardsPage,
  studentMessagesPage,
  teacherAttendancePage,
  teacherExamFormPage,
  teacherExamsPage,
  teacherGradingList,
  teacherGradingPage,
  teacherHomePage,
  teacherMaterialsPage,
  teacherMessagesPage,
} from '../pages/portal';

type Ctx = Context<{ Bindings: Env }>;
type App = Hono<{ Bindings: Env }>;

const str = (b: Record<string, string | File>, key: string, fallback = ''): string =>
  typeof b[key] === 'string' ? (b[key] as string).trim() : fallback;
const num = (b: Record<string, string | File>, key: string, fallback = 0): number => {
  const n = Number(str(b, key, ''));
  return Number.isFinite(n) ? n : fallback;
};
const bool = (b: Record<string, string | File>, key: string): boolean => {
  const v = str(b, key);
  return v === 'on' || v === '1' || v === 'true';
};
const fileOf = (b: Record<string, string | File>, key: string): File | null => {
  const f = b[key];
  return f instanceof File && f.size > 0 ? f : null;
};

const gradeLabel = (level: number | null | undefined): string =>
  level === 10 ? 'دهم' : level === 11 ? 'یازدهم' : level === 12 ? 'دوازدهم' : '';

async function studentProfile(env: Env, userId: number): Promise<StudentProfile | null> {
  return one<StudentProfile>(
    env.DB,
    `SELECT s.id, s.user_id, s.classroom_id, s.student_number,
            c.name AS classroom, g.level AS grade_level, f.name AS field
       FROM students s
       LEFT JOIN classrooms c ON c.id = s.classroom_id
       LEFT JOIN grades g ON g.id = c.grade_id
       LEFT JOIN fields_of_study f ON f.id = c.field_id
      WHERE s.user_id = ?`,
    userId,
  );
}

async function teacherInfo(env: Env, userId: number): Promise<{
  id: number;
  upload_limit_mb: number;
  classrooms: ClassroomRow[];
  subjects: SubjectRow[];
} | null> {
  const t = await one<{ id: number; upload_limit_mb: number }>(
    env.DB,
    'SELECT id, upload_limit_mb FROM teachers WHERE user_id = ?',
    userId,
  );
  if (!t) return null;
  const [classrooms, subjects] = await Promise.all([
    query<ClassroomRow>(
      env.DB,
      `SELECT c.*, g.level AS grade_level, f.name AS field_name
         FROM teacher_classrooms tc
         JOIN classrooms c ON c.id = tc.classroom_id
         LEFT JOIN grades g ON g.id = c.grade_id
         LEFT JOIN fields_of_study f ON f.id = c.field_id
        WHERE tc.teacher_id = ? ORDER BY c.name`,
      t.id,
    ),
    query<SubjectRow>(
      env.DB,
      'SELECT s.* FROM teacher_subjects ts JOIN subjects s ON s.id = ts.subject_id WHERE ts.teacher_id = ? ORDER BY s.name',
      t.id,
    ),
  ]);
  return { id: t.id, upload_limit_mb: Number(t.upload_limit_mb) || 20, classrooms, subjects };
}

function openWindow(exam: ExamRow): boolean {
  const now = nowLocal();
  if (exam.status !== 'published') return false;
  if (exam.starts_at && now < exam.starts_at.replace('T', ' ')) return false;
  if (exam.ends_at && now > exam.ends_at.replace('T', ' ')) return false;
  return true;
}

function optionsOf(q: QuestionRow): string[] {
  const raw = parseJson<unknown>(q.options_json, []);
  return Array.isArray(raw) ? raw.map((x) => String(x)) : [];
}

function examQuestionsOrder(exam: ExamRow, attemptId: number): 'order' {
  return exam.shuffle_questions ? 'order' : 'order';
}

async function gradeAttempt(env: Env, attempt: AttemptRow): Promise<void> {
  const questions = await query<QuestionRow>(env.DB, 'SELECT * FROM exam_questions WHERE exam_id = ?', attempt.exam_id);
  const answers = await query<AnswerRow>(env.DB, 'SELECT * FROM exam_answers WHERE attempt_id = ?', attempt.id);
  const byQuestion = new Map(answers.map((a) => [a.question_id, a]));
  let score = 0;
  let max = 0;
  let pending = false;
  for (const q of questions) {
    max += Number(q.points) || 0;
    const a = byQuestion.get(q.id);
    if (!a) {
      pending = pending || q.kind !== 'mcq';
      continue;
    }
    if (q.kind === 'mcq') {
      const correct = q.correct_option !== null && q.correct_option === a.selected_option;
      const awarded = correct ? Number(q.points) : 0;
      score += awarded;
      await env.DB.prepare('UPDATE exam_answers SET awarded_points = ? WHERE id = ?').bind(awarded, a.id).run();
    } else {
      score += Number(a.awarded_points) || 0;
      if (!a.feedback && !a.awarded_points) pending = true;
    }
  }
  await env.DB.prepare('UPDATE exam_attempts SET score = ?, max_score = ?, status = ? WHERE id = ?')
    .bind(score, max, pending ? 'submitted' : 'graded', attempt.id)
    .run();
}

/* ============================================================================
   ثبت مسیرها
   ============================================================================ */

export function registerPortal(app: App): void {
  /* ---------------------------------------------------------------- گیت‌ها */
  app.use('/panel', async (c, next) => {
    const user = c.get('user');
    if (!user) return c.redirect('/login/?next=/panel/');
    if (isAdmin(user)) return c.redirect('/admin/');
    if (user.role === 'teacher') return c.redirect('/teacher/');
    await next();
  });
  app.use('/panel/*', async (c, next) => {
    const user = c.get('user');
    if (!user) return c.redirect('/login/?next=/panel/');
    if (isAdmin(user)) return c.redirect('/admin/');
    if (user.role === 'teacher') return c.redirect('/teacher/');
    await next();
  });

  app.use('/teacher', async (c, next) => {
    const user = c.get('user');
    if (!user) return c.redirect('/login/?next=/teacher/');
    if (isAdmin(user)) return c.redirect('/admin/');
    if (user.role !== 'teacher') return c.redirect('/panel/');
    await next();
  });
  app.use('/teacher/*', async (c, next) => {
    const user = c.get('user');
    if (!user) return c.redirect('/login/?next=/teacher/');
    if (isAdmin(user)) return c.redirect('/admin/');
    if (user.role !== 'teacher') return c.redirect('/panel/');
    await next();
  });

  /* ================================================== دانش‌آموز: داشبورد */
  app.get('/panel', async (c) => {
    const user = c.get('user') as SessionUser;
    const env = c.env;
    const settings = await getSettings(env);
    const profile = await studentProfile(env, user.id);
    if (!profile) {
      return c.html(
        studentHomePage({
          settings,
          user,
          admissionOpen: Number(settings.admission_open ?? 1) === 1,
          data: {
            profile: { classroom: null, grade: null, field: null, studentNumber: null },
            stats: { average: null, attendance: null, openExams: 0, unread: 0, gradedExams: 0, materials: 0 },
            announcements: [],
            upcomingExams: [],
          },
        }).value,
      );
    }
    const classId = profile.classroom_id;
    const [avgRow, attendanceRows, openExams, unread, gradedExams, materials, announcements, upcoming] =
      await Promise.all([
        one<{ avg: number | null }>(env.DB, 'SELECT AVG(score) AS avg FROM grade_records WHERE student_id = ?', profile.id),
        query<{ status: string }>(env.DB, 'SELECT status FROM attendance WHERE student_id = ?', profile.id),
        count(
          env.DB,
          `SELECT COUNT(*) AS n FROM exams WHERE classroom_id = ? AND status = 'published'
             AND (starts_at = '' OR starts_at <= ?) AND (ends_at = '' OR ends_at >= ?)`,
          classId ?? -1,
          nowLocal(),
          nowLocal(),
        ),
        count(env.DB, 'SELECT COUNT(*) AS n FROM messages WHERE receiver_id = ? AND is_read = 0', user.id),
        count(env.DB, 'SELECT COUNT(*) AS n FROM exam_attempts WHERE student_id = ? AND status = ?', profile.id, 'graded'),
        classId
          ? count(env.DB, 'SELECT COUNT(*) AS n FROM materials WHERE classroom_id = ? OR classroom_id IS NULL', classId)
          : count(env.DB, 'SELECT COUNT(*) AS n FROM materials WHERE classroom_id IS NULL'),
        query<AnnouncementRow>(
          env.DB,
          classId
            ? `SELECT * FROM announcements WHERE is_published = 1 AND (classroom_id IS NULL OR classroom_id = ?) ORDER BY created_at DESC LIMIT 5`
            : `SELECT * FROM announcements WHERE is_published = 1 AND classroom_id IS NULL ORDER BY created_at DESC LIMIT 5`,
          ...(classId ? [classId] : []),
        ),
        classId
          ? query<ExamRow>(
              env.DB,
              `SELECT e.*, c.name AS classroom, s.name AS subject
                 FROM exams e LEFT JOIN classrooms c ON c.id = e.classroom_id LEFT JOIN subjects s ON s.id = e.subject_id
                WHERE e.classroom_id = ? AND e.status = 'published'
                  AND (e.ends_at = '' OR e.ends_at >= ?)
                ORDER BY e.starts_at ASC, e.id DESC LIMIT 4`,
              classId,
              nowLocal(),
            )
          : Promise.resolve([]),
      ]);

    const total = attendanceRows.length;
    const present = attendanceRows.filter((r) => r.status === 'present' || r.status === 'late').length;

    const content = studentHomePage({
      settings,
      user,
      admissionOpen: Number(settings.admission_open ?? 1) === 1,
      data: {
        profile: {
          classroom: profile.classroom,
          grade: gradeLabel(profile.grade_level),
          field: profile.field,
          studentNumber: profile.student_number,
        },
        stats: {
          average: avgRow?.avg != null ? Math.round(Number(avgRow.avg) * 10) / 10 : null,
          attendance: total ? Math.round((present / total) * 100) : null,
          openExams,
          unread,
          gradedExams,
          materials,
        },
        announcements,
        upcomingExams: upcoming,
      },
    });
    return c.html(content.value);
  });

  /* ==================================================== دانش‌آموز: کارنامه */
  app.get('/panel/report-cards', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const profile = await studentProfile(c.env, user.id);
    const rows = profile
      ? await query<ReportCardRow>(
          c.env.DB,
          'SELECT * FROM report_cards WHERE student_id = ? ORDER BY created_at DESC, id DESC',
          profile.id,
        )
      : [];
    return c.html(studentReportCardsPage({ settings, user, rows }).value);
  });

  app.get('/panel/grades', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const profile = await studentProfile(c.env, user.id);
    if (!profile) return c.redirect('/panel/');
    const rows = await query<{
      subject: string;
      score: number;
      description: string;
      exam_type: string;
      term: string;
      created_at: string;
    }>(
      c.env.DB,
      `SELECT s.name AS subject, gr.score, gr.description, gr.exam_type, gr.term, gr.created_at
         FROM grade_records gr JOIN subjects s ON s.id = gr.subject_id
        WHERE gr.student_id = ? ORDER BY gr.created_at ASC, gr.id ASC`,
      profile.id,
    );
    const avg = rows.length ? rows.reduce((a, r) => a + Number(r.score), 0) / rows.length : null;
    return c.html(
      studentGradesPage({ settings, user, rows, average: avg != null ? Math.round(avg * 10) / 10 : null }).value,
    );
  });

  /* ====================================================== دانش‌آموز: آزمون */
  app.get('/panel/exams', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const profile = await studentProfile(c.env, user.id);
    if (!profile?.classroom_id) {
      return c.html(
        studentExamsPage({ settings, user, open: [], past: [] }).value,
      );
    }
    const exams = await query<ExamRow>(
      c.env.DB,
      `SELECT e.*, c.name AS classroom, s.name AS subject FROM exams e
         LEFT JOIN classrooms c ON c.id = e.classroom_id LEFT JOIN subjects s ON s.id = e.subject_id
        WHERE e.classroom_id = ? AND (e.status = 'published' OR e.status = 'closed')
        ORDER BY e.created_at DESC`,
      profile.classroom_id,
    );
    const attempts = await query<AttemptRow>(
      c.env.DB,
      'SELECT * FROM exam_attempts WHERE student_id = ?',
      profile.id,
    );
    const byExam = new Map(attempts.map((a) => [a.exam_id, a]));
    const open: { exam: ExamRow; attempt: AttemptRow | null }[] = [];
    const past: { exam: ExamRow; attempt: AttemptRow }[] = [];
    for (const exam of exams) {
      const attempt = byExam.get(exam.id) || null;
      if (attempt && attempt.status !== 'in_progress') {
        past.push({ exam, attempt });
      } else if (openWindow(exam)) {
        open.push({ exam, attempt });
      }
    }
    return c.html(studentExamsPage({ settings, user, open, past }).value);
  });

  app.get('/panel/exams/:id', async (c) => {
    const user = c.get('user') as SessionUser;
    const env = c.env;
    const settings = await getSettings(env);
    const examId = Number(c.req.param('id'));
    const profile = await studentProfile(env, user.id);
    if (!profile?.classroom_id) return c.redirect('/panel/exams/');
    const exam = await one<ExamRow>(
      env.DB,
      `SELECT e.*, c.name AS classroom, s.name AS subject FROM exams e
         LEFT JOIN classrooms c ON c.id = e.classroom_id LEFT JOIN subjects s ON s.id = e.subject_id
        WHERE e.id = ?`,
      examId,
    );
    if (!exam || exam.classroom_id !== profile.classroom_id) return c.redirect('/panel/exams/');
    let attempt = await one<AttemptRow>(
      env.DB,
      'SELECT * FROM exam_attempts WHERE exam_id = ? AND student_id = ?',
      examId,
      profile.id,
    );
    if (attempt && attempt.status !== 'in_progress') {
      return c.redirect(`/panel/exams/${examId}/result/`);
    }
    if (!openWindow(exam)) return c.redirect('/panel/exams/');

    const questions = await query<QuestionRow>(
      env.DB,
      'SELECT * FROM exam_questions WHERE exam_id = ? ORDER BY sort_order ASC, id ASC',
      examId,
    );
    if (!questions.length) {
      return c.redirect('/panel/exams/');
    }
    const maxScore = questions.reduce((a, q) => a + Number(q.points), 0);
    if (!attempt) {
      const inserted = await run(
        env.DB,
        "INSERT INTO exam_attempts (exam_id, student_id, status, max_score, started_at) VALUES (?, ?, 'in_progress', ?, ?)",
        examId,
        profile.id,
        maxScore,
        nowLocal(),
      );
      const id = Number(inserted.meta.last_row_id || 0);
      attempt = await one<AttemptRow>(env.DB, 'SELECT * FROM exam_attempts WHERE id = ?', id);
    }
    if (!attempt) return c.redirect('/panel/exams/');

    const elapsed = minutesBetween(attempt.started_at, nowLocal());
    if (elapsed > exam.duration_minutes + 2) {
      await gradeAttempt(env, attempt);
      return c.redirect(`/panel/exams/${examId}/result/`);
    }

    const ordered = exam.shuffle_questions
      ? [...questions].sort((a, b) => ((a.id * 7 + attempt!.id) % 11) - ((b.id * 7 + attempt!.id) % 11))
      : questions;

    return c.html(
      examTakePage({
        settings,
        user,
        exam,
        attempt,
        remainingSeconds: Math.max(1, exam.duration_minutes * 60 - elapsed * 60),
        allowBack: !!exam.allow_back,
        questions: ordered.map((q) => ({
          id: q.id,
          kind: q.kind,
          prompt: q.prompt,
          image_key: q.image_key,
          options: optionsOf(q),
          points: Number(q.points),
        })),
      }).value,
    );
  });

  app.post('/panel/exams/:id/submit', async (c) => {
    const user = c.get('user') as SessionUser;
    const env = c.env;
    const examId = Number(c.req.param('id'));
    const profile = await studentProfile(env, user.id);
    if (!profile) return c.redirect('/panel/exams/');
    const attempt = await one<AttemptRow>(
      env.DB,
      'SELECT * FROM exam_attempts WHERE exam_id = ? AND student_id = ?',
      examId,
      profile.id,
    );
    if (!attempt || attempt.status !== 'in_progress') return c.redirect(`/panel/exams/${examId}/result/`);
    const body = await c.req.parseBody();
    if (Number(str(body, 'attempt')) !== attempt.id) return c.redirect('/panel/exams/');

    const questions = await query<QuestionRow>(env.DB, 'SELECT * FROM exam_questions WHERE exam_id = ?', examId);
    for (const q of questions) {
      const text = str(body, `q_${q.id}`);
      const selected = body[`q_${q.id}`] !== undefined && typeof body[`q_${q.id}`] === 'string' && q.kind === 'mcq'
        ? num(body, `q_${q.id}`, -1)
        : null;
      const answerText = q.kind === 'mcq' ? (selected !== null ? optionsOf(q)[selected] || '' : '') : text;
      await env.DB.prepare(
        `INSERT INTO exam_answers (attempt_id, question_id, answer_text, selected_option)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(attempt_id, question_id) DO UPDATE SET answer_text = excluded.answer_text, selected_option = excluded.selected_option`,
      )
        .bind(attempt.id, q.id, answerText, selected)
        .run();
    }
    const submittedAt = nowLocal();
    await env.DB.prepare("UPDATE exam_attempts SET submitted_at = ?, status = 'submitted' WHERE id = ?")
      .bind(submittedAt, attempt.id)
      .run();
    await gradeAttempt(env, { ...attempt, submitted_at: submittedAt, status: 'submitted' });
    return c.redirect(`/panel/exams/${examId}/result/`);
  });

  app.post('/panel/exams/:id/focus', async (c) => {
    const user = c.get('user') as SessionUser;
    const profile = await studentProfile(c.env, user.id);
    if (!profile) return c.json({ ok: false });
    const examId = Number(c.req.param('id'));
    await c.env.DB.prepare(
      "UPDATE exam_attempts SET focus_lost = focus_lost + 1 WHERE exam_id = ? AND student_id = ? AND status = 'in_progress'",
    )
      .bind(examId, profile.id)
      .run();
    return c.json({ ok: true });
  });

  app.get('/panel/exams/:id/result', async (c) => {
    const user = c.get('user') as SessionUser;
    const env = c.env;
    const settings = await getSettings(env);
    const examId = Number(c.req.param('id'));
    const profile = await studentProfile(env, user.id);
    if (!profile) return c.redirect('/panel/exams/');
    const exam = await one<ExamRow>(env.DB, 'SELECT * FROM exams WHERE id = ?', examId);
    const attempt = await one<AttemptRow>(
      env.DB,
      'SELECT * FROM exam_attempts WHERE exam_id = ? AND student_id = ?',
      examId,
      profile.id,
    );
    if (!exam || !attempt) return c.redirect('/panel/exams/');
    if (!exam.show_result && attempt.status !== 'graded') return c.redirect('/panel/exams/');
    const questions = await query<QuestionRow>(env.DB, 'SELECT * FROM exam_questions WHERE exam_id = ? ORDER BY sort_order, id', examId);
    const answers = await query<AnswerRow>(env.DB, 'SELECT * FROM exam_answers WHERE attempt_id = ?', attempt.id);
    const byQ = new Map(answers.map((a) => [a.question_id, a]));
    return c.html(
      examResultPage({
        settings,
        user,
        exam,
        attempt,
        answers: questions.map((q) => {
          const a = byQ.get(q.id);
          return {
            question: q,
            answer: a?.answer_text || '',
            selected: a?.selected_option ?? null,
            awarded: Number(a?.awarded_points || 0),
            feedback: a?.feedback || '',
          };
        }),
      }).value,
    );
  });

  /* ==================================================== دانش‌آموز: جزوه‌ها */
  app.get('/panel/materials', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const profile = await studentProfile(c.env, user.id);
    if (!profile) return c.redirect('/panel/');
    const items = await query<MaterialRow>(
      c.env.DB,
      `SELECT m.*, s.name AS subject, c.name AS classroom, u.full_name AS teacher_name
         FROM materials m LEFT JOIN subjects s ON s.id = m.subject_id
         LEFT JOIN classrooms c ON c.id = m.classroom_id LEFT JOIN users u ON u.id = m.uploaded_by
        WHERE m.classroom_id IS NULL OR m.classroom_id = ?
        ORDER BY m.created_at DESC LIMIT 100`,
      profile.classroom_id ?? -1,
    );
    return c.html(studentMaterialsPage({ settings, user, items }).value);
  });

  /* ========================================================= حضور دانش‌آموز */
  app.get('/panel/attendance', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const profile = await studentProfile(c.env, user.id);
    if (!profile) return c.redirect('/panel/');
    const rows = await query<{ date: string; status: string; note: string; classroom: string }>(
      c.env.DB,
      `SELECT a.date, a.status, a.note, c.name AS classroom
         FROM attendance a JOIN classrooms c ON c.id = a.classroom_id
        WHERE a.student_id = ? ORDER BY a.date DESC LIMIT 120`,
      profile.id,
    );
    const summary = { present: 0, absent: 0, late: 0, excused: 0, percent: null as number | null };
    rows.forEach((r) => {
      if (r.status === 'present') summary.present++;
      else if (r.status === 'absent') summary.absent++;
      else if (r.status === 'late') summary.late++;
      else if (r.status === 'excused') summary.excused++;
    });
    const total = rows.length;
    summary.percent = total ? Math.round(((summary.present + summary.late) / total) * 100) : null;
    return c.html(studentAttendancePage({ settings, user, rows, summary }).value);
  });

  /* ============================================================ مسابقات */
  app.get('/panel/contests', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const profile = await studentProfile(c.env, user.id);
    if (!profile) return c.redirect('/panel/');
    const [contests, submissions] = await Promise.all([
      query<ContestRow>(c.env.DB, 'SELECT * FROM contests WHERE is_open = 1 ORDER BY created_at DESC LIMIT 20'),
      query<ContestSubmissionRow>(
        c.env.DB,
        `SELECT cs.*, c.title AS contest_title FROM contest_submissions cs
           JOIN contests c ON c.id = cs.contest_id
          WHERE cs.student_id = ? ORDER BY cs.created_at DESC`,
        profile.id,
      ),
    ]);
    return c.html(
      studentContestsPage({
        settings,
        user,
        contests,
        submissions,
        ok: c.req.query('ok'),
        error: c.req.query('error'),
      }).value,
    );
  });

  app.post('/panel/contests', async (c) => {
    const user = c.get('user') as SessionUser;
    const profile = await studentProfile(c.env, user.id);
    if (!profile) return c.redirect('/panel/');
    const body = await c.req.parseBody();
    const contestId = num(body, 'contest_id');
    const title = str(body, 'title');
    const contest = await one<ContestRow>(c.env.DB, 'SELECT * FROM contests WHERE id = ? AND is_open = 1', contestId);
    if (!contest || !title) {
      return c.redirect('/panel/contests/?error=' + encodeURIComponent('مسابقه یا عنوان اثر معتبر نیست.'));
    }
    let key = '';
    const file = fileOf(body, 'file');
    if (file) {
      try {
        const stored = await storeUpload(c.env, file, 'contests', 2 * 1024 * 1024);
        key = stored.key;
      } catch (err) {
        return c.redirect('/panel/contests/?error=' + encodeURIComponent((err as Error).message));
      }
    }
    await c.env.DB.prepare(
      'INSERT INTO contest_submissions (contest_id, student_id, title, description, file_key, file_name) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(contestId, profile.id, title, str(body, 'description'), key, file?.name || '')
      .run();
    return c.redirect('/panel/contests/?ok=' + encodeURIComponent('اثر تو ثبت شد.'));
  });

  /* ============================================================== پیام‌ها */
  app.get('/panel/messages', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const profile = await studentProfile(c.env, user.id);
    if (!profile) return c.redirect('/panel/');
    await c.env.DB.prepare('UPDATE messages SET is_read = 1 WHERE receiver_id = ? AND is_read = 0')
      .bind(user.id)
      .run();
    const [teachers, inbox, sent] = await Promise.all([
      query<{ id: number; full_name: string; subjects: string }>(
        c.env.DB,
        `SELECT u.id, u.full_name,
                COALESCE(GROUP_CONCAT(DISTINCT s.name), '') AS subjects
           FROM teacher_classrooms tc
           JOIN teachers t ON t.id = tc.teacher_id
           JOIN users u ON u.id = t.user_id
           LEFT JOIN teacher_subjects ts ON ts.teacher_id = t.id
           LEFT JOIN subjects s ON s.id = ts.subject_id
          WHERE tc.classroom_id = ?
          GROUP BY u.id ORDER BY u.full_name`,
        profile.classroom_id ?? -1,
      ),
      query<MessageRow>(
        c.env.DB,
        `SELECT m.*, u.full_name AS sender_name FROM messages m JOIN users u ON u.id = m.sender_id
          WHERE m.receiver_id = ? ORDER BY m.created_at DESC LIMIT 50`,
        user.id,
      ),
      query<MessageRow>(
        c.env.DB,
        `SELECT m.*, u.full_name AS receiver_name FROM messages m JOIN users u ON u.id = m.receiver_id
          WHERE m.sender_id = ? ORDER BY m.created_at DESC LIMIT 50`,
        user.id,
      ),
    ]);
    return c.html(
      studentMessagesPage({ settings, user, teachers, inbox, sent, ok: c.req.query('ok'), error: c.req.query('error') })
        .value,
    );
  });

  app.post('/panel/messages', async (c) => {
    const user = c.get('user') as SessionUser;
    const profile = await studentProfile(c.env, user.id);
    if (!profile) return c.redirect('/panel/');
    const body = await c.req.parseBody();
    const receiverId = num(body, 'receiver_id');
    const text = str(body, 'body');
    if (!text) return c.redirect('/panel/messages/?error=' + encodeURIComponent('متن پیام خالی است.'));
    const allowed = await one<{ id: number }>(
      c.env.DB,
      `SELECT u.id FROM teacher_classrooms tc JOIN teachers t ON t.id = tc.teacher_id
         JOIN users u ON u.id = t.user_id
        WHERE tc.classroom_id = ? AND u.id = ?`,
      profile.classroom_id ?? -1,
      receiverId,
    );
    if (!allowed) {
      return c.redirect('/panel/messages/?error=' + encodeURIComponent('این دبیر برای کلاس تو ثبت نشده است.'));
    }
    await c.env.DB.prepare('INSERT INTO messages (sender_id, receiver_id, subject, body) VALUES (?, ?, ?, ?)')
      .bind(user.id, receiverId, str(body, 'subject'), text)
      .run();
    return c.redirect('/panel/messages/?ok=' + encodeURIComponent('پیام ارسال شد.'));
  });

  /* ============================================ آزمون خودشناسی (عمومی) */
  app.get('/self-knowledge', async (c) => {
    const settings = await getSettings(c.env);
    return c.html(selfTestPage({ settings, user: c.get('user') }).value);
  });

  app.post('/self-knowledge', async (c) => {
    const settings = await getSettings(c.env);
    const user = c.get('user');
    const body = await c.req.parseBody();
    const answers = SELF_TEST_QUESTIONS.map((_, i) => num(body, `q${i + 1}`, 3));
    const result = analyzeSelfTest(answers);
    let saved = false;
    if (user) {
      const profile = user.role === 'student' ? await studentProfile(c.env, user.id) : null;
      await c.env.DB.prepare(
        'INSERT INTO self_test_results (student_id, user_id, answers_json, scores_json, top_json) VALUES (?, ?, ?, ?, ?)',
      )
        .bind(
          profile?.id ?? null,
          user.id,
          JSON.stringify(answers),
          JSON.stringify(result.scores),
          JSON.stringify(result.top),
        )
        .run();
      saved = true;
    }
    return c.html(selfTestPage({ settings, user, result, answers, saved }).value);
  });

  /* ======================================= استعلام نتیجهٔ پذیرش (عمومی) */
  app.get('/admission-result', async (c) => {
    const settings = await getSettings(c.env);
    return c.html(admissionResultPage({ settings, user: c.get('user'), open: Number(settings.admission_open ?? 1) === 1 }).value);
  });

  app.post('/admission-result', async (c) => {
    const settings = await getSettings(c.env);
    const body = await c.req.parseBody();
    const username = str(body, 'username');
    const password = str(body, 'password');
    const values = { username };
    if (Number(settings.admission_open ?? 1) !== 1) {
      return c.html(admissionResultPage({ settings, user: c.get('user'), open: false, values }).value);
    }
    const row = await one<AdmissionResultRow & { classroom: string | null }>(
      c.env.DB,
      `SELECT ar.*, c.name AS classroom FROM admission_results ar
         LEFT JOIN classrooms c ON c.id = ar.classroom_id
        WHERE ar.is_published = 1 AND trim(ar.username) = trim(?) AND trim(ar.national_code) <> ''
          AND trim(ar.national_code) = trim(?)`,
      username,
      password,
    );
    if (!row) {
      return c.html(
        admissionResultPage({
          settings,
          user: c.get('user'),
          open: true,
          values,
          error: 'مشخصاتی با این نام کاربری و رمز عبور پیدا نشد. دقت کن و دوباره تلاش کن یا با مدرسه تماس بگیر.',
        }).value,
        404,
      );
    }
    return c.html(
      admissionResultPage({
        settings,
        user: c.get('user'),
        open: true,
        values,
        result: {
          full_name: row.full_name,
          username: row.username,
          status: row.status,
          exam_score: Number(row.exam_score),
          note: row.note,
          classroom: row.classroom,
        },
      }).value,
    );
  });

  /* ==========================================================================
     دبیر
     ========================================================================== */

  app.get('/teacher', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const info = await teacherInfo(c.env, user.id);
    if (!info) {
      return c.html(
        teacherHomePage({
          settings,
          user,
          uploadLimit: 20,
          data: {
            classrooms: [],
            subjects: [],
            stats: { exams: 0, submissions: 0, unread: 0, materials: 0, students: 0 },
            exams: [],
            unread: [],
          },
        }).value,
      );
    }
    const classIds = info.classrooms.map((x) => x.id);
    const placeholders = classIds.map(() => '?').join(',');
    const [exams, pending, unread, materials, students, recentExams] = await Promise.all([
      count(c.env.DB, 'SELECT COUNT(*) AS n FROM exams WHERE teacher_id = ?', user.id),
      classIds.length
        ? count(
            c.env.DB,
            `SELECT COUNT(*) AS n FROM exam_attempts a JOIN exams e ON e.id = a.exam_id
              WHERE e.teacher_id = ? AND a.status = 'submitted'`,
            user.id,
          )
        : Promise.resolve(0),
      count(c.env.DB, 'SELECT COUNT(*) AS n FROM messages WHERE receiver_id = ? AND is_read = 0', user.id),
      count(c.env.DB, 'SELECT COUNT(*) AS n FROM materials WHERE uploaded_by = ?', user.id),
      classIds.length
        ? count(
            c.env.DB,
            `SELECT COUNT(*) AS n FROM students WHERE classroom_id IN (${placeholders})`,
            ...classIds,
          )
        : Promise.resolve(0),
      query<ExamRow>(
        c.env.DB,
        `SELECT e.*, c.name AS classroom FROM exams e LEFT JOIN classrooms c ON c.id = e.classroom_id
          WHERE e.teacher_id = ? ORDER BY e.created_at DESC LIMIT 5`,
        user.id,
      ),
    ]);
    const unreadRows = await query<MessageRow>(
      c.env.DB,
      `SELECT m.*, u.full_name AS sender_name FROM messages m JOIN users u ON u.id = m.sender_id
        WHERE m.receiver_id = ? AND m.is_read = 0 ORDER BY m.created_at DESC LIMIT 5`,
      user.id,
    );
    return c.html(
      teacherHomePage({
        settings,
        user,
        uploadLimit: info.upload_limit_mb,
        data: {
          classrooms: info.classrooms,
          subjects: info.subjects,
          stats: { exams, submissions: pending, unread, materials, students },
          exams: recentExams,
          unread: unreadRows,
        },
      }).value,
    );
  });

  /* ---------------------------------------------------------- آزمون‌های دبیر */
  app.get('/teacher/exams', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const info = await teacherInfo(c.env, user.id);
    if (!info) return c.redirect('/teacher/');
    const exams = await query<ExamRow & { attempt_count: number }>(
      c.env.DB,
      `SELECT e.*, c.name AS classroom, s.name AS subject,
              (SELECT COUNT(*) FROM exam_attempts a WHERE a.exam_id = e.id AND a.status != 'in_progress') AS attempt_count
         FROM exams e LEFT JOIN classrooms c ON c.id = e.classroom_id LEFT JOIN subjects s ON s.id = e.subject_id
        WHERE e.teacher_id = ? ORDER BY e.created_at DESC`,
      user.id,
    );
    return c.html(
      teacherExamsPage({ settings, user, exams, classrooms: info.classrooms, subjects: info.subjects }).value,
    );
  });

  app.get('/teacher/exams/new', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const info = await teacherInfo(c.env, user.id);
    if (!info) return c.redirect('/teacher/');
    return c.html(
      teacherExamFormPage({ settings, user, classrooms: info.classrooms, subjects: info.subjects, error: c.req.query('error') }).value,
    );
  });

  app.post('/teacher/exams', async (c) => {
    const user = c.get('user') as SessionUser;
    const info = await teacherInfo(c.env, user.id);
    if (!info) return c.redirect('/teacher/');
    const body = await c.req.parseBody();
    const title = str(body, 'title');
    const classroomId = num(body, 'classroom_id');
    if (!title || !info.classrooms.some((cl) => cl.id === classroomId)) {
      return c.redirect('/teacher/exams/new?error=' + encodeURIComponent('عنوان و کلاس معتبر الزامی است.'));
    }
    const rawStart = str(body, 'starts_at');
    const rawEnd = str(body, 'ends_at');
    const startsAt = parseJalaliDateTime(rawStart);
    const endsAt = parseJalaliDateTime(rawEnd);
    if ((rawStart && !startsAt) || (rawEnd && !endsAt)) {
      return c.redirect('/teacher/exams/new?error=' + encodeURIComponent('تاریخ شروع/پایان معتبر نیست؛ نمونه: ۱۴۰۴/۱۰/۱۲ ۰۸:۳۰'));
    }
    const inserted = await run(
      c.env.DB,
      `INSERT INTO exams (title, description, instructions, subject_id, classroom_id, teacher_id,
        duration_minutes, starts_at, ends_at, exam_mode, allow_back, shuffle_questions, show_result, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      title,
      str(body, 'description'),
      str(body, 'instructions'),
      num(body, 'subject_id') || null,
      classroomId,
      user.id,
      Math.max(1, Math.min(300, num(body, 'duration_minutes', 30))),
      startsAt,
      endsAt,
      str(body, 'exam_mode') === 'descriptive' ? 'descriptive' : 'mcq',
      bool(body, 'allow_back') ? 1 : 0,
      bool(body, 'shuffle_questions') ? 1 : 0,
      bool(body, 'show_result') ? 1 : 0,
      ['draft', 'published', 'closed'].includes(str(body, 'status')) ? str(body, 'status') : 'draft',
    );
    const id = Number(inserted.meta.last_row_id || 0);
    return c.redirect(`/teacher/exams/${id}`);
  });

  app.get('/teacher/exams/:id', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const info = await teacherInfo(c.env, user.id);
    if (!info) return c.redirect('/teacher/');
    const exam = await one<ExamRow>(
      c.env.DB,
      'SELECT * FROM exams WHERE id = ? AND teacher_id = ?',
      Number(c.req.param('id')),
      user.id,
    );
    if (!exam) return c.redirect('/teacher/exams/');
    return c.html(
      teacherExamFormPage({
        settings,
        user,
        exam,
        classrooms: info.classrooms,
        subjects: info.subjects,
        error: c.req.query('error'),
      }).value,
    );
  });

  app.post('/teacher/exams/:id', async (c) => {
    const user = c.get('user') as SessionUser;
    const info = await teacherInfo(c.env, user.id);
    if (!info) return c.redirect('/teacher/');
    const id = Number(c.req.param('id'));
    const exam = await one<ExamRow>(c.env.DB, 'SELECT * FROM exams WHERE id = ? AND teacher_id = ?', id, user.id);
    if (!exam) return c.redirect('/teacher/exams/');
    const body = await c.req.parseBody();
    const classroomId = num(body, 'classroom_id', exam.classroom_id);
    if (!info.classrooms.some((cl) => cl.id === classroomId)) return c.redirect(`/teacher/exams/${id}`);
    const rawStart = str(body, 'starts_at');
    const rawEnd = str(body, 'ends_at');
    const startsAt = parseJalaliDateTime(rawStart);
    const endsAt = parseJalaliDateTime(rawEnd);
    if ((rawStart && !startsAt) || (rawEnd && !endsAt)) {
      return c.redirect(`/teacher/exams/${id}?error=` + encodeURIComponent('تاریخ شروع/پایان معتبر نیست؛ نمونه: ۱۴۰۴/۱۰/۱۲ ۰۸:۳۰'));
    }
    await c.env.DB.prepare(
      `UPDATE exams SET title = ?, description = ?, instructions = ?, subject_id = ?, classroom_id = ?,
        duration_minutes = ?, starts_at = ?, ends_at = ?, exam_mode = ?, allow_back = ?, shuffle_questions = ?, show_result = ?, status = ?
       WHERE id = ? AND teacher_id = ?`,
    )
      .bind(
        str(body, 'title', exam.title),
        str(body, 'description'),
        str(body, 'instructions'),
        num(body, 'subject_id') || null,
        classroomId,
        Math.max(1, Math.min(300, num(body, 'duration_minutes', exam.duration_minutes))),
        startsAt,
        endsAt,
        str(body, 'exam_mode') === 'descriptive' ? 'descriptive' : 'mcq',
        bool(body, 'allow_back') ? 1 : 0,
        bool(body, 'shuffle_questions') ? 1 : 0,
        bool(body, 'show_result') ? 1 : 0,
        ['draft', 'published', 'closed'].includes(str(body, 'status')) ? str(body, 'status') : exam.status,
        id,
        user.id,
      )
      .run();
    return c.redirect(`/teacher/exams/${id}?saved=1`);
  });

  app.post('/teacher/exams/:id/delete', async (c) => {
    const user = c.get('user') as SessionUser;
    await c.env.DB.prepare('DELETE FROM exams WHERE id = ? AND teacher_id = ?')
      .bind(Number(c.req.param('id')), user.id)
      .run();
    return c.redirect('/teacher/exams/');
  });

  app.get('/teacher/exams/:id/questions', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const exam = await one<ExamRow>(
      c.env.DB,
      'SELECT * FROM exams WHERE id = ? AND teacher_id = ?',
      Number(c.req.param('id')),
      user.id,
    );
    if (!exam) return c.redirect('/teacher/exams/');
    const questions = await query<QuestionRow>(
      c.env.DB,
      'SELECT * FROM exam_questions WHERE exam_id = ? ORDER BY sort_order ASC, id ASC',
      exam.id,
    );
    return c.html(examQuestionsList({ settings, user, exam, questions }).value);
  });

  app.post('/teacher/exams/:id/questions', async (c) => {
    const user = c.get('user') as SessionUser;
    const exam = await one<ExamRow>(
      c.env.DB,
      'SELECT * FROM exams WHERE id = ? AND teacher_id = ?',
      Number(c.req.param('id')),
      user.id,
    );
    if (!exam) return c.redirect('/teacher/exams/');
    const body = await c.req.parseBody();
    const prompt = str(body, 'prompt');
    if (!prompt) return c.redirect(`/teacher/exams/${exam.id}/questions`);
    let kind = ['mcq', 'short', 'essay', 'image'].includes(str(body, 'kind')) ? str(body, 'kind') : 'essay';
    if (exam.exam_mode === 'descriptive') {
      if (kind === 'mcq') kind = 'essay';
    } else if (kind !== 'mcq' && kind !== 'image') {
      kind = 'mcq';
    }
    const options = [1, 2, 3, 4].map((i) => str(body, `opt${i}`)).filter(Boolean);
    let imageKey = '';
    const file = fileOf(body, 'image');
    if (file) {
      try {
        const stored = await storeUpload(c.env, file, `exams/${exam.id}`, 2 * 1024 * 1024);
        imageKey = stored.key;
      } catch (err) {
        return c.redirect(`/teacher/exams/${exam.id}/questions?error=${encodeURIComponent((err as Error).message)}`);
      }
    }
    const sort = await count(c.env.DB, 'SELECT COUNT(*) AS n FROM exam_questions WHERE exam_id = ?', exam.id);
    const correct = num(body, 'correct_option') - 1;
    await c.env.DB.prepare(
      `INSERT INTO exam_questions (exam_id, kind, prompt, image_key, options_json, correct_option, correct_answer, points, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        exam.id,
        kind === 'mcq' ? 'mcq' : kind === 'image' ? 'image' : kind,
        prompt,
        imageKey,
        JSON.stringify(kind === 'mcq' ? options : []),
        kind === 'mcq' && correct >= 0 && correct < 4 ? correct : null,
        str(body, 'correct_answer'),
        Math.max(0.25, num(body, 'points', 1)),
        sort,
      )
      .run();
    return c.redirect(`/teacher/exams/${exam.id}/questions`);
  });

  app.post('/teacher/exams/:id/questions/:qid/delete', async (c) => {
    const user = c.get('user') as SessionUser;
    const exam = await one<{ id: number }>(
      c.env.DB,
      'SELECT id FROM exams WHERE id = ? AND teacher_id = ?',
      Number(c.req.param('id')),
      user.id,
    );
    if (exam) {
      await c.env.DB.prepare('DELETE FROM exam_questions WHERE id = ? AND exam_id = ?')
        .bind(Number(c.req.param('qid')), exam.id)
        .run();
    }
    return c.redirect(`/teacher/exams/${Number(c.req.param('id'))}/questions`);
  });

  /* ------------------------------------------------------------- تصحیح */
  app.get('/teacher/exams/:id/grading', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const exam = await one<ExamRow>(
      c.env.DB,
      'SELECT * FROM exams WHERE id = ? AND teacher_id = ?',
      Number(c.req.param('id')),
      user.id,
    );
    if (!exam) return c.redirect('/teacher/exams/');
    const attempts = await query<AttemptRow>(
      c.env.DB,
      `SELECT a.*, u.full_name, s.student_number FROM exam_attempts a
         JOIN students s ON s.id = a.student_id JOIN users u ON u.id = s.user_id
        WHERE a.exam_id = ? AND a.status != 'in_progress' ORDER BY a.submitted_at DESC`,
      exam.id,
    );
    return c.html(teacherGradingList({ settings, user, exam, attempts }).value);
  });

  async function loadAttemptForTeacher(env: Env, teacherUserId: number, attemptId: number) {
    return one<AttemptRow & { exam_title: string }>(
      env.DB,
      `SELECT a.*, e.title AS exam_title, u.full_name FROM exam_attempts a
         JOIN exams e ON e.id = a.exam_id JOIN students st ON st.id = a.student_id JOIN users u ON u.id = st.user_id
        WHERE a.id = ? AND e.teacher_id = ?`,
      attemptId,
      teacherUserId,
    );
  }

  app.get('/teacher/grading/:attemptId', async (c) => {
    const user = c.get('user') as SessionUser;
    const env = c.env;
    const settings = await getSettings(env);
    const attempt = await loadAttemptForTeacher(env, user.id, Number(c.req.param('attemptId')));
    if (!attempt) return c.redirect('/teacher/exams/');
    const [exam, questions, answers] = await Promise.all([
      one<ExamRow>(env.DB, 'SELECT * FROM exams WHERE id = ?', attempt.exam_id),
      query<QuestionRow>(env.DB, 'SELECT * FROM exam_questions WHERE exam_id = ? ORDER BY sort_order, id', attempt.exam_id),
      query<AnswerRow>(env.DB, 'SELECT * FROM exam_answers WHERE attempt_id = ?', attempt.id),
    ]);
    if (!exam) return c.redirect('/teacher/exams/');
    const byQ = new Map(answers.map((a) => [a.question_id, a]));
    return c.html(
      teacherGradingPage({
        settings,
        user,
        exam,
        attempt,
        aiEnabled: aiAvailable(env),
        ok: c.req.query('ok'),
        items: questions.map((q) => {
          const a = byQ.get(q.id);
          return {
            question: q,
            answer: a?.answer_text || '',
            selected: a?.selected_option ?? null,
            awarded: Number(a?.awarded_points || 0),
            feedback: a?.feedback || '',
          };
        }),
      }).value,
    );
  });

  app.post('/teacher/grading/:attemptId', async (c) => {
    const user = c.get('user') as SessionUser;
    const env = c.env;
    const attempt = await loadAttemptForTeacher(env, user.id, Number(c.req.param('attemptId')));
    if (!attempt) return c.redirect('/teacher/exams/');
    const body = await c.req.parseBody();
    const questions = await query<QuestionRow>(env.DB, 'SELECT * FROM exam_questions WHERE exam_id = ?', attempt.exam_id);
    let score = 0;
    for (const q of questions) {
      const awarded = Math.max(0, Math.min(Number(q.points), num(body, `points_${q.id}`, 0)));
      score += awarded;
      await env.DB.prepare(
        `INSERT INTO exam_answers (attempt_id, question_id, awarded_points, feedback)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(attempt_id, question_id) DO UPDATE SET awarded_points = excluded.awarded_points, feedback = excluded.feedback`,
      )
        .bind(attempt.id, q.id, awarded, str(body, `feedback_${q.id}`))
        .run();
    }
    const max = questions.reduce((a, q) => a + Number(q.points), 0);
    await env.DB.prepare(
      "UPDATE exam_attempts SET score = ?, max_score = ?, status = 'graded', graded_by = ?, graded_at = ? WHERE id = ?",
    )
      .bind(score, max, user.id, nowLocal(), attempt.id)
      .run();
    return c.redirect(`/teacher/grading/${attempt.id}?ok=` + encodeURIComponent('نمره ذخیره و نهایی شد.'));
  });

  app.post('/teacher/grading/:attemptId/ai', async (c) => {
    const user = c.get('user') as SessionUser;
    const env = c.env;
    const attempt = await loadAttemptForTeacher(env, user.id, Number(c.req.param('attemptId')));
    if (!attempt) return c.redirect('/teacher/exams/');
    const questions = await query<QuestionRow>(env.DB, 'SELECT * FROM exam_questions WHERE exam_id = ? ORDER BY sort_order, id', attempt.exam_id);
    const answers = await query<AnswerRow>(env.DB, 'SELECT * FROM exam_answers WHERE attempt_id = ?', attempt.id);
    const byQ = new Map(answers.map((a) => [a.question_id, a]));
    let usedAi = false;
    const summary: string[] = [];
    for (const q of questions) {
      if (q.kind === 'mcq') continue;
      const a = byQ.get(q.id);
      const suggestion = await suggestGrade(env, {
        prompt: q.prompt,
        answer: a?.answer_text || '',
        rubric: q.correct_answer,
        maxPoints: Number(q.points),
        kind: q.kind,
      });
      usedAi = usedAi || suggestion.mode === 'ai';
      summary.push(`${q.prompt.slice(0, 40)}: ${suggestion.feedback}`);
      await env.DB.prepare(
        `INSERT INTO exam_answers (attempt_id, question_id, answer_text, awarded_points, feedback)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(attempt_id, question_id) DO UPDATE SET awarded_points = excluded.awarded_points, feedback = excluded.feedback`,
      )
        .bind(attempt.id, q.id, a?.answer_text || '', suggestion.points, suggestion.feedback)
        .run();
    }
    const total = await query<{ s: number }>(env.DB, 'SELECT COALESCE(SUM(awarded_points),0) AS s FROM exam_answers WHERE attempt_id = ?', attempt.id);
    const score = Number(total[0]?.s || 0);
    await env.DB.prepare(
      "UPDATE exam_attempts SET score = ?, status = 'graded', ai_feedback = ?, graded_by = ?, graded_at = ? WHERE id = ?",
    )
      .bind(
        score,
        (usedAi ? 'پیشنهاد هوش مصنوعی: ' : 'ارزیابی خودکار محلی: ') + summary.slice(0, 4).join(' | '),
        user.id,
        nowLocal(),
        attempt.id,
      )
      .run();
    return c.redirect(`/teacher/grading/${attempt.id}?ok=` + encodeURIComponent('پیشنهاد نمره و بازخورد آماده شد؛ بازبینی کن و ذخیره کن.'));
  });

  /* ------------------------------------------------------- حضور و غیاب */
  app.get('/teacher/attendance', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const info = await teacherInfo(c.env, user.id);
    if (!info) return c.redirect('/teacher/');
    const requested = Number(c.req.query('class'));
    const selected = info.classrooms.find((cl) => cl.id === requested) || info.classrooms[0] || null;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(c.req.query('date') || '')
      ? (c.req.query('date') as string)
      : parseJalaliDate(c.req.query('date') || '') || todayLocal();
    let students: { id: number; full_name: string; student_number: string | null; status: string; note: string }[] = [];
    if (selected) {
      students = await query<{ id: number; full_name: string; student_number: string | null; status: string; note: string }>(
        c.env.DB,
        `SELECT s.id, u.full_name, s.student_number,
                COALESCE(a.status, 'present') AS status, COALESCE(a.note, '') AS note
           FROM students s JOIN users u ON u.id = s.user_id
           LEFT JOIN attendance a ON a.student_id = s.id AND a.classroom_id = s.classroom_id AND a.date = ?
          WHERE s.classroom_id = ? AND u.is_active = 1 ORDER BY u.full_name`,
        date,
        selected.id,
      );
    }
    return c.html(
      teacherAttendancePage({
        settings,
        user,
        classrooms: info.classrooms,
        selected,
        date,
        students,
        saved: c.req.query('saved') === '1',
        error: c.req.query('error'),
      }).value,
    );
  });

  app.post('/teacher/attendance', async (c) => {
    const user = c.get('user') as SessionUser;
    const info = await teacherInfo(c.env, user.id);
    if (!info) return c.redirect('/teacher/');
    const body = await c.req.parseBody();
    const classroomId = num(body, 'classroom_id');
    if (!info.classrooms.some((cl) => cl.id === classroomId)) {
      return c.redirect('/teacher/attendance/?error=' + encodeURIComponent('کلاس مجاز نیست.'));
    }
    const date = parseJalaliDate(str(body, 'date'));
    if (!date) {
      return c.redirect('/teacher/attendance/?error=' + encodeURIComponent('تاریخ معتبر نیست؛ تاریخ شمسی را مثل ۱۴۰۴/۱۰/۱۲ وارد کن.'));
    }
    const students = await query<{ id: number }>(c.env.DB, 'SELECT id FROM students WHERE classroom_id = ?', classroomId);
    const allowed = new Set(students.map((s) => s.id));
    for (const [key, value] of Object.entries(body)) {
      if (!key.startsWith('status_') || typeof value !== 'string') continue;
      const studentId = Number(key.slice('status_'.length));
      if (!allowed.has(studentId)) continue;
      const status = ['present', 'absent', 'late', 'excused'].includes(value) ? value : 'present';
      const note = str(body, `note_${studentId}`);
      await c.env.DB.prepare(
        `INSERT INTO attendance (classroom_id, date, student_id, status, note, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(classroom_id, date, student_id)
         DO UPDATE SET status = excluded.status, note = excluded.note, recorded_by = excluded.recorded_by, updated_at = datetime('now')`,
      )
        .bind(classroomId, date, studentId, status, note, user.id)
        .run();
    }
    return c.redirect(`/teacher/attendance/?class=${classroomId}&date=${date}&saved=1`);
  });

  /* ------------------------------------------------------------ جزوه‌ها */
  app.get('/teacher/materials', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    const info = await teacherInfo(c.env, user.id);
    if (!info) return c.redirect('/teacher/');
    const items = await query<MaterialRow>(
      c.env.DB,
      `SELECT m.*, s.name AS subject, c.name AS classroom FROM materials m
         LEFT JOIN subjects s ON s.id = m.subject_id LEFT JOIN classrooms c ON c.id = m.classroom_id
        WHERE m.uploaded_by = ? ORDER BY m.created_at DESC`,
      user.id,
    );
    return c.html(
      teacherMaterialsPage({
        settings,
        user,
        items,
        classrooms: info.classrooms,
        subjects: info.subjects,
        limitMb: info.upload_limit_mb,
        ok: c.req.query('ok'),
        error: c.req.query('error'),
      }).value,
    );
  });

  app.post('/teacher/materials', async (c) => {
    const user = c.get('user') as SessionUser;
    const info = await teacherInfo(c.env, user.id);
    if (!info) return c.redirect('/teacher/');
    const body = await c.req.parseBody();
    const file = fileOf(body, 'file');
    const title = str(body, 'title');
    const classroomId = num(body, 'classroom_id');
    if (!file || !title) {
      return c.redirect('/teacher/materials/?error=' + encodeURIComponent('عنوان و فایل الزامی است.'));
    }
    if (!info.classrooms.some((cl) => cl.id === classroomId)) {
      return c.redirect('/teacher/materials/?error=' + encodeURIComponent('این کلاس برای تو ثبت نشده است.'));
    }
    const limit = info.upload_limit_mb * 1024 * 1024;
    try {
      const stored = await storeUpload(c.env, file, 'materials', limit);
      await c.env.DB.prepare(
        `INSERT INTO materials (title, description, subject_id, classroom_id, file_key, file_name, size, mime, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          title,
          str(body, 'description'),
          num(body, 'subject_id') || null,
          classroomId,
          stored.key,
          file.name,
          file.size,
          file.type || '',
          user.id,
        )
        .run();
      return c.redirect('/teacher/materials/?ok=' + encodeURIComponent('فایل برای دانش‌آموزان بارگذاری شد.'));
    } catch (err) {
      return c.redirect('/teacher/materials/?error=' + encodeURIComponent((err as Error).message));
    }
  });

  app.post('/teacher/materials/:id/delete', async (c) => {
    const user = c.get('user') as SessionUser;
    await c.env.DB.prepare('DELETE FROM materials WHERE id = ? AND uploaded_by = ?')
      .bind(Number(c.req.param('id')), user.id)
      .run();
    return c.redirect('/teacher/materials/');
  });

  /* ------------------------------------------------------------- پیام‌ها */
  app.get('/teacher/messages', async (c) => {
    const user = c.get('user') as SessionUser;
    const settings = await getSettings(c.env);
    await c.env.DB.prepare('UPDATE messages SET is_read = 1 WHERE receiver_id = ? AND is_read = 0')
      .bind(user.id)
      .run();
    const [inbox, sent] = await Promise.all([
      query<MessageRow>(
        c.env.DB,
        `SELECT m.*, u.full_name AS sender_name FROM messages m JOIN users u ON u.id = m.sender_id
          WHERE m.receiver_id = ? ORDER BY m.created_at DESC LIMIT 60`,
        user.id,
      ),
      query<MessageRow>(
        c.env.DB,
        `SELECT m.*, u.full_name AS receiver_name FROM messages m JOIN users u ON u.id = m.receiver_id
          WHERE m.sender_id = ? ORDER BY m.created_at DESC LIMIT 60`,
        user.id,
      ),
    ]);
    return c.html(
      teacherMessagesPage({ settings, user, inbox, sent, ok: c.req.query('ok'), error: c.req.query('error') }).value,
    );
  });

  app.post('/teacher/messages', async (c) => {
    const user = c.get('user') as SessionUser;
    const info = await teacherInfo(c.env, user.id);
    if (!info) return c.redirect('/teacher/');
    const body = await c.req.parseBody();
    const receiverId = num(body, 'receiver_id');
    const text = str(body, 'body');
    if (!text) return c.redirect('/teacher/messages/?error=' + encodeURIComponent('متن پاسخ خالی است.'));
    const classIds = info.classrooms.map((x) => x.id);
    const allowed = classIds.length
      ? await one<{ id: number }>(
          c.env.DB,
          `SELECT u.id FROM students s JOIN users u ON u.id = s.user_id
            WHERE u.id = ? AND s.classroom_id IN (${classIds.map(() => '?').join(',')})`,
          receiverId,
          ...classIds,
        )
      : null;
    if (!allowed) {
      return c.redirect('/teacher/messages/?error=' + encodeURIComponent('این دانش‌آموز در کلاس‌های تو نیست.'));
    }
    await c.env.DB.prepare(
      'INSERT INTO messages (sender_id, receiver_id, subject, body, reply_to) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(user.id, receiverId, '', text, num(body, 'reply_to') || null)
      .run();
    return c.redirect('/teacher/messages/?ok=' + encodeURIComponent('پاسخ ارسال شد.'));
  });
}
