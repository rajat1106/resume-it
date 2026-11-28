import "server-only";
import { z } from "zod";
import { containsTerm, skillsIn } from "./ats/skills";
import { db } from "./library";
import { getSetting, setSetting } from "./settings";

export { getSetting, setSetting };
import { countryOf, languagesNeeded } from "./jobFacets";

// Benjamin (job scout) only uses official public job feeds: company boards on Greenhouse, Lever,
// Ashby, Recruitee and SmartRecruiters; Arbeitnow (Europe); Remotive, Himalayas and Jobicy (remote);
// and Adzuna when you add a free API key. No scraping of LinkedIn/Indeed.

export const SearchProfile = z.object({
  keywords: z.array(z.string()).default([]), // job titles / skills, e.g. "data engineer"
  locations: z.array(z.string()).default([]), // e.g. "Netherlands", "Amsterdam"; empty = anywhere
  remote: z.boolean().default(true), // include remote roles
  companies: z.array(z.string()).default([]), // watchlist slugs or names, e.g. "stripe", "spotify"
  exclude: z.array(z.string()).default([]), // words that rule a job out, e.g. "intern", "principal"
  cvText: z.string().default(""), // fallback CV for fit scoring when there's no master CV
});
export type SearchProfile = z.infer<typeof SearchProfile>;

export type Job = {
  id: string;
  source: string;
  title: string;
  company: string;
  location: string;
  url: string;
  posted_at: string | null;
  description: string;
  fit: number | null;
  /** Derived when listing: the country the job is in ("Remote" when it isn't tied to one). */
  country?: string;
  /** Derived when listing: languages besides English the posting asks for. */
  languages?: string[];
  status: string;
  notes: string;
  first_seen: string;
  updated_at: string;
};

const UA = { "User-Agent": "ResumeIt/1.0 (personal job search; contact via local app)" };
const get = async (url: string) => {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};
const text = (html: string) =>
  html
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/<(br|\/p|\/li|\/h\d|\/div)[^>]*>/gi, "\n").replace(/<li[^>]*>/gi, "- ").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*/g, "\n\n").trim();
const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");

type Raw = Omit<Job, "fit" | "status" | "notes" | "first_seen" | "updated_at">;

// ---------- Company boards (watchlist) ----------

async function greenhouse(co: string, p: SearchProfile): Promise<Raw[]> {
  // Big boards list hundreds of jobs: filter on title/location first, then fetch descriptions for the matches only.
  const d = await get(`https://boards-api.greenhouse.io/v1/boards/${co}/jobs`);
  const list: Raw[] = d.jobs.map((j: { id: number; title: string; location?: { name: string }; absolute_url: string; updated_at: string; company_name?: string }) => ({
    id: `greenhouse:${co}:${j.id}`, source: "greenhouse", title: j.title, company: j.company_name ?? co,
    location: j.location?.name ?? "", url: j.absolute_url, posted_at: j.updated_at, description: "",
  }));
  const hits = list.filter((j) => relevant(j, p)).slice(0, 25);
  return Promise.all(
    hits.map(async (j) => {
      const full = await get(`https://boards-api.greenhouse.io/v1/boards/${co}/jobs/${j.id.split(":").pop()}`).catch(() => null);
      return { ...j, description: text(full?.content ?? "") };
    }),
  );
}
async function lever(co: string): Promise<Raw[]> {
  const d = await get(`https://api.lever.co/v0/postings/${co}?mode=json`);
  return d.map((j: { id: string; text: string; categories?: { location?: string }; hostedUrl: string; createdAt: number; descriptionPlain?: string; lists?: { text: string; content: string }[] }) => ({
    id: `lever:${co}:${j.id}`, source: "lever", title: j.text, company: co, location: j.categories?.location ?? "", url: j.hostedUrl,
    posted_at: new Date(j.createdAt).toISOString(),
    description: [j.descriptionPlain ?? "", ...(j.lists ?? []).map((l) => `${l.text}\n${text(l.content)}`)].join("\n\n"),
  }));
}
async function ashby(co: string): Promise<Raw[]> {
  const d = await get(`https://api.ashbyhq.com/posting-api/job-board/${co}`);
  return d.jobs.filter((j: { isListed?: boolean }) => j.isListed !== false).map((j: { id: string; title: string; location?: string; jobUrl: string; publishedAt?: string; descriptionPlain?: string; isRemote?: boolean }) => ({
    id: `ashby:${co}:${j.id}`, source: "ashby", title: j.title, company: co,
    location: [j.location, j.isRemote ? "Remote" : ""].filter(Boolean).join(" · "), url: j.jobUrl, posted_at: j.publishedAt ?? null,
    description: j.descriptionPlain ?? "",
  }));
}
async function recruitee(co: string): Promise<Raw[]> {
  const d = await get(`https://${co}.recruitee.com/api/offers/`);
  return d.offers.map((j: { id: number; title: string; location?: string; country?: string; careers_url: string; published_at?: string; description?: string; requirements?: string; company_name?: string }) => ({
    id: `recruitee:${co}:${j.id}`, source: "recruitee", title: j.title, company: j.company_name || co,
    location: [j.location, j.country].filter(Boolean).join(", "), url: j.careers_url, posted_at: j.published_at ?? null,
    description: text(`${j.description ?? ""}\n${j.requirements ?? ""}`),
  }));
}
async function smartrecruiters(co: string, p: SearchProfile): Promise<Raw[]> {
  const d = await get(`https://api.smartrecruiters.com/v1/companies/${co}/postings?limit=100`);
  // Any name answers 200 here, so an empty board means "not on SmartRecruiters".
  if (!d.totalFound) throw new Error("no board");
  const list: Raw[] = d.content.map((j: { id: string; name: string; releasedDate?: string; company?: { name?: string }; location?: { city?: string; country?: string; remote?: boolean } }) => ({
    id: `smartrecruiters:${co}:${j.id}`, source: "smartrecruiters", title: j.name, company: j.company?.name ?? co,
    location: [j.location?.city, COUNTRY_CODES[j.location?.country ?? ""] ?? j.location?.country, j.location?.remote ? "Remote" : ""].filter(Boolean).join(", "),
    url: `https://jobs.smartrecruiters.com/${co}/${j.id}`, posted_at: j.releasedDate ?? null, description: "",
  }));
  const hits = list.filter((j) => relevant(j, p)).slice(0, 25);
  return Promise.all(
    hits.map(async (j) => {
      const full = await get(`https://api.smartrecruiters.com/v1/companies/${co}/postings/${j.id.split(":").pop()}`).catch(() => null);
      const sections = Object.values(full?.jobAd?.sections ?? {}) as { title?: string; text?: string }[];
      return { ...j, description: text(sections.map((x) => `${x.title ?? ""}\n${x.text ?? ""}`).join("\n")) };
    }),
  );
}
const COUNTRY_CODES: Record<string, string> = { nl: "Netherlands", de: "Germany", gb: "United Kingdom", be: "Belgium", fr: "France", es: "Spain", ie: "Ireland", us: "United States" };

/** A watchlist company can be on any of these boards: find it once, then remember which. */
async function companyBoard(name: string, p: SearchProfile): Promise<Raw[]> {
  const co = slug(name);
  const boards = getSetting<Record<string, string>>("jobs.boards", {});
  const fetchers: Record<string, () => Promise<Raw[]>> = {
    greenhouse: () => greenhouse(co, p), lever: () => lever(co), ashby: () => ashby(co), recruitee: () => recruitee(co), smartrecruiters: () => smartrecruiters(co, p),
  };
  if (boards[co]) return fetchers[boards[co]]();
  const tries = await Promise.allSettled(Object.values(fetchers).map((f) => f()));
  const found = Object.keys(fetchers).find((_, i) => tries[i].status === "fulfilled");
  if (found) setSetting("jobs.boards", { ...boards, [co]: found });
  return tries.flatMap((t) => (t.status === "fulfilled" ? t.value : []));
}

/** Companies hiring in or around the Netherlands with public Greenhouse/Lever/Ashby boards (checked Oct 2026). */
export const NL_STARTER_WATCHLIST = [
  "adyen", "mollie", "miro", "elastic", "catawiki", "bird", "databricks", "gitlab", "spotify", "n26", "celonis",
  "contentful", "hellofresh", "getyourguide", "trivago", "wolt", "monzo", "wise", "stripe", "datadog", "snowflake",
  "mongodb", "optiver", "imc", "flowtraders", "lightspeedhq",
  // Recruitee and SmartRecruiters boards (checked Nov 2026)
  "bunq", "channable", "fastned", "vandebron", "kpn",
];

// ---------- Open aggregators ----------

async function arbeitnow(): Promise<Raw[]> {
  // The feed is newest first and runs 20+ pages deep; 12 pages covers roughly the last few weeks.
  const pages = await Promise.allSettled(Array.from({ length: 12 }, (_, i) => get(`https://www.arbeitnow.com/api/job-board-api?page=${i + 1}`)));
  return pages.flatMap((p) => (p.status === "fulfilled" ? p.value.data : [])).map(
    (j: { slug: string; title: string; company_name: string; location: string; remote: boolean; url: string; created_at: number; description: string }) => ({
      id: `arbeitnow:${j.slug}`, source: "arbeitnow", title: j.title, company: j.company_name,
      location: [j.location, j.remote ? "Remote" : ""].filter(Boolean).join(" · "), url: j.url,
      posted_at: new Date(j.created_at * 1000).toISOString(), description: text(j.description),
    }),
  );
}
async function remotive(keyword: string): Promise<Raw[]> {
  const d = await get(`https://remotive.com/api/remote-jobs?search=${encodeURIComponent(keyword)}&limit=50`);
  return d.jobs.map((j: { id: number; title: string; company_name: string; candidate_required_location: string; url: string; publication_date: string; description: string }) => ({
    id: `remotive:${j.id}`, source: "remotive", title: j.title, company: j.company_name,
    location: `Remote · ${j.candidate_required_location}`, url: j.url, posted_at: j.publication_date, description: text(j.description),
  }));
}

async function himalayas(keyword: string): Promise<Raw[]> {
  const d = await get(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(keyword)}`);
  return d.jobs.map((j: { guid: string; title: string; companyName: string; locationRestrictions?: string[]; applicationLink: string; pubDate?: number; description?: string; excerpt?: string }) => ({
    id: `himalayas:${j.guid}`, source: "himalayas", title: j.title, company: j.companyName,
    location: `Remote · ${!j.locationRestrictions?.length ? "Worldwide" : j.locationRestrictions.length > 6 ? `${j.locationRestrictions.length} countries` : j.locationRestrictions.join(", ")}`, url: j.applicationLink,
    posted_at: j.pubDate ? new Date(j.pubDate * 1000).toISOString() : null, description: text(j.description ?? j.excerpt ?? ""),
  }));
}
async function jobicy(geo: string): Promise<Raw[]> {
  const d = await get(`https://jobicy.com/api/v2/remote-jobs?count=50&geo=${encodeURIComponent(geo)}`);
  return (d.jobs ?? []).map((j: { id: number; jobTitle: string; companyName: string; jobGeo: string; url: string; pubDate: string; jobDescription: string }) => ({
    id: `jobicy:${j.id}`, source: "jobicy", title: j.jobTitle, company: j.companyName, location: `Remote · ${j.jobGeo}`,
    url: j.url, posted_at: j.pubDate, description: text(j.jobDescription ?? ""),
  }));
}

/** Adzuna: keyword + country search over most of the market. Needs a free key (ADZUNA_APP_ID / ADZUNA_APP_KEY). */
const ADZUNA_COUNTRIES: [RegExp, string][] = [
  [/netherlands|nederland|amsterdam|rotterdam|utrecht|eindhoven|hague|leiden|delft|groningen/, "nl"], [/germany|berlin|munich|hamburg/, "de"],
  [/united kingdom|\buk\b|london|manchester/, "gb"], [/belgium|brussels|antwerp/, "be"], [/france|paris/, "fr"], [/spain|madrid|barcelona/, "es"],
];
export const adzunaEnabled = () => !!(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY);
async function adzuna(country: string, keyword: string, where: string): Promise<Raw[]> {
  const q = new URLSearchParams({ app_id: process.env.ADZUNA_APP_ID!, app_key: process.env.ADZUNA_APP_KEY!, what: keyword, results_per_page: "50", "content-type": "application/json" });
  if (where) q.set("where", where);
  const d = await get(`https://api.adzuna.com/v1/api/jobs/${country}/search/1?${q}`);
  return d.results.map((j: { id: string; title: string; company?: { display_name?: string }; location?: { display_name?: string }; redirect_url: string; created?: string; description?: string }) => ({
    id: `adzuna:${j.id}`, source: "adzuna", title: text(j.title), company: j.company?.display_name ?? "", location: j.location?.display_name ?? "",
    url: j.redirect_url, posted_at: j.created ?? null, description: text(j.description ?? ""),
  }));
}

// ---------- Search ----------

/** Share of the posting's recognised skills that your CV shows (same vocabulary and rules Rachel uses). */
export function fitScore(cvText: string, posting: string): number | null {
  if (!cvText.trim()) return null;
  const wanted = skillsIn(posting);
  if (wanted.length < 3) return null; // too little to judge
  return Math.round((wanted.filter((k) => containsTerm(cvText, k)).length / wanted.length) * 100);
}

export function relevant(j: Pick<Raw, "title" | "location">, p: SearchProfile): boolean {
  const title = j.title.toLowerCase();
  if (p.exclude.some((x) => x.trim() && title.includes(x.trim().toLowerCase()))) return false;
  // Every word of a keyword must start a word in the title ("data engineer" ⇒ "Senior Data Platform Engineer",
  // "research intern" ⇒ "Researcher (Internship)").
  const words = (k: string) => k.toLowerCase().split(/\s+/).filter(Boolean);
  const inTitle = (w: string) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(title);
  if (p.keywords.length && !p.keywords.some((k) => words(k).length && words(k).every(inTitle))) return false;
  if (p.locations.length) {
    const loc = j.location.toLowerCase();
    const inPlace = p.locations.some((l) => l.trim() && loc.includes(l.trim().toLowerCase()));
    // Remote counts only if it's open to you: worldwide/Europe, unrestricted, or one of your locations.
    const remote = p.remote && /remote|anywhere|worldwide/.test(loc) && (/worldwide|anywhere|global|europe|emea|\beu\b/.test(loc) || /^\s*(100%\s*)?remote\s*$/.test(loc));
    if (!inPlace && !remote) return false;
  }
  return true;
}

/** The same job is often posted per city or as "… - 100% Remote Worldwide"; this key groups the copies. */
export function dupKey(company: string, title: string) {
  const core = title
    .toLowerCase()
    // Drop " - 100% Remote Worldwide"-style suffixes, but keep real specialisations (" - Payments").
    .replace(/\s[-–|]\s[^-–|]*(remote|worldwide|hybrid|on-?site|anywhere)[^-–|]*$/g, "")
    .replace(/\([^)]*(remote|hybrid|on-?site|worldwide)[^)]*\)/g, "")
    .replace(/\b(100%|remote|hybrid|worldwide|m\/w\/d|m\/f\/d|f\/m\/d)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return `${company.toLowerCase().replace(/[^a-z0-9]+/g, "")}|${core}`;
}

function masterCv(): string {
  const r = db().prepare("SELECT source_text FROM cvs WHERE is_master = 1 LIMIT 1").get() as { source_text: string } | undefined;
  return r?.source_text ?? "";
}

/** Runs Benjamin's search, stores new finds (keeping your statuses on old ones), returns counts per source. */
export async function runSearch(p: SearchProfile) {
  const geos = [...new Set(p.locations.map((l) => l.trim().toLowerCase()).filter((l) => /netherlands|germany|france|spain|uk|united kingdom|europe|ireland|belgium/.test(l)))];
  const places = p.locations.join(" ").toLowerCase();
  // No watchlist yet and searching in the Netherlands: use the starter list rather than nothing.
  const companies = p.companies.filter((c) => c.trim()).length ? p.companies.filter((c) => c.trim()) : /netherlands|nederland|amsterdam|rotterdam|utrecht|eindhoven|hague|leiden|delft/.test(places) ? NL_STARTER_WATCHLIST : [];
  const adzunaCountries = [...new Set(ADZUNA_COUNTRIES.filter(([re]) => re.test(places)).map(([, c]) => c))].slice(0, 2);
  const tasks: [string, Promise<Raw[]>][] = [
    ...companies.map((c) => [`watchlist:${c}`, companyBoard(c, p)] as [string, Promise<Raw[]>]),
    ["arbeitnow", arbeitnow()],
    ...(adzunaEnabled() ? adzunaCountries.flatMap((c) => p.keywords.slice(0, 3).map((k) => [`adzuna:${c}:${k}`, adzuna(c, k, "")] as [string, Promise<Raw[]>])) : []),
    ...(p.remote
      ? [
          ...p.keywords.slice(0, 3).map((k) => [`remotive:${k}`, remotive(k)] as [string, Promise<Raw[]>]),
          ...p.keywords.slice(0, 3).map((k) => [`himalayas:${k}`, himalayas(k)] as [string, Promise<Raw[]>]),
          ...geos.slice(0, 3).map((g) => [`jobicy:${g}`, jobicy(g)] as [string, Promise<Raw[]>]),
        ]
      : []),
  ];
  const results = await Promise.allSettled(tasks.map(([, t]) => t));
  const cv = masterCv() || p.cvText;
  const now = new Date().toISOString();
  const upsert = db().prepare(`
    INSERT INTO jobs (id, source, title, company, location, url, posted_at, description, fit, status, notes, first_seen, updated_at)
    VALUES (@id, @source, @title, @company, @location, @url, @posted_at, @description, @fit, 'new', '', @now, @now)
    ON CONFLICT(id) DO UPDATE SET title = excluded.title, location = excluded.location, description = excluded.description,
      fit = excluded.fit, updated_at = excluded.updated_at`);
  let added = 0;
  const sources: Record<string, number | string> = {};
  // Keys you've already seen (any status): a re-post of something you skipped stays skipped, and copies don't count as new.
  const known = new Map<string, string>();
  for (const r of db().prepare("SELECT company, title, status FROM jobs").all() as { company: string; title: string; status: string }[]) {
    const k = dupKey(r.company, r.title);
    if (known.get(k) !== "dismissed") known.set(k, r.status);
  }
  const tx = db().transaction((jobs: Raw[]) => {
    for (const j of jobs) {
      const before = db().prepare("SELECT 1 FROM jobs WHERE id = ?").get(j.id);
      upsert.run({ ...j, fit: fitScore(cv, `${j.title}\n${j.description}`), now });
      if (before) continue;
      const k = dupKey(j.company, j.title);
      const prev = known.get(k);
      if (prev === "dismissed") db().prepare("UPDATE jobs SET status = 'dismissed' WHERE id = ?").run(j.id);
      else if (prev) db().prepare("UPDATE jobs SET status = 'seen' WHERE id = ?").run(j.id);
      else added++;
      known.set(k, prev ?? "new");
    }
  });
  results.forEach((r, i) => {
    const name = tasks[i][0];
    if (r.status === "rejected") return void (sources[name] = "unavailable");
    const kept = r.value.filter((j) => relevant(j, p));
    sources[name] = kept.length;
    tx(kept);
  });
  setSetting("jobs.lastSearch", now);
  return { added, sources, at: now };
}

const RANK: Record<string, number> = { offer: 7, interview: 6, applied: 5, picked: 4, new: 3, seen: 2, rejected: 1, dismissed: 0 };

/** One row per real job: copies (same company + title) collapse into the most advanced/fittest one. */
export function listJobs(statuses?: string[]): Job[] {
  const rows = db().prepare("SELECT * FROM jobs ORDER BY posted_at DESC").all() as Job[];
  const best = new Map<string, Job>();
  for (const r of rows) {
    const k = dupKey(r.company, r.title);
    const cur = best.get(k);
    if (!cur || RANK[r.status] > RANK[cur.status] || (RANK[r.status] === RANK[cur.status] && (r.fit ?? -1) > (cur.fit ?? -1))) best.set(k, r);
  }
  for (const r of best.values()) {
    r.country = countryOf(r.location);
    r.languages = languagesNeeded(`${r.title}\n${r.description}`);
  }
  const out = [...best.values()].sort((a, b) => Number(b.status === "new") - Number(a.status === "new") || (b.fit ?? -1) - (a.fit ?? -1));
  return (statuses ? out.filter((r) => statuses.includes(r.status)) : out).slice(0, 300);
}

export const JOB_STATUSES = ["new", "seen", "dismissed", "picked", "applied", "interview", "offer", "rejected"] as const;
export function updateJob(id: string, patch: { status?: string; notes?: string }) {
  const cur = db().prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Job | undefined;
  if (!cur) return null;
  const now = new Date().toISOString();
  db().prepare("UPDATE jobs SET status = ?, notes = ?, updated_at = ? WHERE id = ?").run(patch.status ?? cur.status, patch.notes ?? cur.notes, now, id);
  if (patch.status === "dismissed") {
    // Skipping a job skips all its copies (other cities, "remote worldwide" re-posts).
    const k = dupKey(cur.company, cur.title);
    const twins = (db().prepare("SELECT id, company, title FROM jobs WHERE status IN ('new','seen')").all() as Job[]).filter((r) => dupKey(r.company, r.title) === k);
    for (const t of twins) db().prepare("UPDATE jobs SET status = 'dismissed', updated_at = ? WHERE id = ?").run(now, t.id);
  }
  return db().prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Job;
}
export function markAllSeen() {
  db().prepare("UPDATE jobs SET status = 'seen' WHERE status = 'new'").run();
}

// ---------- Gretchen: read one job link ----------

export type Posting = { role: string; company: string; companyProfile: string; jd: string; location: string; url: string; source: string };

/** Turns a job URL into brief fields. Uses the board's official API when it's Greenhouse/Lever/Ashby, else the page's schema.org JobPosting. */
export async function readPosting(url: string): Promise<Posting> {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) throw new Error("Only http(s) links.");
  let m: RegExpMatchArray | null;
  if ((m = u.href.match(/greenhouse\.io\/(?:embed\/job_app\?for=)?([\w-]+)\/jobs\/(\d+)/)) || (m = u.href.match(/[?&]for=([\w-]+).*[?&]token=(\d+)/))) {
    const [co, id] = [m[1], m[2]];
    const [j, board] = await Promise.all([get(`https://boards-api.greenhouse.io/v1/boards/${co}/jobs/${id}`), get(`https://boards-api.greenhouse.io/v1/boards/${co}`).catch(() => null)]);
    return { role: j.title, company: j.company_name ?? board?.name ?? co, companyProfile: text(board?.content ?? ""), jd: text(j.content), location: j.location?.name ?? "", url, source: "greenhouse" };
  }
  if ((m = u.href.match(/jobs\.lever\.co\/([\w-]+)\/([\w-]{36})/))) {
    const j = await get(`https://api.lever.co/v0/postings/${m[1]}/${m[2]}`);
    return {
      role: j.text, company: m[1], companyProfile: "", location: j.categories?.location ?? "", url, source: "lever",
      jd: [j.descriptionPlain ?? "", ...(j.lists ?? []).map((l: { text: string; content: string }) => `${l.text}\n${text(l.content)}`), j.additionalPlain ?? ""].join("\n\n"),
    };
  }
  if ((m = u.href.match(/jobs\.ashbyhq\.com\/([\w.-]+)\/([\w-]{36})/))) {
    const d = await get(`https://api.ashbyhq.com/posting-api/job-board/${m[1]}`);
    const j = d.jobs.find((x: { id: string }) => x.id === m![2]);
    if (j) return { role: j.title, company: m[1], companyProfile: "", jd: j.descriptionPlain ?? "", location: j.location ?? "", url, source: "ashby" };
  }
  // Any other careers page: most publish a schema.org JobPosting for search engines.
  const r = await fetch(url, { headers: { ...UA, Accept: "text/html" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`The page answered ${r.status}. Paste the job description instead.`);
  const html = await r.text();
  for (const block of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(block[1]);
      const all = [data, ...(Array.isArray(data) ? data : []), ...(data["@graph"] ?? [])];
      const jp = all.find((x) => x?.["@type"] === "JobPosting");
      if (jp)
        return {
          role: jp.title ?? "", company: jp.hiringOrganization?.name ?? u.hostname, companyProfile: text(jp.hiringOrganization?.description ?? ""),
          jd: text(jp.description ?? ""), url, source: "page",
          location: [jp.jobLocation].flat().map((l: { address?: { addressLocality?: string; addressCountry?: string } }) => [l?.address?.addressLocality, l?.address?.addressCountry].filter(Boolean).join(", ")).filter(Boolean).join(" / "),
        };
    } catch {}
  }
  const title = html.match(/<title[^>]*>([^<]*)/i)?.[1]?.trim() ?? "";
  const body = text(html.replace(/<(script|style|nav|header|footer)[\s\S]*?<\/\1>/gi, " "));
  if (body.length < 300) throw new Error("Couldn't read that page (it may need a login or block bots). Paste the job description instead.");
  return { role: title, company: u.hostname.replace(/^www\./, ""), companyProfile: "", jd: body.slice(0, 15000), location: "", url, source: "page" };
}

/** Records a job you're applying to via a pasted link, so it shows in the tracker. */
export function trackPosting(p: Posting): Job {
  const id = `link:${p.url}`;
  const now = new Date().toISOString();
  db().prepare(`INSERT INTO jobs (id, source, title, company, location, url, posted_at, description, fit, status, notes, first_seen, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, NULL, ?, NULL, 'picked', '', ?, ?) ON CONFLICT(id) DO UPDATE SET status = CASE WHEN status IN ('new','seen','dismissed') THEN 'picked' ELSE status END, updated_at = excluded.updated_at`)
    .run(id, p.source, p.role, p.company, p.location, p.url, p.jd, now, now);
  return db().prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Job;
}
