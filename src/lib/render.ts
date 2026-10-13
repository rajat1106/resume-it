import type { Resume } from "./schema";

/** What an ATS "sees": flat text, no styling, one fact per line. */
export function resumeToPlainText(r: Resume): string {
  const out: string[] = [];
  out.push(r.name);
  if (r.headline) out.push(r.headline);
  if (r.contact.length) out.push(r.contact.join(" | "));
  if (r.summary) out.push("", "SUMMARY", r.summary);
  for (const s of r.sections) {
    out.push("", s.title.toUpperCase());
    for (const e of s.entries) {
      const head = [e.title, e.org].filter(Boolean).join(", ");
      const tail = [e.location, e.meta].filter(Boolean).join(" | ");
      out.push([head, tail].filter(Boolean).join(" | "));
      for (const b of e.bullets) out.push(`- ${b}`);
    }
    for (const i of s.items) out.push(i);
  }
  return out.join("\n");
}

export function resumeToMarkdown(r: Resume): string {
  const out: string[] = [];
  out.push(`# ${r.name}`);
  if (r.headline) out.push(`**${r.headline}**`);
  if (r.contact.length) out.push(r.contact.join(" · "));
  if (r.summary) out.push("", "## Summary", "", r.summary);
  for (const s of r.sections) {
    out.push("", `## ${s.title}`, "");
    for (const e of s.entries) {
      const head = [e.title && `**${e.title}**`, e.org].filter(Boolean).join(", ");
      const tail = [e.location, e.meta].filter(Boolean).join(" · ");
      out.push(`${head}${tail ? ` — ${tail}` : ""}`, "");
      for (const b of e.bullets) out.push(`- ${b}`);
      if (e.bullets.length) out.push("");
    }
    for (const i of s.items) out.push(`- ${i}`);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
