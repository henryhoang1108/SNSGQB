/**
 * Enum hằng số lấy đúng theo openapi.json.
 * Khi spec đổi, sửa ở đây — không khai báo lại trong component.
 */

export const ROLES = ["ADMIN", "LECTURER", "STUDENT"] as const;
export type Role = (typeof ROLES)[number];

export const PLATFORMS = ["IOS", "ANDROID", "DESKTOP", "WEB"] as const;
export type Platform = (typeof PLATFORMS)[number];

/** Spec có 3 cảm xúc; enum trong spec bị lặp đôi nên lọc thủ công ở đây. */
export const REACTIONS = ["LIKE", "LOVE", "WOW"] as const;
export type ReactionType = (typeof REACTIONS)[number];

export const POST_VISIBILITIES = ["PUBLIC", "ONLY_ME", "FRIENDS"] as const;
export type PostVisibility = (typeof POST_VISIBILITIES)[number];

export const MEDIA_PURPOSES = [
  "AVATAR",
  "COVER",
  "QUESTION",
  "POST",
  "COMMENT",
  "CHAT",
  "DOCUMENT",
] as const;
export type MediaPurpose = (typeof MEDIA_PURPOSES)[number];

export const MESSAGE_TYPES = ["TEXT", "IMAGE", "FILE"] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

/** Mã phản hồi — thành công là "0000" theo spec. */
export const API_SUCCESS_CODE = "0000";

/** Giới hạn nghiệp vụ. */
export const LIMITS = {
  postContentWords: 500,
  commentWords: 500,
  mediaMaxSizeBytes: 4 * 1024 * 1024,
  postMaxImages: 4,
  presignMaxFiles: 10,
  defaultPageSize: 20,
} as const;

/** Loại nội dung hiển thị trong bảng tin. */
export const CONTENT_TYPES = {
  socialPost: "SOCIAL_POST",
  learningVideo: "LEARNING_VIDEO",
  questionApprovedNotification: "QUESTION_APPROVED_NOTIFICATION",
  leaderboardHonor: "LEADERBOARD_HONOR",
} as const;
