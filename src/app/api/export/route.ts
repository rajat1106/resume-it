import { z } from "zod";
import { CV_FORMATS, resumeToHtml } from "@/lib/cvHtml";
import { resumeToDocx } from "@/lib/exporters/docx";
import { resumeToLatex } from "@/lib/exporters/latex";
import { letterToDocx, letterToHtml } from "@/lib/exporters/letter";
import { htmlToPdf } from "@/lib/exporters/pdf";
import { compileLatex } from "@/lib/exporters/tectonic";
import { patchLatex } from "@/lib/exporters/texPatch";
import { resumeToMarkdown, resumeToPlainText } from "@/lib/render";
import { ResumeSchema } from "@/lib/schema";

const Body = z.object({
  resume: ResumeSchema,
  style: z.enum(CV_FORMATS).default("classic"),
  type: z.enum(["pdf", "docx", "tex", "md", "txt", "html", "mytex", "mypdf", "letter-pdf", "letter-docx", "letter-txt"]),
  /** For "letter-*": the motivation letter text. */
  letter: z.string().optional(),
  /** For "mytex"/"mypdf": the candidate's own .tex and the parsed original it came from. */
  sourceTex: z.string().optional(),
  original: ResumeSchema.optional(),
  inline: z.boolean().optional(),
});

const MIME = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  tex: "application/x-tex; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  html: "text/html; charset=utf-8",
  mytex: "application/x-tex; charset=utf-8",
  mypdf: "application/pdf",
  "letter-pdf": "application/pdf",
  "letter-docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "letter-txt": "text/plain; charset=utf-8",
} as const;

/** POST { resume, style, type } → the file as a download. */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "Bad export request" }, { status: 400 });
  const { resume, style, type, sourceTex, original, inline, letter } = parsed.data;

  const base =
    (resume.name || "cv")
      .replace(/\(.*?\)/g, "")
      .trim()
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "cv";
  const ext = { mytex: "tex", mypdf: "pdf", "letter-pdf": "pdf", "letter-docx": "docx", "letter-txt": "txt" }[type as string] ?? type;
  const filename = type === "mytex" ? "main.tex" : `${base}_${type.startsWith("letter") ? "Motivation_Letter" : "CV"}.${ext}`;
  const headers: Record<string, string> = {};

  try {
    let body: BodyInit;
    switch (type) {
      case "pdf":
        body = new Uint8Array(await htmlToPdf(resumeToHtml(resume, style)));
        break;
      case "docx":
        body = new Uint8Array(await resumeToDocx(resume, style));
        break;
      case "tex":
        body = resumeToLatex(resume, style);
        break;
      case "md":
        body = resumeToMarkdown(resume);
        break;
      case "txt":
        body = resumeToPlainText(resume);
        break;
      case "html":
        body = resumeToHtml(resume, style);
        break;
      case "letter-pdf":
      case "letter-docx":
      case "letter-txt": {
        if (!letter?.trim()) return Response.json({ error: "No letter yet." }, { status: 400 });
        body =
          type === "letter-pdf"
            ? new Uint8Array(await htmlToPdf(letterToHtml(resume, letter)))
            : type === "letter-docx"
              ? new Uint8Array(await letterToDocx(resume, letter))
              : letter;
        break;
      }
      case "mytex":
      case "mypdf": {
        if (!sourceTex || !original) return Response.json({ error: "Your original .tex is needed for this export." }, { status: 400 });
        const patched = patchLatex(sourceTex, original, resume);
        headers["X-Patch-Replaced"] = String(patched.replaced);
        if (patched.notes.length) headers["X-Patch-Notes"] = encodeURIComponent(patched.notes.join(" | "));
        body = type === "mytex" ? patched.tex : new Uint8Array(await compileLatex(patched.tex));
        break;
      }
    }
    return new Response(body, {
      headers: {
        "Content-Type": MIME[type],
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
        ...headers,
      },
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
