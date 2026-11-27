import { z } from "zod";
import { openAndFill } from "@/lib/apply";
import { CV_FORMATS, resumeToHtml } from "@/lib/cvHtml";
import { letterToHtml } from "@/lib/exporters/letter";
import { htmlToPdf } from "@/lib/exporters/pdf";
import { compileLatex } from "@/lib/exporters/tectonic";
import { patchLatex } from "@/lib/exporters/texPatch";
import { ResumeSchema } from "@/lib/schema";

export const maxDuration = 300;

const Body = z.object({
  url: z.string().url(),
  resume: ResumeSchema,
  style: z.enum(CV_FORMATS).default("jake"),
  sourceTex: z.string().optional(),
  original: ResumeSchema.optional(),
  letter: z.string().optional(),
  answers: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
});

/** POST → Gretchen opens the application in a visible Chrome window and fills it in. You review, do any CAPTCHA, and submit. */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const { url, resume, style, sourceTex, original, letter, answers } = parsed.data;
  try {
    // Same CV you'd download: your own LaTeX edited in place if you gave one, else the chosen format.
    const cvPdf = sourceTex && original ? await compileLatex(patchLatex(sourceTex, original, resume).tex) : await htmlToPdf(resumeToHtml(resume, style));
    const letterPdf = letter?.trim() ? await htmlToPdf(letterToHtml(resume, letter)) : undefined;
    return Response.json(await openAndFill(url, resume, { cvPdf, letterPdf, letterText: letter }, answers));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
