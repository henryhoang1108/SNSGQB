import { newQuestion, proposalQuestionSchema, type DraftQuestion } from "../proposal.model";

/** One line of text taken from a document. `marked` = the author highlighted it (bold, underline, colour…). */
export type SourceLine = { text: string; marked?: boolean };
export type ImportedQuestion = { question: DraftQuestion; warnings: string[] };
export type ImportResult = { title?: string; questions: ImportedQuestion[] };

const QUESTION = /^(?:câu(?:\s*hỏi)?|cau(?:\s*hoi)?|question|bài|q)\s*(\d+)\s*[:.)\]\-–—]?\s*(.*)$/iu;
const NUMBERED = /^(\d{1,3})\s*[.)]\s+(.+)$/u;
const OPTION = /^(\*?)\s*\(?([A-Ha-h])\s*[.)\]:\-–—]\s*(.*)$/u;
const ANSWER = /^(?:đáp\s*án(?:\s*đúng)?|dap\s*an(?:\s*dung)?|answer|ans|đ\/a|key)\s*(?:là)?\s*[:：\-–—=]?\s*(.+)$/iu;
const EXPLAIN = /^(?:giải\s*thích|lời\s*giải|hướng\s*dẫn(?:\s*giải)?|giai\s*thich|loi\s*giai|explanation|solution)\s*[:：\-–—]?\s*(.*)$/iu;
const DIFFICULTY = /^(?:độ\s*khó|do\s*kho|mức\s*độ|difficulty|level)\s*[:：\-–—]?\s*(.*)$/iu;
const CORRECT_MARK = /\s*(?:\(\s*\*\s*\)|\(\s*đúng\s*\)|\[\s*đúng\s*\]|✓|✔|\*)\s*$/iu;

function clean(text: string) {
  return text.replace(/ /g, " ").replace(/[ \t]+/g, " ").trim();
}

function difficultyOf(text: string): DraftQuestion["difficulty"] {
  const value = text.toLowerCase().normalize("NFC");
  const end = "(?![\\p{L}\\p{N}])";
  if (new RegExp("^(dễ|de|easy)" + end, "u").test(value)) return "EASY";
  if (new RegExp("^(trung\\s*bình|trung\\s*binh|tb|medium|vừa)" + end, "u").test(value)) return "MEDIUM";
  if (new RegExp("^(khó|kho|hard)" + end, "u").test(value)) return "HARD";
  return undefined;
}

/** "A. x   B. y   C. z" on one line → three option lines. */
function splitInlineOptions(text: string): string[] {
  if (!/^\*?\s*\(?A\s*[.)]/u.test(text)) return [text];
  const parts = text.split(/\s{1,}(?=\*?\(?[B-H]\s*[.)]\s)/u);
  return parts.length > 1 ? parts : [text];
}

type Draft = { content: string[]; options: { key: string; text: string[]; marked: boolean }[]; answer?: string[]; explanation: string[]; difficulty?: DraftQuestion["difficulty"]; section: "content" | "option" | "explanation" };

/**
 * Turns plain document lines into draft questions. Accepted layout (case-insensitive, Vietnamese or English):
 *   Câu 1: Nội dung…        (or "1." / "Question 1")
 *   A. …   B. …   C. …   D. …  (one per line or all on one line; "*A." or "A. … (*)" marks the right answer)
 *   Đáp án: B               (several allowed: "A, C")
 *   Giải thích: …           (optional, may span lines)
 *   Độ khó: Dễ | Trung bình | Khó (optional)
 */
export function parseQuestions(source: SourceLine[], { wrapped = false }: { wrapped?: boolean } = {}): ImportResult {
  // PDF lines are visual lines (a sentence may wrap); DOCX lines are real paragraphs.
  const join = wrapped ? " " : "\n";
  const lines = source.flatMap(line => splitInlineOptions(clean(line.text)).map(text => ({ text: clean(text), marked: !!line.marked }))).filter(line => line.text);
  const drafts: Draft[] = [];
  const preamble: string[] = [];
  let current: Draft | null = null;
  const start = (text: string) => { current = { content: text ? [text] : [], options: [], explanation: [], section: "content" }; drafts.push(current); };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const text = line.text;
    const question = QUESTION.exec(text) ?? (!current || (current as Draft).options.length >= 2 ? NUMBERED.exec(text) : null);
    if (question) { start(clean(question[2] ?? "")); continue; }
    const answer = ANSWER.exec(text);
    if (answer && current) {
      const letters = (answer[1] ?? "").toUpperCase().match(/\b[A-H]\b/gu);
      if (letters?.length) { (current as Draft).answer = letters; (current as Draft).section = "explanation"; continue; }
    }
    const explain = EXPLAIN.exec(text);
    if (explain && current) { const d = current as Draft; d.section = "explanation"; if (explain[1]) d.explanation.push(clean(explain[1])); continue; }
    const level = DIFFICULTY.exec(text);
    if (level && current) { (current as Draft).difficulty = difficultyOf(level[1] ?? ""); continue; }
    const option = OPTION.exec(text);
    if (option && current && (current as Draft).section !== "explanation") {
      const d = current as Draft;
      const key = option[2]!.toUpperCase();
      // A new "A." after a finished set of options starts an unnumbered question only if content came first.
      if (d.options.some(o => o.key === key)) { start(""); }
      let body = clean(option[3] ?? "");
      let marked = option[1] === "*" || line.marked;
      if (CORRECT_MARK.test(body)) { body = clean(body.replace(CORRECT_MARK, "")); marked = true; }
      (current as Draft).options.push({ key, text: body ? [body] : [], marked });
      (current as Draft).section = "option";
      continue;
    }
    if (!current) {
      // Text before any question: a title, unless options follow (auto-numbered Word lists drop "Câu 1").
      preamble.push(text); continue;
    }
    const d = current as Draft;
    if (d.section === "explanation") {
      // Only treat a plain paragraph as a new unnumbered question when option A actually follows it;
      // otherwise keep wrapped PDF lines and multi-paragraph DOCX explanations together.
      if (d.options.length >= 2 && (d.answer || d.explanation.length) && startsUnnumberedQuestion(lines, i)) { start(text); continue; }
      d.explanation.push(text); continue;
    }
    if (d.section === "option") {
      if (d.options.length >= 2 && looksLikeNewQuestion(text)) { start(text); continue; }
      d.options[d.options.length - 1]!.text.push(text); continue;
    }
    d.content.push(text);
  }

  // Unnumbered first question: the last preamble line before options was its content.
  if (drafts.length && !drafts[0]!.content.length && preamble.length) drafts[0]!.content.push(preamble.pop()!);
  const questions = drafts.filter(d => d.content.length || d.options.length).map(d => toQuestion(d, join));
  return { title: preamble.find(text => text.length <= 200), questions };
}

function looksLikeNewQuestion(text: string) {
  return /[?？:]$/u.test(text) && text.length > 12;
}

function startsUnnumberedQuestion(lines: { text: string }[], index: number) {
  const next = lines[index + 1]?.text;
  if (!next) return false;
  const nextOption = OPTION.exec(next);
  if (nextOption && nextOption[2]!.toUpperCase() === "A") return true;
  if (!looksLikeNewQuestion(lines[index]!.text)) return false;
  for (let j = index + 1; j < Math.min(lines.length, index + 4); j++) {
    const candidate = lines[j]!.text;
    if (QUESTION.test(candidate) || NUMBERED.test(candidate) || ANSWER.test(candidate) || EXPLAIN.test(candidate) || DIFFICULTY.test(candidate)) return false;
    const opt = OPTION.exec(candidate);
    if (opt && opt[2]!.toUpperCase() === "A") return true;
  }
  return false;
}

function toQuestion(d: Draft, join: string): ImportedQuestion {
  const marked = d.options.filter(o => o.marked).map(o => o.key);
  // Formatting only counts when it singles out some options, not when every option is styled alike.
  const correct = d.answer?.length ? d.answer : marked.length && marked.length < d.options.length ? marked : [];
  const question: DraftQuestion = {
    ...newQuestion(),
    content: d.content.join(join),
    explanation: d.explanation.join(join),
    difficulty: d.difficulty,
    options: d.options.map(o => ({ key: o.key, text: o.text.join(" "), is_correct: correct.includes(o.key) })),
  };
  const warnings: string[] = [];
  if (!question.content.trim()) warnings.push("Chưa có nội dung câu hỏi");
  if (d.options.length < 2) warnings.push("Cần ít nhất 2 phương án");
  if (!question.options.some(o => o.is_correct)) warnings.push("Chưa xác định đáp án đúng");
  if (d.answer?.some(key => !d.options.some(o => o.key === key))) warnings.push("Đáp án ghi trong file không khớp phương án nào");
  if (question.options.some(o => !o.text.trim())) warnings.push("Có phương án để trống");
  return { question, warnings };
}

export function isImportReady(item: ImportedQuestion) {
  return proposalQuestionSchema.safeParse(item.question).success && item.question.options.length >= 2;
}

/** Re-check after the user fixed something in the review step. */
export function importWarnings(question: DraftQuestion) {
  const warnings: string[] = [];
  if (!question.content.trim()) warnings.push("Chưa có nội dung câu hỏi");
  if (question.options.length < 2) warnings.push("Cần ít nhất 2 phương án");
  if (!question.options.some(o => o.is_correct)) warnings.push("Chưa xác định đáp án đúng");
  if (question.options.some(o => !o.text.trim() && !o.media_url)) warnings.push("Có phương án để trống");
  return warnings;
}
