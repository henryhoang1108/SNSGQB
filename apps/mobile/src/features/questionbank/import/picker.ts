import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { extractDocxLines } from "./docx";
import { extractPdfLines } from "./pdf";
import { parseQuestions, type ImportResult } from "./parse";

export const IMPORT_MAX_BYTES = 15 * 1024 * 1024;
const PDF = "application/pdf";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export type PickedImport = ImportResult & { fileName: string; kind: "pdf" | "docx" };

/** Detect by content, not by the name: files shared from chat apps often lose their extension. */
export function detectKind(bytes: Uint8Array, name = ""): "pdf" | "docx" {
  const head = String.fromCharCode(...bytes.subarray(0, 1024));
  if (head.includes("%PDF-")) return "pdf";
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return "docx";
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error("File .doc (Word 97-2003) chưa được hỗ trợ. Hãy mở bằng Word và lưu lại dưới dạng .docx.");
  throw new Error(/\.(pdf|docx)$/i.test(name) ? "File bị hỏng hoặc không đọc được." : "Chỉ hỗ trợ file PDF hoặc DOCX.");
}

export function importFromBytes(bytes: Uint8Array, fileName: string): PickedImport {
  const kind = detectKind(bytes, fileName);
  const lines = kind === "pdf" ? extractPdfLines(bytes) : extractDocxLines(bytes);
  if (!lines.some(line => line.text.trim())) {
    throw new Error(kind === "pdf" ? "Không đọc được chữ trong PDF. File có thể là ảnh scan — hãy dùng file DOCX hoặc PDF xuất từ Word." : "File không có nội dung.");
  }
  const result = parseQuestions(lines, { wrapped: kind === "pdf" });
  if (!result.questions.length) throw new Error("Không tìm thấy câu hỏi nào. Mỗi câu nên bắt đầu bằng \"Câu 1.\" và phương án bằng \"A.\", \"B.\"…");
  return { ...result, fileName, kind };
}

/** Returns null when the user cancels the picker. */
export async function pickQuestionFile(): Promise<PickedImport | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: [PDF, DOCX], copyToCacheDirectory: true, multiple: false });
  const asset = picked.canceled ? undefined : picked.assets?.[0];
  if (!asset) return null;
  if (asset.size != null && asset.size > IMPORT_MAX_BYTES) throw new Error("File lớn hơn 15 MB. Hãy tách thành nhiều file nhỏ hơn.");
  const bytes = new Uint8Array(await new File(asset.uri).arrayBuffer());
  if (bytes.length > IMPORT_MAX_BYTES) throw new Error("File lớn hơn 15 MB. Hãy tách thành nhiều file nhỏ hơn.");
  // Parsing is synchronous; yield once so the "Đang đọc file" state can render first.
  await new Promise(resolve => setTimeout(resolve, 0));
  return importFromBytes(bytes, asset.name ?? "");
}
