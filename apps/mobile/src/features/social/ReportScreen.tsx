import { errorMessage } from "@/utils/errors";
import { showToast } from "@/components/Toast";
import { useRef, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ApiError } from "@/api/client";
import { AppButton, AppCard, AppTextInput, Feedback, ScreenContainer } from "@/components/ui";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useSocialOwner } from "./queries";
import { evidenceProblem, reportPost, uploadEvidence, type EvidenceImage } from "./report";
import * as ImagePicker from "expo-image-picker";
import { Icon } from "@/components/design";
import { socialError } from "./service";
export type ReportTargetType = "POST" | "COMMENT" | "USER";
const targetTitles: Record<ReportTargetType, string> = { POST: "Báo cáo bài viết", COMMENT: "Báo cáo bình luận", USER: "Báo cáo tài khoản" };
export default function ReportScreen() {
  const params = useLocalSearchParams<{ postId?: string; targetType?: string; targetId?: string; authorId?: string }>();
  const type: ReportTargetType | null = params.targetType == null ? "POST" : params.targetType === "POST" || params.targetType === "COMMENT" || params.targetType === "USER" ? params.targetType : null;
  const id = routeId(params.targetId ?? params.postId); const authorId = routeId(params.authorId); const owner = useSocialOwner();
  return <ScreenContainer>{owner && id != null && type ? <ReportForm key={`${owner}:${type}:${id}`} owner={owner} postId={id} targetType={type} authorId={authorId} /> : <Feedback tone="info" message="Không tìm thấy nội dung cần báo cáo." />}</ScreenContainer>;
}
export function ReportForm({ owner, postId: id, embedded = false, targetType = "POST", authorId }: { owner: string; postId: number; embedded?: boolean; targetType?: ReportTargetType; authorId?: number | null }) {
  const { colors: c } = useAppTheme();
  const offline = useNetworkStore(state => state.online) === false;
  const [type, setType] = useState<"HARASSMENT" | "HATE_STATEMENT" | "SPAM" | "OTHER">("SPAM"); const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [evidence, setEvidence] = useState<EvidenceImage | null>(null);
  const [evidenceKey, setEvidenceKey] = useState<string | null>(null);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  async function pickEvidence() {
    setEvidenceError(null);
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, exif: false, base64: false });
    const asset = picked.canceled ? undefined : picked.assets[0];
    if (!asset) return;
    const image = { uri: asset.uri, mimeType: asset.mimeType, fileSize: asset.fileSize };
    const problem = evidenceProblem(image);
    if (problem) { setEvidenceError(problem); return; }
    setEvidence(image); setEvidenceKey(null);
  }
  const lock = useRef(false);
  const [result, setResult] = useState<{ status: "sent" | "retryable" | "uncertain"; text: string } | null>(null);
  const locked = busy || result?.status === "sent" || result?.status === "uncertain";

  async function submit() {
    if (offline || locked || lock.current || owner !== questionBankScope()) return;
    lock.current = true;
    setBusy(true);
    setResult(null);
    try {
      let key = evidenceKey;
      if (evidence && !key) { key = await uploadEvidence(owner, evidence); setEvidenceKey(key); }
      await reportPost(owner, { target_type: targetType, target_id: id, violation_type: type, description, ...(key ? { evidence_keys: [key] } : {}) }, authorId);
      if (owner === questionBankScope()) { setResult({ status: "sent", text: "Đã tiếp nhận báo cáo." }); showToast("Đã gửi báo cáo. Cảm ơn bạn!"); }
    } catch (error) {
      if (owner !== questionBankScope()) return;
      if (error instanceof ApiError && error.code === "UNCERTAIN") {
        setResult({ status: "uncertain", text: errorMessage(error, "Chưa rõ báo cáo đã được gửi hay chưa. Hãy kiểm tra lại sau.") });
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

  return <AppCard>{!embedded && <Text style={{ color: c.textPrimary, fontSize: 22, fontWeight: "700" }}>{targetTitles[targetType]}</Text>}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{([{ value: "SPAM", title: "Tin rác" }, { value: "HARASSMENT", title: "Quấy rối" }, { value: "HATE_STATEMENT", title: "Ngôn từ thù ghét" }, { value: "OTHER", title: "Khác" }] as const).map(item => <AppButton key={item.value} compact selected={type === item.value} title={item.title} variant={type === item.value ? "primary" : "secondary"} disabled={locked} onPress={() => setType(item.value)} />)}</View>
    <AppTextInput label="Mô tả (tối đa 500 ký tự)" multiline value={description} maxLength={500} editable={!locked} onChangeText={setDescription} />
    <View style={{ gap: 8 }}>
      <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "600" }}>Ảnh bằng chứng (tùy chọn, tối đa 1 ảnh · 5 MB)</Text>
      {evidence ? <View style={{ alignSelf: "flex-start" }}>
        <Image source={{ uri: evidence.uri }} accessibilityLabel="Ảnh bằng chứng đã chọn" style={{ width: 120, height: 120, borderRadius: 14, backgroundColor: c.surfaceMuted }} />
        {!locked && <Pressable accessibilityRole="button" accessibilityLabel="Gỡ ảnh bằng chứng" hitSlop={10} onPress={() => { setEvidence(null); setEvidenceKey(null); }}
          style={{ position: "absolute", top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" }}><Icon name="close" size={13} color="#fff" /></Pressable>}
      </View> : <AppButton compact icon="image" title="Thêm ảnh bằng chứng" variant="secondary" disabled={locked} style={{ alignSelf: "flex-start" }} onPress={() => void pickEvidence()} />}
      <Feedback tone="error" message={evidenceError} />
      <Text style={{ color: c.textMuted, fontSize: 11.5 }}>Ảnh chỉ quản trị viên xem được, không hiển thị công khai.</Text>
    </View>
    {offline && !locked && <Feedback tone="info" message="Không có kết nối mạng. Bạn vẫn có thể điền nội dung, có mạng thì gửi." />}
    <AppButton icon="send" title={result?.status === "retryable" ? "Thử gửi lại" : "Gửi báo cáo"} loading={busy} disabled={offline || locked} onPress={() => void submit()} />
    <Feedback tone={result?.status === "sent" ? "success" : "error"} message={result?.text ?? null} />
  </AppCard>;
}
