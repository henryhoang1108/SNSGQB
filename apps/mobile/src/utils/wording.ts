/**
 * Server-written text (system posts, notifications, error messages) still says "phiên". The app
 * never uses that word, so it is rewritten to the app's own terms before it is shown.
 * "phiên bản" (version) is a different word and is kept.
 */
const RULES: [RegExp, string][] = [
  [/Phiên đăng nhập đã hết hạn/g, "Bạn đã bị đăng xuất"],
  [/phiên đăng nhập đã hết hạn/g, "bạn đã bị đăng xuất"],
  [/Phiên đăng nhập/g, "Đăng nhập"],
  [/phiên đăng nhập/g, "đăng nhập"],
  [/Phiên đề xuất( câu hỏi)?/g, "Đề xuất$1"],
  [/phiên đề xuất( câu hỏi)?/g, "đề xuất$1"],
  [/Phiên luyện tập/g, "Bộ câu hỏi"],
  [/phiên luyện tập/g, "bộ câu hỏi"],
  [/Phiên(?! bản)/g, "Lượt"],
  [/phiên(?! bản)/g, "lượt"],
];
export function plainWording(text: string): string;
export function plainWording(text: string | null | undefined): string | null | undefined;
export function plainWording(text: string | null | undefined) {
  if (!text) return text;
  const sized = plainSizeError(text);
  if (!/hiên/.test(sized)) return sized;
  return RULES.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), sized);
}

/**
 * The server's size error names the stored file and an internal purpose code:
 * "Tệp 'v1004….mp4' vượt quá dung lượng tối đa cho phép (5.0 MB) đối với mục đích CHAT".
 * Keep only what the person needs: the file is too heavy, and the limit.
 */
function plainSizeError(text: string) {
  return text.replace(/Tệp\s+'[^']*'\s+vượt quá dung lượng tối đa cho phép\s*\(([\d.,]+)\s*MB\)(?:\s*đối với mục đích\s+[A-Z_]+)?\.?/g,
    (_match, size: string) => `Tệp quá nặng. Mỗi tệp được gửi tối đa ${Number(size.replace(",", ".")).toString()} MB, hãy chọn tệp nhỏ hơn.`);
}
