import { inflateSync, unzlibSync } from "fflate";
import type { SourceLine } from "./parse";

/*
 * Small text extractor for text-based PDFs (exported from Word, Google Docs, browsers, LaTeX).
 * It reads the page tree, inflates content streams, maps glyph codes through each font's
 * ToUnicode CMap and rebuilds lines from text positioning. Scanned PDFs (images only) have no text.
 */

type Ref = { ref: number };
type Name = { name: string };
type PdfValue = number | boolean | null | string | Name | Ref | PdfValue[] | Dict;
type Dict = { [key: string]: PdfValue };
type PdfObject = { dict?: Dict; value?: PdfValue; stream?: Uint8Array };

const isRef = (v: unknown): v is Ref => typeof v === "object" && v != null && "ref" in v;
const isName = (v: unknown): v is Name => typeof v === "object" && v != null && "name" in v;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v != null && !Array.isArray(v) && !isRef(v) && !isName(v);
const asDict = (v: unknown): Dict | undefined => isDict(v) ? v : undefined;

function latin1(bytes: Uint8Array, start = 0, end = bytes.length) {
  let out = "";
  for (let i = start; i < end; i += 8192) out += String.fromCharCode(...bytes.subarray(i, Math.min(end, i + 8192)));
  return out;
}

const WHITE = /[\0\t\n\f\r ]/;
const DELIM = /[()<>[\]{}/%]/;

/** Tokenizer + object parser over a latin1 string. */
class Lexer {
  pos = 0;
  constructor(readonly s: string) {}
  skip() {
    for (;;) {
      while (this.pos < this.s.length && WHITE.test(this.s[this.pos]!)) this.pos++;
      if (this.s[this.pos] === "%") { while (this.pos < this.s.length && this.s[this.pos] !== "\n" && this.s[this.pos] !== "\r") this.pos++; continue; }
      return;
    }
  }
  literal(): string {
    let depth = 1; let out = ""; this.pos++;
    while (this.pos < this.s.length) {
      const ch = this.s[this.pos++]!;
      if (ch === "\\") {
        const next = this.s[this.pos++]!;
        const map: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "(": "(", ")": ")", "\\": "\\" };
        if (next in map) out += map[next];
        else if (/[0-7]/.test(next)) {
          let oct = next;
          while (oct.length < 3 && /[0-7]/.test(this.s[this.pos] ?? "")) oct += this.s[this.pos++];
          out += String.fromCharCode(parseInt(oct, 8) & 255);
        } else if (next === "\r") { if (this.s[this.pos] === "\n") this.pos++; }
        else if (next !== "\n") out += next;
      } else if (ch === "(") { depth++; out += ch; }
      else if (ch === ")") { if (--depth === 0) break; out += ch; }
      else out += ch;
    }
    return out;
  }
  hex(): string {
    const end = this.s.indexOf(">", this.pos);
    let digits = this.s.slice(this.pos + 1, end).replace(/[^0-9a-fA-F]/g, "");
    this.pos = end + 1;
    if (digits.length % 2) digits += "0";
    let out = "";
    for (let i = 0; i < digits.length; i += 2) out += String.fromCharCode(parseInt(digits.slice(i, i + 2), 16));
    return out;
  }
  word() {
    const start = this.pos;
    while (this.pos < this.s.length && !WHITE.test(this.s[this.pos]!) && !DELIM.test(this.s[this.pos]!)) this.pos++;
    if (this.pos === start) this.pos++;
    return this.s.slice(start, this.pos);
  }
  /** Next token: a value, or { op } for a keyword / operator. */
  token(): PdfValue | { op: string } | undefined {
    this.skip();
    if (this.pos >= this.s.length) return undefined;
    const ch = this.s[this.pos]!;
    if (ch === "(") return this.literal();
    if (ch === "<" && this.s[this.pos + 1] === "<") { this.pos += 2; return this.dict(); }
    if (ch === "<") return this.hex();
    if (ch === "[") { this.pos++; return this.array(); }
    if (ch === "]" || ch === ">") { this.pos += ch === ">" ? 2 : 1; return { op: ch }; }
    if (ch === "/") { this.pos++; return { name: this.word() }; }
    const word = this.word();
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) {
      // "12 0 R" is a reference.
      const save = this.pos;
      if (/^\d+$/.test(word)) {
        this.skip(); const gen = this.word(); this.skip();
        if (/^\d+$/.test(gen) && this.s[this.pos] === "R" && (this.pos + 1 >= this.s.length || WHITE.test(this.s[this.pos + 1]!) || DELIM.test(this.s[this.pos + 1]!))) { this.pos++; return { ref: +word }; }
        this.pos = save;
      }
      return parseFloat(word);
    }
    if (word === "true") return true;
    if (word === "false") return false;
    if (word === "null") return null;
    return { op: word };
  }
  value(): PdfValue | undefined {
    const t = this.token();
    return t != null && typeof t === "object" && "op" in t ? undefined : t as PdfValue;
  }
  array(): PdfValue[] {
    const out: PdfValue[] = [];
    for (;;) {
      const t = this.token();
      if (t === undefined || (typeof t === "object" && t != null && "op" in t && t.op === "]")) return out;
      if (!(typeof t === "object" && t != null && "op" in t)) out.push(t as PdfValue);
    }
  }
  dict(): Dict {
    const out: Dict = {};
    for (;;) {
      const key = this.token();
      if (key === undefined || (typeof key === "object" && key != null && "op" in key && key.op === ">")) return out;
      if (isName(key)) out[key.name] = this.value() ?? null;
    }
  }
}

function decodeStream(dict: Dict, raw: Uint8Array): Uint8Array | null {
  const filter = dict.Filter;
  const filters = (Array.isArray(filter) ? filter : filter ? [filter] : []).map(f => isName(f) ? f.name : "");
  let data = raw;
  for (const f of filters) {
    if (f === "FlateDecode" || f === "Fl") {
      try { data = unzlibSync(data); } catch { try { data = inflateSync(data); } catch { return null; } }
    } else return null; // images and other encodings carry no text we can use
  }
  return data;
}

class PdfFile {
  objects = new Map<number, PdfObject>();
  constructor(private readonly bytes: Uint8Array) {
    const text = latin1(bytes);
    const header = /(\d+)\s+(\d+)\s+obj\b/g;
    let match: RegExpExecArray | null;
    while ((match = header.exec(text))) {
      const num = +match[1]!;
      const lexer = new Lexer(text); lexer.pos = header.lastIndex;
      const value = lexer.value();
      lexer.skip();
      let stream: Uint8Array | undefined;
      if (isDict(value) && text.startsWith("stream", lexer.pos)) {
        let start = lexer.pos + 6;
        if (text[start] === "\r") start++;
        if (text[start] === "\n") start++;
        const dictValue = asDict(value)!; const length = typeof dictValue.Length === "number" ? dictValue.Length : -1;
        let end = length >= 0 && text.startsWith("endstream", skipWhite(text, start + length)) ? start + length : text.indexOf("endstream", start);
        if (end < 0) end = text.length;
        if (length < 0) while (end > start && (text[end - 1] === "\n" || text[end - 1] === "\r")) end--;
        stream = bytes.subarray(start, end);
        header.lastIndex = end;
      }
      // Later revisions of the same object win (incremental saves append).
      this.objects.set(num, isDict(value) ? { dict: value, stream } : { value });
    }
    this.unpackObjectStreams();
  }
  private unpackObjectStreams() {
    for (const object of [...this.objects.values()]) {
      const dict = object.dict;
      if (!dict || !object.stream || !(isName(dict.Type) && dict.Type.name === "ObjStm")) continue;
      const data = decodeStream(dict, object.stream);
      if (!data) continue;
      const text = latin1(data);
      const n = typeof dict.N === "number" ? dict.N : 0; const first = typeof dict.First === "number" ? dict.First : 0;
      const numbers = text.slice(0, first).trim().split(/\s+/).map(Number);
      for (let i = 0; i < n; i++) {
        const num = numbers[i * 2]!; const offset = numbers[i * 2 + 1]!;
        if (this.objects.has(num) && this.objects.get(num)!.stream) continue;
        const lexer = new Lexer(text); lexer.pos = first + offset;
        const value = lexer.value();
        if (!this.objects.has(num)) this.objects.set(num, isDict(value) ? { dict: value } : { value });
      }
    }
  }
  get(v: PdfValue | undefined): PdfValue | undefined {
    for (let depth = 0; isRef(v) && depth < 16; depth++) { const o = this.objects.get(v.ref); v = o ? (o.dict ?? o.value) : undefined; }
    return v;
  }
  streamOf(v: PdfValue | undefined): Uint8Array | null {
    if (!isRef(v)) return null;
    const object = this.objects.get(v.ref);
    return object?.dict && object.stream ? decodeStream(object.dict, object.stream) : null;
  }
  pages(): { dict: Dict; resources: Dict }[] {
    const catalog = [...this.objects.values()].find(o => o.dict && isName(o.dict.Type) && o.dict.Type.name === "Catalog")?.dict;
    const out: { dict: Dict; resources: Dict }[] = [];
    const seen = new Set<Dict>();
    const walk = (node: PdfValue | undefined, inherited: Dict) => {
      const dict = asDict(this.get(node));
      if (!dict || seen.has(dict)) return;
      seen.add(dict);
      const resources = (this.get(dict.Resources) as Dict | undefined) ?? inherited;
      if (isName(dict.Type) && dict.Type.name === "Pages" || Array.isArray(dict.Kids)) {
        for (const kid of (this.get(dict.Kids) as PdfValue[] | undefined) ?? []) walk(kid, isDict(resources) ? resources : inherited);
      } else out.push({ dict, resources: isDict(resources) ? resources : {} });
    };
    if (catalog) walk(catalog.Pages, {});
    if (!out.length) {
      for (const o of this.objects.values()) if (o.dict && isName(o.dict.Type) && o.dict.Type.name === "Page") out.push({ dict: o.dict, resources: (this.get(o.dict.Resources) as Dict) ?? {} });
    }
    return out;
  }
}

function skipWhite(s: string, i: number) { while (i < s.length && WHITE.test(s[i]!)) i++; return i; }

type Font = { bytes: number; map: Map<number, string> | null; widths: Map<number, number>; defaultWidth: number; bold: boolean };
const plainFont = (): Font => ({ bytes: 1, map: null, widths: new Map(), defaultWidth: 500, bold: false });
/** Bold faces: the font name says so ("…-Bold", "…,Bold", "…Black"), or the descriptor's weight / force-bold flag does. */
function isBoldFont(pdf: PdfFile, dict: Dict): boolean {
  const named = (d: Dict | undefined) => isName(d?.BaseFont) && /bold|black|heavy|semibold|demi/i.test(d!.BaseFont.name);
  const described = (d: Dict | undefined) => {
    const desc = pdf.get(d?.FontDescriptor) as Dict | undefined;
    if (!isDict(desc)) return false;
    const weight = pdf.get(desc.FontWeight); const flags = pdf.get(desc.Flags);
    return (typeof weight === "number" && weight >= 600) || (typeof flags === "number" && (flags & 262144) !== 0) || named({ BaseFont: desc.FontName } as Dict);
  };
  const descendant = pdf.get(((pdf.get(dict.DescendantFonts) as PdfValue[] | undefined) ?? [])[0]) as Dict | undefined;
  return named(dict) || described(dict) || (isDict(descendant) && (named(descendant) || described(descendant)));
}

function parseCMap(text: string): { bytes: number; map: Map<number, string> } {
  const map = new Map<number, string>();
  let bytes = 0;
  const unicode = (hex: string) => {
    let out = "";
    for (let i = 0; i + 4 <= hex.length; i += 4) out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
    if (hex.length === 2) out = String.fromCharCode(parseInt(hex, 16));
    return out;
  };
  for (const block of text.match(/begincodespacerange([\s\S]*?)endcodespacerange/g) ?? []) {
    const first = /<([0-9a-fA-F]+)>/.exec(block); if (first) bytes = Math.max(bytes, first[1]!.length / 2);
  }
  for (const block of text.match(/beginbfchar([\s\S]*?)endbfchar/g) ?? []) {
    for (const m of block.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g)) {
      map.set(parseInt(m[1]!, 16), unicode(m[2]!)); bytes ||= m[1]!.length / 2;
    }
  }
  for (const block of text.match(/beginbfrange([\s\S]*?)endbfrange/g) ?? []) {
    for (const m of block.matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]*)\])/g)) {
      const lo = parseInt(m[1]!, 16), hi = parseInt(m[2]!, 16); bytes ||= m[1]!.length / 2;
      if (hi - lo > 65535) continue;
      if (m[3] != null) {
        const base = m[3];
        const head = base.slice(0, -4), last = parseInt(base.slice(-4) || base, 16);
        for (let code = lo; code <= hi; code++) map.set(code, unicode(head + (last + code - lo).toString(16).padStart(4, "0")));
      } else {
        const items = [...(m[4] ?? "").matchAll(/<([0-9a-fA-F]+)>/g)].map(x => x[1]!);
        items.forEach((hex, i) => map.set(lo + i, unicode(hex)));
      }
    }
  }
  return { bytes: bytes || 1, map };
}

// WinAnsi bytes 0x80–0x9F differ from Latin-1; the rest match.
const winAnsi: Record<number, string> = { 0x80: "€", 0x82: "‚", 0x84: "„", 0x85: "…", 0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—", 0x99: "™" };

function loadFont(pdf: PdfFile, value: PdfValue | undefined, cache: Map<string, Font>): Font {
  const key = isRef(value) ? "r" + value.ref : JSON.stringify(value ?? null);
  const cached = cache.get(key); if (cached) return cached;
  const dict = pdf.get(value) as Dict | undefined;
  let font = plainFont();
  if (isDict(dict)) {
    const type0 = isName(dict.Subtype) && dict.Subtype.name === "Type0";
    font.bold = isBoldFont(pdf, dict);
    const data = pdf.streamOf(dict.ToUnicode);
    if (data) { const cmap = parseCMap(latin1(data)); font = { ...font, bytes: type0 ? Math.max(2, cmap.bytes) : cmap.bytes, map: cmap.map }; }
    else if (type0) font = { ...font, bytes: 2 };
    // Glyph widths (1/1000 em) tell where a run of text ends, so word gaps can be told from kerning.
    if (type0) {
      const descendant = pdf.get(((pdf.get(dict.DescendantFonts) as PdfValue[] | undefined) ?? [])[0]) as Dict | undefined;
      if (isDict(descendant)) {
        font.defaultWidth = typeof descendant.DW === "number" ? descendant.DW : 1000;
        const w = (pdf.get(descendant.W) as PdfValue[] | undefined) ?? [];
        for (let i = 0; i < w.length;) {
          const first = w[i]; const next = pdf.get(w[i + 1]);
          if (typeof first !== "number") break;
          if (Array.isArray(next)) { next.forEach((value, j) => { const v = pdf.get(value); if (typeof v === "number") font.widths.set(first + j, v); }); i += 2; }
          else { const last = next; const value = pdf.get(w[i + 2]); if (typeof last === "number" && typeof value === "number") for (let code = first; code <= last && code - first < 65536; code++) font.widths.set(code, value); i += 3; }
        }
      }
    } else {
      const first = pdf.get(dict.FirstChar); const widths = pdf.get(dict.Widths);
      if (typeof first === "number" && Array.isArray(widths)) widths.forEach((value, j) => { const v = pdf.get(value); if (typeof v === "number") font.widths.set(first + j, v); });
    }
  }
  cache.set(key, font);
  return font;
}

/** Text of a string operand plus its width in 1/1000 em. */
function decodeText(raw: string, font: Font): { text: string; width: number } {
  let width = 0;
  const step = font.bytes === 2 ? 2 : 1;
  for (let i = 0; i + step - 1 < raw.length; i += step) {
    const code = step === 2 ? (raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1) : raw.charCodeAt(i);
    width += font.widths.get(code) ?? font.defaultWidth;
  }
  return { text: decodeChars(raw, font), width };
}
function decodeChars(raw: string, font: Font) {
  let out = "";
  if (font.bytes === 2) {
    for (let i = 0; i + 1 < raw.length; i += 2) {
      const code = (raw.charCodeAt(i) << 8) | raw.charCodeAt(i + 1);
      out += font.map?.get(code) ?? (font.map ? "" : String.fromCharCode(code));
    }
    return out;
  }
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    out += font.map?.get(code) ?? winAnsi[code] ?? String.fromCharCode(code);
  }
  return out;
}

function pageText(pdf: PdfFile, page: { dict: Dict; resources: Dict }, fonts: Map<string, Font>, lines: SourceLine[]) {
  const contents = pdf.get(page.dict.Contents);
  const parts = Array.isArray(contents) ? contents : [page.dict.Contents];
  let source = "";
  for (const part of parts) { const data = pdf.streamOf(part as PdfValue); if (data) source += latin1(data) + "\n"; }
  if (!source) return;
  const fontDict = (pdf.get(page.resources.Font) as Dict | undefined) ?? {};
  const lexer = new Lexer(source);
  const stack: PdfValue[] = [];
  let font = plainFont(); let size = 12;
  let line = [1, 0, 0, 1, 0, 0]; let leading = 0;
  let current = ""; let lastY: number | null = null; let endX = 0; let advance = 0;
  // Same rule as DOCX: a line is "marked" when most of its visible characters are bold.
  let chars = 0; let boldChars = 0;
  const flush = () => {
    if (current.trim()) lines.push({ text: current, marked: chars > 0 && boldChars / chars >= 0.6 });
    current = ""; chars = 0; boldChars = 0;
  };
  const em = () => size * Math.abs(line[0]! || 1);
  const moveTo = (e: number, f: number) => {
    advance = 0;
    if (lastY != null && Math.abs(f - lastY) > Math.max(1, size * Math.abs(line[3]! || 1) * 0.4)) flush();
    else if (lastY != null && current && !/\s$/.test(current) && (e > endX + em() * 0.18 || e < endX - em() * 2)) current += " ";
    lastY = f;
  };
  const show = (raw: string) => {
    const { text, width } = decodeText(raw, font);
    if (lastY == null) lastY = line[5]!;
    current += text;
    const visible = text.replace(/\s/g, "").length;
    chars += visible; if (font.bold) boldChars += visible;
    advance += width / 1000;
    endX = line[4]! + advance * em();
  };
  for (;;) {
    const t = lexer.token();
    if (t === undefined) break;
    if (!(typeof t === "object" && t != null && "op" in t)) { stack.push(t as PdfValue); continue; }
    const op = t.op;
    const num = (i: number) => { const v = stack[stack.length - i]; return typeof v === "number" ? v : 0; };
    switch (op) {
      case "BT": line = [1, 0, 0, 1, 0, 0]; break;
      case "Tf": { const name = stack[stack.length - 2]; if (isName(name)) font = loadFont(pdf, fontDict[name.name], fonts); size = num(1) || size; break; }
      case "TL": leading = num(1); break;
      case "Tm": { line = [num(6), num(5), num(4), num(3), num(2), num(1)]; moveTo(line[4]!, line[5]!); break; }
      case "Td": case "TD": {
        const tx = num(2), ty = num(1);
        if (op === "TD") leading = -ty;
        line[4] = line[4]! + tx * line[0]! + ty * line[2]!; line[5] = line[5]! + tx * line[1]! + ty * line[3]!;
        moveTo(line[4]!, line[5]!); break;
      }
      case "T*": line[5] = line[5]! - leading * line[3]!; moveTo(line[4]!, line[5]!); break;
      case "Tj": { const s = stack[stack.length - 1]; if (typeof s === "string") show(s); break; }
      case "'": case "\"": {
        line[5] = line[5]! - leading * line[3]!; moveTo(line[4]!, line[5]!);
        const s = stack[stack.length - 1]; if (typeof s === "string") show(s); break;
      }
      case "TJ": {
        const arr = stack[stack.length - 1];
        if (Array.isArray(arr)) for (const item of arr) {
          if (typeof item === "string") show(item);
          else if (typeof item === "number") {
            if (item < -180 && current && !/\s$/.test(current)) current += " ";
            advance -= item / 1000; endX = line[4]! + advance * em();
          }
        }
        break;
      }
      case "BI": { const end = source.indexOf("EI", lexer.pos); lexer.pos = end < 0 ? source.length : end + 2; break; }
    }
    stack.length = 0;
  }
  flush();
}

export function extractPdfLines(bytes: Uint8Array): SourceLine[] {
  if (latin1(bytes, 0, 5) !== "%PDF-") throw new Error("File PDF không hợp lệ.");
  if (/\/Encrypt\s/.test(latin1(bytes, Math.max(0, bytes.length - 4096)))) throw new Error("File PDF đang được đặt mật khẩu. Hãy bỏ mật khẩu rồi thử lại.");
  const pdf = new PdfFile(bytes);
  const fonts = new Map<string, Font>();
  const lines: SourceLine[] = [];
  for (const page of pdf.pages()) pageText(pdf, page, fonts, lines);
  return lines.map(line => ({ ...line, text: line.text.normalize("NFC") }));
}
