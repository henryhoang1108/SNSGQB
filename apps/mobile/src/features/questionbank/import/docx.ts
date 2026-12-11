import { strFromU8, unzipSync } from "fflate";
import type { SourceLine } from "./parse";

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" };
function decode(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/giu, (_, code: string) =>
    code[0] === "#" ? String.fromCodePoint(code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)) : entities[code] ?? "");
}

function isOn(props: string, tag: string) {
  const match = new RegExp(`<w:${tag}(?:\\s[^>]*)?/?>`, "u").exec(props);
  if (!match) return false;
  const value = /w:val="([^"]*)"/u.exec(match[0])?.[1];
  return value == null || !["0", "false", "none", "off"].includes(value.toLowerCase());
}

function isRed(props: string) {
  const color = /<w:color\s[^>]*w:val="([0-9A-Fa-f]{6})"/u.exec(props)?.[1];
  if (!color) return false;
  const [r, g, b] = [0, 2, 4].map(i => parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
  return r > 150 && g < 110 && b < 110;
}

/** A run counts as "marked" when the author emphasised it: bold, underline, highlight, shading or red text. */
function runMarked(props: string) {
  return isOn(props, "b") || isOn(props, "u") || /<w:highlight\s/u.test(props) || /<w:shd\s[^>]*w:fill="(?!auto|FFFFFF|ffffff)[0-9A-Fa-f]{6}"/u.test(props) || isRed(props);
}

/** Paragraph text of a .docx (Word / Google Docs export), in reading order, including table cells. */
export function extractDocxLines(bytes: Uint8Array): SourceLine[] {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes, { filter: file => file.name === "word/document.xml" }); }
  catch { throw new Error("File DOCX bị hỏng hoặc không đọc được."); }
  const xml = files["word/document.xml"];
  if (!xml) throw new Error("Không tìm thấy nội dung trong file DOCX.");
  const body = strFromU8(xml);
  const lines: SourceLine[] = [];
  for (const paragraph of body.match(/<w:p[ >][\s\S]*?<\/w:p>/gu) ?? []) {
    let text = ""; let markedChars = 0; let chars = 0;
    for (const run of paragraph.match(/<w:r[ >][\s\S]*?<\/w:r>/gu) ?? []) {
      const props = /<w:rPr>[\s\S]*?<\/w:rPr>/u.exec(run)?.[0] ?? "";
      let piece = "";
      for (const token of run.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>|<w:tab\/>|<w:br(?:\s[^>]*)?\/>|<w:cr\/>/gu) ?? []) {
        if (token.startsWith("<w:tab")) piece += "\t";
        else if (token.startsWith("<w:br") || token.startsWith("<w:cr")) piece += "\n";
        else piece += decode(token.replace(/^<w:t(?:\s[^>]*)?>/u, "").replace(/<\/w:t>$/u, ""));
      }
      const visible = piece.replace(/\s/gu, "").length;
      chars += visible;
      if (runMarked(props)) markedChars += visible;
      text += piece;
    }
    // Soft line breaks inside one paragraph become separate lines ("A. … ⏎ B. …").
    const marked = chars > 0 && markedChars / chars >= 0.6;
    for (const part of text.split("\n")) lines.push({ text: part, marked });
  }
  return lines;
}
