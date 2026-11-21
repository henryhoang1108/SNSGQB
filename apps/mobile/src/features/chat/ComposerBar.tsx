import type { RefObject } from "react";
import { Alert, Platform, ScrollView, Text, TextInput, View, type TextInputInstance } from "react-native";
import { AppButton, Feedback } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import type { Message } from "./model";
import type { useRoomComposer } from "./useRoomComposer";

export function ComposerBar({ composer, active, canSend, reply, replyUnavailable, inputRef, onChange, onBlur, onSend }: {
  composer: ReturnType<typeof useRoomComposer>; active: boolean; canSend: boolean; reply?: Message; replyUnavailable: boolean;
  inputRef: RefObject<TextInputInstance | null>; onChange: (text: string) => void; onBlur: () => void; onSend: () => void;
}) {
  const { colors: c, mode } = useAppTheme(); const locked = composer.busy || composer.uncertain;
  const chooseAttachment = () => {
    if (!active || locked || composer.attachments.length >= 10) return;
    Alert.alert("Đính kèm", undefined, [
      { text: "Ảnh từ thư viện", onPress: () => { void composer.attach("IMAGE"); } },
      { text: "Chọn video", onPress: () => { void composer.attach("VIDEO"); } },
      { text: "Chọn GIF", onPress: () => { void composer.attach("GIF"); } },
      ...(Platform.OS === "ios" ? [{ text: "Hủy", style: "cancel" as const }] : []),
    ], { cancelable: true });
  };
  const progress = composer.uploadProgress;
  const progressLabel = progress?.step === "upload" ? `Đang tải tệp ${progress.completed + 1}/${progress.total}…`
    : progress?.step === "verify" ? "Đang xác minh tệp…" : "Đang chuẩn bị tải lên…";
  return <View style={{ paddingHorizontal: 10, paddingTop: 8, paddingBottom: 6, gap: 8, borderTopWidth: 0.5, borderTopColor: c.divider, backgroundColor: c.surface }}>
    {composer.replyId != null && <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderLeftWidth: 3, borderLeftColor: c.primary, paddingLeft: 10 }}>
      <View style={{ flex: 1, gap: 2 }}><Text style={{ fontSize: 12, color: c.primaryDark, fontWeight: "600" }}>Trả lời {reply?.sender_name ?? "tin nhắn"}</Text>
        <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 18, color: c.textMuted }}>{replyUnavailable ? "Tin gốc không còn khả dụng" : reply?.content || "Tệp đính kèm"}</Text>
      </View><AppButton compact iconOnly icon="close" title="Bỏ trả lời" variant="ghost" disabled={locked} onPress={() => composer.reply(null)} />
    </View>}
    {!!composer.attachments.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
      {composer.attachments.map((file, index) => <View key={`${file.url}:${index}`} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 10, maxWidth: 210, borderRadius: 10, backgroundColor: c.surfaceMuted }}>
        <Icon name={file.kind === "VIDEO" ? "play" : "image"} size={17} color={c.primaryDark} /><Text numberOfLines={1} style={{ flexShrink: 1, color: c.textPrimary, fontSize: 12 }}>{file.name}</Text>
        <AppButton compact iconOnly icon="close" title={`Bỏ tệp ${index + 1}`} variant="ghost" disabled={locked} onPress={() => composer.remove(index)} />
      </View>)}
    </ScrollView>}
    {composer.uploading && progress && <Text accessibilityLiveRegion="polite" style={{ color: c.textMuted }}>{progressLabel}</Text>}
    {composer.uploadFailed && <AppButton compact title="Bỏ tệp tải lỗi" variant="ghost" disabled={locked} onPress={composer.discardFailedUpload} />}
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
      <AppButton compact iconOnly icon="attachment" title="Đính kèm ảnh hoặc tệp" variant="ghost" loading={composer.uploading} disabled={!active || locked || composer.attachments.length >= 10} onPress={chooseAttachment} />
      <View style={{ flex: 1, borderRadius: 18, backgroundColor: c.surfaceMuted, borderWidth: 0.5, borderColor: c.border }}>
        <TextInput ref={inputRef} accessibilityLabel="Soạn tin nhắn" placeholder="Tin nhắn…" placeholderTextColor={c.textMuted} keyboardAppearance={mode}
          selectionColor={c.primary} multiline scrollEnabled value={composer.draft} editable={active && !locked} onChangeText={onChange} onBlur={onBlur}
          style={{ minHeight: 46, maxHeight: 120, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12, fontSize: 15, lineHeight: 21, color: c.textPrimary }} />
      </View>
      <AppButton compact iconOnly icon="send" title="Gửi tin nhắn" loading={composer.busy && !composer.uploading} disabled={!canSend || locked || composer.uploadFailed || replyUnavailable || (!composer.draft.trim() && !composer.attachments.length)} onPress={onSend} />
    </View>
    {composer.uncertain && <AppButton compact icon="refresh" title="Kiểm tra trạng thái gửi" variant="ghost" loading={composer.busy} disabled={!active || composer.busy} onPress={() => { void composer.check(); }} />}
    <Feedback tone="error" message={composer.error} />
  </View>;
}
