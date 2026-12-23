import { Stack } from "expo-router";
import { helpHeader } from "@/features/help/HelpButton";
import { ProtectedLayout } from "@/components/Access";
import { useAppTheme } from "@/theme/useAppTheme";
import { useStackMotionOptions } from "@/navigation/motion";

export default function QuestionBankLayout() {
  const { colors: c } = useAppTheme();
  const motion = useStackMotionOptions();
  return <ProtectedLayout><Stack screenOptions={{ ...motion, headerStyle: { backgroundColor: c.surface }, headerTintColor: c.textPrimary,
    headerShadowVisible: false, headerTitleStyle: { fontSize: 16, fontWeight: "600" }, contentStyle: { backgroundColor: c.background } }}>
    <Stack.Screen name="index" options={{ headerShown: false }} />
    <Stack.Screen name="subject" options={{ title: "Thông tin môn học" }} />
    <Stack.Screen name="manage-topics" options={{ title: "Quản lý chủ đề" }} />
    <Stack.Screen name="classes" options={{ title: "Lớp học phần của tôi" }} />
    <Stack.Screen name="course-classes" options={{ headerShown: false }} />
    <Stack.Screen name="selected" options={{ title: "Lớp học phần đã chọn" }} />
    <Stack.Screen name="propose" options={{ title: "Đề xuất câu hỏi", gestureEnabled: false, ...helpHeader("proposal") }} />
    <Stack.Screen name="import" options={{ title: "Nhập câu hỏi từ file", gestureEnabled: false, ...helpHeader("import") }} />
    <Stack.Screen name="submissions" options={{ title: "Đề xuất của tôi", ...helpHeader("proposal") }} />
    <Stack.Screen name="submission" options={{ title: "Chi tiết đề xuất" }} />
    <Stack.Screen name="submission-edit" options={{ title: "Chỉnh sửa đề xuất", gestureEnabled: false, ...helpHeader("proposal") }} />
    <Stack.Screen name="review" options={{ title: "Giảng viên xét duyệt", ...helpHeader("review") }} />
    <Stack.Screen name="review-detail" options={{ title: "Duyệt phiên đề xuất", ...helpHeader("review") }} />
    <Stack.Screen name="practice" options={{ title: "Luyện tập câu hỏi", ...helpHeader("practice") }} />
    <Stack.Screen name="practice-session" options={{ title: "Câu hỏi luyện tập", ...helpHeader("practice") }} />
    <Stack.Screen name="exams" options={{ title: "Đề thi của tôi", ...helpHeader("exams") }} />
    <Stack.Screen name="exam-generate" options={{ title: "Tạo đề thi", ...helpHeader("exams") }} />
    <Stack.Screen name="exam-detail" options={{ title: "Chi tiết đề thi" }} />
  </Stack></ProtectedLayout>;
}
