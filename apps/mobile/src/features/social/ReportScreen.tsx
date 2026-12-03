import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ApiError } from "@/api/client";
import { AppButton, AppCard, AppTextInput, Feedback, ScreenContainer } from "@/components/ui";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useSocialOwner } from "./queries";
import { reportPost } from "./report";
import { socialError } from "./service";
export default function ReportScreen() {
  const id = routeId(useLocalSearchParams<{ postId?: string }>().postId); const owner = useSocialOwner();
  return <ScreenContainer>{owner && id != null ? <ReportForm key={`${owner}:${id}`} owner={owner} postId={id} /> : <Feedback tone="info" message="Cần phiên đăng nhập và ID bài viết hợp lệ." />}</ScreenContainer>;
}
export function ReportForm({ owner, postId: id, embedded = false }: { owner: string; postId: number; embedded?: boolean }) {
  const { colors: c } = useAppTheme();
  const offline = useNetworkStore(state => state.online) === false;
  const [type, setType] = useState<"HARASSMENT" | "HATE_STATEMENT" | "SPAM" | "OTHER">("SPAM"); const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [result, setResult] = useState<{ status: "sent" | "retryable" | "uncertain"; text: string } | null>(null);
  const locked = busy || result?.status === "sent" || result?.status === "uncertain";

  async function submit() {
    if (offline || locked || lock.current || owner !== questionBankScope()) return;
    lock.current = true;
    setBusy(true);
    setResult(null);
    try {
      await reportPost(owner, { target_type: "POST", target_id: id, violation_type: type, description });
      if (owner === questionBankScope()) setResult({ status: "sent", text: "Đã tiếp nhận báo cáo." });
    } catch (error) {
      if (owner !== questionBankScope()) return;
      if (error instanceof ApiError && error.code === "UNCERTAIN") {
        setResult({ status: "uncertain", text: error.message });
      } else {
        const text = error instanceof ApiError && ["NETWORK", "TIMEOUT", "CANCELLED"].includes(error.code)
          ? "Chưa gửi báo cáo. Kiểm tra kết nối rồi thử lại."
          : socialError(error);
        setResult({ status: "retryable", text });
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <AppCard>{!embedded && <Text style={{ color: c.textPrimary, fontSize: 22, fontWeight: "700" }}>Báo cáo bài viết</Text>}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{([{ value: "SPAM", title: "Spam" }, { value: "HARASSMENT", title: "Quấy rối" }, { value: "HATE_STATEMENT", title: "Ngôn từ thù ghét" }, { value: "OTHER", title: "Khác" }] as const).map(item => <AppButton key={item.value} compact selected={type === item.value} title={item.title} variant={type === item.value ? "primary" : "secondary"} disabled={locked} onPress={() => setType(item.value)} />)}</View>
    <AppTextInput label="Mô tả (tối đa 500 ký tự)" multiline value={description} maxLength={500} editable={!locked} onChangeText={setDescription} />
    {offline && !locked && <Feedback tone="info" message="Kết nối mạng để gửi báo cáo. Bạn vẫn có thể điền nội dung." />}
    <AppButton icon="send" title={result?.status === "retryable" ? "Thử gửi lại" : "Gửi báo cáo"} loading={busy} disabled={offline || locked} onPress={() => void submit()} />
    <Feedback tone={result?.status === "sent" ? "success" : "error"} message={result?.text ?? null} />
  </AppCard>;
}
