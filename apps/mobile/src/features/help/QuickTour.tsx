import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Icon, type IconName } from "@/components/design";
import { AppButton } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { usePrefsStore } from "@/store/prefs.store";
import { useAuthStore } from "@/store/auth.store";

type Step = { icon: IconName; title: string; body: string };
const steps = (lecturer: boolean): Step[] => [
  { icon: "home", title: "Chào mừng đến với SQB", body: "Thanh dưới cùng có Trang chủ (bảng tin), Câu hỏi (ngân hàng câu hỏi), Tin nhắn và Cá nhân." + (lecturer ? " Bạn có thêm mục Đề thi." : "") },
  lecturer
    ? { icon: "check", title: "Duyệt câu hỏi của sinh viên", body: "Tab Câu hỏi → Xét duyệt: duyệt cả đề xuất hoặc từng câu, nhờ AI tinh chỉnh câu chưa rõ, rồi Hoàn tất xét duyệt." }
    : { icon: "book", title: "Luyện tập và đề xuất câu hỏi", body: "Tab Câu hỏi → Kho luyện tập để làm bài. Chọn lớp học phần → Đề xuất để gửi câu hỏi cho giảng viên, có thể nhập từ file PDF hoặc DOCX." },
  { icon: "refresh", title: "Lỡ tay cũng không sao", body: "Sau khi xóa bài, bình luận, thu hồi tin nhắn hay xóa câu hỏi trong bản nháp, bấm Hoàn tác trong 5 giây hoặc lắc máy; bấm Làm lại nếu đổi ý. Giữ lâu tin nhắn hay nút Thích để có thêm lựa chọn." },
  { icon: "globe", title: "Mất kết nối vẫn dùng được", body: "Bạn vẫn xem được nội dung đã tải, soạn bài, bình luận, nhắn tin. App tự gửi khi có mạng lại. Cần giúp đỡ? Lắc máy hoặc vào Cài đặt → Trợ giúp." },
];

/** Four short cards shown once after the first sign-in on this device; can be reopened from Settings. */
export function QuickTour() {
  const { colors: c } = useAppTheme();
  const { hydrated, tourSeen, tourOpen, finishTour } = usePrefsStore();
  const lecturer = useAuthStore(s => s.user?.role) === "LECTURER";
  const [index, setIndex] = useState(0);
  const visible = hydrated && (tourOpen || !tourSeen);
  if (!visible) return null;
  const list = steps(lecturer);
  const step = list[Math.min(index, list.length - 1)]!;
  const last = index >= list.length - 1;
  const close = () => { setIndex(0); void finishTour(); };
  return <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
    <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "center", padding: 24 }}>
      <View accessibilityViewIsModal style={{ backgroundColor: c.surface, borderRadius: 26, padding: 22, gap: 16 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: c.textMuted, fontSize: 13, fontWeight: "600" }}>Hướng dẫn nhanh · {index + 1}/{list.length}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Bỏ qua hướng dẫn" hitSlop={10} onPress={close}><Text style={{ color: c.textMuted, fontSize: 14, fontWeight: "600" }}>Bỏ qua</Text></Pressable>
        </View>
        <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" }}><Icon name={step.icon} size={30} color={c.primaryDark} /></View>
        <View style={{ gap: 8 }}>
          <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 20, fontWeight: "800" }}>{step.title}</Text>
          <Text style={{ color: c.textSecondary, fontSize: 15, lineHeight: 22 }}>{step.body}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 6, justifyContent: "center" }}>
          {list.map((_, i) => <View key={i} style={{ width: i === index ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === index ? c.primary : c.divider }} />)}
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {index > 0 && <View style={{ flex: 1 }}><AppButton title="Quay lại" variant="ghost" onPress={() => setIndex(index - 1)} /></View>}
          <View style={{ flex: 1 }}><AppButton title={last ? "Bắt đầu" : "Tiếp"} onPress={() => last ? close() : setIndex(index + 1)} /></View>
        </View>
        {last && <Pressable accessibilityRole="button" onPress={() => { close(); router.push("/help"); }} style={{ alignSelf: "center" }}>
          <Text style={{ color: c.primaryDark, fontSize: 14, fontWeight: "700" }}>Xem toàn bộ trợ giúp</Text>
        </Pressable>}
      </View>
    </View>
  </Modal>;
}
