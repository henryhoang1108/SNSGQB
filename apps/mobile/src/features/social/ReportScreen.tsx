import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AppButton, AppCard, AppTextInput, Feedback, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useSocialOwner } from "./queries";
import { reportPost, reportSchema } from "./report";
import { socialError } from "./service";
export default function ReportScreen() {
  const id = routeId(useLocalSearchParams<{ postId?: string }>().postId); const owner = useSocialOwner();
  return <ScreenContainer>{owner && id != null ? <ReportForm key={`${owner}:${id}`} owner={owner} postId={id} /> : <Feedback tone="info" message="Cần phiên đăng nhập và ID bài viết hợp lệ." />}</ScreenContainer>;
}
export function ReportForm({ owner, postId: id, embedded = false }: { owner: string; postId: number; embedded?: boolean }) {
  const { colors: c } = useAppTheme();
  const [type, setType] = useState<"HARASSMENT" | "HATE_STATEMENT" | "SPAM" | "OTHER">("SPAM"); const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false); const lock = useRef(false); const [result, setResult] = useState<{ owner: string; error: boolean; text: string } | null>(null);
  return <AppCard>{!embedded && <Text style={{ color: c.textPrimary, fontSize: 22, fontWeight: "700" }}>Báo cáo bài viết</Text>}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{([{ value: "SPAM", title: "Spam" }, { value: "HARASSMENT", title: "Quấy rối" }, { value: "HATE_STATEMENT", title: "Ngôn từ thù ghét" }, { value: "OTHER", title: "Khác" }] as const).map(item => <AppButton key={item.value} compact selected={type === item.value} title={item.title} variant={type === item.value ? "primary" : "secondary"} disabled={busy} onPress={() => setType(item.value)} />)}</View>
    <AppTextInput label="Mô tả (tối đa 500 ký tự)" multiline value={description} maxLength={500} editable={!busy} onChangeText={setDescription} />
    <AppButton icon="send" title="Gửi báo cáo" loading={busy} disabled={!owner || id == null || busy || !!result && result.owner === owner} onPress={() => {
      if (!owner || id == null || lock.current || result?.owner === owner) return; lock.current = true; setBusy(true);
      const body = reportSchema.parse({ target_type: "POST", target_id: id, violation_type: type, description });
      void reportPost(owner, body).then(() => { if (owner === questionBankScope()) setResult({ owner, error: false, text: "Backend đã tiếp nhận báo cáo." }); }).catch(e => { if (owner === questionBankScope()) setResult({ owner, error: true, text: `${socialError(e)} Không gửi lại ngay để tránh trùng báo cáo.` }); }).finally(() => { lock.current = false; setBusy(false); });
    }} />
    <Feedback tone={result?.error ? "error" : "success"} message={result?.owner === owner ? result.text : null} />
  </AppCard>;
}
