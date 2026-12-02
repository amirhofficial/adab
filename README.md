# مدرسه شهدای ادب — نسخهٔ Cloudflare

نسخهٔ کامل و قابل اجرای وب‌سایت مدرسه شهدای ادب، بازنویسی‌شده برای اجرا روی **Cloudflare Workers**.
ظاهر، رنگ‌ها، فونت‌ها، چیدمان، انیمیشن‌ها و همهٔ صفحات پروژهٔ Django عیناً حفظ شده‌اند؛
فقط لایهٔ اجرا از Django/Python به Workers/TypeScript منتقل شده است.

| بخش | نسخهٔ قبلی | نسخهٔ جدید |
| --- | --- | --- |
| رابط کاربری | قالب‌های Django | همان HTML/CSS/JS (پورت‌شده در `src/pages`) |
| بک‌اند | Django 6 + WSGI | Cloudflare Workers + Hono (TypeScript) |
| دیتابیس | SQLite (`db.sqlite3`) | Cloudflare D1 (SQL) |
| فایل‌ها و تصاویر | `MEDIA_ROOT` روی دیسک | Cloudflare R2 (binding با نام `MEDIA`) |
| پنل مدیریت | `django.contrib.admin` | پنل مدیریت اختصاصی در `/admin/` |
| احراز هویت | `AbstractUser` + session | PBKDF2-SHA256 + نشست در D1 + کوکی HttpOnly |
| انتشار | سرور Python | یک پروژهٔ یکپارچه روی Cloudflare |

> **فایل اصلی پروژهٔ Django دست‌نخورده باقی مانده است.** این پوشه نسخهٔ جدید و مستقل است.

---

## ۱) پیش‌نیازها

- Node.js نسخهٔ ۲۰ یا بالاتر و npm
- حساب Cloudflare (پلن رایگان کافی است)
- آشنایی مقدماتی با ترمینال

## ۲) نصب و اجرای محلی

```bash
cd shohadaye-adab-cloudflare
npm install

# متغیرهای محلی (فقط برای اجرای روی کامپیوتر خودتان)
cp .dev.vars.example .dev.vars

# ساخت پایگاه‌دادهٔ محلی D1 و اجرای schema
npm run db:local

# اجرای سرور توسعه
npm run dev
```

سپس آدرس `http://localhost:8787` را باز کنید. فایل‌های استاتیک (CSS/JS) در همان پورت سرو می‌شوند و
تغییرات در کد به‌صورت خودکار بارگذاری می‌شوند.

### ساخت نخستین حساب مدیر

1. مطمئن شوید `.dev.vars` شامل `SETUP_TOKEN` است (نمونه: `local-dev-setup-token`).
2. `http://localhost:8787/setup` را باز کنید.
3. نام، نام کاربری، رمز عبور (حداقل ۸ کاراکتر) و کد راه‌اندازی را وارد کنید.
4. بعد از ساخت، به `/admin/` هدایت می‌شوید. صفحهٔ `/setup` پس از وجود اولین کاربر
   به‌طور خودکار بسته می‌شود.

اگر ترجیح می‌دهید کاربر را با SQL بسازید:

```bash
node scripts/hash-password.mjs "MyStrongPassword"
# خروجی، مقدار password_hash و یک INSERT آماده است
npx wrangler d1 execute shohadaye-adab --local --command "INSERT INTO users ..."
```

## ۳) آماده‌سازی منابع Cloudflare

```bash
# ورود به حساب (فقط یک بار)
npx wrangler login

# ۱. ساخت دیتابیس D1
npx wrangler d1 create shohadaye-adab
```

خروجی دستور بالا یک `database_id` می‌دهد. آن را در `wrangler.jsonc` جایگزین مقدار
`00000000-0000-0000-0000-000000000000` کنید:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "shohadaye-adab",
    "database_id": "<همین‌جا>",
    "migrations_dir": "migrations"
  }
]
```

```bash
# ۲. ساخت باکت R2 برای تصاویر و فایل‌ها
npx wrangler r2 bucket create shohadaye-adab-media

# ۳. اجرای schema روی دیتابیس واقعی
npm run db:remote
```

## ۴) انتشار

```bash
# کد راه‌اندازی حساب مدیر را به‌صورت Secret ذخیره کنید (مقدار دلخواه و قوی)
npx wrangler secret put SETUP_TOKEN

# انتشار Worker
npm run deploy
```

آدرس نهایی در خروجی دستور (مثل `https://shohadaye-adab.<account>.workers.dev`) نمایش داده می‌شود.
یک بار `https://<آدرس>/setup` را باز کنید و حساب مدیر را بسازید.

برای دامنهٔ اختصاصی (مثلاً `school.example.ir`) از داشبورد Cloudflare →
Workers & Pages → پروژه → Settings → Domains & Routes استفاده کنید.

> پس از هر تغییر در کد: `npm run deploy`.
> پس از افزودن migration جدید در پوشهٔ `migrations`: `npm run db:remote`.

## ۵) ساختار پروژه

```
shohadaye-adab-cloudflare/
├── wrangler.jsonc          تنظیمات Worker، D1، R2 و فایل‌های استاتیک
├── migrations/
│   └── 0001_init.sql       schema کامل D1 + دادهٔ اولیه (خبر/گالری نمونه، پایه‌ها)
├── public/
│   └── static/
│       ├── css/style.css   طراحی اصلی (بدون تغییر)
│       ├── css/about.css   صفحهٔ درباره مدرسه (بدون تغییر)
│       ├── css/schedule.css برنامه هفتگی (بدون تغییر)
│       ├── css/pages.css   صفحات تازه (اخبار، گالری، تماس، ورود، پنل، مدیریت)
│       ├── js/main.js      رفتار هدر، منو، جستجو، انیمیشن‌ها (بدون تغییر)
│       └── career/         CSS/JS راهنمای مسیر آینده (بدون تغییر)
├── src/
│   ├── index.ts            روتینگ Hono، احراز هویت، API جستجو، رسانهٔ R2
│   ├── types.ts            تایپ‌ها و Bindings
│   ├── lib/
│   │   ├── html.ts         قالب‌بندی امن + escape + آدرس تصویر
│   │   ├── layout.ts       هدر/فوتر/منوی موبایل/پنل جستجو (از base.html)
│   │   ├── auth.ts         هش رمز، نشست، نقش‌ها
│   │   ├── db.ts           تنظیمات سایت
│   │   └── jalali.ts       تبدیل تاریخ میلادی به شمسی
│   ├── data/
│   │   ├── schedule.json   برنامهٔ هفتگی (تبدیل‌شده از core/schedule_data.py)
│   │   ├── career.json     محتوای راهنمای مسیر آینده (همان data.json)
│   │   └── about.ts        تاریخچه و ارزش‌های صفحهٔ درباره
│   └── pages/              صفحه‌ها: home, about, schedule, career, news,
│                           achievements, gallery, contact, auth, panel, admin, search
├── scripts/hash-password.mjs
├── .dev.vars.example
└── package.json
```

## ۶) نقشهٔ مدل‌های Django به جداول D1

| مدل Django | جدول D1 |
| --- | --- |
| `accounts.User` | `users` |
| نشست‌های Django | `sessions` |
| `core.SchoolSetting` | `site_settings` |
| `school.FieldOfStudy` | `fields_of_study` |
| `school.Grade` | `grades` |
| `school.Classroom` | `classrooms` |
| `school.Subject` | `subjects` |
| `school.StudentProfile` | `students` |
| `school.TeacherProfile` | `teachers` + `teacher_subjects` + `teacher_classrooms` |
| `school.Assignment` | `assignments` |
| `school.WeeklySchedule` | `weekly_schedule` |
| `school.SchoolAnnouncement` | `announcements` |
| `school.GradeRecord` | `grade_records` |
| (تازه) اخبار | `news` |
| (تازه) افتخارات | `achievements` |
| (تازه) گالری | `gallery_items` |
| (تازه) ثبت‌نام | `admission_requests` |
| (تازه) فرم تماس | `contact_messages` |

دیتابیس Django شما هیچ ردیف محتوایی نداشت (فقط یک کاربر مدیر)؛ بنابراین داده‌ای از دست نرفته است.
سه خبر و پنج تصویر گالری موجود در صفحهٔ اصلی، همان محتوای «نمونه» پروژهٔ قبلی هستند و
با برچسب **نمونه** در `0001_init.sql` ثبت شده‌اند. از پنل مدیریت آن‌ها را با محتوای واقعی
جایگزین یا حذف کنید.

## ۷) مسیرهای سایت

| مسیر | توضیح |
| --- | --- |
| `/` | صفحهٔ اصلی (هیرو، دسترسی سریع، درباره، اخبار، افتخارات، مسیر آینده، گالری) |
| `/about/` | دربارهٔ مدرسه با خط زمانی و انیمیشن اسکرول |
| `/schedule/?class=...` | برنامهٔ هفتگی ۱۷ کلاس |
| `/career/` | راهنمای مسیر آینده + آزمون علاقه‌سنجی |
| `/career/field/:id/` | معرفی رشتهٔ دبیرستان |
| `/career/major/:id/` | جزئیات رشتهٔ دانشگاهی |
| `/career/job/:id/` | جزئیات شغل |
| `/news/` و `/news/:id/` | فهرست و صفحهٔ خبر |
| `/achievements/` | افتخارات |
| `/gallery/` | گالری تصاویر |
| `/contact/` | فرم و راه‌های ارتباطی (ذخیره در D1) |
| `/search/?q=` | صفحهٔ نتایج جستجو |
| `/api/search?q=` | API جستجو (JSON) — پنل جستجوی هدر از آن استفاده می‌کند |
| `/login/`, `/logout`, `/setup` | ورود، خروج و راه‌اندازی نخستین مدیر |
| `/panel/` | پنل دانش‌آموز/دبیر (تکالیف، نمرات، اطلاعیه‌ها) |
| `/admin/...` | مدیریت محتوا، کاربران، رسانه، پیام‌ها، تنظیمات |
| `/media/*` | فایل‌های R2 |

## ۸) پنل مدیریت

- **داشبورد**: آمار محتوا، پیام‌های خوانده‌نشده و درخواست‌های جدید
- **اخبار**: افزودن/ویرایش/حذف، دسته، تاریخ، تصویر، انتشار یا پیش‌نویس
- **افتخارات**: ثبت دستاورد با دسته (علمی/فرهنگی/ورزشی/هنری)؛ آمار صفحهٔ اصلی از همین جدول ساخته می‌شود
- **گالری**: تصاویر با آلبوم و ترتیب
- **اطلاعیه‌ها**: متن، کلاس مقصد، انتشار
- **فایل‌ها و تصاویر (R2)**: بارگذاری/حذف فایل؛ کلید فایل را در فرم خبر/گالری قرار دهید
- **درخواست‌های ثبت‌نام** و **پیام‌های تماس**: مشاهده و تغییر وضعیت
- **کاربران**: ساخت کاربر با نقش مدیر/دبیر/دانش‌آموز، تغییر نقش، حذف
- **تنظیمات مدرسه**: نام، شعار، تلفن، نشانی، ایمیل، سال تحصیلی، متن «درباره»

تصاویر پروژهٔ قبلی (مثل `static/images/hero/school-building.jpg`) در بسته وجود ندارند؛
طراحی به‌صورت خودکار جای‌نگهدار زیبا نمایش می‌دهد. کافی است فایل‌ها را با همان مسیرها در
`public/static/images/...` بگذارید یا از پنل در R2 بارگذاری و کلید را در محتوا وارد کنید.

## ۹) نکات فنی و امنیتی

- رمز عبور با **PBKDF2-SHA256** (۱۲۰٬۰۰۰ دور) هش می‌شود؛ رمز خام ذخیره نمی‌شود.
- نشست‌ها در جدول `sessions` نگه‌داری می‌شوند؛ کوکی `sa_session` از نوع HttpOnly، SameSite=Lax
  و در HTTPS به‌صورت Secure ارسال می‌شود. عمر نشست ۷ روز است.
- درخواست‌های تغییردهنده (POST) با بررسی `Origin` محافظت می‌شوند.
- همهٔ خروجی‌های HTML از تابع escape عبور می‌کنند؛ پرسش‌های D1 با پارامتر bind اجرا می‌شوند.
- صفحهٔ `/setup` فقط وقتی فعال است که هیچ کاربری وجود نداشته باشد و نیازمند `SETUP_TOKEN` است.
- حداکثر حجم بارگذاری در پنل ۱۰ مگابایت است. برای فایل‌های بزرگ‌تر از R2 مستقیم یا
  آپلود چندبخشی استفاده کنید.
- برای محدودسازی نرخ تلاش ورود در مقیاس بزرگ، Cloudflare Rate Limiting یا Turnstile را
  روی مسیر `/login` فعال کنید.

## ۱۰) عیب‌یابی

| نشانه | علت و راه‌حل |
| --- | --- |
| «پایگاه داده آماده نشده است» | `npm run db:local` (محلی) یا `npm run db:remote` (منتشرشده) را اجرا کنید |
| خطای `database_id` هنگام deploy | مقدار واقعی D1 را در `wrangler.jsonc` قرار دهید |
| بارگذاری فایل ممکن نیست | باکت R2 ساخته نشده یا binding `MEDIA` تنظیم نیست |
| `/setup` پیام خطا می‌دهد | `SETUP_TOKEN` را در `.dev.vars` (محلی) یا با `wrangler secret put` (منتشرشده) تنظیم کنید |
| تصاویر نمایش داده نمی‌شوند | مسیر فایل در `public/static/...` یا کلید R2 درست نیست؛ جای‌نگهدار عمداً نمایش داده می‌شود |
| صفحهٔ ۴۰۴ برای مسیرهای تازه | مسیر را به `src/index.ts` اضافه کنید و دوباره deploy کنید |

## ۱۱) پیشنهاد برای مرحلهٔ بعد

- انتقال محتوای واقعی (اخبار، تصاویر، اطلاعات تماس) از طریق پنل
- افزودن فرم ثبت‌نام عمومی (جدول و پنل آن آماده است؛ فقط صفحهٔ عمومی لازم دارد)
- اتصال اعلان‌های مدرسه به ایمیل/پیامک
- افزودن Rate Limiting و Turnstile روی فرم‌ها
- راه‌اندازی دامنهٔ اختصاصی و SSL
