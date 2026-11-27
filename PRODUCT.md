# Resume it

## What it is
A local app that tailors a job seeker's CV to a specific job, scores it the way real ATS platforms (Workday, Greenhouse, iCIMS) would, writes the motivation letter, finds jobs, and helps them apply. Facts always come from the candidate's own CV and answers; nothing is invented.

## Who it's for
Individual job seekers managing their own applications, often several roles a week. They want a calm, trustworthy tool that gets a strong, honest application out the door quickly. Typical moment: evening at a laptop, a job posting open in another tab, a little anxious about whether the CV will pass the screen.

## What success looks like
- Paste a job, get a tailored CV they'd be proud to send, plus a clear read on how an ATS and a recruiter will see it.
- Understand *why* the score is what it is (every requirement, the evidence, the gaps).
- Apply in minutes, and keep track of where they've applied.

## Tone
Calm, precise, quietly confident. Speaks plainly, never hypes. Honest about limits (no "AI-proof" promises, no CAPTCHA tricks).

## Two looks
- **Professional** (default): the product face for job seekers.
- **Crew** (toggle): the playful pixel office where agents named after the Suits cast do the work. Same features.

## Constraints
- Next.js app, runs locally; Tailwind v4; fonts already loaded: Bricolage Grotesque, IBM Plex Sans, IBM Plex Mono, Source Serif 4, Press Start 2P, Pixelify Sans.
- Both looks share the same components; the Professional look is applied with `html[data-mode="pro"]`.
