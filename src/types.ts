/** انواع مشترک Worker — Bindings و مدل‌های پایگاه داده */

export type Role = 'admin' | 'teacher' | 'student';

export interface Env {
  DB: D1Database;
  MEDIA?: R2Bucket;
  ASSETS: Fetcher;
  SITE_NAME?: string;
  /** فقط برای ساخت نخستین مدیر لازم است (wrangler secret put SETUP_TOKEN) */
  SETUP_TOKEN?: string;
  /** اختیاری: فضای ذخیره‌سازی بیرونی رایگان (بدون کارت بانکی) — Supabase Storage */
  SUPABASE_URL?: string;
  SUPABASE_KEY?: string;
  SUPABASE_BUCKET?: string;
  /** اختیاری: دستیار هوشمند با هر سرویس سازگار با OpenAI (Gemini، Groq، OpenAI) */
  OPENAI_API_KEY?: string;
  OPENAI_BASE_URL?: string;
  OPENAI_MODEL?: string;
  /** اختیاری: Workers AI خود کلودفلر — رایگان، بدون کلید و بدون کارت */
  AI?: Ai;
  WORKERS_AI_MODEL?: string;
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
  map_embed?: string;
  map_url?: string;
  instagram?: string;
  telegram?: string;
  hero_image?: string;
  about_image?: string;
  footer_note?: string;
  teacher_upload_mb?: number;
  admission_open?: number;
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

export interface PrincipalRow {
  id: number;
  full_name: string;
  photo_key: string;
  start_year: string;
  end_year: string;
  bio: string;
  sort_order: number;
  is_current: number;
  is_published: number;
  created_at: string;
}

export interface ClassroomRow {
  id: number;
  name: string;
  grade_id: number;
  field_id: number;
  academic_year: string;
  slug: string | null;
  grade_level?: number;
  field_name?: string;
}

export interface SubjectRow {
  id: number;
  name: string;
  field_id: number;
  grade_id: number;
}

export interface StudentProfile {
  id: number;
  user_id: number;
  classroom_id: number | null;
  student_number: string | null;
  classroom: string | null;
  grade_level: number | null;
  field: string | null;
}

export interface ExamRow {
  id: number;
  title: string;
  description: string;
  instructions: string;
  subject_id: number | null;
  classroom_id: number;
  teacher_id: number;
  duration_minutes: number;
  starts_at: string;
  ends_at: string;
  exam_mode: 'mcq' | 'descriptive' | string;
  allow_back: number;
  shuffle_questions: number;
  show_result: number;
  status: 'draft' | 'published' | 'closed';
  created_at: string;
  classroom?: string;
  subject?: string | null;
  teacher_name?: string;
}

export interface QuestionRow {
  id: number;
  exam_id: number;
  kind: 'mcq' | 'short' | 'essay' | 'image';
  prompt: string;
  image_key: string;
  options_json: string;
  correct_option: number | null;
  correct_answer: string;
  points: number;
  sort_order: number;
}

export interface AttemptRow {
  id: number;
  exam_id: number;
  student_id: number;
  started_at: string;
  submitted_at: string | null;
  score: number;
  max_score: number;
  status: 'in_progress' | 'submitted' | 'graded';
  ai_feedback: string;
  teacher_note: string;
  focus_lost: number;
  graded_by: number | null;
  graded_at: string | null;
  full_name?: string;
  student_number?: string | null;
  exam_title?: string;
}

export interface AnswerRow {
  id: number;
  attempt_id: number;
  question_id: number;
  answer_text: string;
  selected_option: number | null;
  awarded_points: number;
  feedback: string;
}

export interface MaterialRow {
  id: number;
  title: string;
  description: string;
  subject_id: number | null;
  classroom_id: number | null;
  file_key: string;
  file_name: string;
  size: number;
  mime: string;
  uploaded_by: number;
  created_at: string;
  subject?: string | null;
  classroom?: string | null;
  teacher_name?: string;
}

export interface AttendanceRow {
  id: number;
  classroom_id: number;
  date: string;
  student_id: number;
  status: 'present' | 'absent' | 'late' | 'excused';
  note: string;
  recorded_by: number | null;
  updated_at: string;
}

export interface MessageRow {
  id: number;
  sender_id: number;
  receiver_id: number;
  subject: string;
  body: string;
  is_read: number;
  reply_to: number | null;
  created_at: string;
  sender_name?: string;
  receiver_name?: string;
}

export interface ContestRow {
  id: number;
  title: string;
  description: string;
  deadline: string;
  is_open: number;
  created_at: string;
}

export interface ContestSubmissionRow {
  id: number;
  contest_id: number;
  student_id: number;
  title: string;
  description: string;
  file_key: string;
  file_name: string;
  status: 'new' | 'approved' | 'rejected';
  admin_note: string;
  created_at: string;
  contest_title?: string;
  student_name?: string;
}

export interface AdmissionResultRow {
  id: number;
  full_name: string;
  username: string;
  national_code: string;
  status: 'accepted' | 'rejected' | 'waiting';
  exam_score: number;
  note: string;
  classroom_id: number | null;
  is_published: number;
  created_at: string;
  updated_at: string;
  classroom?: string | null;
}

export interface ReportCardRow {
  id: number;
  student_id: number;
  title: string;
  term: string;
  file_key: string;
  file_name: string;
  size: number;
  mime: string;
  uploaded_by: number | null;
  created_at: string;
  student_name?: string;
  classroom?: string | null;
}

declare module 'hono' {
  interface ContextVariableMap {
    user: SessionUser | null;
  }
}
