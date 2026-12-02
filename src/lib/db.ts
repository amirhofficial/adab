/** دسترسی‌های مشترک پایگاه داده */
import type { Env, SettingsRow } from '../types';

export const DEFAULT_SETTINGS: SettingsRow = {
  id: 1,
  name: 'مدرسه شهدای ادب',
  slogan: 'دانش، اخلاق، آینده‌ای روشن',
  address: '',
  phone: '',
  email: '',
  academic_year: '۱۴۰۴-۱۴۰۵',
  about: '',
};

export async function getSettings(env: Env): Promise<SettingsRow> {
  try {
    const row = await env.DB.prepare('SELECT * FROM site_settings WHERE id = 1').first<SettingsRow>();
    return row || DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function int(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}
