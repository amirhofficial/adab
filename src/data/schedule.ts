/** دادگان برنامه هفتگی — مستقیماً از core/schedule_data.py تبدیل شده است. */
import raw from './schedule.json';

export interface ScheduleData {
  CLASS_CHOICES: [string, string][];
  DAYS: [string, string][];
  PERIODS: string[];
  SCHEDULES: Record<string, Record<string, string[]>>;
}

const data = raw as unknown as ScheduleData;

export const CLASS_CHOICES = data.CLASS_CHOICES;
export const DAYS = data.DAYS;
export const PERIODS = data.PERIODS;
export const SCHEDULES = data.SCHEDULES;

export const CLASS_NAMES: Record<string, string> = Object.fromEntries(CLASS_CHOICES);
export const DEFAULT_CLASS = CLASS_CHOICES[0][0];

export interface ScheduleDay {
  title: string;
  lessons: string[];
}

/** ردیف‌های جدول برنامه برای یک کلاس؛ خانه‌های خالی با همان متن قبلی پر می‌شوند. */
export function buildSchedule(slug: string): ScheduleDay[] {
  const selected = SCHEDULES[slug] ? slug : DEFAULT_CLASS;
  return DAYS.map(([key, title]) => {
    const lessons = [...(SCHEDULES[selected][key] || [])].slice(0, 4);
    while (lessons.length < 4) lessons.push('نیازمند تکمیل');
    return { title, lessons };
  });
}

export function isValidClass(slug: string | undefined): boolean {
  return !!slug && Object.prototype.hasOwnProperty.call(SCHEDULES, slug);
}
