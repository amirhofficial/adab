#!/usr/bin/env node
/**
 * ساخت هش رمز عبور سازگار با Worker (PBKDF2-SHA256، ۱۲۰۰۰۰ دور).
 * کاربرد:
 *   node scripts/hash-password.mjs "MyPassword123"
 * خروجی را می‌توانید در ستون password_hash جدول users قرار دهید.
 */
import { randomBytes, pbkdf2Sync } from 'node:crypto';

const password = process.argv[2] || process.env.ADMIN_PASSWORD;
if (!password || password.length < 8) {
  console.error('استفاده: node scripts/hash-password.mjs "رمز-حداقل-۸-کاراکتر"');
  process.exit(1);
}

const iterations = 100_000;
const salt = randomBytes(16);
const hash = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
const stored = `pbkdf2$${iterations}$${salt.toString('base64')}$${hash.toString('base64')}`;

console.log('\nمقدار password_hash:\n');
console.log(stored);
console.log('\nنمونهٔ دستور SQL برای ساخت مدیر:\n');
console.log(
  `INSERT INTO users (username, full_name, password_hash, role)\nVALUES ('admin', 'مدیر مدرسه', '${stored}', 'admin');`,
);
console.log('');
