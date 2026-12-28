import { useNetworkStore } from "@/store/network.store";
import type { RefObject } from "react";
import { useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, Text, TextInput, View, type TextInputInstance } from "react-native";
import { haptics } from "@/utils/haptics";
import { AppButton, Feedback } from "@/components/ui";
import { Icon } from "@/components/design";
import { SocialSheet } from "@/features/social/SocialSheet";
import { useAppTheme } from "@/theme/useAppTheme";
import type { Message } from "./model";
import type { useRoomComposer } from "./useRoomComposer";
import type { ChatAttachment, ChatAttachmentPickKind, ChatPendingAttachment } from "./attachments";
import { useVideoThumbnail } from "@/features/social/video-thumbnail";
import { useDataSaver } from "@/store/data-saver.store";

export function ComposerBar({ composer, active, canSend, queueOffline = false, reply, replyUnavailable, inputRef, onChange, onBlur, onSend, onLike }: {
  composer: ReturnType<typeof useRoomComposer>; active: boolean; canSend: boolean; reply?: Message; replyUnavailable: boolean;
  /** Offline: text messages may still be "sent" into the outbox and go out when the network returns. */
  queueOffline?: boolean;
  inputRef: RefObject<TextInputInstance | null>; onChange: (text: string) => void; onBlur: () => void; onSend: () => void; onLike?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [pickSource, setPickSource] = useState<"other" | "gallery" | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuClosing, setMenuClosing] = useState(false);
  const pendingAttach = useRef<ChatAttachmentPickKind | null>(null);
  const { colors: c, mode } = useAppTheme(); const locked = composer.busy || composer.uncertain;
  const attachmentDisabled = !active || locked || composer.attachments.length >= 10;
  const chooseOtherAttachment = () => {
    if (attachmentDisabled) return;
    haptics.tap();
    pendingAttach.current = null;
    setMenuClosing(false);
    setMenuOpen(true);
  };
  const pickFromSheet = (kind: ChatAttachmentPickKind) => {
    if (menuClosing || pendingAttach.current) return;
    haptics.tap();
    pendingAttach.current = kind;
    setMenuClosing(true);
  };
  const closeMenu = () => {
    const action = pendingAttach.current;
    pendingAttach.current = null;
    setMenuOpen(false);
    setMenuClosing(false);
    if (action) {
      setPickSource("other");
      void composer.attach(action);
    }
  };
  const chooseGallery = () => {
    if (attachmentDisabled) return;
    haptics.tap();
    setPickSource("gallery");
    void composer.attach("MEDIA");
  };
  const progress = composer.uploadProgress;
  const progressLabel = progress?.step === "upload"
    ? `Đang tải ${progress.noun ?? "tệp"} ${progress.completed + 1}/${progress.total}…`
    : progress?.step === "verify" ? "Đang xác minh tệp…" : "Đang chuẩn bị tải lên…";
  const sendingMedia = !!composer.pendingOutgoing?.mediaUrls?.length;
  const visibleAttachments = sendingMedia ? [] : composer.attachments;
  const hasContent = !!composer.draft.trim() || !!visibleAttachments.length;
  const queueing = queueOffline && !composer.attachments.length;
  return <View style={{ paddingHorizontal: 6, paddingTop: 6, paddingBottom: 6, gap: 6, backgroundColor: c.surface }}>
    {composer.replyId != null && <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingBottom: 6, borderBottomWidth: 0.5, borderBottomColor: c.divider }}>
      <View style={{ flex: 1, gap: 2 }}><Text style={{ fontSize: 13, color: c.textPrimary, fontWeight: "600" }}>Đang trả lời {reply?.sender_name ?? "tin nhắn"}</Text>
        <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 18, color: c.textMuted }}>{replyUnavailable ? "Tin gốc không còn khả dụng" : reply?.content || "Tệp đính kèm"}</Text>
      </View><AppButton compact iconOnly icon="close" title="Bỏ trả lời" variant="ghost" disabled={locked} onPress={() => composer.reply(null)} />
    </View>}
    {(!!visibleAttachments.length || !!composer.pendingAttachments?.length) && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 6, paddingTop: 8 }}>
      {visibleAttachments.map((file, index) => <AttachmentPreview key={`${file.url}:${index}`} file={file} index={index} disabled={locked} onRemove={() => composer.remove(index)} />)}
      {(composer.pendingAttachments ?? []).map((item, index) => <PendingAttachmentPreview key={item.id} item={item} index={index} />)}
    </ScrollView>}
    {composer.uploading && progress && <Text accessibilityLiveRegion="polite" style={{ color: c.textMuted }}>{progressLabel}</Text>}
    {composer.uploadFailed && <AppButton compact title="Bỏ tệp tải lỗi" variant="ghost" disabled={locked} onPress={composer.discardFailedUpload} />}
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2 }}>
      {composer.draft.trim() && !expanded ? <AppButton compact iconOnly icon="chevron" title="Hiện công cụ đính kèm" variant="ghost" onPress={() => setExpanded(true)} />
        : <>
          <AppButton compact iconOnly icon="plus" title="Đính kèm tệp khác" variant="ghost" loading={composer.uploading && pickSource === "other"} disabled={attachmentDisabled} onPress={chooseOtherAttachment} />
          <AppButton compact iconOnly icon="image" title="Chọn ảnh hoặc video" variant="ghost" loading={composer.uploading && pickSource === "gallery"} disabled={attachmentDisabled} onPress={chooseGallery} />
        </>}
      <View style={{ flex: 1, borderRadius: 20, backgroundColor: c.surfaceMuted }}>
        <TextInput ref={inputRef} accessibilityLabel="Soạn tin nhắn" placeholder="Nhắn tin" placeholderTextColor={c.textMuted} keyboardAppearance={mode}
          selectionColor={c.primary} multiline scrollEnabled value={sendingMedia ? "" : composer.draft} editable={(active || queueOffline) && !locked} onFocus={() => setExpanded(false)} onChangeText={text => { setExpanded(false); onChange(text); }} onBlur={onBlur}
          style={{ minHeight: 38, maxHeight: 120, paddingHorizontal: 14, paddingTop: 9, paddingBottom: 9, fontSize: 15.5, lineHeight: 20, color: c.textPrimary }} />
      </View>
      {hasContent || !onLike
        ? <AppButton requiresNetwork={!queueing} compact iconOnly icon="send" title={queueing ? "Gửi khi có mạng" : "Gửi tin nhắn"} variant="ghost" loading={composer.busy && !composer.uploading} disabled={!(canSend || queueing) || locked || composer.uploadFailed || replyUnavailable || (!composer.draft.trim() && !composer.attachments.length)} onPress={onSend} />
        : <Pressable accessibilityRole="button" accessibilityLabel="Gửi biểu tượng thích" disabled={!(canSend || queueOffline) || locked || replyUnavailable}
          onPress={() => { haptics.tap(); onLike(); }} style={({ pressed }) => ({ width: 40, height: 40, alignItems: "center", justifyContent: "center", opacity: !(canSend || queueOffline) || locked ? 0.4 : pressed ? 0.6 : 1, transform: [{ scale: pressed ? 1.2 : 1 }] })}>
          <Text style={{ fontSize: 24 }}>👍</Text>
        </Pressable>}
    </View>
    {composer.uncertain && <AppButton compact icon="refresh" title="Kiểm tra trạng thái gửi" variant="ghost" loading={composer.busy} disabled={!active || composer.busy} onPress={() => { void composer.check(); }} />}
    <Feedback tone="info" message={composer.error ? null : composer.notice} />
    <Feedback tone="error" message={composer.error} />
    {menuOpen && <SocialSheet compact title="Đính kèm tệp" closeRequested={menuClosing} onClose={closeMenu}>
      <Pressable accessibilityRole="button" accessibilityLabel="Chọn GIF" onPress={() => pickFromSheet("GIF")}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 16, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surfaceMuted, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: c.primaryDark, fontSize: 13, fontWeight: "800", letterSpacing: 0.4 }}>GIF</Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: c.textPrimary, fontSize: 15.5, fontWeight: "600" }}>Ảnh động GIF</Text>
          <Text style={{ color: c.textMuted, fontSize: 13 }}>Chọn tệp .gif từ thiết bị (tối đa 4 MB)</Text>
        </View>
      </Pressable>
    </SocialSheet>}
  </View>;
}

/** Thumbnail of a picked file, like Messenger: the picture itself with a small remove badge, not its file name. */
function AttachmentPreview({ file, index, disabled, onRemove }: { file: ChatAttachment; index: number; disabled: boolean; onRemove: () => void }) {
  const { colors: c } = useAppTheme();
  const saver = useDataSaver(); const online = useNetworkStore(s => s.online !== false);
  const video = file.kind === "VIDEO";
  const thumb = useVideoThumbnail(video ? file.url : null, video && online && !saver);
  const [failed, setFailed] = useState(false);
  const uri = video ? thumb : /^https:\/\//i.test(file.url) ? file.url : null;
  return <View accessible accessibilityLabel={`${video ? "Video" : file.kind === "GIF" ? "GIF" : "Ảnh"} ${index + 1}`} style={{ width: 72, height: 72 }}>
    <View style={{ width: 72, height: 72, borderRadius: 12, overflow: "hidden", backgroundColor: video ? "#111" : c.surfaceMuted, alignItems: "center", justifyContent: "center" }}>
      {uri && !failed ? <Image source={{ uri }} resizeMode="cover" onError={() => setFailed(true)} style={{ position: "absolute", width: "100%", height: "100%" }} />
        : !video && <Icon name="image" size={22} color={c.textMuted} />}
      {video && <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.55)" }}><Icon name="play" size={13} color="#FFFFFF" /></View>}
      {file.kind === "GIF" && <Text style={{ position: "absolute", left: 6, bottom: 5, color: "#FFFFFF", fontSize: 10, fontWeight: "800", textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 3 }}>GIF</Text>}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`Bỏ tệp ${index + 1}`} disabled={disabled} hitSlop={8} onPress={onRemove}
      style={({ pressed }) => ({ position: "absolute", top: -6, right: -6, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center",
        backgroundColor: c.textPrimary, borderWidth: 2, borderColor: c.surface, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 })}>
      <Icon name="close" size={11} color={c.surface} />
    </Pressable>
  </View>;
}

/** Local thumbnail shown immediately while the picked image or video is still uploading. */
function PendingAttachmentPreview({ item, index }: { item: ChatPendingAttachment; index: number }) {
  const { colors: c } = useAppTheme();
  const video = item.kind === "VIDEO";
  const thumb = useVideoThumbnail(video ? item.uri : null, video);
  const uri = video ? thumb : item.uri;
  return <View accessible accessibilityLabel={`Đang tải ${video ? "video" : "ảnh"} ${index + 1}`} style={{ width: 72, height: 72 }}>
    <View style={{ width: 72, height: 72, borderRadius: 12, overflow: "hidden", backgroundColor: video ? "#111" : c.surfaceMuted, alignItems: "center", justifyContent: "center" }}>
      {uri ? <Image source={{ uri }} resizeMode="cover" style={{ position: "absolute", width: "100%", height: "100%" }} />
        : <Icon name={video ? "play" : "image"} size={22} color={video ? "#FFFFFF" : c.textMuted} />}
      <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(0,0,0,0.38)", alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="small" color="#FFFFFF" />
      </View>
    </View>
  </View>;
}
