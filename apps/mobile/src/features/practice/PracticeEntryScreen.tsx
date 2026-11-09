import { useState } from "react";
import { router } from "expo-router";
import { AppButton, AppTextInput, Feedback, ScreenContainer } from "@/components/ui";
import { DemoNotice } from "@/features/questionbank/components";
import { routeId } from "@/features/questionbank/model";
import { DEMO_MODE } from "@/demo";
import { DEMO_PRACTICE_SESSION } from "./demo";
export default function PracticeEntryScreen() {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | undefined>();
  return <ScreenContainer><DemoNotice />
    <Feedback tone="info" message="Chưa có danh mục phiên luyện tập công khai trong API. Nhập ID phiên được giảng viên/người quản lý cung cấp; server sẽ kiểm tra quyền. Không phải mọi phiên đã gửi đều có thể luyện tập." />
    {DEMO_MODE ? <AppButton title="Mở câu hỏi minh họa" onPress={() => router.push({ pathname: "/question/practice-session", params: { sessionId: String(DEMO_PRACTICE_SESSION) } })} /> : <>
      <AppTextInput label="ID phiên được cung cấp" keyboardType="number-pad" value={value} error={error} onChangeText={text => { setValue(text); setError(undefined); }} />
      <AppButton title="Kiểm tra và mở phiên" onPress={() => { const id = routeId(value.trim()); if (id == null) { setError("Nhập ID nguyên dương hợp lệ"); return; } router.push({ pathname: "/question/practice-session", params: { sessionId: String(id) } }); }} />
    </>}
  </ScreenContainer>;
}
