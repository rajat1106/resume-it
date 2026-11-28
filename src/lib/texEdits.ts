export type TexEdit = { find: string; replace: string };

/** Applies find/replace edits in order; each `find` must occur in the text (first match is used). */
export function applyTexEdits(tex: string, edits: TexEdit[]): { tex: string; missed: string[] } {
  let t = tex;
  const missed: string[] = [];
  for (const e of edits) {
    const i = e.find ? t.indexOf(e.find) : -1;
    if (i < 0) {
      missed.push(e.find);
      continue;
    }
    t = t.slice(0, i) + e.replace + t.slice(i + e.find.length);
  }
  return { tex: t, missed };
}

/** Sends the source to Overleaf, which opens it as a new project in a new tab. */
export function openInOverleaf(tex: string) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = "https://www.overleaf.com/docs";
  form.target = "_blank";
  for (const [name, value] of Object.entries({ encoded_snip: encodeURIComponent(tex), snip_name: "main.tex", engine: "pdflatex" })) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
  form.remove();
}
