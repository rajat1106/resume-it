import "server-only";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

function tectonicBin(): string | null {
  const c = [process.env.TECTONIC_BIN, "/opt/homebrew/bin/tectonic", "/usr/local/bin/tectonic"].filter(Boolean) as string[];
  return c.find((p) => existsSync(p)) ?? null;
}

export const hasTectonic = () => !!tectonicBin();

/**
 * Tectonic runs XeTeX; a few pdfTeX-only lines (common in Jake-style templates for ATS-friendly
 * text extraction) would halt it. Guard them so the same source compiles on both engines.
 */
function xetexCompat(tex: string): string {
  return tex
    .replace(/\\input\{glyphtounicode\}/g, "\\ifdefined\\pdfgentounicode\\input{glyphtounicode}\\fi")
    .replace(/\\pdfgentounicode\s*=\s*1/g, "\\ifdefined\\pdfgentounicode\\pdfgentounicode=1\\fi");
}

/** Compiles a .tex string to PDF with Tectonic (downloads LaTeX packages on first use). */
export async function compileLatex(tex: string): Promise<Buffer> {
  const bin = tectonicBin();
  if (!bin) throw new Error("LaTeX engine not installed. Run `brew install tectonic`, then try again.");
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "resume-it-"));
  try {
    await fs.writeFile(path.join(dir, "main.tex"), xetexCompat(tex), "utf8");
    await new Promise<void>((resolve, reject) => {
      execFile(bin, ["-Z", "continue-on-errors", "--chatter", "minimal", "main.tex"], { cwd: dir, timeout: 180_000 }, (err, _out, stderr) => {
        if (err) {
          const firstError = stderr.split("\n").find((l) => /error/i.test(l)) ?? stderr.slice(-400);
          reject(new Error(`LaTeX compile failed: ${firstError.trim()}`));
        } else resolve();
      });
    });
    return await fs.readFile(path.join(dir, "main.pdf"));
  } finally {
    fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
