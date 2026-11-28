# Resume it

Tailor your CV to any job, score it the way real applicant tracking systems do, write the cover letter, and apply. It runs on your own machine, for free with a local model or on your Claude plan.

![Resume it](docs/screenshots/pro-landing.png)

Paste a job (or pick one from the job search), add your CV, and Resume it:

1. **reads your CV** exactly as written (PDF, Word, LaTeX, Markdown or text);
2. **screens it like an ATS** (Workday, Greenhouse and iCIMS style) and maps every requirement to the line in your CV that proves it;
3. **tailors it** in the job's own language, using only facts from your CV;
4. **fact-checks every edit** against your original, reviews the gaps and gets a recruiter's six-second read;
5. **re-scores** the final version and **asks you** what only you can answer;
6. **writes the cover letter** and helps you **apply**, while you always press Submit yourself.

Nothing is invented. Every claim in the tailored CV and letter comes from your CV or from answers you give.

There are two looks with the same features: **Professional** (the default) and **Crew mode**, where pixel-art buddies named after the Suits cast do the work in a 90s-handheld office. Switch with the button in the header.

## Start it

```bash
./start.sh
```

Or double-click **`Start Resume it.command`** in Finder (drag it to your Dock for one click). It installs dependencies when needed, starts Ollama if you have it, starts the app and opens http://localhost:3000. Stop with Ctrl+C or by closing the window.

Press **Watch a 60-second demo** to see a full run on a fictional CV. It's scripted, with no AI calls and no cost.

<details>
<summary>Manual setup</summary>

```bash
npm i
cp .env.example .env.local   # optional: everything has defaults
npm run dev
```

Optional extras: `brew install tectonic` (LaTeX compiling) and Google Chrome (PDF export and form filling).
</details>

## What you get

### A live view of the run

![A finished run](docs/screenshots/pro-run.png)

The score dial fills as the ATS screen finishes and counts up after the re-score. Each step drops a card with what it actually found: keywords found and missing, the edit before and after, fact-check flags, and the recruiter's verdict.

### The report

![Report](docs/screenshots/pro-report.png)

The ATS score before and after, the recruiter's verdict, every change as a before/after diff, suggestions by priority, and fact-check flags by severity. Questions only you can answer get answer boxes: send them and the CV is reworked with your answers (which count as facts from then on) and re-scored.

### ATS simulation

The score is a simulation of the pipeline enterprise ATS run in 2026, not a single gut-feel number. Workday grades candidates A–D with Fit/Gap notes, Greenhouse sorts applicants into tiers, and iCIMS bins anyone who fails a mandatory requirement before ranking. All of them parse first, then apply knock-outs, then match.

1. **Parse check on your actual file** (`src/lib/ats/fileCheck.ts`): two-column PDFs, scanned PDFs, icon glyphs, contact details in headers and footers, and Word tables and text boxes. Shown the moment you upload.
2. **Requisition and evidence** (`prompts/scout.md`): every requirement split into must-have and nice-to-have, categorised, and mapped to verbatim evidence in your CV, tagged by where it appears.
3. **Deterministic scoring in code** (`src/lib/ats/score.ts`), so the same CV always gets the same score:
   - weights: must-haves 35%, nice-to-haves 10%, exact keywords 15%, experience 15%, job title 10%, parse and format 15%;
   - recency: a skill in your current role counts more than one only in a skills list;
   - a curated skills vocabulary (`src/lib/ats/skills.ts`): synonyms count both ways (K8s ⇄ Kubernetes), narrower tools count for broader skills but never the reverse (Jenkins ⇒ CI/CD), and a different tool never counts (Kafka is not Spark);
   - years of experience computed from your own dates, with overlaps merged and internships excluded;
   - knock-outs (years, degree, certification, language, location, work authorization) cap the score;
   - re-scores use the same requisition as the first scan, so before and after are comparable.
4. **Platform-style views**: Workday-style grade, Greenhouse-style tier, iCIMS-style qualified or not, recruiter keyword-search hits, and whether a search for the job title would find you.

Real employers configure these systems differently, so treat it as a guide, not a guarantee.

### Your CV, in any format

| Jake's Resume | Europass-style |
|---|---|
| ![Jake's Resume format](docs/screenshots/my-cv.png) | ![Europass format](docs/screenshots/my-cv-europass.png) |

Pick any version (original, first edit, revisions, with your answers) in five single-column, ATS-safe layouts: Jake's Resume, Classic, Modern, Compact and Europass-style. Download as PDF (real selectable text), Word, LaTeX, Markdown or plain text, or **Open in Overleaf** as a new project.

**Your own LaTeX, edited in place**: give it a `.tex` CV and pick *Your LaTeX (exact)*. Only the wording inside your bullets, headline and skill lines changes; your preamble, macros, icons and spacing stay byte for byte.

### LaTeX editor with an AI assistant

![LaTeX editor](docs/screenshots/pro-latex.png)

**Edit LaTeX with AI** opens a full-screen editor: source on the left, the PDF on the right (recompiled with [Tectonic](https://tectonic-typesetting.github.io) as you type, ⌘S to compile now), and an assistant on the side. Ask in plain words ("make it fit on one page", "add a Projects section after Experience"), or select text first to point at a part. The assistant returns small find-and-replace edits rather than rewriting the file, so it's cheap on tokens, and every change has an undo. Facts it doesn't know become placeholders like `[Certification Name]`. Save to your archive, download `.tex` or PDF, or send it to Overleaf.

### Cover letter

Written from your tailored CV, your answers and your own reasons for wanting the role, in a plain human voice: no "I am thrilled to apply", no "passionate", no padding. It's editable, flags stock AI phrasing, lists placeholders to fill in, and downloads as PDF, Word or text. The thing that makes a letter read as yours is putting your own reasons in the box.

### Job search

![Job search](docs/screenshots/pro-jobs.png)

Set the titles, places and companies you want. The search uses only official public job feeds (no LinkedIn or Indeed scraping):

- **Company boards** on Greenhouse, Lever, Ashby, Recruitee and SmartRecruiters. Leave the watchlist empty while searching the Netherlands and a starter list of 31 companies with public boards is used.
- **Arbeitnow** (Europe), and **Remotive**, **Himalayas** and **Jobicy** (remote).
- **Adzuna** (most of the market, by keyword and country) when you add a free key from developer.adzuna.com as `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` in `.env.local`. This gives by far the most results.

Finds are ranked by fit (the share of the posting's skills your ★ master CV shows) and can be filtered by role, company, country and **language needed**: a job counts as needing Dutch, German or another language when it asks for it as a requirement (not "a plus"), or when the posting itself is written in it. Duplicate postings are merged, and skipping a job skips every copy. **Tailor & apply** starts the run on that job with your master CV.

### Applying

Paste any job link into the Brief, or pick a job. You get the kit (tailored CV and letter), paste-ready answers to the form's screening questions (with placeholders where only you know, like work authorization or salary), and the option to open the application in a separate Chrome window with your details, CV and letter filled in. **It never clicks Submit and never gets around CAPTCHAs or bot checks**: you review, complete any check, and submit. The Applications list then tracks applied → interview → offer or rejected.

### Archive

Every CV you save is stored locally in `data/resume-it.db` (SQLite, git-ignored) with tags and notes. Set one as your ★ master CV, reopen a full run, or use a saved CV for a new role straight from the Brief.

## Engines: free, your plan, or any local model

![Engine setup](docs/screenshots/pro-engines.png)

Pick the engine in the Brief. It's used everywhere: tailoring, the letter, the LaTeX assistant and the job flow.

| Engine | Cost | Setup |
|---|---|---|
| **Local (Ollama)** | free, private | Install from ollama.com, `ollama pull qwen3.5:9b` (or any model), then pick the model in the Brief's **Model** list |
| **Other local LLM** | free, private | Any OpenAI-compatible server: start it, choose its preset, **Save & check connection**, pick the model (steps below) |
| **Claude Code** | your Claude Pro/Max plan | Install Claude Code, pick this engine, click **Connect my Claude Pro** |
| **Claude API** | pay as you go | `ANTHROPIC_API_KEY` in `.env.local` |

**Connecting another local LLM.** Start its server, then use its preset in the Brief:

| App | How to start the server | Address |
|---|---|---|
| LM Studio | Developer tab → Start server | `http://127.0.0.1:1234/v1` |
| llama.cpp | `llama-server -m model.gguf --port 8080 -c 16384` | `http://127.0.0.1:8080/v1` |
| Jan | Settings → Local API Server → Start | `http://127.0.0.1:1337/v1` |
| vLLM | `vllm serve your/model --port 8000` | `http://127.0.0.1:8000/v1` |
| LocalAI | start with Docker, load a model | `http://127.0.0.1:8080/v1` |
| Anything else | text-generation-webui `--api`, KoboldCpp, a machine on your network… | its `/v1` address |

Add an API key only if your server asks for one; it's stored in the local database and never sent back to the browser. Give the model a context window of at least 16k tokens (CVs and job posts are long); instruction-tuned models of 8B and up work best. If a server doesn't support structured JSON output, Resume it falls back to asking for JSON in the prompt and validating it.

**Models and effort on Claude**: choose a preset or set each step yourself. **Saver** uses Haiku for reading and checking and Sonnet only for writing; **Balanced** (default) uses Sonnet for judgement and Opus where wording matters; **Best** uses Opus for writing and fact-checking. Each report's usage table shows exactly which model ran each step. The Claude Code engine runs the official `claude` CLI headless (`claude -p`, no tools, no saved session) on your own login, so it counts against your plan's usage limits.

## Crew mode

| The crew at work | Mike comes over with questions |
|---|---|
| ![Working](docs/screenshots/office-working.png) | ![Questions](docs/screenshots/office-questions.png) |

The same app as a 90s-handheld office. Your CV is a sheet of paper carried from desk to desk; working buddies show thought bubbles with what they're looking at (JD keywords found or missed, the bullet being rewritten, the claim being checked), Louis raises a red **!** at a serious stretch, and Mike walks over to your rug when he has questions. The archive becomes a warehouse of binders. Drawn with three.js in flat 2D, every sprite drawn pixel by pixel in code (`src/components/office/sprites.ts`); respects `prefers-reduced-motion`.

![Archive](docs/screenshots/archive.png)

A full crew-mode demo video is in [`docs/demo/resume-it-demo.mp4`](docs/demo/resume-it-demo.mp4).

| Buddy | Job | Prompt |
|---|---|---|
| Scanner | raw CV → structured JSON, verbatim (repairs two-column PDF text, maps LaTeX macros) | `prompts/parser.md` |
| Rachel | ATS analyst: requirements and evidence, scored in code | `prompts/scout.md`, `src/lib/ats/` |
| Mike | editor: first pass, revisions, your answers, and the LaTeX assistant | `prompts/quill*.md`, `prompts/latex.md` |
| Jessica | reviewer: sorts each weak requirement into undersold, needs your input, or genuine gap | `prompts/sprout.md` |
| Louis | fact-checker: inventions, inflated ownership, keyword stuffing, date conflicts, AI filler | `prompts/squint.md` |
| Donna | recruiter: six-second skim and verdict | `prompts/pip.md` |
| Harvey | cover letter, plain human voice, facts only | `prompts/harvey.md` |
| Benjamin | job search across official feeds, ranked by fit | `src/lib/jobs.ts` |
| Gretchen | application assistant: reads job links, drafts answers, fills the form for you to submit | `prompts/gretchen.md`, `src/lib/apply.ts` |

Prompts are re-read on every call in development, so you can tune them without restarting.

## Configuration

Engines, default models, effort, token limits and pricing are in `src/lib/config.ts`; per-step model presets in `src/lib/modelPrefs.ts`. Every default can be overridden in `.env.local` (see `.env.example`). Local engine choices made in the app (Ollama model, local server address and model) are saved in the local database.

Every model call asks for JSON matching a schema (structured outputs on the Claude API, `--json-schema` on Claude Code, schema plus prompt on local models) and is validated with Zod; invalid output gets one retry with the validation error.

## Layout

```
prompts/                    one system prompt per step
src/app/page.tsx            landing page
src/app/workspace/          the workspace (Jobs, Brief, Report, My CV, Letter, Apply, Archive)
src/app/api/                run, answers, letter, export, extract, latex, library, jobs, posting, apply, providers
src/lib/config.ts           engines, models, effort, pricing
src/lib/llm/                engines: anthropic, claudeCode (+ login), ollama, local (OpenAI-compatible)
src/lib/pipeline.ts         the tailoring pipeline, answers loop, cover letter
src/lib/ats/                file checks, skills vocabulary, experience, scoring
src/lib/jobs.ts             job sources, search, dedupe, tracking; jobFacets.ts for country and language
src/lib/exporters/          Word, LaTeX, PDF (Chrome), Tectonic, in-place .tex patcher, letter
src/components/             panels, LaTeX editor, progress view, landing; office/ for crew mode
```

Tests for the pure helpers run with Node's built-in runner:

```bash
node --experimental-strip-types --test src/lib/*.test.ts
```

## Privacy

Everything runs on your machine. Your CVs and the archive database stay in `data/` (git-ignored), and `.env.local` is git-ignored. With Ollama or another local LLM nothing leaves your computer; with Claude Code or the Claude API, the job and CV are sent to Claude to do the work. **Open in Overleaf** sends that `.tex` to Overleaf, only when you press it. The screenshots use only the fictional example CV; the job search screenshot shows public job postings.
