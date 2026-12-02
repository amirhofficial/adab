/** دادگان راهنمای مسیر آینده — همان career/data.json پروژه اصلی */
import raw from './career.json';

export interface CareerField {
  id: string;
  title: string;
  short: string;
  slogan: string;
  intro: string;
  abilities: string[];
  skills: string[];
  areas?: string[];
}

export interface CareerMajor {
  id: string;
  field: string;
  title: string;
  intro: string;
  about?: string;
  topics: string[];
  abilities: string[];
  careers: string[];
  skills: string[];
  note?: string;
}

export interface CareerJob {
  id: string;
  title: string;
  icon?: string;
  fields: string[];
  intro: string;
  about?: string;
  skills: string[];
  majors: string[];
  note?: string;
}

export interface CareerData {
  GENERAL_NOTE: string;
  FIELDS: CareerField[];
  MAJORS: CareerMajor[];
  JOBS: CareerJob[];
  ROADMAP: { title: string; icon?: string; desc: string }[];
  SKILLS: { id: string; title: string; icon?: string; desc: string }[];
  QUIZ: { text: string; weights: Record<string, number> }[];
  QUIZ_OPTIONS: { label: string; value: number }[];
}

export const career = raw as unknown as CareerData;

export const getField = (id: string): CareerField | undefined =>
  career.FIELDS.find((f) => f.id === id);
export const getMajor = (id: string): CareerMajor | undefined =>
  career.MAJORS.find((m) => m.id === id);
export const getJob = (id: string): CareerJob | undefined =>
  career.JOBS.find((j) => j.id === id);

export const majorsOfField = (fieldId: string): CareerMajor[] =>
  career.MAJORS.filter((m) => m.field === fieldId);
export const jobsOfField = (fieldId: string): CareerJob[] =>
  career.JOBS.filter((j) => j.fields.includes(fieldId));
export const majorsOfJob = (job: CareerJob): CareerMajor[] =>
  career.MAJORS.filter((m) => job.majors.includes(m.id));
