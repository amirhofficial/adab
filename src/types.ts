/** انواع مشترک Worker — Bindings و مدل‌های پایگاه داده */

export type Role = 'admin' | 'teacher' | 'student';

export interface Env {
  DB: D1Database;
  MEDIA?: R2Bucket;
  ASSETS: Fetcher;
  SITE_NAME?: string;
  /** فقط برای ساخت نخستین مدیر لازم است (wrangler secret put SETUP_TOKEN) */
  SETUP_TOKEN?: string;
  /** دستیار هوشمند — کلید سرویس سازگار با OpenAI (wrangler secret put AI_API_KEY) */
  AI_API_KEY?: string;
  /** اختیاری: نام مدل، پیش‌فرض gemini-3.8-flash */
  AI_MODEL?: string;
  /** اختیاری: آدرس پایهٔ سرویس، پیش‌فرض endpoint سازگار Gemini */
  AI_BASE_URL?: string;
}

export interface UserRow {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: Role;
  phone: string;
  is_active: number;
  created_at: string;
}

export interface SettingsRow {
  id: number;
  name: string;
  slogan: string;
  address: string;
  phone: string;
  email: string;
  academic_year: string;
  about: string;
}

export interface NewsRow {
  id: number;
  title: string;
  summary: string;
  body: string;
  category: string;
  image_key: string;
  image_alt: string;
  published_at: string;
  is_published: number;
  is_placeholder: number;
  created_at: string;
}

export interface AchievementRow {
  id: number;
  title: string;
  category: string;
  description: string;
  student_name: string;
  year_label: string;
  image_key: string;
  is_published: number;
  created_at: string;
}

export interface GalleryRow {
  id: number;
  title: string;
  image_key: string;
  album: string;
  sort_order: number;
  is_published: number;
  created_at: string;
}

export interface AnnouncementRow {
  id: number;
  title: string;
  content: string;
  classroom_id: number | null;
  author_id: number;
  created_at: string;
  is_published: number;
}

export interface SessionUser {
  id: number;
  username: string;
  full_name: string;
  role: Role;
  email: string;
  phone: string;
}

declare module 'hono' {
  interface ContextVariableMap {
    user: SessionUser | null;
  }
}
