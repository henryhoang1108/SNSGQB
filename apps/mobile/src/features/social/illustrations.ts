import type { Post } from "./model";
// Display-only examples, never inserted into a live query or assigned backend IDs.
export const illustrativePosts: readonly Post[] = [
  { author: { full_name: "Bạn học A · Minh họa" }, content: "[Bài viết hư cấu] Mình đang ôn cấu trúc dữ liệu. Với bài tìm đường đi ngắn nhất trên đồ thị không trọng số, mọi người thường chọn BFS hay DFS? Mình muốn hiểu thêm cách chọn thuật toán." },
  { author: { full_name: "Nhóm ôn tập · Minh họa" }, content: "[Bài viết hư cấu] Gợi ý ôn tập cơ sở dữ liệu: phân biệt khóa chính và khóa ngoại, thử viết JOIN trên hai bảng nhỏ, rồi tự giải thích kết quả trước khi chạy truy vấn." },
  { author: { full_name: "Bạn học B · Minh họa" }, content: "[Bài viết hư cấu] Có ai có cách kiểm tra nhanh lỗi lệch một phần tử khi dùng vòng lặp không? Mình thường thử ba trường hợp: mảng rỗng, một phần tử và hai phần tử." },
];
export type IllustrationFilter = "ALL" | "QUESTION" | "POST" | "DISCUSSION";
export const illustrationFilters: { value: IllustrationFilter; label: string }[] = [
  { value: "ALL", label: "Tất cả" }, { value: "QUESTION", label: "Câu hỏi" },
  { value: "POST", label: "Bài viết" }, { value: "DISCUSSION", label: "Thảo luận" },
];
const categories: IllustrationFilter[] = ["QUESTION", "POST", "DISCUSSION"];
/** Local display filter only; does not claim an Activity Feed API filter. */
export function filterIllustrations(filter: IllustrationFilter) {
  return illustrativePosts.filter((_post, index) => filter === "ALL" || categories[index] === filter);
}
