"use client";

import { useEffect, useRef, useState } from "react";
import { ModeToggle } from "./Mode";

// Professional mode's front door: what the product does, then straight into the workspace below.

type Slide = { title: string; text: string; visual: React.ReactNode };

const Bar = ({ label, value }: { label: string; value: number }) => (
  <div className="lv-bar">
    <span>{label}</span>
    <span className="lv-track">
      <span style={{ width: `${value}%` }} />
    </span>
    <span className="lv-num">{value}</span>
  </div>
);

const SLIDES: Slide[] = [
  {
    title: "Scored the way real ATS screen you",
    text: "Workday-style grade, Greenhouse-style tier, iCIMS knock-outs and recruiter keyword search, with every requirement mapped to the line in your CV that proves it.",
    visual: (
      <div className="lv-card">
        <div className="lv-stats">
          <div>
            <small>Workday grade</small>
            <strong>B</strong>
          </div>
          <div>
            <small>Greenhouse tier</small>
            <strong>Good</strong>
          </div>
          <div>
            <small>iCIMS screen</small>
            <strong className="lv-ok">Qualified</strong>
          </div>
        </div>
        <Bar label="Must-haves" value={76} />
        <Bar label="Exact keywords" value={70} />
        <Bar label="Experience" value={100} />
      </div>
    ),
  },
  {
    title: "Tailored, never invented",
    text: "Bullets are rewritten in the job's own language, using only facts from your CV and answers you give. Every change shows the before, the after and why.",
    visual: (
      <div className="lv-card lv-diff">
        <p className="lv-before">Responsible for the data pipelines that feed the delivery tracking dashboards</p>
        <p className="lv-after">Maintain the pipelines feeding delivery-tracking dashboards; on the data-platform on-call rota</p>
        <small>Mirrors the posting&apos;s ownership language. Facts unchanged.</small>
      </div>
    ),
  },
  {
    title: "A fact-checker on your side",
    text: "Every edit is checked against your original. Stretched claims, inflated ownership and keyword stuffing get flagged before a recruiter or interviewer can catch them.",
    visual: (
      <div className="lv-card">
        <p className="lv-flag">
          <b>High</b> &ldquo;Own the pipelines…&rdquo;
        </p>
        <small>Your original says &ldquo;responsible for&rdquo;. Fix: use &ldquo;maintain&rdquo;.</small>
        <p className="lv-flag lv-flag-low">
          <b>Low</b> Two date formats in one CV
        </p>
      </div>
    ),
  },
  {
    title: "Your format, or a proven one",
    text: "Download as PDF, Word or LaTeX in Jake's Resume, Europass and three more single-column layouts. Bring your own LaTeX and only the wording changes; your layout stays byte for byte.",
    visual: (
      <div className="lv-card lv-chips">
        {["Jake's Resume", "Europass", "Modern", "Your own LaTeX", "PDF", "Word", "Overleaf .tex"].map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
    ),
  },
  {
    title: "A cover letter in your voice",
    text: "Written from your tailored CV and your own reasons for wanting the role. No “I am thrilled to apply”, no made-up stories, and a check that flags stock AI phrasing.",
    visual: (
      <div className="lv-card lv-letter">
        <p>Lumenfold&apos;s pricing and ETA models only work if the data underneath them arrives on time and can be trusted. That&apos;s the part of data engineering I&apos;ve spent the last six years on…</p>
        <small>202 words · no stock phrases found</small>
      </div>
    ),
  },
  {
    title: "Find the job, apply, keep track",
    text: "Searches official job boards for your titles and places, ranks finds by fit, fills in the application form for you to review and submit, and tracks every application.",
    visual: (
      <div className="lv-card lv-jobs">
        {[
          ["Senior AI Research Engineer", "Adyen · Amsterdam", 58],
          ["Deep Learning Research Intern", "IMC · Amsterdam", 51],
          ["Senior Data Engineer", "Mollie · Remote EU", 64],
        ].map(([t, c, f]) => (
          <div key={t as string}>
            <span>
              <b>{t}</b>
              <small>{c}</small>
            </span>
            <span className="lv-fit">{f}%</span>
          </div>
        ))}
      </div>
    ),
  },
];

function Carousel() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useRef(false);
  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (paused || reduced.current) return;
    const t = setInterval(() => setI((n) => (n + 1) % SLIDES.length), 5500);
    return () => clearInterval(t);
  }, [paused]);
  const go = (n: number) => setI((n + SLIDES.length) % SLIDES.length);

  return (
    <section
      id="features"
      className="lp-carousel"
      aria-roledescription="carousel"
      aria-label="What Resume it does"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(i + 1);
        if (e.key === "ArrowLeft") go(i - 1);
      }}
    >
      <h2 className="lp-h2">Everything between &ldquo;found a job&rdquo; and &ldquo;applied&rdquo;</h2>
      <div className="lp-viewport">
        <div className="lp-track" style={{ transform: `translateX(-${i * 100}%)` }}>
          {SLIDES.map((s, n) => (
            <article key={s.title} className="lp-slide" aria-roledescription="slide" aria-label={`${n + 1} of ${SLIDES.length}`} aria-hidden={n !== i}>
              <div className="lp-copy">
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
              <div className="lp-visual">{s.visual}</div>
            </article>
          ))}
        </div>
      </div>
      <div className="lp-controls">
        <button type="button" onClick={() => go(i - 1)} aria-label="Previous slide" className="lp-arrow">
          <svg viewBox="0 0 20 20" aria-hidden>
            <path d="M12.5 4.5L7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="lp-dots" role="tablist" aria-label="Choose slide">
          {SLIDES.map((s, n) => (
            <button key={s.title} type="button" role="tab" aria-selected={n === i} aria-label={s.title} onClick={() => go(n)} className="lp-dot" />
          ))}
        </div>
        <button type="button" onClick={() => go(i + 1)} aria-label="Next slide" className="lp-arrow">
          <svg viewBox="0 0 20 20" aria-hidden>
            <path d="M7.5 4.5L13 10l-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </section>
  );
}

export function Landing({ onStart, onDemo, onJobs }: { onStart: () => void; onDemo: () => void; onJobs: () => void }) {
  const toApp = (then?: () => void) => {
    then?.();
    document.getElementById("app")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <div className="pro-only lp">
      <header className="lp-nav">
        <a href="#top" className="lp-logo">
          <svg viewBox="0 0 24 24" aria-hidden>
            <rect x="4" y="2.5" width="16" height="19" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          Resume it
        </a>
        <nav aria-label="Site">
          <a href="#features">What you get</a>
          <button type="button" onClick={() => toApp(onJobs)}>
            Find jobs
          </button>
          <a href="#app">Workspace</a>
        </nav>
        <div className="lp-nav-end">
          <ModeToggle />
          <button type="button" className="lp-cta lp-cta-sm" onClick={() => toApp(onStart)}>
            Start tailoring
          </button>
        </div>
      </header>

      <section className="lp-hero" id="top">
        <div className="lp-hero-inner">
          <h1>Get past the screen with a CV that&apos;s still entirely yours.</h1>
          <p>
            Paste a job. Resume it tailors your CV to it, scores it the way Workday and Greenhouse would, fact-checks every edit against your original,
            and writes the cover letter. Then it helps you apply.
          </p>
          <div className="lp-hero-actions">
            <button type="button" className="lp-cta" onClick={() => toApp(onStart)}>
              Tailor my CV
            </button>
            <button type="button" className="lp-ghost" onClick={() => toApp(onDemo)}>
              Watch a 60-second demo
            </button>
          </div>
          <p className="lp-fine">Runs on your machine. Free with a local model, or use your Claude plan.</p>
        </div>
        <div className="lp-hero-card" aria-hidden>
          <div className="lp-score">
            <small>ATS match</small>
            <strong>
              61 <span>→</span> 76
            </strong>
          </div>
          <ul>
            <li className="ok">Python, SQL, Kafka, Airflow, dbt</li>
            <li className="ok">5+ years data engineering</li>
            <li className="miss">Spark</li>
          </ul>
          <div className="lp-verdict">Recruiter: interview</div>
        </div>
      </section>

      <section className="lp-formats" aria-label="CV formats">
        <div className="lp-formats-head">
          <h2 className="lp-h2">Five layouts, all single-column and ATS-safe</h2>
          <p>Or keep your own LaTeX template. Only the wording changes.</p>
        </div>
        <div className="lp-marquee">
          <div className="lp-marquee-track">
            {[...FORMATS, ...FORMATS].map((f, n) => (
              <figure key={n} aria-hidden={n >= FORMATS.length}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/formats/${f.id}.webp`} alt={`${f.name} CV layout`} width={397} height={561} loading="lazy" />
                <figcaption>{f.name}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <Carousel />

      <section className="lp-steps" aria-label="How it works">
        <h2 className="lp-h2">From posting to application in four steps</h2>
        <ol>
          {STEPS.map(([t, d]) => (
            <li key={t}>
              <h3>{t}</h3>
              <p>{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <p className="lp-trust">
        Your CV stays on your computer. Nothing is sold, nothing is invented, and you always press Submit yourself.
      </p>
    </div>
  );
}

const FORMATS = [
  { id: "jake", name: "Jake's Resume" },
  { id: "europass", name: "Europass" },
  { id: "modern", name: "Modern" },
  { id: "classic", name: "Classic" },
  { id: "compact", name: "Compact" },
];

const STEPS: [string, string][] = [
  ["Paste the job", "Drop in a job link or the description, or pick one from your job search."],
  ["Add your CV", "Upload PDF, Word or LaTeX, or start from the master CV in your archive."],
  ["Review the tailored CV", "See the ATS simulation, every change and every flag. Answer the questions only you can."],
  ["Download and apply", "Get the CV and cover letter, let the form fill itself, then submit it yourself."],
];

/** Closing call to action and footer, shown under the workspace. */
export function LandingFooter({ onStart }: { onStart: () => void }) {
  return (
    <footer className="pro-only lp-footer">
      <div className="lp-close">
        <h2>Your next application, tailored in minutes.</h2>
        <button
          type="button"
          className="lp-cta"
          onClick={() => {
            onStart();
            document.getElementById("app")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        >
          Tailor my CV
        </button>
      </div>
      <div className="lp-foot">
        <span>Resume it</span>
        <span>Runs locally · Next.js, three.js and Claude</span>
      </div>
    </footer>
  );
}
