/**
 * Màu sắc tập trung — KHÔNG hard-code tên màu ở bất kỳ component nào.
 * Dùng mã HEX theo quy ước của dự án.
 */
export const colors = {
  // Brand
  primary: "#1E6FDF",
  primaryDark: "#1453B8",
  primarySoft: "#E8F1FD",

  // Nền & bề mặt
  background: "#F5F7FA",
  surface: "#FFFFFF",
  surfaceMuted: "#EEF2F7",
  border: "#DCE3EC",

  // Chữ
  textPrimary: "#111827",
  textSecondary: "#4B5563",
  textMuted: "#9CA3AF",
  textOnPrimary: "#FFFFFF",

  // Trạng thái
  success: "#16A34A",
  warning: "#D97706",
  danger: "#DC2626",
  info: "#0EA5E9",

  // Tương tác
  like: "#E0245E",
  love: "#F43F5E",
  wow: "#F59E0B",

  // Lớp phủ
  overlay: "rgba(17, 24, 39, 0.45)",
  skeleton: "#E5E7EB",
} as const;

export type AppColors = typeof colors;
