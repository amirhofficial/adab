/**
 * مدرسه شهدای ادب — Worker اصلی
 * Hono + Cloudflare D1 + Cloudflare R2 + Static Assets
 */
import { Hono } from 'hono';
import type {
  AchievementRow,
  AnnouncementRow,
  Env,
  GalleryRow,
  NewsRow,
  PrincipalRow,
  SessionUser,
  SettingsRow,
} from './types';
import { getSettings } from './lib/db';
import { broadcastPush, type PushContent } from './lib/push';
import { registerPush } from './routes/push';
import {
  createSession,
  destroySession,
  hashPassword,
  isAdmin,
  pruneSessions,
  readSession,
  setSessionCookie,
  verifyPassword,
} from './lib/auth';
import { html, each } from './lib/html';
import { DEFAULT_SETTINGS } from './lib/db';
import { homePage } from './pages/home';
import { aboutPage } from './pages/about';
import { schedulePage } from './pages/schedule';
import { careerFieldPage, careerIndexPage, careerJobPage, careerMajorPage } from './pages/career';
import { newsDetailPage, newsListPage } from './pages/news';
import { achievementsPage } from './pages/achievements';
import { galleryPage } from './pages/gallery';
import { contactPage } from './pages/contact';
import { loginPage, messagePage, setupPage } from './pages/auth';
import { panelPage, type PanelData } from './pages/panel';
import {
  adminAchievementForm,
  adminAchievementsList,
  adminAdmissions,
  adminAnnouncementForm,
  adminAnnouncementsList,
  adminDashboard,
  adminGalleryForm,
  adminGalleryList,
  adminMedia,
  adminMessages,
  adminNewsForm,
  adminNewsList,
  adminSettings,
  adminUsers,
  formBool,
  formNum,
  formStr,
  type AdminUserRow,
  type AdmissionRow,
  type MessageRow,
} from './pages/admin';
import { searchPage, type SearchResult } from './pages/search';
import { registerPortal } from './routes/portal';
import { registerAdminExtra } from './routes/admin-extra';
import { registerAssistant } from './routes/assistant';
import { mediaBackend, readStoredMedia, storeUpload } from './lib/media';
import { ensureSchema } from './lib/bootstrap';
import { parseJalaliDate } from './lib/jalali';

type AppEnv = { Bindings: Env };
const app = new Hono<AppEnv>({ strict: false });

/* --------------------------------------------------------------- ابزارها --- */

async function query<T>(db: D1Database, sql: string, ...params: unknown[]): Promise<T[]> {
  const stmt = params.length ? db.prepare(sql).bind(...params) : db.prepare(sql);
  const res = await stmt.all<T>();
  return res.results ?? [];
}

async function count(db: D1Database, sql: string, ...params: unknown[]): Promise<number> {
  const stmt = params.length ? db.prepare(sql).bind(...params) : db.prepare(sql);
  const row = await stmt.first<{ n: number }>();
  return row?.n ?? 0;
}

async function userCount(env: Env): Promise<number> {
  return count(env.DB, 'SELECT COUNT(*) AS n FROM users');
}

/**
 * همان query، اما خطا را می‌بلعد و آرایهٔ خالی برمی‌گرداند.
 * صفحه‌های عمومی نباید به‌خاطر یک پرس‌وجوی خراب کامل از کار بیفتند.
 */
async function safeQuery<T>(db: D1Database, sql: string, ...params: unknown[]): Promise<T[]> {
  try {
    return await query<T>(db, sql, ...params);
  } catch (err) {
    console.error('query failed:', err instanceof Error ? err.message : err, sql.slice(0, 90));
    return [];
  }
}

interface AnalyticsSnapshot {
  days: { day: string; n: number }[];
  top: { path: string; n: number }[];
  today: number;
  total: number;
}

/** خلاصهٔ آمار بازدید ۱۴ روز اخیر برای داشبورد مدیر. */
async function analyticsSnapshot(env: Env): Promise<AnalyticsSnapshot> {
  const [days, top, today, total] = await Promise.all([
    safeQuery<{ day: string; n: number }>(
      env.DB,
      "SELECT day, COUNT(*) AS n FROM page_views WHERE day >= date('now', '-13 day') GROUP BY day ORDER BY day ASC",
    ),
    safeQuery<{ path: string; n: number }>(
      env.DB,
      "SELECT path, COUNT(*) AS n FROM page_views WHERE created_at >= datetime('now', '-7 day') GROUP BY path ORDER BY n DESC LIMIT 8",
    ),
    safeQuery<{ n: number }>(env.DB, "SELECT COUNT(*) AS n FROM page_views WHERE day = date('now')"),
    safeQuery<{ n: number }>(env.DB, 'SELECT COUNT(*) AS n FROM page_views'),
  ]);
  return {
    days,
    top,
    today: today[0]?.n ?? 0,
    total: total[0]?.n ?? 0,
  };
}

/** مسیرهایی که نه طرح پایگاه‌داده می‌خواهند و نه نشست کاربر. */
const ASSET_LIKE =
  /^\/(static\/|media\/|sw\.js$|manifest\.webmanifest$|favicon\.ico$|robots\.txt$|sitemap\.xml$|api\/pv$)/;

async function imageKeyFrom(
  env: Env,
  body: Record<string, string | File>,
  prefix: string,
  fallback = '',
): Promise<string> {
  const file = body['image'];
  if (file instanceof File && file.size > 0) {
    const stored = await storeUpload(env, file, prefix, 10 * 1024 * 1024);
    return stored.key;
  }
  return formStr(body, 'image_key', fallback);
}

function gradeLabel(level: number | null | undefined): string | null {
  if (level === 10) return 'دهم';
  if (level === 11) return 'یازدهم';
  if (level === 12) return 'دوازدهم';
  return null;
}

const PAGES: SearchResult[] = [
  { title: 'صفحه اصلی', url: '/', type: 'صفحه', summary: 'مدرسه شهدای ادب — آینده‌ای روشن، از امروز آغاز می‌شود' },
  { title: 'درباره مدرسه', url: '/about/', type: 'صفحه', summary: 'تاریخچه، ارزش‌ها و مسیر آموزشی دبیرستان شهدای ادب' },
  { title: 'برنامه هفتگی کلاس‌ها', url: '/schedule/', type: 'صفحه', summary: 'برنامه هفتگی همهٔ کلاس‌های مدرسه' },
  { title: 'مسیر آینده من', url: '/career/', type: 'صفحه', summary: 'راهنمای رشته‌های دبیرستان، رشته‌های دانشگاهی و مشاغل' },
  { title: 'افتخارات دانش‌آموزان', url: '/achievements/', type: 'صفحه', summary: 'دستاوردهای علمی، فرهنگی، ورزشی و هنری' },
  { title: 'گالری تصاویر', url: '/gallery/', type: 'صفحه', summary: 'تصاویر محیط مدرسه، فعالیت‌ها و رویدادها' },
  { title: 'ارتباط با ما', url: '/contact/', type: 'صفحه', summary: 'راه‌های ارتباطی و فرم پیام مدرسه' },
  { title: 'اخبار و اطلاعیه‌ها', url: '/news/', type: 'صفحه', summary: 'آخرین اخبار، اطلاعیه‌ها و رویدادهای مدرسه' },
];

async function searchAll(env: Env, rawQuery: string): Promise<SearchResult[]> {
  const q = rawQuery.trim();
  if (!q) return [];
  const like = `%${q}%`;
  const results: SearchResult[] = [];

  const pages = PAGES.filter(
    (p) => p.title.includes(q) || p.summary.includes(q) || q.includes(p.title),
  );
  results.push(...pages);

  const news = await query<NewsRow>(
    env.DB,
    `SELECT * FROM news
      WHERE is_published = 1 AND (title LIKE ? OR summary LIKE ? OR body LIKE ?)
      ORDER BY published_at DESC, id DESC LIMIT 10`,
    like,
    like,
    like,
  );
  results.push(
    ...news.map((n) => ({
      title: n.title,
      url: `/news/${n.id}/`,
      type: 'خبر',
      summary: n.summary || n.body.slice(0, 140),
    })),
  );

  const achievements = await query<AchievementRow>(
    env.DB,
    `SELECT * FROM achievements
      WHERE is_published = 1 AND (title LIKE ? OR description LIKE ? OR student_name LIKE ?)
      ORDER BY created_at DESC LIMIT 5`,
    like,
    like,
    like,
  );
  results.push(
    ...achievements.map((a) => ({
      title: a.title,
      url: '/achievements/',
      type: 'افتخار',
      summary: a.description,
    })),
  );

  const gallery = await query<GalleryRow>(
    env.DB,
    `SELECT * FROM gallery_items WHERE is_published = 1 AND (title LIKE ? OR album LIKE ?) LIMIT 5`,
    like,
    like,
  );
  results.push(
    ...gallery.map((g) => ({ title: g.title, url: '/gallery/', type: 'گالری', summary: g.album })),
  );

  const announcements = await query<AnnouncementRow>(
    env.DB,
    `SELECT * FROM announcements WHERE is_published = 1 AND (title LIKE ? OR content LIKE ?) LIMIT 5`,
    like,
    like,
  );
  results.push(
    ...announcements.map((a) => ({
      title: a.title,
      url: '/panel/',
      type: 'اطلاعیه',
      summary: a.content.slice(0, 140),
    })),
  );

  return results.slice(0, 30);
}

/** اعلان را بی‌آنکه پاسخ صفحه را کند کند، به گوشی کاربران می‌فرستد. */
function notifyPush(
  c: any,
  content: PushContent,
  audience: 'all' | 'students' | 'staff' | 'classroom' = 'all',
  classroomId?: number,
): void {
  try {
    const origin = new URL(c.req.url).origin;
    const job = broadcastPush(c.env, origin, content, audience, classroomId);
    try {
      c.executionCtx.waitUntil(job);
    } catch {
      /* در تست محلی executionCtx وجود ندارد */
    }
  } catch (err) {
    console.error('push notify failed', err instanceof Error ? err.message : err);
  }
}

/* -------------------------------------------------------------- میدل‌ور --- */

// بررسی منشأ درخواست‌های تغییردهنده (به‌جای CSRF توکن)
app.use('*', async (c, next) => {
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    const origin = c.req.header('origin');
    if (origin) {
      const host = new URL(c.req.url).host;
      let originHost = '';
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = '';
      }
      if (originHost && originHost !== host) return c.text('درخواست غیرمجاز است.', 403);
    }
  }
  await next();
});

// آماده‌سازی خودکار پایگاه داده در محیط تازه (Sites/Preview)
// برای فایل‌های ایستا اجرا نمی‌شود تا هر درخواست تصویر یک کوئری D1 نخواهد.
app.use('*', async (c, next) => {
  if (ASSET_LIKE.test(new URL(c.req.url).pathname)) return next();
  await ensureSchema(c.env);
  await next();
});

// بارگذاری کاربر جاری در همهٔ مسیرها
app.use('*', async (c, next) => {
  if (ASSET_LIKE.test(new URL(c.req.url).pathname)) return next();
  let user: SessionUser | null = null;
  try {
    user = await readSession(c, c.env);
  } catch {
    user = null;
  }
  c.set('user', user);
  await next();
});

const loginGuard = async (c: any, next: any) => {
  if (!c.get('user')) {
    const path = new URL(c.req.url).pathname;
    return c.redirect('/login/?next=' + encodeURIComponent(path));
  }
  await next();
};

const adminGuard = async (c: any, next: any) => {
  const user = c.get('user') as SessionUser | null;
  if (!user) return c.redirect('/login/?next=/admin/');
  if (!isAdmin(user)) {
    const settings = await getSettings(c.env);
    return c.html(
      messagePage({
        settings,
        user,
        title: 'دسترسی مجاز نیست',
        text: 'این بخش فقط برای مدیر مدرسه در دسترس است.',
        href: '/panel/',
        hrefLabel: 'بازگشت به پنل من',
      }).value,
      403,
    );
  }
  await next();
};

app.use('/admin', adminGuard);
app.use('/admin/*', adminGuard);

// پنل دانش‌آموز/دبیر و بخش‌های تازهٔ مدیریت (پیش از مسیرهای قدیمی ثبت می‌شوند)
registerPortal(app);
registerAdminExtra(app);
registerAssistant(app);
registerPush(app);
/* ---------------------------------------------------------------- صفحات --- */

app.get('/', async (c) => {
  const env = c.env;
  const settings = await getSettings(env);
  const [news, gallery, counts, achievements, principals] = await Promise.all([
    safeQuery<NewsRow>(
      env.DB,
      'SELECT * FROM news WHERE is_published = 1 ORDER BY published_at DESC, id DESC LIMIT 3',
    ),
    safeQuery<GalleryRow>(
      env.DB,
      'SELECT * FROM gallery_items WHERE is_published = 1 ORDER BY sort_order ASC, id ASC LIMIT 5',
    ),
    safeQuery<{ category: string; n: number }>(
      env.DB,
      'SELECT category, COUNT(*) AS n FROM achievements WHERE is_published = 1 GROUP BY category',
    ),
    safeQuery<AchievementRow>(
      env.DB,
      'SELECT * FROM achievements WHERE is_published = 1 ORDER BY created_at DESC LIMIT 3',
    ),
    safeQuery<PrincipalRow>(
      env.DB,
      'SELECT * FROM principals WHERE is_published = 1 ORDER BY is_current DESC, sort_order ASC, id ASC LIMIT 8',
    ),
  ]);
  const achievementCounts = Object.fromEntries(counts.map((r) => [r.category, r.n]));
  return c.html(
    homePage({
      settings,
      user: c.get('user'),
      data: { news, gallery, achievementCounts, achievements, principals },
    }).value,
  );
});

app.get('/about', async (c) => {
  const settings = await getSettings(c.env);
  const principals = await safeQuery<PrincipalRow>(
    c.env.DB,
    'SELECT * FROM principals WHERE is_published = 1 ORDER BY is_current DESC, sort_order ASC, id ASC',
  );
  return c.html(aboutPage({ settings, user: c.get('user'), principals }).value);
});

app.get('/schedule', async (c) => {
  const settings = await getSettings(c.env);
  return c.html(
    schedulePage({ settings, user: c.get('user'), selected: c.req.query('class') }).value,
  );
});

app.get('/career', async (c) => {
  const settings = await getSettings(c.env);
  return c.html(careerIndexPage({ settings, user: c.get('user') }).value);
});

app.get('/career/field/:id', async (c) => {
  const settings = await getSettings(c.env);
  const page = careerFieldPage({ settings, user: c.get('user'), fieldId: c.req.param('id') });
  if (!page) return notFoundPage(c);
  return c.html(page.value);
});

app.get('/career/major/:id', async (c) => {
  const settings = await getSettings(c.env);
  const page = careerMajorPage({ settings, user: c.get('user'), majorId: c.req.param('id') });
  if (!page) return notFoundPage(c);
  return c.html(page.value);
});

app.get('/career/job/:id', async (c) => {
  const settings = await getSettings(c.env);
  const page = careerJobPage({ settings, user: c.get('user'), jobId: c.req.param('id') });
  if (!page) return notFoundPage(c);
  return c.html(page.value);
});

app.get('/news', async (c) => {
  const settings = await getSettings(c.env);
  const items = await safeQuery<NewsRow>(
    c.env.DB,
    'SELECT * FROM news WHERE is_published = 1 ORDER BY published_at DESC, id DESC',
  );
  return c.html(newsListPage({ settings, user: c.get('user'), items }).value);
});

app.get('/news/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isFinite(id)) return notFoundPage(c);
  const item = await c.env.DB.prepare('SELECT * FROM news WHERE id = ? AND is_published = 1')
    .bind(id)
    .first<NewsRow>();
  if (!item) return notFoundPage(c);
  const settings = await getSettings(c.env);
  return c.html(newsDetailPage({ settings, user: c.get('user'), item }).value);
});

app.get('/achievements', async (c) => {
  const settings = await getSettings(c.env);
  const items = await safeQuery<AchievementRow>(
    c.env.DB,
    'SELECT * FROM achievements WHERE is_published = 1 ORDER BY created_at DESC',
  );
  return c.html(achievementsPage({ settings, user: c.get('user'), items }).value);
});

app.get('/gallery', async (c) => {
  const settings = await getSettings(c.env);
  const items = await safeQuery<GalleryRow>(
    c.env.DB,
    'SELECT * FROM gallery_items WHERE is_published = 1 ORDER BY sort_order ASC, id ASC',
  );
  return c.html(galleryPage({ settings, user: c.get('user'), items }).value);
});

app.get('/contact', async (c) => {
  const settings = await getSettings(c.env);
  return c.html(contactPage({ settings, user: c.get('user') }).value);
});

app.post('/contact', async (c) => {
  const settings = await getSettings(c.env);
  const body = await c.req.parseBody();
  const values = {
    name: formStr(body, 'name'),
    email: formStr(body, 'email'),
    phone: formStr(body, 'phone'),
    subject: formStr(body, 'subject'),
    message: formStr(body, 'message'),
  };
  if (!values.name || !values.message) {
    return c.html(
      contactPage({ settings, user: c.get('user'), error: 'نام و متن پیام الزامی است.', values }).value,
      400,
    );
  }
  await c.env.DB.prepare(
    'INSERT INTO contact_messages (name, email, phone, subject, message) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(values.name, values.email, values.phone, values.subject, values.message)
    .run();
  return c.html(contactPage({ settings, user: c.get('user'), sent: true }).value);
});

/* ------------------------------------------------------------- آمار/اعلان --- */

app.post('/api/pv', async (c) => {
  try {
    const body = (await c.req.json()) as { path?: string; ref?: string };
    const path = String(body.path || '/')
      .split('?')[0]
      .split('#')[0]
      .slice(0, 200);
    if (!path.startsWith('/') || /^\/(admin|panel|teacher|media|api)/.test(path)) {
      return c.body(null, 204);
    }
    await c.env.DB.prepare("INSERT INTO page_views (path, referrer, day) VALUES (?, ?, date('now'))")
      .bind(path, String(body.ref || '').slice(0, 200))
      .run();
  } catch {
    /* آمار هرگز نباید صفحه را خراب کند */
  }
  return c.body(null, 204);
});

app.get('/api/notify/feed', async (c) => {
  const since = (c.req.query('since') || '').slice(0, 30);
  type Item = { id: string; title: string; url: string; date: string; kind: string };
  const items: Item[] = [];

  const news = await safeQuery<{ id: number; title: string; published_at: string }>(
    c.env.DB,
    'SELECT id, title, published_at FROM news WHERE is_published = 1 ORDER BY published_at DESC, id DESC LIMIT 5',
  );
  for (const n of news) {
    items.push({ id: `n${n.id}`, title: n.title, url: `/news/${n.id}/`, date: n.published_at || '', kind: 'خبر' });
  }

  const announcements = await safeQuery<{ id: number; title: string; created_at: string }>(
    c.env.DB,
    'SELECT id, title, created_at FROM announcements WHERE is_published = 1 ORDER BY created_at DESC LIMIT 5',
  );
  for (const a of announcements) {
    items.push({ id: `a${a.id}`, title: a.title, url: '/panel/', date: a.created_at || '', kind: 'اطلاعیه' });
  }

  const fresh = items
    .filter((item) => item.date && (!since || item.date >= since))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 3);
  return c.json({ items: fresh, serverTime: new Date().toISOString() });
});

/* ---------------------------------------------------------------- جستجو --- */

app.get('/api/search', async (c) => {
  const q = c.req.query('q') || '';
  try {
    const results = await searchAll(c.env, q);
    return c.json({ results });
  } catch {
    return c.json({ results: [], error: 'search_unavailable' }, 503);
  }
});

app.get('/search', async (c) => {
  const settings = await getSettings(c.env);
  const q = c.req.query('q') || '';
  let results: SearchResult[] = [];
  if (q) {
    try {
      results = await searchAll(c.env, q);
    } catch {
      results = [];
    }
  }
  return c.html(searchPage({ settings, user: c.get('user'), query: q, results }).value);
});

/* ------------------------------------------------------------ ورود/خروج --- */

app.get('/login', async (c) => {
  const settings = await getSettings(c.env);
  const user = c.get('user');
  if (user) return c.redirect(isAdmin(user) ? '/admin/' : '/panel/');
  const next = c.req.query('next') || '';
  const registered = c.req.query('registered') === '1';
  return c.html(loginPage({ settings, user, registered }).value);
});

app.post('/login', async (c) => {
  const settings = await getSettings(c.env);
  const body = await c.req.parseBody();
  const username = formStr(body, 'username');
  const password = formStr(body, 'password');
  if (!username || !password) {
    return c.html(
      loginPage({ settings, user: null, error: 'نام کاربری و رمز عبور را وارد کنید.', username }).value,
      400,
    );
  }
  const row = await c.env.DB.prepare('SELECT * FROM users WHERE username = ? AND is_active = 1')
    .bind(username)
    .first<{ id: number; password_hash: string; role: string }>();
  const ok = row ? await verifyPassword(password, row.password_hash) : false;
  if (!row || !ok) {
    return c.html(
      loginPage({ settings, user: null, error: 'نام کاربری یا رمز عبور نادرست است.', username }).value,
      401,
    );
  }
  await pruneSessions(c.env);
  const token = await createSession(c.env, row.id);
  setSessionCookie(c, token);
  return c.redirect(row.role === 'admin' ? '/admin/' : '/panel/');
});

app.post('/logout', async (c) => {
  await destroySession(c, c.env);
  return c.redirect('/');
});

/* ------------------------------------------------------------ راه‌اندازی --- */

app.get('/setup', async (c) => {
  const settings = await getSettings(c.env);
  const existing = await userCount(c.env);
  if (existing > 0) return c.redirect('/login/');
  return c.html(
    setupPage({ settings, tokenRequired: !!c.env.SETUP_TOKEN }).value,
  );
});

app.post('/setup', async (c) => {
  const settings = await getSettings(c.env);
  const existing = await userCount(c.env);
  if (existing > 0) return c.redirect('/login/');

  const body = await c.req.parseBody();
  const values = {
    full_name: formStr(body, 'full_name'),
    username: formStr(body, 'username'),
    email: formStr(body, 'email'),
  };
  const password = formStr(body, 'password');
  const token = formStr(body, 'token');

  const fail = (error: string, status = 400) =>
    c.html(
      setupPage({ settings, error, values, tokenRequired: !!c.env.SETUP_TOKEN }).value,
      status as 400,
    );

  if (!c.env.SETUP_TOKEN) {
    return fail('برای فعال‌سازی راه‌اندازی، متغیر SETUP_TOKEN را در تنظیمات Worker مقداردهی کنید.', 503);
  }
  if (token !== c.env.SETUP_TOKEN) return fail('کد راه‌اندازی نادرست است.', 403);
  if (!values.full_name || !values.username) return fail('نام و نام کاربری الزامی است.');
  if (password.length < 8) return fail('رمز عبور باید حداقل ۸ کاراکتر باشد.');

  const passwordHash = await hashPassword(password);
  const inserted = await c.env.DB.prepare(
    "INSERT INTO users (username, email, password_hash, full_name, role) VALUES (?, ?, ?, ?, 'admin')",
  )
    .bind(values.username, values.email, passwordHash, values.full_name)
    .run();

  const userId = Number(inserted.meta.last_row_id ?? 0);
  if (!userId) return fail('ساخت حساب ناموفق بود. لطفاً دوباره تلاش کنید.', 500);

  const session = await createSession(c.env, userId);
  setSessionCookie(c, session);
  return c.redirect('/admin/');
});

/* ------------------------------------------------------------------ پنل --- */

app.get('/panel', loginGuard, async (c) => {
  const user = c.get('user') as SessionUser;
  if (isAdmin(user)) return c.redirect('/admin/');
  const settings = await getSettings(c.env);

  const data: PanelData = {
    assignments: [],
    grades: [],
    announcements: [],
  };

  if (user.role === 'student') {
    const profile = await c.env.DB.prepare(
      `SELECT s.student_number, s.classroom_id, c.name AS classroom, g.level AS grade, f.name AS field
         FROM students s
         LEFT JOIN classrooms c ON c.id = s.classroom_id
         LEFT JOIN grades g ON g.id = c.grade_id
         LEFT JOIN fields_of_study f ON f.id = c.field_id
        WHERE s.user_id = ?`,
    )
      .bind(user.id)
      .first<{
        student_number: string | null;
        classroom_id: number | null;
        classroom: string | null;
        grade: number | null;
        field: string | null;
      }>();

    data.student = {
      classroom: profile?.classroom ?? null,
      studentNumber: profile?.student_number ?? null,
      grade: gradeLabel(profile?.grade),
      field: profile?.field ?? null,
    };

    if (profile?.classroom_id) {
      data.assignments = await query<PanelData['assignments'][number]>(
        c.env.DB,
        `SELECT a.id, a.title, a.description, a.due_date, sub.name AS subject, c.name AS classroom
           FROM assignments a
           JOIN subjects sub ON sub.id = a.subject_id
           JOIN classrooms c ON c.id = a.classroom_id
          WHERE a.classroom_id = ?
          ORDER BY a.due_date ASC LIMIT 50`,
        profile.classroom_id,
      );
      data.announcements = await query<AnnouncementRow>(
        c.env.DB,
        `SELECT * FROM announcements
          WHERE is_published = 1 AND (classroom_id IS NULL OR classroom_id = ?)
          ORDER BY created_at DESC LIMIT 20`,
        profile.classroom_id,
      );
    } else {
      data.announcements = await query<AnnouncementRow>(
        c.env.DB,
        'SELECT * FROM announcements WHERE is_published = 1 AND classroom_id IS NULL ORDER BY created_at DESC LIMIT 20',
      );
    }

    const studentRow = await c.env.DB.prepare('SELECT id FROM students WHERE user_id = ?')
      .bind(user.id)
      .first<{ id: number }>();
    if (studentRow) {
      data.grades = await query<PanelData['grades'][number]>(
        c.env.DB,
        `SELECT sub.name AS subject, gr.score, gr.description, gr.created_at
           FROM grade_records gr JOIN subjects sub ON sub.id = gr.subject_id
          WHERE gr.student_id = ? ORDER BY gr.created_at DESC LIMIT 50`,
        studentRow.id,
      );
    }
  } else {
    const teacher = await c.env.DB.prepare('SELECT id FROM teachers WHERE user_id = ?')
      .bind(user.id)
      .first<{ id: number }>();
    data.teacher = { subjects: [], classrooms: [] };
    if (teacher) {
      const subjects = await query<{ name: string }>(
        c.env.DB,
        'SELECT s.name FROM teacher_subjects ts JOIN subjects s ON s.id = ts.subject_id WHERE ts.teacher_id = ?',
        teacher.id,
      );
      const classrooms = await query<{ name: string }>(
        c.env.DB,
        'SELECT c.name FROM teacher_classrooms tc JOIN classrooms c ON c.id = tc.classroom_id WHERE tc.teacher_id = ?',
        teacher.id,
      );
      data.teacher.subjects = subjects.map((s) => s.name);
      data.teacher.classrooms = classrooms.map((s) => s.name);
    }
    data.assignments = await query<PanelData['assignments'][number]>(
      c.env.DB,
      `SELECT a.id, a.title, a.description, a.due_date, sub.name AS subject, c.name AS classroom
         FROM assignments a
         JOIN subjects sub ON sub.id = a.subject_id
         JOIN classrooms c ON c.id = a.classroom_id
        WHERE a.teacher_id = ?
        ORDER BY a.due_date ASC LIMIT 50`,
      user.id,
    );
    data.announcements = await query<AnnouncementRow>(
      c.env.DB,
      'SELECT * FROM announcements WHERE is_published = 1 ORDER BY created_at DESC LIMIT 20',
    );
  }

  return c.html(panelPage({ settings, user, data }).value);
});

/* ----------------------------------------------------------------- مدیریت --- */

app.get('/admin', async (c) => {
  const user = c.get('user') as SessionUser;
  const settings = await getSettings(c.env);
  const api = c.env.DB;
  const [news, achievements, gallery, announcements, admissions, messages, users, latestNews] =
    await Promise.all([
      count(api, 'SELECT COUNT(*) AS n FROM news'),
      count(api, 'SELECT COUNT(*) AS n FROM achievements'),
      count(api, 'SELECT COUNT(*) AS n FROM gallery_items'),
      count(api, 'SELECT COUNT(*) AS n FROM announcements'),
      count(api, "SELECT COUNT(*) AS n FROM admission_requests WHERE status = 'new'"),
      count(api, 'SELECT COUNT(*) AS n FROM contact_messages WHERE is_read = 0'),
      count(api, 'SELECT COUNT(*) AS n FROM users'),
      query<NewsRow>(api, 'SELECT * FROM news ORDER BY created_at DESC LIMIT 5'),
    ]);
  return c.html(
    adminDashboard({
      settings,
      user,
      counts: { news, achievements, gallery, announcements, admissions, messages, users },
      latestNews,
      analytics: await analyticsSnapshot(c.env),
    }).value,
  );
});

// ---- اخبار
app.get('/admin/news', async (c) => {
  const settings = await getSettings(c.env);
  const items = await query<NewsRow>(c.env.DB, 'SELECT * FROM news ORDER BY published_at DESC, id DESC');
  return c.html(adminNewsList({ settings, user: c.get('user') as SessionUser, items }).value);
});

app.get('/admin/news/new', async (c) => {
  const settings = await getSettings(c.env);
  return c.html(adminNewsForm({ settings, user: c.get('user') as SessionUser, error: c.req.query('error') }).value);
});

app.post('/admin/news', async (c) => {
  const body = await c.req.parseBody();
  const title = formStr(body, 'title');
  if (!title) {
    const settings = await getSettings(c.env);
    return c.html(
      adminNewsForm({ settings, user: c.get('user') as SessionUser, error: 'عنوان خبر الزامی است.' }).value,
      400,
    );
  }
  let imageKey = '';
  try {
    imageKey = await imageKeyFrom(c.env, body, 'news');
  } catch (err) {
    return c.redirect('/admin/news/new?error=' + encodeURIComponent((err as Error).message));
  }
  await c.env.DB.prepare(
    `INSERT INTO news (title, summary, body, category, image_key, image_alt, published_at, is_published, is_placeholder)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      title,
      formStr(body, 'summary'),
      formStr(body, 'body'),
      formStr(body, 'category', 'اطلاعیه'),
      imageKey,
      formStr(body, 'image_alt'),
      parseJalaliDate(formStr(body, 'published_at')) || new Date().toISOString().slice(0, 10),
      formBool(body, 'is_published') ? 1 : 0,
      formBool(body, 'is_placeholder') ? 1 : 0,
    )
    .run();
  if (formBool(body, 'is_published') && !formBool(body, 'is_placeholder')) {
    notifyPush(c, {
      title: 'خبر تازه: ' + title,
      body: formStr(body, 'summary'),
      url: '/news/',
      tag: 'news',
    });
  }
  return c.redirect('/admin/news');
});

app.get('/admin/news/:id/edit', async (c) => {
  const item = await c.env.DB.prepare('SELECT * FROM news WHERE id = ?')
    .bind(Number(c.req.param('id')))
    .first<NewsRow>();
  if (!item) return notFoundPage(c);
  const settings = await getSettings(c.env);
  return c.html(adminNewsForm({ settings, user: c.get('user') as SessionUser, item, error: c.req.query('error') }).value);
});

app.post('/admin/news/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.parseBody();
  const title = formStr(body, 'title');
  if (!title) return c.redirect(`/admin/news/${id}/edit`);
  const current = await c.env.DB.prepare('SELECT image_key FROM news WHERE id = ?').bind(id).first<{ image_key: string }>();
  let imageKey: string;
  try {
    imageKey = await imageKeyFrom(c.env, body, 'news', current?.image_key || '');
  } catch (err) {
    return c.redirect(`/admin/news/${id}/edit?error=` + encodeURIComponent((err as Error).message));
  }
  await c.env.DB.prepare(
    `UPDATE news SET title = ?, summary = ?, body = ?, category = ?, image_key = ?, image_alt = ?,
       published_at = ?, is_published = ?, is_placeholder = ? WHERE id = ?`,
  )
    .bind(
      title,
      formStr(body, 'summary'),
      formStr(body, 'body'),
      formStr(body, 'category', 'اطلاعیه'),
      imageKey,
      formStr(body, 'image_alt'),
      parseJalaliDate(formStr(body, 'published_at')) || new Date().toISOString().slice(0, 10),
      formBool(body, 'is_published') ? 1 : 0,
      formBool(body, 'is_placeholder') ? 1 : 0,
      id,
    )
    .run();
  return c.redirect('/admin/news');
});

app.post('/admin/news/:id/delete', async (c) => {
  await c.env.DB.prepare('DELETE FROM news WHERE id = ?').bind(Number(c.req.param('id'))).run();
  return c.redirect('/admin/news');
});

// ---- افتخارات
app.get('/admin/achievements', async (c) => {
  const settings = await getSettings(c.env);
  const items = await query<AchievementRow>(
    c.env.DB,
    'SELECT * FROM achievements ORDER BY created_at DESC',
  );
  return c.html(adminAchievementsList({ settings, user: c.get('user') as SessionUser, items }).value);
});

app.get('/admin/achievements/new', async (c) => {
  const settings = await getSettings(c.env);
  return c.html(adminAchievementForm({ settings, user: c.get('user') as SessionUser, error: c.req.query('error') }).value);
});

app.post('/admin/achievements', async (c) => {
  const body = await c.req.parseBody();
  if (!formStr(body, 'title')) return c.redirect('/admin/achievements/new');
  let imageKey = '';
  try {
    imageKey = await imageKeyFrom(c.env, body, 'achievements');
  } catch (err) {
    return c.redirect('/admin/achievements/new?error=' + encodeURIComponent((err as Error).message));
  }
  await c.env.DB.prepare(
    `INSERT INTO achievements (title, category, description, student_name, year_label, image_key, is_published)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      formStr(body, 'title'),
      formStr(body, 'category', 'علمی'),
      formStr(body, 'description'),
      formStr(body, 'student_name'),
      formStr(body, 'year_label'),
      imageKey,
      formBool(body, 'is_published') ? 1 : 0,
    )
    .run();
  return c.redirect('/admin/achievements');
});

app.get('/admin/achievements/:id/edit', async (c) => {
  const item = await c.env.DB.prepare('SELECT * FROM achievements WHERE id = ?')
    .bind(Number(c.req.param('id')))
    .first<AchievementRow>();
  if (!item) return notFoundPage(c);
  const settings = await getSettings(c.env);
  return c.html(adminAchievementForm({ settings, user: c.get('user') as SessionUser, item, error: c.req.query('error') }).value);
});

app.post('/admin/achievements/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.parseBody();
  const current = await c.env.DB.prepare('SELECT image_key FROM achievements WHERE id = ?').bind(id).first<{ image_key: string }>();
  let imageKey: string;
  try {
    imageKey = await imageKeyFrom(c.env, body, 'achievements', current?.image_key || '');
  } catch (err) {
    return c.redirect(`/admin/achievements/${id}/edit?error=` + encodeURIComponent((err as Error).message));
  }
  await c.env.DB.prepare(
    `UPDATE achievements SET title = ?, category = ?, description = ?, student_name = ?,
       year_label = ?, image_key = ?, is_published = ? WHERE id = ?`,
  )
    .bind(
      formStr(body, 'title'),
      formStr(body, 'category', 'علمی'),
      formStr(body, 'description'),
      formStr(body, 'student_name'),
      formStr(body, 'year_label'),
      imageKey,
      formBool(body, 'is_published') ? 1 : 0,
      id,
    )
    .run();
  return c.redirect('/admin/achievements');
});

app.post('/admin/achievements/:id/delete', async (c) => {
  await c.env.DB.prepare('DELETE FROM achievements WHERE id = ?')
    .bind(Number(c.req.param('id')))
    .run();
  return c.redirect('/admin/achievements');
});

// ---- گالری
app.get('/admin/gallery', async (c) => {
  const settings = await getSettings(c.env);
  const items = await query<GalleryRow>(
    c.env.DB,
    'SELECT * FROM gallery_items ORDER BY sort_order ASC, id ASC',
  );
  return c.html(adminGalleryList({ settings, user: c.get('user') as SessionUser, items }).value);
});

app.get('/admin/gallery/new', async (c) => {
  const settings = await getSettings(c.env);
  return c.html(adminGalleryForm({ settings, user: c.get('user') as SessionUser }).value);
});

app.post('/admin/gallery', async (c) => {
  const body = await c.req.parseBody();
  if (!formStr(body, 'title') || !formStr(body, 'image_key')) return c.redirect('/admin/gallery/new');
  await c.env.DB.prepare(
    'INSERT INTO gallery_items (title, image_key, album, sort_order, is_published) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(
      formStr(body, 'title'),
      formStr(body, 'image_key'),
      formStr(body, 'album', 'عمومی'),
      formNum(body, 'sort_order', 0),
      formBool(body, 'is_published') ? 1 : 0,
    )
    .run();
  return c.redirect('/admin/gallery');
});

app.get('/admin/gallery/:id/edit', async (c) => {
  const item = await c.env.DB.prepare('SELECT * FROM gallery_items WHERE id = ?')
    .bind(Number(c.req.param('id')))
    .first<GalleryRow>();
  if (!item) return notFoundPage(c);
  const settings = await getSettings(c.env);
  return c.html(adminGalleryForm({ settings, user: c.get('user') as SessionUser, item }).value);
});

app.post('/admin/gallery/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.parseBody();
  await c.env.DB.prepare(
    'UPDATE gallery_items SET title = ?, image_key = ?, album = ?, sort_order = ?, is_published = ? WHERE id = ?',
  )
    .bind(
      formStr(body, 'title'),
      formStr(body, 'image_key'),
      formStr(body, 'album', 'عمومی'),
      formNum(body, 'sort_order', 0),
      formBool(body, 'is_published') ? 1 : 0,
      id,
    )
    .run();
  return c.redirect('/admin/gallery');
});

app.post('/admin/gallery/:id/delete', async (c) => {
  await c.env.DB.prepare('DELETE FROM gallery_items WHERE id = ?')
    .bind(Number(c.req.param('id')))
    .run();
  return c.redirect('/admin/gallery');
});

// ---- اطلاعیه‌ها
app.get('/admin/announcements', async (c) => {
  const settings = await getSettings(c.env);
  const items = await query<AnnouncementRow>(
    c.env.DB,
    'SELECT * FROM announcements ORDER BY created_at DESC',
  );
  return c.html(
    adminAnnouncementsList({ settings, user: c.get('user') as SessionUser, items }).value,
  );
});

app.get('/admin/announcements/new', async (c) => {
  const settings = await getSettings(c.env);
  return c.html(adminAnnouncementForm({ settings, user: c.get('user') as SessionUser }).value);
});

app.post('/admin/announcements', async (c) => {
  const user = c.get('user') as SessionUser;
  const body = await c.req.parseBody();
  if (!formStr(body, 'title') || !formStr(body, 'content')) {
    return c.redirect('/admin/announcements/new');
  }
  const classroom = formStr(body, 'classroom_id');
  await c.env.DB.prepare(
    'INSERT INTO announcements (title, content, classroom_id, author_id, is_published) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(
      formStr(body, 'title'),
      formStr(body, 'content'),
      classroom ? Number(classroom) : null,
      user.id,
      formBool(body, 'is_published') ? 1 : 0,
    )
    .run();
  if (formBool(body, 'is_published')) {
    notifyPush(
      c,
      {
        title: 'اطلاعیه: ' + formStr(body, 'title'),
        body: formStr(body, 'content').slice(0, 140),
        url: '/panel/',
        tag: 'announcement',
      },
      classroom ? 'classroom' : 'all',
      classroom ? Number(classroom) : undefined,
    );
  }
  return c.redirect('/admin/announcements');
});

app.get('/admin/announcements/:id/edit', async (c) => {
  const item = await c.env.DB.prepare('SELECT * FROM announcements WHERE id = ?')
    .bind(Number(c.req.param('id')))
    .first<AnnouncementRow>();
  if (!item) return notFoundPage(c);
  const settings = await getSettings(c.env);
  return c.html(
    adminAnnouncementForm({ settings, user: c.get('user') as SessionUser, item }).value,
  );
});

app.post('/admin/announcements/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.parseBody();
  const classroom = formStr(body, 'classroom_id');
  await c.env.DB.prepare(
    'UPDATE announcements SET title = ?, content = ?, classroom_id = ?, is_published = ? WHERE id = ?',
  )
    .bind(
      formStr(body, 'title'),
      formStr(body, 'content'),
      classroom ? Number(classroom) : null,
      formBool(body, 'is_published') ? 1 : 0,
      id,
    )
    .run();
  return c.redirect('/admin/announcements');
});

app.post('/admin/announcements/:id/delete', async (c) => {
  await c.env.DB.prepare('DELETE FROM announcements WHERE id = ?')
    .bind(Number(c.req.param('id')))
    .run();
  return c.redirect('/admin/announcements');
});

// ---- رسانهٔ R2
app.get('/admin/media', async (c) => {
  const settings = await getSettings(c.env);
  const objects: { key: string; size: number; uploaded?: string }[] = [];
  const backend = mediaBackend(c.env);
  if (c.env.MEDIA) {
    try {
      const list = await c.env.MEDIA.list({ limit: 100 });
      for (const obj of list.objects) {
        objects.push({
          key: obj.key,
          size: obj.size,
          uploaded: obj.uploaded?.toISOString(),
        });
      }
    } catch {
      /* فهرست در دسترس نیست؛ آپلود همچنان کار می‌کند */
    }
  }
  return c.html(
    adminMedia({
      settings,
      user: c.get('user') as SessionUser,
      objects,
      uploadedKey: c.req.query('uploaded'),
      error: c.req.query('error'),
      backend,
    }).value,
  );
});

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

app.post('/admin/media', async (c) => {
  const body = await c.req.parseBody();
  const file = body['file'];
  if (!(file instanceof File) || !file.size) {
    return c.redirect('/admin/media?error=' + encodeURIComponent('فایلی انتخاب نشده است.'));
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return c.redirect('/admin/media?error=' + encodeURIComponent('حجم فایل بیش از ۱۰ مگابایت است.'));
  }
  const prefix = formStr(body, 'prefix', 'uploads').replace(/[^a-zA-Z0-9_\-/]/g, '') || 'uploads';
  try {
    const stored = await storeUpload(c.env, file, prefix, MAX_UPLOAD_BYTES);
    return c.redirect('/admin/media?uploaded=' + encodeURIComponent(stored.key));
  } catch (err) {
    return c.redirect('/admin/media?error=' + encodeURIComponent((err as Error).message));
  }
});

app.post('/admin/media/delete', async (c) => {
  const body = await c.req.parseBody();
  const key = formStr(body, 'key');
  if (key && c.env.MEDIA) await c.env.MEDIA.delete(key);
  return c.redirect('/admin/media');
});

// ---- درخواست‌های ثبت‌نام
app.get('/admin/admissions', async (c) => {
  const settings = await getSettings(c.env);
  const items = await query<AdmissionRow>(
    c.env.DB,
    'SELECT * FROM admission_requests ORDER BY created_at DESC LIMIT 200',
  );
  return c.html(adminAdmissions({ settings, user: c.get('user') as SessionUser, items }).value);
});

app.post('/admin/admissions/:id/status', async (c) => {
  const body = await c.req.parseBody();
  const status = formStr(body, 'status', 'new');
  const allowed = ['new', 'reviewing', 'accepted', 'rejected'];
  if (!allowed.includes(status)) return c.redirect('/admin/admissions');
  await c.env.DB.prepare('UPDATE admission_requests SET status = ? WHERE id = ?')
    .bind(status, Number(c.req.param('id')))
    .run();
  return c.redirect('/admin/admissions');
});

// ---- پیام‌های تماس
app.get('/admin/messages', async (c) => {
  const settings = await getSettings(c.env);
  const items = await query<MessageRow>(
    c.env.DB,
    'SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 200',
  );
  return c.html(adminMessages({ settings, user: c.get('user') as SessionUser, items }).value);
});

app.post('/admin/messages/:id/read', async (c) => {
  await c.env.DB.prepare('UPDATE contact_messages SET is_read = 1 WHERE id = ?')
    .bind(Number(c.req.param('id')))
    .run();
  return c.redirect('/admin/messages');
});

app.post('/admin/messages/:id/delete', async (c) => {
  await c.env.DB.prepare('DELETE FROM contact_messages WHERE id = ?')
    .bind(Number(c.req.param('id')))
    .run();
  return c.redirect('/admin/messages');
});

// ---- کاربران
app.get('/admin/users', async (c) => {
  const settings = await getSettings(c.env);
  const items = await query<AdminUserRow>(
    c.env.DB,
    'SELECT id, username, full_name, email, phone, role, is_active, created_at FROM users ORDER BY id ASC',
  );
  return c.html(
    adminUsers({
      settings,
      user: c.get('user') as SessionUser,
      items,
      error: c.req.query('error'),
      ok: c.req.query('ok'),
    }).value,
  );
});

app.post('/admin/users', async (c) => {
  const body = await c.req.parseBody();
  const username = formStr(body, 'username');
  const fullName = formStr(body, 'full_name');
  const password = formStr(body, 'password');
  const role = formStr(body, 'role', 'student');
  const redirectError = (msg: string) =>
    c.redirect('/admin/users?error=' + encodeURIComponent(msg));

  if (!username || !fullName || password.length < 8) {
    return redirectError('نام، نام کاربری و رمز عبور (حداقل ۸ کاراکتر) الزامی است.');
  }
  if (!['student', 'teacher', 'admin'].includes(role)) return redirectError('نقش نامعتبر است.');

  const exists = await c.env.DB.prepare('SELECT id FROM users WHERE username = ?')
    .bind(username)
    .first();
  if (exists) return redirectError('این نام کاربری قبلاً ثبت شده است.');

  const hash = await hashPassword(password);
  await c.env.DB.prepare(
    'INSERT INTO users (username, email, password_hash, full_name, role, phone) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(username, formStr(body, 'email'), hash, fullName, role, formStr(body, 'phone'))
    .run();
  return c.redirect('/admin/users?ok=' + encodeURIComponent('کاربر ساخته شد.'));
});

app.post('/admin/users/:id/role', async (c) => {
  const me = c.get('user') as SessionUser;
  const id = Number(c.req.param('id'));
  const body = await c.req.parseBody();
  const role = formStr(body, 'role', 'student');
  if (!['student', 'teacher', 'admin'].includes(role)) return c.redirect('/admin/users');
  if (id === me.id) return c.redirect('/admin/users?error=' + encodeURIComponent('نقش حساب خودتان را نمی‌توانید تغییر دهید.'));
  await c.env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(role, id).run();
  return c.redirect('/admin/users');
});

app.post('/admin/users/:id/delete', async (c) => {
  const me = c.get('user') as SessionUser;
  const id = Number(c.req.param('id'));
  if (id === me.id) return c.redirect('/admin/users?error=' + encodeURIComponent('حساب خودتان را نمی‌توانید حذف کنید.'));
  await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
  return c.redirect('/admin/users');
});

// ---- تنظیمات
app.get('/admin/settings', async (c) => {
  const settings = await getSettings(c.env);
  return c.html(
    adminSettings({
      settings,
      user: c.get('user') as SessionUser,
      saved: c.req.query('saved') === '1',
    }).value,
  );
});

app.post('/admin/settings', async (c) => {
  const settings = await getSettings(c.env);
  const body = await c.req.parseBody();
  const name = formStr(body, 'name');
  if (!name) {
    return c.html(
      adminSettings({ settings, user: c.get('user') as SessionUser, error: 'نام مدرسه الزامی است.' })
        .value,
      400,
    );
  }
  await c.env.DB.prepare(
    `UPDATE site_settings SET name = ?, slogan = ?, address = ?, phone = ?, email = ?,
       academic_year = ?, about = ?, map_embed = ?, instagram = ?, telegram = ?, hero_image = ?,
       about_image = ?, footer_note = ?, teacher_upload_mb = ?, admission_open = ? WHERE id = 1`,
  )
    .bind(
      name,
      formStr(body, 'slogan'),
      formStr(body, 'address'),
      formStr(body, 'phone'),
      formStr(body, 'email'),
      formStr(body, 'academic_year'),
      formStr(body, 'about'),
      formStr(body, 'map_embed'),
      formStr(body, 'instagram'),
      formStr(body, 'telegram'),
      formStr(body, 'hero_image'),
      formStr(body, 'about_image'),
      formStr(body, 'footer_note'),
      Math.max(1, Math.min(200, formNum(body, 'teacher_upload_mb', 20))),
      formBool(body, 'admission_open') ? 1 : 0,
    )
    .run();
  return c.redirect('/admin/settings?saved=1');
});

/* ------------------------------------------------------------------ رسانه --- */

app.get('/media/*', async (c) => {
  const key = decodeURIComponent(c.req.path.replace(/^\/media\//, ''));
  if (!key) return c.notFound();
  const res = await readStoredMedia(c.env, key);
  if (!res) return c.notFound();
  const headers = new Headers(res.headers);
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  return new Response(res.body, { status: res.status, headers });
});

/* ------------------------------------------------------------------- سئو --- */

app.get('/sitemap.xml', async (c) => {
  const base = new URL(c.req.url).origin;
  const staticPages = ['/', '/about/', '/schedule/', '/career/', '/news/', '/achievements/', '/gallery/', '/contact/', '/self-knowledge/', '/admission-result/'];
  let news: { id: number; published_at: string }[] = [];
  try {
    news = await query<{ id: number; published_at: string }>(
      c.env.DB,
      'SELECT id, published_at FROM news WHERE is_published = 1 ORDER BY published_at DESC LIMIT 500',
    );
  } catch {
    news = [];
  }
  const urls = [
    ...staticPages.map((p) => `  <url><loc>${base}${p}</loc><changefreq>weekly</changefreq></url>`),
    ...news.map((n) => `  <url><loc>${base}/news/${n.id}/</loc><lastmod>${n.published_at || ''}</lastmod></url>`),
  ];
  return c.text(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`,
    200,
    { 'content-type': 'application/xml; charset=utf-8' },
  );
});

app.get('/robots.txt', async (c) => {
  const base = new URL(c.req.url).origin;
  return c.text(`User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /panel/\nDisallow: /teacher/\nDisallow: /login\nSitemap: ${base}/sitemap.xml\n`);
});

/* -------------------------------------------------------------- خطاها --- */

async function notFoundPage(c: any) {
  let settings: SettingsRow = DEFAULT_SETTINGS;
  try {
    settings = await getSettings(c.env);
  } catch {
    settings = DEFAULT_SETTINGS;
  }
  return c.html(
    messagePage({
      settings,
      user: c.get('user') ?? null,
      title: 'صفحه پیدا نشد',
      text: 'آدرسی که وارد کرده‌اید وجود ندارد یا حذف شده است.',
      href: '/',
      hrefLabel: 'بازگشت به صفحه اصلی',
    }).value,
    404,
  );
}

app.notFound(async (c) => {
  const path = new URL(c.req.url).pathname;
  // در Freebuff Sites فایل‌های ایستا از binding دارایی‌ها سرو می‌شوند.
  if (c.env.ASSETS) {
    try {
      const asset = await c.env.ASSETS.fetch(c.req.raw);
      if (asset.status !== 404) return asset;
    } catch {
      /* دارایی‌ها در دسترس نیستند؛ صفحهٔ ۴۰۴ معمول */
    }
  }
  // درخواست‌های دارایی (فونت، تصویر، اسکریپت) نباید صفحهٔ HTML سنگین و
  // کوئری دیتابیس بگیرند؛ روی موبایل همین باعث می‌شد صفحه دیر باز شود.
  if (ASSET_LIKE.test(path) || /\.[a-z0-9]{2,5}$/i.test(path)) {
    return c.text('Not Found', 404, { 'content-type': 'text/plain; charset=utf-8' });
  }
  return notFoundPage(c);
});

app.onError(async (err, c) => {
  const message = err instanceof Error ? err.message : String(err);
  let settings: SettingsRow = DEFAULT_SETTINGS;
  try {
    settings = await getSettings(c.env);
  } catch {
    settings = DEFAULT_SETTINGS;
  }

  const needsMigration = /no such table|no such column/i.test(message);
  const text = needsMigration
    ? 'پایگاه دادهٔ D1 هنوز آماده نشده است. دستور «npm run db:local» (برای اجرای محلی) یا «npm run db:remote» (برای نسخهٔ منتشرشده) را اجرا کنید و سپس صفحه را دوباره باز کنید.'
    : 'خطایی در پردازش درخواست رخ داد. اگر مشکل ادامه داشت، لاگ Worker را بررسی کنید.';

  return c.html(
    messagePage({
      settings,
      user: null,
      title: 'خطا',
      text,
      href: '/',
      hrefLabel: 'بازگشت به صفحه اصلی',
    }).value,
    500,
  );
});

export default app;
