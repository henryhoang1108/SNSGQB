import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { useAppTheme } from "@/theme/useAppTheme";

/** Progress card shown while the AI refinement request is running (it can take minutes). */
export function AiWaiting() {
  const { colors: c } = useAppTheme();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => { const t = setInterval(() => setSeconds(v => v + 1), 1000); return () => clearInterval(t); }, []);
  const step = seconds < 15 ? "AI đang đọc câu hỏi và yêu cầu của bạn…" : seconds < 45 ? "AI đang viết lại đề, phương án và giải thích…" : "Đang kiểm định độ chính xác (BTProp)…";
  return <View style={{ gap: 10, padding: 16, borderRadius: 16, backgroundColor: c.primarySoft }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <ActivityIndicator color={c.primaryDark} />
      <Text style={{ flex: 1, color: c.primaryDark, fontSize: 14, fontWeight: "700" }}>{step}</Text>
      <Text style={{ color: c.primaryDark, fontSize: 13, fontVariant: ["tabular-nums"] }}>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</Text>
    </View>
    <Text style={{ color: c.textSecondary, fontSize: 12, lineHeight: 18 }}>Thường mất 30 giây đến 2 phút. Bạn cứ giữ màn hình này, không cần gửi lại.</Text>
  </View>;
}
