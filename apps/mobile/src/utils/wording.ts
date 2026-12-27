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
  if (!text || !/hiên/.test(text)) return text;
  return RULES.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text);
}
