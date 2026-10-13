import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

/** Upload a CV file (pdf, docx, txt, md, tex) → { text }. */
export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file uploaded" }, { status: 400 });

  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  try {
    let text: string;
    if (name.endsWith(".pdf")) {
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      const res = await extractText(pdf, { mergePages: true });
      text = res.text;
    } else if (name.endsWith(".docx")) {
      text = (await mammoth.extractRawText({ buffer: buf })).value;
    } else if (/\.(txt|md|markdown|tex)$/.test(name)) {
      text = buf.toString("utf8");
    } else {
      return Response.json({ error: "Unsupported file type. Use .pdf, .docx, .txt, .md or .tex" }, { status: 400 });
    }
    text = text.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (!text) return Response.json({ error: "No text found in that file (is it a scanned image?)" }, { status: 422 });
    return Response.json({ text, name: file.name });
  } catch (e) {
    return Response.json({ error: `Couldn't read ${file.name}: ${(e as Error).message}` }, { status: 422 });
  }
}
