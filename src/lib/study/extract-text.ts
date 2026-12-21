import { MAX_NOTE_CHARS, MAX_NOTE_FILE_BYTES } from "./config";

// Reads the text out of an uploaded document in the browser.
// Only this text is sent on and stored; the file itself never leaves the device.

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** Pulls the readable text out of the main XML part of a Word (.docx) file. */
export function docxXmlToText(xml: string): string {
  const tokens = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br[^>]*\/>|<\/w:p>/g;
  let out = "";
  for (const match of xml.matchAll(tokens)) {
    if (match[1] !== undefined) out += match[1];
    else if (match[0] === "<w:tab/>") out += "\t";
    else out += "\n";
  }
  return out.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, name: string) => {
    if (name.startsWith("#")) {
      const code =
        name.charAt(1).toLowerCase() === "x"
          ? Number.parseInt(name.slice(2), 16)
          : Number.parseInt(name.slice(1), 10);
      return Number.isNaN(code) ? whole : String.fromCodePoint(code);
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

export function tidyText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function pdfText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  let out = "";
  try {
    for (let n = 1; n <= doc.numPages && out.length <= MAX_NOTE_CHARS; n += 1) {
      const content = await (await doc.getPage(n)).getTextContent();
      for (const item of content.items) {
        if ("str" in item) out += item.str + (item.hasEOL ? "\n" : " ");
      }
      out += "\n\n";
    }
  } finally {
    void task.destroy();
  }
  return out;
}

async function docxText(file: File): Promise<string> {
  const { unzipSync, strFromU8 } = await import("fflate");
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => f.name === "word/document.xml" && f.originalSize <= MAX_NOTE_FILE_BYTES,
  });
  const xml = files["word/document.xml"];
  if (!xml)
    throw new Error("This Word file could not be read. Try saving it again as .docx, or as a PDF.");
  return docxXmlToText(strFromU8(xml));
}

/** Returns the text of a PDF, DOCX or TXT file, or throws an Error with a message for the user. */
export async function extractText(file: File): Promise<string> {
  if (file.size > MAX_NOTE_FILE_BYTES)
    throw new Error("That file is too big. Please use one under 10 MB.");
  const name = file.name.toLowerCase();
  let text: string;
  try {
    if (name.endsWith(".pdf")) text = await pdfText(file);
    else if (name.endsWith(".docx")) text = await docxText(file);
    else if (name.endsWith(".txt")) text = await file.text();
    else throw new Error("Please choose a PDF, a Word document (.docx) or a text file (.txt).");
  } catch (e) {
    if (e instanceof Error && /^(Please|This Word)/.test(e.message)) throw e;
    throw new Error("That file could not be read. It may be damaged or password-protected.");
  }
  text = tidyText(text);
  if (text.length < 20) {
    throw new Error(
      "No text was found in that file. If it is a scan or a photo, the words cannot be read from it.",
    );
  }
  return text.slice(0, MAX_NOTE_CHARS + 1);
}
