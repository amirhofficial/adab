-- ============================================================================
--  مدرسه شهدای ادب — نسخهٔ ۲: پنل دانش‌آموز، پنل دبیر، آزمون، حضور و غیاب،
--  نتیجهٔ پذیرش، پیام، جزوه، مسابقات، مدیران مدرسه و تنظیمات تازه.
--  این فایل پس از 0001_init.sql اجرا می‌شود.
-- ============================================================================

PRAGMA foreign_keys = ON;

-- ------------------------------------------------------------ تنظیمات تازه ---
ALTER TABLE site_settings ADD COLUMN map_embed   TEXT NOT NULL DEFAULT '';
ALTER TABLE site_settings ADD COLUMN map_url     TEXT NOT NULL DEFAULT '';
ALTER TABLE site_settings ADD COLUMN instagram   TEXT NOT NULL DEFAULT '';
ALTER TABLE site_settings ADD COLUMN telegram    TEXT NOT NULL DEFAULT '';
ALTER TABLE site_settings ADD COLUMN hero_image  TEXT NOT NULL DEFAULT '';
ALTER TABLE site_settings ADD COLUMN footer_note TEXT NOT NULL DEFAULT '';
ALTER TABLE site_settings ADD COLUMN teacher_upload_mb INTEGER NOT NULL DEFAULT 20;
ALTER TABLE site_settings ADD COLUMN admission_open    INTEGER NOT NULL DEFAULT 1;

-- کلاس‌ها با اسلاگ یکتا (هم‌نام با برنامهٔ هفتگی)
ALTER TABLE classrooms ADD COLUMN slug TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_classrooms_slug ON classrooms(slug);

-- سقف بارگذاری اختصاصی هر دبیر (مدیر می‌تواند از ۲۰ مگابایت بیشتر کند)
ALTER TABLE teachers ADD COLUMN upload_limit_mb INTEGER NOT NULL DEFAULT 20;
ALTER TABLE teachers ADD COLUMN bio TEXT NOT NULL DEFAULT '';

-- ترم/دورهٔ نمره برای کارنامه
ALTER TABLE grade_records ADD COLUMN term TEXT NOT NULL DEFAULT '';
ALTER TABLE grade_records ADD COLUMN exam_type TEXT NOT NULL DEFAULT 'مستمر';

-- ---------------------------------------------------- مدیران در طول تاریخ ---
CREATE TABLE IF NOT EXISTS principals (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name    TEXT    NOT NULL,
  photo_key    TEXT    NOT NULL DEFAULT '',
  start_year   TEXT    NOT NULL DEFAULT '',
  end_year     TEXT    NOT NULL DEFAULT '',
  bio          TEXT    NOT NULL DEFAULT '',
  sort_order   INTEGER NOT NULL DEFAULT 0,
  is_current   INTEGER NOT NULL DEFAULT 0,
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_principals_order ON principals(sort_order ASC, id ASC);

-- -------------------------------------------------- نتیجهٔ پذیرش دانش‌آموز ---
CREATE TABLE IF NOT EXISTS admission_results (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name    TEXT    NOT NULL,
  username     TEXT    NOT NULL UNIQUE,
  national_code TEXT   NOT NULL DEFAULT '',
  status       TEXT    NOT NULL DEFAULT 'waiting'
                       CHECK (status IN ('accepted', 'rejected', 'waiting')),
  exam_score   REAL    NOT NULL DEFAULT 0,
  note         TEXT    NOT NULL DEFAULT '',
  classroom_id INTEGER REFERENCES classrooms(id) ON DELETE SET NULL,
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_admission_results_lookup
  ON admission_results(full_name, username);

-- --------------------------------------------------------------- آزمون‌ها ---
CREATE TABLE IF NOT EXISTS exams (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  title            TEXT    NOT NULL,
  description      TEXT    NOT NULL DEFAULT '',
  instructions     TEXT    NOT NULL DEFAULT '',
  subject_id       INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  classroom_id     INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  teacher_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  starts_at        TEXT    NOT NULL DEFAULT '',
  ends_at          TEXT    NOT NULL DEFAULT '',
  allow_back       INTEGER NOT NULL DEFAULT 1,
  shuffle_questions INTEGER NOT NULL DEFAULT 0,
  show_result      INTEGER NOT NULL DEFAULT 1,
  status           TEXT    NOT NULL DEFAULT 'draft'
                           CHECK (status IN ('draft', 'published', 'closed')),
  created_at       TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_exams_classroom ON exams(classroom_id, status);
CREATE INDEX IF NOT EXISTS idx_exams_teacher ON exams(teacher_id, created_at DESC);

CREATE TABLE IF NOT EXISTS exam_questions (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id        INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  kind           TEXT    NOT NULL DEFAULT 'mcq'
                         CHECK (kind IN ('mcq', 'short', 'essay', 'image')),
  prompt         TEXT    NOT NULL,
  image_key      TEXT    NOT NULL DEFAULT '',
  options_json   TEXT    NOT NULL DEFAULT '[]',
  correct_option INTEGER,
  correct_answer TEXT    NOT NULL DEFAULT '',
  points         REAL    NOT NULL DEFAULT 1,
  sort_order     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_exam_questions_exam ON exam_questions(exam_id, sort_order);

CREATE TABLE IF NOT EXISTS exam_attempts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_id       INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id    INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  started_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  submitted_at  TEXT,
  score         REAL    NOT NULL DEFAULT 0,
  max_score     REAL    NOT NULL DEFAULT 0,
  status        TEXT    NOT NULL DEFAULT 'in_progress'
                        CHECK (status IN ('in_progress', 'submitted', 'graded')),
  ai_feedback   TEXT    NOT NULL DEFAULT '',
  teacher_note  TEXT    NOT NULL DEFAULT '',
  focus_lost    INTEGER NOT NULL DEFAULT 0,
  graded_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  graded_at     TEXT,
  UNIQUE (exam_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_exam ON exam_attempts(exam_id, status);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_student ON exam_attempts(student_id);

CREATE TABLE IF NOT EXISTS exam_answers (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id      INTEGER NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  question_id     INTEGER NOT NULL REFERENCES exam_questions(id) ON DELETE CASCADE,
  answer_text     TEXT    NOT NULL DEFAULT '',
  selected_option INTEGER,
  awarded_points  REAL    NOT NULL DEFAULT 0,
  feedback        TEXT    NOT NULL DEFAULT '',
  UNIQUE (attempt_id, question_id)
);
CREATE INDEX IF NOT EXISTS idx_exam_answers_attempt ON exam_answers(attempt_id);

-- --------------------------------------------------------- حضور و غیاب ---
CREATE TABLE IF NOT EXISTS attendance (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  date         TEXT    NOT NULL,
  student_id   INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status       TEXT    NOT NULL DEFAULT 'present'
                       CHECK (status IN ('present', 'absent', 'late', 'excused')),
  note         TEXT    NOT NULL DEFAULT '',
  recorded_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (classroom_id, date, student_id)
);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_class ON attendance(classroom_id, date DESC);

-- ------------------------------------------------------------ پیام‌ها ---
CREATE TABLE IF NOT EXISTS messages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject     TEXT    NOT NULL DEFAULT '',
  body        TEXT    NOT NULL,
  is_read     INTEGER NOT NULL DEFAULT 0,
  reply_to    INTEGER REFERENCES messages(id) ON DELETE SET NULL,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_messages_receiver ON messages(receiver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id, created_at DESC);

-- ---------------------------------------------------- جزوه و فایل درسی ---
CREATE TABLE IF NOT EXISTS materials (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT    NOT NULL,
  description  TEXT    NOT NULL DEFAULT '',
  subject_id   INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  classroom_id INTEGER REFERENCES classrooms(id) ON DELETE SET NULL,
  file_key     TEXT    NOT NULL,
  file_name    TEXT    NOT NULL DEFAULT '',
  size         INTEGER NOT NULL DEFAULT 0,
  mime         TEXT    NOT NULL DEFAULT '',
  uploaded_by  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_materials_class ON materials(classroom_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_materials_teacher ON materials(uploaded_by, created_at DESC);

-- --------------------------------------------------------- مسابقات ---
CREATE TABLE IF NOT EXISTS contests (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  deadline    TEXT    NOT NULL DEFAULT '',
  is_open     INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contest_submissions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  contest_id  INTEGER NOT NULL REFERENCES contests(id) ON DELETE CASCADE,
  student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  title       TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  file_key    TEXT    NOT NULL DEFAULT '',
  file_name   TEXT    NOT NULL DEFAULT '',
  status      TEXT    NOT NULL DEFAULT 'new'
                      CHECK (status IN ('new', 'approved', 'rejected')),
  admin_note  TEXT    NOT NULL DEFAULT '',
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_contest_submissions_contest ON contest_submissions(contest_id, created_at DESC);

-- ------------------------------------- ذخیره‌سازی فایل در D1 تا اتصال R2 ---
-- وقتی binding با نام MEDIA به R2 وصل شود، فایل‌ها خودکار در R2 ذخیره می‌شوند.
-- تا آن زمان فایل‌های کوچک (حداکثر ۲ مگابایت) در این جدول نگه‌داری می‌شوند.
CREATE TABLE IF NOT EXISTS media_blobs (
  key        TEXT PRIMARY KEY,
  mime       TEXT    NOT NULL DEFAULT 'application/octet-stream',
  size       INTEGER NOT NULL DEFAULT 0,
  content    BLOB    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ------------------------------------------- نتیجهٔ آزمون خودشناسی ---
CREATE TABLE IF NOT EXISTS self_test_results (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id   INTEGER REFERENCES students(id) ON DELETE CASCADE,
  user_id      INTEGER REFERENCES users(id) ON DELETE CASCADE,
  answers_json TEXT    NOT NULL DEFAULT '[]',
  scores_json  TEXT    NOT NULL DEFAULT '{}',
  top_json     TEXT    NOT NULL DEFAULT '[]',
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
--  دادهٔ پایه: رشته‌ها، کلاس‌های برنامهٔ هفتگی و درس‌های عمومی
-- ============================================================================
INSERT OR IGNORE INTO fields_of_study (id, name) VALUES
  (1, 'ریاضی و فیزیک'),
  (2, 'علوم تجربی'),
  (3, 'علوم انسانی'),
  (4, 'ادبیات و علوم انسانی'),
  (99, 'عمومی');

INSERT OR IGNORE INTO classrooms (id, name, grade_id, field_id, academic_year, slug) VALUES
  (1, 'دهم تجربی ۱',        1, 2, '۱۴۰۴-۱۴۰۵', 'd10-exp-1'),
  (2, 'دهم تجربی ۲',        1, 2, '۱۴۰۴-۱۴۰۵', 'd10-exp-2'),
  (3, 'دهم ریاضی ۱',        1, 1, '۱۴۰۴-۱۴۰۵', 'd10-math-1'),
  (4, 'دهم ریاضی ۲',        1, 1, '۱۴۰۴-۱۴۰۵', 'd10-math-2'),
  (5, 'دهم ریاضی ۳',        1, 1, '۱۴۰۴-۱۴۰۵', 'd10-math-3'),
  (6, 'دهم ادبیات',         1, 4, '۱۴۰۴-۱۴۰۵', 'd10-literature'),
  (7, 'یازدهم تجربی ۱',     2, 2, '۱۴۰۴-۱۴۰۵', 'y11-exp-1'),
  (8, 'یازدهم تجربی ۲',     2, 2, '۱۴۰۴-۱۴۰۵', 'y11-exp-2'),
  (9, 'یازدهم ریاضی ۱',     2, 1, '۱۴۰۴-۱۴۰۵', 'y11-math-1'),
  (10, 'یازدهم ریاضی ۲',    2, 1, '۱۴۰۴-۱۴۰۵', 'y11-math-2'),
  (11, 'یازدهم ریاضی ۳',    2, 1, '۱۴۰۴-۱۴۰۵', 'y11-math-3'),
  (12, 'یازدهم ریاضی ۴',    2, 1, '۱۴۰۴-۱۴۰۵', 'y11-math-4'),
  (13, 'دوازدهم تجربی ۱',   3, 2, '۱۴۰۴-۱۴۰۵', 'd12-exp-1'),
  (14, 'دوازدهم تجربی ۲',   3, 2, '۱۴۰۴-۱۴۰۵', 'd12-exp-2'),
  (15, 'دوازدهم ریاضی ۱',   3, 1, '۱۴۰۴-۱۴۰۵', 'd12-math-1'),
  (16, 'دوازدهم ریاضی ۲',   3, 1, '۱۴۰۴-۱۴۰۵', 'd12-math-2'),
  (17, 'دوازدهم ریاضی ۳',   3, 1, '۱۴۰۴-۱۴۰۵', 'd12-math-3');

-- درس‌های عمومی برای هر سه پایه (شناسه‌ها ثابت و قابل ارجاع‌اند)
INSERT OR IGNORE INTO subjects (id, name, field_id, grade_id) VALUES
  (1,  'ریاضی',          99, 1), (2,  'فیزیک',        99, 1), (3,  'شیمی',      99, 1),
  (4,  'زیست‌شناسی',     99, 1), (5,  'ادبیات فارسی', 99, 1), (6,  'عربی',      99, 1),
  (7,  'زبان انگلیسی',   99, 1), (8,  'دین و زندگی',  99, 1), (9,  'ورزش',      99, 1),
  (10, 'هنر',            99, 1),
  (11, 'ریاضی',          99, 2), (12, 'فیزیک',        99, 2), (13, 'شیمی',      99, 2),
  (14, 'زیست‌شناسی',     99, 2), (15, 'ادبیات فارسی', 99, 2), (16, 'عربی',      99, 2),
  (17, 'زبان انگلیسی',   99, 2), (18, 'دین و زندگی',  99, 2), (19, 'ورزش',      99, 2),
  (20, 'هنر',            99, 2),
  (21, 'ریاضی',          99, 3), (22, 'فیزیک',        99, 3), (23, 'شیمی',      99, 3),
  (24, 'زیست‌شناسی',     99, 3), (25, 'ادبیات فارسی', 99, 3), (26, 'عربی',      99, 3),
  (27, 'زبان انگلیسی',   99, 3), (28, 'دین و زندگی',  99, 3), (29, 'ورزش',      99, 3),
  (30, 'هنر',            99, 3);

-- تنظیمات پیش‌فرض سقف بارگذاری
UPDATE site_settings SET teacher_upload_mb = 20 WHERE id = 1;
