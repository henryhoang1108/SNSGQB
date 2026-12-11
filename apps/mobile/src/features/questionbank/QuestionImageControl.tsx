import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { AppButton, Feedback } from "@/components/ui";
import { SocialImage } from "@/features/social/components";
import { pickAndUploadQuestionImage, type ImageSource } from "@/features/social/media";
import { questionBankScope } from "./selection.store";
import { useAuthStore } from "@/store/auth.store";
import { errorMessage } from "@/utils/errors";
import { confirmAction } from "@/utils/confirm";
export function QuestionImageControl({ disabled, urls, optionNumber, mediaId, onChange, onBusyChange }: {
  disabled: boolean; urls: string[]; optionNumber?: number; mediaId?: number;
  onChange: (urls: string[]) => void; onBusyChange?: (busy: boolean) => void;
}) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null); const lock = useRef(false); const controller = useRef<AbortController | null>(null);
  useEffect(() => { const owner = questionBankScope(); const auth = useAuthStore.subscribe(() => { if (owner !== questionBankScope()) controller.current?.abort(); }); return () => { auth(); controller.current?.abort(); }; }, []);
  const add = (source: ImageSource) => {
    const owner = questionBankScope(); if (!owner || disabled || lock.current) return;
    lock.current = true; setBusy(true); setError(null); onBusyChange?.(true); const abort = new AbortController(); controller.current = abort;
    void pickAndUploadQuestionImage(owner, abort.signal, source).then(image => { if (image?.url && owner === questionBankScope() && !abort.signal.aborted) onChange([...urls, image.url]); }).catch(e => { if (owner === questionBankScope()) setError(errorMessage(e)); }).finally(() => { lock.current = false; setBusy(false); onBusyChange?.(false); });
  };
  const target = optionNumber == null ? "câu hỏi" : `phương án ${optionNumber}`;
  return <View style={{ gap: 10 }}>{urls.map((url, i) => <View key={`${url}:${i}`} style={{ gap: 5 }}><SocialImage uri={url} /><AppButton compact icon="close" title={optionNumber == null ? `Gỡ ảnh câu hỏi ${i + 1}` : `Gỡ ảnh ${target}`} variant="ghost" disabled={disabled || busy} onPress={() => confirmAction("Gỡ ảnh?", "Ảnh sẽ bị gỡ khỏi " + target + ".", "Gỡ ảnh", () => onChange(urls.filter((_, j) => i !== j)))} /></View>)}
    {!urls.length && mediaId != null && <AppButton title={`Gỡ ảnh ${target}`} compact variant="ghost" disabled={disabled || busy} onPress={() => confirmAction("Gỡ ảnh?", "Ảnh sẽ bị gỡ khỏi " + target + ".", "Gỡ ảnh", () => onChange([]))} />}
    {(optionNumber == null || (!urls.length && mediaId == null)) && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><AppButton compact icon="image" title={`Ảnh ${target}`} variant="secondary" loading={busy} disabled={disabled || busy} onPress={() => add("library")} /><AppButton compact icon="camera" title={`Chụp ảnh ${target}`} variant="ghost" disabled={disabled || busy} onPress={() => add("camera")} /></View>}
    <Feedback tone="error" message={error} />
  </View>;
}
