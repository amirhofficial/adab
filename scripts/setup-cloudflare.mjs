#!/usr/bin/env node
/**
 * آماده‌سازی حساب کلودفلر برای سایت مدرسه شهدای ادب — یک دستور:
 *
 *   npm run cloud:setup
 *
 * کارهایی که انجام می‌دهد:
 *   ۱) بررسی می‌کند وارد حساب کلودفلر شده‌ای یا نه.
 *   ۲) دیتابیس D1 با نام «adab» را می‌سازد (اگر از قبل باشد همان را برمی‌دارد).
 *   ۳) شناسهٔ دیتابیس را در wrangler.jsonc جای‌گذاری می‌کند (با نسخهٔ پشتیبان).
 *   ۴) طرح جدول‌ها را روی دیتابیس واقعی اعمال می‌کند (migrations).
 *
 * دیتابیس D1 در پلن رایگان کلودفلر بدون کارت بانکی ساخته می‌شود.
 * برای فایل‌ها R2 کارت می‌خواهد؛ به‌جای آن از Supabase Storage استفاده کن
 * (SUPABASE_URL و SUPABASE_KEY) یا فایل‌های کوچک‌تر از ۲ مگابایت.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';

const DB_NAME = 'adab';
const CONFIG = 'wrangler.jsonc';

function run(args) {
  return spawnSync('npx', ['wrangler', ...args], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

console.log('\n◐ بررسی ورود به حساب کلودفلر…');
const who = run(['whoami']);
const whoText = `${who.stdout || ''}${who.stderr || ''}`;
if (who.status !== 0 || /not authenticated|please run `wrangler login`/i.test(whoText)) {
  console.log(
    [
      '',
      'ابتدا یک‌بار وارد حساب کلودفلر شو (مرورگر باز می‌شود و رایگان است):',
      '',
      '    npx wrangler login',
      '',
      'بعد دوباره همین دستور را بزن:',
      '',
      '    npm run cloud:setup',
      '',
    ].join('\n'),
  );
  process.exit(1);
}
console.log('✓ وارد حساب هستی.');

/* ------------------------------------------------ پیدا کردن یا ساخت دیتابیس --- */
console.log(`◐ جست‌وجوی دیتابیس ${DB_NAME}…`);
let databaseId = '';
const list = run(['d1', 'list', '--json']);
if (list.status === 0 && list.stdout) {
  try {
    const databases = JSON.parse(list.stdout);
    const found = Array.isArray(databases)
      ? databases.find((item) => item && item.name === DB_NAME)
      : null;
    if (found) databaseId = found.uuid || found.database_id || found.id || '';
  } catch {
    /* خروجی JSON نبود؛ از مسیر ساخت استفاده می‌کنیم */
  }
}

if (databaseId) {
  console.log(`✓ دیتابیس از قبل وجود دارد: ${databaseId}`);
} else {
  console.log(`◐ ساخت دیتابیس ${DB_NAME}…`);
  const created = run(['d1', 'create', DB_NAME]);
  const text = `${created.stdout || ''}\n${created.stderr || ''}`;
  const match = text.match(/database_id"?\s*[:=]\s*"([0-9a-f-]{36})"/i);
  if (match) databaseId = match[1];
  if (!databaseId) fail(`ساخت دیتابیس انجام نشد. خروجی wrangler:\n${text.trim()}`);
  console.log(`✓ دیتابیس ساخته شد: ${databaseId}`);
}

/* ------------------------------------------------ نوشتن شناسه در wrangler.jsonc --- */
let config = readFileSync(CONFIG, 'utf8');
const current = config.match(/"database_id"\s*:\s*"([^"]*)"/i);
if (!current) {
  fail('در wrangler.jsonc هیچ database_id پیدا نشد؛ ساختار فایل عوض شده است.');
}
if (current[1] === databaseId) {
  console.log('✓ شناسهٔ دیتابیس در wrangler.jsonc از قبل درست است.');
} else {
  copyFileSync(CONFIG, `${CONFIG}.bak`);
  config = config.replace(/("database_id"\s*:\s*")[^"]*(")/i, `$1${databaseId}$2`);
  writeFileSync(CONFIG, config, 'utf8');
  console.log(`✓ شناسهٔ دیتابیس در ${CONFIG} به‌روز شد (نسخهٔ قبلی: ${CONFIG}.bak).`);
}

/* ------------------------------------------------ اعمال طرح روی دیتابیس واقعی --- */
console.log('◐ اعمال جدول‌ها روی دیتابیس…');
const applied = run(['d1', 'migrations', 'apply', DB_NAME, '--remote']);
if (applied.status !== 0) {
  const text = `${applied.stdout || ''}${applied.stderr || ''}`;
  console.log(
    [
      '',
      '⚠ اعمال خودکار migration انجام نشد (این مرحله اختیاری است).',
      '  خود سایت در اولین بازدید جدول‌ها را می‌سازد، پس کافی است دیپلوی کنی و یک‌بار صفحه را باز کنی.',
      '',
      text.trim().slice(0, 600),
      '',
    ].join('\n'),
  );
} else {
  console.log('✓ جدول‌ها اعمال شدند.');
}

console.log(
  [
    '',
    '✅ آماده است. حالا سایت را منتشر کن:',
    '',
    '    npx wrangler deploy',
    '',
    'بعد از دیپلوی، یک‌بار آدرس سایت را باز کن تا جدول‌های تازه هم ساخته شوند.',
    '',
    'یادآوری: دیتابیس D1 رایگان و بدون کارت است؛ اما R2 برای فایل‌ها در حساب شخصی',
    'کارت بانکی می‌خواهد. برای آپلود عکس بدون کارت، Supabase Storage را با',
    'SUPABASE_URL و SUPABASE_KEY تنظیم کن (راهنما در .dev.vars.example).',
    '',
  ].join('\n'),
);
