import "server-only";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { z } from "zod";
import { BriefSchema, ResumeSchema, type Report } from "./schema";

// The library lives in a local SQLite file: data/resume-it.db (git-ignored).
const DB_PATH = process.env.LIBRARY_DB ?? path.join(process.cwd(), "data", "resume-it.db");

const g = globalThis as unknown as { __libraryDb?: Database.Database };
export function db() {
  if (g.__libraryDb) return g.__libraryDb;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const d = new Database(DB_PATH);
  d.pragma("journal_mode = WAL");
  d.exec(`
    CREATE TABLE IF NOT EXISTS cvs (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      is_master INTEGER NOT NULL DEFAULT 0,
      format TEXT NOT NULL DEFAULT 'jake',
      score_before REAL,
      score_after REAL,
      brief TEXT,
      report TEXT,
      source_text TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    -- Benjamin's job finds + Gretchen's application tracker
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      title TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      url TEXT NOT NULL,
      posted_at TEXT,
      description TEXT NOT NULL DEFAULT '',
      fit INTEGER,
      status TEXT NOT NULL DEFAULT 'new',
      notes TEXT NOT NULL DEFAULT '',
      first_seen TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  g.__libraryDb = d;
  return d;
}

export const LibraryInput = z.object({
  title: z.string().min(1).max(200),
  role: z.string().default(""),
  company: z.string().default(""),
  tags: z.array(z.string().max(40)).max(30).default([]),
  notes: z.string().max(10_000).default(""),
  isMaster: z.boolean().default(false),
  format: z.string().default("jake"),
  /** The CV as you gave it (text or LaTeX source). */
  sourceText: z.string().default(""),
  brief: BriefSchema.partial().optional(),
  report: z.custom<Report>((v) => v == null || (typeof v === "object" && "final" in (v as object))).optional(),
});
export type LibraryInput = z.infer<typeof LibraryInput>;

export const LibraryPatch = LibraryInput.partial();

export type LibrarySummary = {
  id: string;
  title: string;
  role: string;
  company: string;
  tags: string[];
  notes: string;
  isMaster: boolean;
  format: string;
  scoreBefore: number | null;
  scoreAfter: number | null;
  hasReport: boolean;
  updatedAt: string;
  createdAt: string;
};
export type LibraryEntry = LibrarySummary & {
  sourceText: string;
  brief: Partial<z.infer<typeof BriefSchema>> | null;
  report: Report | null;
};

type Row = {
  id: string;
  title: string;
  role: string;
  company: string;
  tags: string;
  notes: string;
  is_master: number;
  format: string;
  score_before: number | null;
  score_after: number | null;
  brief: string | null;
  report: string | null;
  source_text: string;
  created_at: string;
  updated_at: string;
};

function summary(r: Row): LibrarySummary {
  return {
    id: r.id,
    title: r.title,
    role: r.role,
    company: r.company,
    tags: JSON.parse(r.tags),
    notes: r.notes,
    isMaster: !!r.is_master,
    format: r.format,
    scoreBefore: r.score_before,
    scoreAfter: r.score_after,
    hasReport: !!r.report,
    updatedAt: r.updated_at,
    createdAt: r.created_at,
  };
}

/** Keep report size sane: last ~10 revisions. */
function trimReport(report: Report | undefined | null): Report | null {
  if (!report) return null;
  return { ...report, revisions: report.revisions.slice(-10) };
}

export function listCvs(q = ""): LibrarySummary[] {
  const like = `%${q.trim().toLowerCase()}%`;
  const rows = db()
    .prepare(
      `SELECT * FROM cvs
       WHERE ? = '%%' OR lower(title) LIKE ? OR lower(role) LIKE ? OR lower(company) LIKE ? OR lower(tags) LIKE ? OR lower(notes) LIKE ?
       ORDER BY is_master DESC, updated_at DESC`,
    )
    .all(like, like, like, like, like, like) as Row[];
  return rows.map(summary);
}

export function getCv(id: string): LibraryEntry | null {
  const r = db().prepare("SELECT * FROM cvs WHERE id = ?").get(id) as Row | undefined;
  if (!r) return null;
  return { ...summary(r), sourceText: r.source_text, brief: r.brief ? JSON.parse(r.brief) : null, report: r.report ? JSON.parse(r.report) : null };
}

export function createCv(input: LibraryInput): LibraryEntry {
  const id = randomUUID();
  const now = new Date().toISOString();
  const report = trimReport(input.report);
  const tx = db().transaction(() => {
    if (input.isMaster) db().prepare("UPDATE cvs SET is_master = 0").run();
    db()
      .prepare(
        `INSERT INTO cvs (id, title, role, company, tags, notes, is_master, format, score_before, score_after, brief, report, source_text, created_at, updated_at)
         VALUES (@id, @title, @role, @company, @tags, @notes, @is_master, @format, @score_before, @score_after, @brief, @report, @source_text, @now, @now)`,
      )
      .run({
        id,
        title: input.title,
        role: input.role,
        company: input.company,
        tags: JSON.stringify(normTags(input.tags)),
        notes: input.notes,
        is_master: input.isMaster ? 1 : 0,
        format: input.format,
        score_before: report?.atsBefore?.score ?? null,
        score_after: report?.atsAfter?.score ?? null,
        brief: input.brief ? JSON.stringify(input.brief) : null,
        report: report ? JSON.stringify(report) : null,
        source_text: input.sourceText,
        now,
      });
  });
  tx();
  return getCv(id)!;
}

export function updateCv(id: string, patch: z.infer<typeof LibraryPatch>): LibraryEntry | null {
  const cur = getCv(id);
  if (!cur) return null;
  const report = patch.report !== undefined ? trimReport(patch.report) : cur.report;
  const tx = db().transaction(() => {
    if (patch.isMaster) db().prepare("UPDATE cvs SET is_master = 0").run();
    db()
      .prepare(
        `UPDATE cvs SET title=@title, role=@role, company=@company, tags=@tags, notes=@notes, is_master=@is_master, format=@format,
           score_before=@score_before, score_after=@score_after, brief=@brief, report=@report, source_text=@source_text, updated_at=@now
         WHERE id=@id`,
      )
      .run({
        id,
        title: patch.title ?? cur.title,
        role: patch.role ?? cur.role,
        company: patch.company ?? cur.company,
        tags: JSON.stringify(normTags(patch.tags ?? cur.tags)),
        notes: patch.notes ?? cur.notes,
        is_master: (patch.isMaster ?? cur.isMaster) ? 1 : 0,
        format: patch.format ?? cur.format,
        score_before: report?.atsBefore?.score ?? null,
        score_after: report?.atsAfter?.score ?? null,
        brief: JSON.stringify(patch.brief ?? cur.brief ?? null),
        report: report ? JSON.stringify(report) : null,
        source_text: patch.sourceText ?? cur.sourceText,
        now: new Date().toISOString(),
      });
  });
  tx();
  return getCv(id);
}

export function deleteCv(id: string): boolean {
  return db().prepare("DELETE FROM cvs WHERE id = ?").run(id).changes > 0;
}

export function duplicateCv(id: string): LibraryEntry | null {
  const cur = getCv(id);
  if (!cur) return null;
  return createCv({
    title: `${cur.title} (copy)`,
    role: cur.role,
    company: cur.company,
    tags: cur.tags,
    notes: cur.notes,
    isMaster: false,
    format: cur.format,
    sourceText: cur.sourceText,
    brief: cur.brief ?? undefined,
    report: cur.report ?? undefined,
  });
}

function normTags(tags: string[]) {
  return [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
}

// Re-export so routes can validate resumes when needed.
export { ResumeSchema };
