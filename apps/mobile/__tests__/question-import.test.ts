import { readFileSync } from "fs";
import { join } from "path";
import { strToU8, zipSync } from "fflate";
import { extractPdfLines } from "../src/features/questionbank/import/pdf";
import { extractDocxLines } from "../src/features/questionbank/import/docx";
import { importWarnings, isImportReady, parseQuestions } from "../src/features/questionbank/import/parse";

const summary = (result: ReturnType<typeof parseQuestions>) => result.questions.map(({ question: q, warnings }) => ({
  content: q.content, correct: q.options.filter(o => o.is_correct).map(o => o.key).join(""),
  options: q.options.map(o => o.text), difficulty: q.difficulty, explanation: q.explanation, warnings,
}));

test("a Word-exported PDF keeps answers marked only in bold", () => {
  const { questions } = parseQuestions(extractPdfLines(new Uint8Array(readFileSync(join(__dirname, "fixtures/questions-word-bold.pdf")))), { wrapped: true });
  expect(questions).toHaveLength(5);
  // Q2 and Q5 mark the answer only by bold text; Q1/Q4 use "*" and Q3 an "Đáp án: B" line.
  expect(questions.map(q => q.question.options.findIndex(o => o.is_correct))).toEqual([1, 2, 1, 0, 2]);
  expect(questions.every(q => q.warnings.length === 0)).toBe(true);
});

test("a browser-exported PDF with Vietnamese text becomes four questions", () => {
  const lines = extractPdfLines(new Uint8Array(readFileSync(join(__dirname, "fixtures/questions-edge.pdf"))));
  const result = parseQuestions(lines, { wrapped: true });
  expect(result.title).toBe("Đề cương ôn tập Lập trình đa nền tảng");
  expect(summary(result)).toEqual([
    { content: "React Native dùng ngôn ngữ nào để viết giao diện?", correct: "B", options: ["Java", "JavaScript", "Swift", "Kotlin"], difficulty: undefined,
      explanation: "React Native dùng JavaScript/TypeScript cùng các thành phần gốc của nền tảng.", warnings: [] },
    { content: "Hook nào dùng để lưu trạng thái cục bộ trong một thành phần React và cập nhật lại giao diện khi giá trị thay đổi?",
      correct: "B", options: ["useEffect", "useState", "useMemo", "useRef"], difficulty: "EASY", explanation: "", warnings: [] },
    { content: "Những công cụ nào sau đây dùng để quản lý trạng thái toàn cục?", correct: "AC", options: ["Redux", "Flexbox", "Zustand", "Metro"], difficulty: undefined, explanation: "", warnings: [] },
    { content: "Expo Go là gì?", correct: "A", options: ["Ứng dụng để chạy thử dự án Expo trên điện thoại", "Trình biên dịch C++"], difficulty: undefined, explanation: "", warnings: [] },
  ]);
  expect(result.questions.every(isImportReady)).toBe(true);
});

const run = (text: string, props = "") => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const para = (...runs: string[]) => `<w:p><w:pPr><w:numPr/></w:pPr>${runs.join("")}</w:p>`;
function docx(...paragraphs: string[]) {
  const xml = `<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${paragraphs.join("")}</w:body></w:document>`;
  return zipSync({ "[Content_Types].xml": strToU8("<Types/>"), "word/document.xml": strToU8(xml) });
}

test("a Word file with bold/highlighted answers, auto numbering and entities is read paragraph by paragraph", () => {
  const file = docx(
    para(run("Ôn tập chương 2")),
    para(run("Câu 1", "<w:b/>"), run(": Kết quả của 2 &lt; 3 &amp;&amp; 1 là gì?")),
    para(run("A. false")), para(run("B. true", "<w:b/>")), para(run("C. 1")), para(run("D. lỗi")),
    // Auto-numbered list item: Word stores no "Câu 2" text.
    para(run("Từ khóa nào khai báo hằng trong JavaScript?")),
    para(run("A. var")), para(run("B. let")), para(run("C. const", '<w:highlight w:val="yellow"/>')),
    para(run("Giải thích: const không cho gán lại.")),
    para(run("Câu 3: Phương án nào sai?")), para(run("A. Một"), `<w:r><w:br/></w:r>`, run("B. Hai")), para(run("Đáp án: C")),
  );
  const result = parseQuestions(extractDocxLines(file));
  expect(result.title).toBe("Ôn tập chương 2");
  expect(summary(result).map(q => [q.content, q.correct, q.options.join("|"), q.warnings])).toEqual([
    ["Kết quả của 2 < 3 && 1 là gì?", "B", "false|true|1|lỗi", []],
    ["Từ khóa nào khai báo hằng trong JavaScript?", "C", "var|let|const", []],
    ["Phương án nào sai?", "", "Một|Hai", ["Chưa xác định đáp án đúng", "Đáp án ghi trong file không khớp phương án nào"]],
  ]);
  expect(isImportReady(result.questions[2]!)).toBe(false);
});

test("styling every option alike does not pick an answer, and fixing the answer clears the warning", () => {
  const result = parseQuestions(extractDocxLines(docx(
    para(run("Câu 1: Chọn một?")), para(run("A. x", "<w:b/>")), para(run("B. y", "<w:b/>")),
  )));
  const [item] = result.questions;
  expect(item!.warnings).toEqual(["Chưa xác định đáp án đúng"]);
  const fixed = { ...item!.question, options: item!.question.options.map(o => ({ ...o, is_correct: o.key === "A" })) };
  expect(importWarnings(fixed)).toEqual([]);
});

test("multi-line and multi-paragraph explanations stay attached to the question instead of becoming new questions", () => {
  const pdfResult = parseQuestions([
    { text: "Câu 1: Giao thức nào bảo mật HTTP?" },
    { text: "A. FTP" }, { text: "B. HTTPS" },
    { text: "Đáp án: B" },
    { text: "Giải thích: HTTPS sử dụng TLS/SSL để mã hóa" },
    { text: "dữ liệu truyền giữa trình duyệt và máy chủ," },
    { text: "giúp chống nghe lén và giả mạo." },
    { text: "Câu 2: Cổng mặc định của HTTPS là gì?" },
    { text: "A. 80" }, { text: "B. 443" },
    { text: "Đáp án: B" },
  ], { wrapped: true });
  expect(pdfResult.questions).toHaveLength(2);
  expect(pdfResult.questions[0]!.question.explanation).toBe("HTTPS sử dụng TLS/SSL để mã hóa dữ liệu truyền giữa trình duyệt và máy chủ, giúp chống nghe lén và giả mạo.");

  const docxResult = parseQuestions([
    { text: "Câu 1: Khóa chính có tính chất gì?" },
    { text: "A. Duy nhất và không null" }, { text: "B. Có thể trùng" },
    { text: "Đáp án: A" },
    { text: "Giải thích: Khóa chính cần thỏa mãn 2 điều kiện:" },
    { text: "- Giá trị là duy nhất trên toàn bảng." },
    { text: "- Không được chứa giá trị NULL." },
    { text: "Từ khóa nào tạo bảng trong SQL?" },
    { text: "A. CREATE TABLE" }, { text: "B. MAKE TABLE" },
    { text: "Đáp án: A" },
  ]);
  expect(docxResult.questions).toHaveLength(2);
  expect(docxResult.questions[0]!.question.explanation).toBe("Khóa chính cần thỏa mãn 2 điều kiện:\n- Giá trị là duy nhất trên toàn bảng.\n- Không được chứa giá trị NULL.");
  expect(docxResult.questions[1]!.question.content).toBe("Từ khóa nào tạo bảng trong SQL?");
});

test("damaged or unsupported files fail with a readable message", () => {
  expect(() => extractPdfLines(strToU8("hello"))).toThrow("File PDF không hợp lệ.");
  expect(() => extractDocxLines(strToU8("PK not a zip"))).toThrow("File DOCX bị hỏng hoặc không đọc được.");
});

describe("import wiring", () => {
  const { mergeImported, isBlankQuestion } = require("../src/features/questionbank/import/merge");
  const { newQuestion } = require("../src/features/questionbank/proposal.model");
  const filled = { ...newQuestion(), content: "2 + 2 = ?", options: [{ key: "A", text: "3", is_correct: false }, { key: "B", text: "4", is_correct: true }] };

  test("drops the untouched starter card, keeps real ones and fills an empty title", () => {
    const draft = { title: "", content: "", source_url: "", course_class_id: 1, questions: [newQuestion()] };
    expect(isBlankQuestion(draft.questions[0])).toBe(true);
    const merged = mergeImported(draft, [filled], "Đề ôn tập");
    expect(merged.questions).toEqual([filled]);
    expect(merged.title).toBe("Đề ôn tập");
    const again = mergeImported({ ...merged, title: "Tên của tôi" }, [filled], "Khác");
    expect(again.questions).toHaveLength(2);
    expect(again.title).toBe("Tên của tôi");
  });

  test("detects file kind by content and explains unsupported files", () => {
    jest.isolateModules(() => {
      jest.doMock("expo-document-picker", () => ({}));
      jest.doMock("expo-file-system", () => ({ File: class {} }));
      const { detectKind } = require("../src/features/questionbank/import/picker");
      expect(detectKind(new TextEncoder().encode("%PDF-1.7\n"))).toBe("pdf");
      expect(detectKind(new Uint8Array([0x50, 0x4b, 3, 4]), "x")).toBe("docx");
      expect(() => detectKind(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toThrow(/\.doc/);
      expect(() => detectKind(new TextEncoder().encode("hello"), "a.txt")).toThrow("Chỉ hỗ trợ file PDF hoặc DOCX.");
    });
  });
});
