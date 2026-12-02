-- ============================================================================
--  مدرسه شهدای ادب — طرح پایگاه داده D1
--  معادل کامل مدل‌های Django پروژه اصلی:
--    accounts.User            → users
--    school.*                 → fields_of_study, grades, classrooms, subjects,
--                               students, teachers, assignments,
--                               weekly_schedule, announcements, grade_records
--    core.SchoolSetting       → site_settings
--    news / achievements / gallery / admission → جداول محتوایی
-- ============================================================================

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------- کاربران ---
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL UNIQUE,
  email         TEXT    NOT NULL DEFAULT '',
  password_hash TEXT    NOT NULL,
  full_name     TEXT    NOT NULL DEFAULT '',
  role          TEXT    NOT NULL DEFAULT 'student'
                        CHECK (role IN ('admin', 'teacher', 'student')),
  phone         TEXT    NOT NULL DEFAULT '',
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT    PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

-- ------------------------------------------------------------ تنظیمات سایت ---
CREATE TABLE IF NOT EXISTS site_settings (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  name          TEXT NOT NULL DEFAULT 'مدرسه شهدای ادب',
  slogan        TEXT NOT NULL DEFAULT 'دانش، اخلاق، آینده‌ای روشن',
  address       TEXT NOT NULL DEFAULT '',
  phone         TEXT NOT NULL DEFAULT '',
  email         TEXT NOT NULL DEFAULT '',
  academic_year TEXT NOT NULL DEFAULT '۱۴۰۴-۱۴۰۵',
  about         TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO site_settings (id) VALUES (1);

-- ------------------------------------------------------ ساختار آموزشی school ---
CREATE TABLE IF NOT EXISTS fields_of_study (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS grades (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  level INTEGER NOT NULL UNIQUE CHECK (level IN (10, 11, 12))
);

CREATE TABLE IF NOT EXISTS classrooms (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  grade_id      INTEGER NOT NULL REFERENCES grades(id) ON DELETE RESTRICT,
  field_id      INTEGER NOT NULL REFERENCES fields_of_study(id) ON DELETE RESTRICT,
  academic_year TEXT    NOT NULL,
  UNIQUE (name, grade_id, field_id, academic_year)
);

CREATE TABLE IF NOT EXISTS subjects (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  name     TEXT    NOT NULL,
  field_id INTEGER NOT NULL REFERENCES fields_of_study(id) ON DELETE RESTRICT,
  grade_id INTEGER NOT NULL REFERENCES grades(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS students (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  classroom_id   INTEGER REFERENCES classrooms(id) ON DELETE RESTRICT,
  student_number TEXT UNIQUE
);

CREATE TABLE IF NOT EXISTS teachers (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS teacher_subjects (
  teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  PRIMARY KEY (teacher_id, subject_id)
);

CREATE TABLE IF NOT EXISTS teacher_classrooms (
  teacher_id   INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  PRIMARY KEY (teacher_id, classroom_id)
);

CREATE TABLE IF NOT EXISTS assignments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT    NOT NULL,
  description  TEXT    NOT NULL DEFAULT '',
  classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  subject_id   INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  teacher_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  due_date     TEXT    NOT NULL,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_assignments_classroom ON assignments(classroom_id);

CREATE TABLE IF NOT EXISTS weekly_schedule (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  subject_id   INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  teacher_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  weekday      INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time   TEXT    NOT NULL,
  end_time     TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_weekly_schedule_classroom
  ON weekly_schedule(classroom_id, weekday, start_time);

CREATE TABLE IF NOT EXISTS announcements (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT    NOT NULL,
  content      TEXT    NOT NULL DEFAULT '',
  classroom_id INTEGER REFERENCES classrooms(id) ON DELETE CASCADE,
  author_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  is_published INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_announcements_created ON announcements(created_at DESC);

CREATE TABLE IF NOT EXISTS grade_records (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_id  INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  teacher_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  score       REAL    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_grade_records_student ON grade_records(student_id);

-- ------------------------------------------------------------ محتوای سایت ---
CREATE TABLE IF NOT EXISTS news (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  title          TEXT    NOT NULL,
  summary        TEXT    NOT NULL DEFAULT '',
  body           TEXT    NOT NULL DEFAULT '',
  category       TEXT    NOT NULL DEFAULT 'اطلاعیه',
  image_key      TEXT    NOT NULL DEFAULT '',
  image_alt      TEXT    NOT NULL DEFAULT '',
  published_at   TEXT    NOT NULL DEFAULT (date('now')),
  is_published   INTEGER NOT NULL DEFAULT 1,
  is_placeholder INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_news_published
  ON news(is_published, published_at DESC);

CREATE TABLE IF NOT EXISTS achievements (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT    NOT NULL,
  category     TEXT    NOT NULL DEFAULT 'علمی',
  description  TEXT    NOT NULL DEFAULT '',
  student_name TEXT    NOT NULL DEFAULT '',
  year_label   TEXT    NOT NULL DEFAULT '',
  image_key    TEXT    NOT NULL DEFAULT '',
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_achievements_published
  ON achievements(is_published, created_at DESC);

CREATE TABLE IF NOT EXISTS gallery_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT    NOT NULL,
  image_key    TEXT    NOT NULL,
  album        TEXT    NOT NULL DEFAULT 'عمومی',
  sort_order   INTEGER NOT NULL DEFAULT 0,
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admission_requests (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name  TEXT    NOT NULL,
  phone      TEXT    NOT NULL,
  grade      TEXT    NOT NULL DEFAULT '',
  field      TEXT    NOT NULL DEFAULT '',
  message    TEXT    NOT NULL DEFAULT '',
  status     TEXT    NOT NULL DEFAULT 'new'
                     CHECK (status IN ('new', 'reviewing', 'accepted', 'rejected')),
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT    NOT NULL,
  email      TEXT    NOT NULL DEFAULT '',
  phone      TEXT    NOT NULL DEFAULT '',
  subject    TEXT    NOT NULL DEFAULT '',
  message    TEXT    NOT NULL,
  is_read    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
--  داده‌های اولیه
--  سه خبر و پنج تصویر گالری نمونه، همان محتوای placeholder پروژه Django هستند
--  تا ظاهر صفحه اصلی دقیقاً حفظ شود. با جایگزینی از پنل مدیریت، حذفشان کنید.
-- ============================================================================
INSERT OR IGNORE INTO news
  (id, title, summary, body, category, image_key, image_alt, published_at, is_published, is_placeholder)
VALUES
  (1, 'عنوان نمونه برای یک اطلاعیه آموزشی',
      'این متن فقط برای نمایش چیدمان است و با خلاصهٔ واقعی خبر جایگزین می‌شود.',
      'این متن نمونه است. پس از ورود به پنل مدیریت، این خبر را ویرایش یا حذف کنید و متن رسمی مدرسه را جایگزین نمایید.',
      'اطلاعیه', 'static/images/news/news-1.jpg', 'تصویر خبر نمونه ۱', '2026-01-01', 1, 1),
  (2, 'عنوان نمونه برای خبر یک مراسم یا رویداد',
      'این متن فقط برای نمایش چیدمان است و با خلاصهٔ واقعی خبر جایگزین می‌شود.',
      'این متن نمونه است. پس از ورود به پنل مدیریت، این خبر را ویرایش یا حذف کنید و متن رسمی مدرسه را جایگزین نمایید.',
      'رویداد', 'static/images/news/news-2.jpg', 'تصویر خبر نمونه ۲', '2026-01-02', 1, 1),
  (3, 'عنوان نمونه برای خبر یک موفقیت دانش‌آموزی',
      'این متن فقط برای نمایش چیدمان است و با خلاصهٔ واقعی خبر جایگزین می‌شود.',
      'این متن نمونه است. پس از ورود به پنل مدیریت، این خبر را ویرایش یا حذف کنید و متن رسمی مدرسه را جایگزین نمایید.',
      'افتخارات', 'static/images/news/news-3.jpg', 'تصویر خبر نمونه ۳', '2026-01-03', 1, 1);

INSERT OR IGNORE INTO gallery_items (id, title, image_key, album, sort_order) VALUES
  (1, 'محیط مدرسه',            'static/images/gallery/environment.jpg', 'محیط مدرسه', 1),
  (2, 'فعالیت‌های آموزشی',      'static/images/gallery/education.jpg',   'آموزش',      2),
  (3, 'مراسم و رویدادها',       'static/images/gallery/events.jpg',      'رویدادها',   3),
  (4, 'پروژه‌های دانش‌آموزی',   'static/images/gallery/projects.jpg',    'آموزش',      4),
  (5, 'فرهنگی و ورزشی',         'static/images/gallery/activities.jpg',  'فرهنگی',     5);

-- پایه‌های تحصیلی (معادل school.Grade)
INSERT OR IGNORE INTO grades (id, level) VALUES (1, 10), (2, 11), (3, 12);
