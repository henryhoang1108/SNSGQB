import Constants from "expo-constants";
import type { FeedPage } from "@/features/feed/presentation";

export const DEMO_MODE = Constants.expoConfig?.extra?.demoMode === true;
export const demoUser = {
  userId: 1, fullName: "Sinh viên Demo", username: "demo", role: "STUDENT" as const,
};

export function getDemoFeed(): FeedPage {
  return {
    items: [
      { feed_id: 1, action_type: "CREATED_POST", actor: { full_name: "Minh Anh" },
        content: { text: "Chào mừng bạn đến với SQB! Cùng chia sẻ kiến thức và luyện tập mỗi ngày nhé." } },
      { feed_id: 2, action_type: "CREATED_POST", actor: { full_name: "Nhóm học tập" },
        content: { text: "Hôm nay bạn muốn ôn môn nào? Mở tab Câu hỏi để khám phá giao diện ngân hàng câu hỏi." } },
      { feed_id: 3, action_type: "EARNED_BADGE", actor: { full_name: "Sinh viên Demo" },
        content: { text: "Một khởi đầu mới trên hành trình học tập. Đây là dữ liệu mẫu để bạn xem thử giao diện." } },
    ],
    pagination: { has_next: false, has_prev: false },
  };
}
