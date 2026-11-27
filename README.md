# Resume it

A local web app where a crew of pixel-art buddy agents tailors your CV to one job, scores the CV you already have, and writes your motivation letter. They work in a little 90s-handheld-style office, and you can watch your CV get passed from desk to desk.

![The Resume it office](docs/screenshots/office-working.png)

Paste a company profile and a job description, add your CV (paste it, upload `.pdf` / `.docx` / `.txt` / `.md` / `.tex`, or pick one from your archive), and either:

- **Run the crew**: Parse → ATS score → Edit → Review → Fact-check → Recruiter → Revise → Re-score, or
- **Score my CV only**: Parse → ATS scorecard (weighted categories, matched/missing keywords) → recruiter verdict, with no edits.

The hard rule throughout: the crew only uses facts from your original CV and from answers you give them. Nothing is invented.

## Start it

```bash
./start.sh
```

Or double-click **`Start Resume it.command`** in Finder (drag it to your Dock for one click). Either one installs dependencies when needed, starts Ollama, starts the app and opens http://localhost:3000. Stop with Ctrl+C or by closing the window.

Press **WATCH A DEMO** to see the whole crew work through a fictional example for free (scripted, no AI calls).

<details>
<summary>Manual setup</summary>

```bash
npm i
cp .env.example .env.local   # optional: everything has defaults
npm run dev
```
</details>

## The crew (named after the Suits cast)

| Buddy | Job | Prompt |
|---|---|---|
| Scanner | raw CV → structured JSON, verbatim | `prompts/parser.md` |
| Rachel | ATS analyst: maps every job requirement to evidence; code scores it like a real ATS | `prompts/scout.md`, `src/lib/ats/` |
| Mike | editor: first pass, revisions, and folding in your answers | `prompts/quill.md`, `quill-revise.md`, `quill-answers.md` |
| Jessica | improvement reviewer | `prompts/sprout.md` |
| Louis | fact-checker / scrutinizer (he has a monocle) | `prompts/squint.md` |
| Donna | HR recruiter: six-second skim + verdict | `prompts/pip.md` |
| Harvey | motivation letter, plain human voice, facts only | `prompts/harvey.md` |
| Benjamin | job scout: searches official job feeds with your profile and ranks finds by CV fit | `src/lib/jobs.ts` |
| Gretchen | application assistant: reads job links, drafts form answers, fills the form for you to submit | `prompts/gretchen.md`, `src/lib/apply.ts` |

Prompts are re-read on every call in dev, so you can tune them without restarting.

What each buddy knows (from the prompts):
- **Scanner** repairs interleaved two-column PDF text and maps Jake-style LaTeX macros by meaning, verbatim.
- **Mike** works must-haves first, puts the posting's exact terms in context in your most recent role, writes the headline as the target title (only if true), uses X-Y-Z bullets when numbers exist, adds acronym + long form once, standard headings, one date style, no keyword stuffing.
- **Jessica** sorts every weak requirement into "undersold", "needs your input" or "genuine gap" and handles knock-out risks honestly.
- **Louis** flags inventions, inflated ownership ("owned" vs "maintained"), keyword stuffing, date conflicts, gaps, interview landmines and AI-sounding filler.
- **Donna** screens like a 2026 recruiter: six-second skim, must-haves in recent roles, knock-outs, trajectory, red flags.
- **Harvey** leans on proofs that hit must-haves and can acknowledge a genuine gap in one honest sentence.

## A tour

### The office

Your CV is a sheet of paper: you walk it to the scanner, Rachel fetches it, and it's carried from desk to desk as each step runs. Working buddies show a thought bubble previewing what they're actually looking at (JD keywords as they're found or missed, the bullet being rewritten, the claim being checked). Louis raises a red **!** when he finds a serious stretch. When Mike has questions only you can answer, he walks over to your rug.

| Crew at work | Mike comes over with questions |
|---|---|
| ![Working](docs/screenshots/office-working.png) | ![Questions](docs/screenshots/office-questions.png) |

Drawn with three.js as flat 2D (orthographic camera, nearest-neighbour textures); every sprite is drawn pixel by pixel in code in `src/components/office/sprites.ts`. Respects `prefers-reduced-motion` and keeps going in background tabs.

### Brief: engine, models and effort

![Brief](docs/screenshots/brief.png)

| Engine | Cost | Quality | Setup |
|---|---|---|---|
| **Local (Ollama)** | free | fine for scoring, weaker at faithful rewriting | `brew install ollama`, `ollama pull qwen3.5:9b` (the start script runs `ollama serve`) |
| **Claude Code** | your Claude Pro/Max plan | Claude Haiku / Sonnet / Opus 5.5 | install Claude Code, pick this engine, click **Connect my Claude Pro** |
| **Claude API** | pay as you go | Claude Haiku / Sonnet / Opus 5.5 | `ANTHROPIC_API_KEY` in `.env.local` |

**Models & effort**: pick a preset or set each buddy's model and effort yourself. Your choice is remembered in the browser, and each report's usage table shows exactly which model ran each step.

- **Saver**: Haiku for parsing, screening, review and fact-checking; Sonnet only for Mike and Harvey. A score-only run takes about 30 seconds.
- **Balanced** (default): Sonnet for judgement, Opus only where wording matters.
- **Best**: Opus for writing and fact-checking, Sonnet at high effort elsewhere.

The Claude Code engine runs the official `claude` CLI headless (`claude -p`, no tools, no saved session) on your own login, so runs count against your plan's usage limits.

### Rachel's ATS simulation

![ATS simulation](docs/screenshots/ats.png)

Rachel simulates the pipeline that enterprise ATS actually run in 2026, rather than giving a single gut-feel number. Workday (about 40% of the Fortune 500) grades candidates A–D with Fit/Gap notes via HiredScore; SAP SuccessFactors is next; Greenhouse sorts applicants into match tiers; iCIMS bins anyone failing a mandatory requirement before its AI ranking runs. All of them parse first, then apply knock-outs, then match.

1. **Parse check on your actual file** (`src/lib/ats/fileCheck.ts`): two-column PDFs (read from text positions), scanned/image PDFs, unmappable icon glyphs, contact details in page headers/footers, and Word tables, text boxes and multi-column sections. You see these the moment you upload.
2. **Requisition + evidence** (Rachel, `prompts/scout.md`): every requirement in the posting, split into must-have vs nice-to-have and categorised (skill, tool, certification, years, education, language, location, work authorization…), each mapped to verbatim evidence in your CV, tagged by where it appears (current role, past role, skills list…).
3. **Deterministic scoring in code** (`src/lib/ats/score.ts`), so the same CV gets the same score:
   - must-haves 35%, nice-to-haves 10%, exact keyword match 15%, experience 15%, job title 10%, parse & format 15%;
   - recency: a skill shown in your current role counts more than one only in a skills list;
   - literal matching with a curated skills vocabulary (`src/lib/ats/skills.ts`): synonyms count both ways (K8s ⇄ Kubernetes), narrower tools count for broader skills but never the reverse (Jenkins ⇒ CI/CD; "CI/CD" is not evidence of Jenkins), and a different tool never counts (Kafka is not Spark);
   - years of experience computed from your own dates, overlaps merged, internships excluded (`src/lib/ats/experience.ts`);
   - knock-outs (years, degree, certification, language, location, work authorization) cap the score, as they would screen you out before ranking;
   - re-scores use the exact same requisition as the first scan, so before/after is a fair comparison.
4. **Platform-style views**: Workday-style grade with Fit/Gap, Greenhouse-style tier, iCIMS-style qualified/unqualified, recruiter keyword-search hits, and whether a recruiter searching by the job title would find you.

It's a simulation built from how these platforms are publicly documented to work; real employers configure them differently, so treat it as a guide, not a guarantee.

### Report: scores, changes, and questions for you

![Report](docs/screenshots/report.png)

ATS score before → after, Donna's verdict, every change as a before/after diff, Jessica's suggestions by priority, and Louis's flags by severity. Mike's questions have answer boxes: send your answers and he reworks the CV with them (your answers count as facts from then on), then Rachel re-scores.

### My CV: preview and downloads

| Jake's Resume | Europass-style |
|---|---|
| ![Jake's Resume format](docs/screenshots/my-cv.png) | ![Europass format](docs/screenshots/my-cv-europass.png) |

An A4 preview with a version picker (Original / first edit / revisions / with your answers) and five single-column, ATS-safe formats: **Jake's Resume**, Classic, Modern, Compact and **Europass-style**. Downloads: PDF (rendered by your local Chrome, real selectable text), Word (`.docx` with right-aligned dates), LaTeX, Markdown and plain text.

**Your own LaTeX, edited in place**: give the crew a `.tex` CV and pick *Your LaTeX (exact)*. Only the text inside `\resumeItem{…}`, your headline and `\textbf{Category}{: …}` skill lines change. Your preamble, macros, icons and spacing stay byte-for-byte. Download the `main.tex` (works on Overleaf with pdfLaTeX) or a PDF compiled locally with [Tectonic](https://tectonic-typesetting.github.io) (`brew install tectonic`).

### Letter: Harvey closes

![Letter](docs/screenshots/letter.png)

Harvey writes the motivation letter from your tailored CV, your answers and your own reasons for wanting the role, in a plain human voice: no "I am thrilled to apply", no "passionate", no padding. The letter is editable, flags any stock AI phrasing it finds, lists placeholders to fill in, and downloads as PDF, Word or text. No tool can honestly promise a letter is undetectable; the thing that makes it read as yours is putting your own reasons in the box.

### Jobs and applying: Benjamin and Gretchen

**JOBS**: tell Benjamin the titles, locations and watchlist companies you want. Each time you open the tab (if his last search is over 12 hours old) he checks official public job feeds: your watchlist companies' Greenhouse, Lever and Ashby boards, Arbeitnow (Europe) and Remotive (remote). He shows new finds ranked by fit (the share of the posting's skills your ★ master CV shows). No LinkedIn/Indeed scraping. Press **TAILOR & APPLY** and the crew starts on that job with your master CV.

**APPLY**: Gretchen (also reachable by pasting any job link into the Brief) gives you the kit (tailored CV + Harvey's letter), drafts paste-ready answers for the form's screening questions (placeholders where only you know, e.g. work authorization or salary), and can open the application in a separate Chrome window and fill in your details, CV and letter. **She never clicks Submit and never gets around CAPTCHAs or bot checks**: you review, complete any check, and submit yourself. Then mark it applied; the **APPLICATIONS** list tracks preparing → applied → interview → offer/rejected.

### Archive: the back office

![Archive](docs/screenshots/archive.png)

Every CV you save becomes a binder on the shelves, stored locally in `data/resume-it.db` (SQLite, git-ignored). Pull one off to tag it, add notes ("used for the Senior DE role at Acme, applied 12 Oct"), set it as your ★ master CV, duplicate it, delete it, reopen the full run, or **use it for a new role**. The Brief's **📁 From archive…** dropdown and **★ Master CV** link load a saved CV straight in.

## Configuration

Engines, default models, effort levels, token limits and pricing live in `src/lib/config.ts`; per-buddy choices and presets in `src/lib/modelPrefs.ts`. Every default can be overridden in `.env.local` (see `.env.example`).

Every agent call asks for JSON matching a schema (structured outputs on the Claude API, `--json-schema` on Claude Code, prompt + validation on Ollama) and is validated with Zod. Invalid output gets one retry with the validation error before the error shows in the UI. Claude API calls also opt into the server-side refusal fallback; set `CREW_REFUSAL_FALLBACK=off` to disable it.

## Layout

```
prompts/                    one system prompt per agent
src/lib/config.ts           engines, models, effort, pricing
src/lib/modelPrefs.ts       per-buddy model/effort presets
src/lib/schema.ts           Zod schemas: CV JSON + every agent's output
src/lib/llm/                engines: anthropic.ts, claudeCode.ts (+ login), ollama.ts; index.ts validates + retries
src/lib/pipeline.ts         the crew pipeline, answers loop, Harvey's letter
src/lib/cvHtml.ts           CV → HTML for the five formats (preview + PDF)
src/lib/exporters/          docx, LaTeX, PDF (Chrome), Tectonic, in-place .tex patcher, letter
src/lib/library.ts          SQLite archive
src/components/office/      three.js pixel office: sprites, engine, scene, thought bubbles, dialog box
src/app/api/                run, answers, letter, export, extract, library, providers, claude-login
```

## Privacy

Everything runs on your machine. Your CVs and the archive database stay in `data/` (git-ignored); `.env.local` is git-ignored. With the Local engine nothing leaves your computer; with Claude Code or the Claude API, the brief and CV are sent to Claude to do the work. The screenshots above use only the fictional example.
