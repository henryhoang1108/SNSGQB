import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { AppButton } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { SocialImage } from "./components";
import { pickAndUploadCommentImage } from "./media";
import { socialError } from "./service";
import { confirmAction } from "@/utils/confirm";

export function useCommentUpload(owner: string, onImage: (url: string) => void, onError: (message: string | null) => void) {
  const pending = useRef<AbortController | null>(null);
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    const unsubscribe = useAuthStore.subscribe(() => { if (owner !== questionBankScope()) pending.current?.abort(); });
    return () => { unsubscribe(); pending.current?.abort(); };
  }, [owner]);

  function choose() {
    if (pending.current || owner !== questionBankScope()) return;
    const abort = new AbortController();
    pending.current = abort;
    const current = () => owner === questionBankScope() && !abort.signal.aborted;
    setUploading(true);
    onError(null);
    void pickAndUploadCommentImage(owner, abort.signal).then(image => {
      if (image?.url && current()) onImage(image.url);
    }).catch(error => {
      if (current()) onError(socialError(error));
    }).finally(() => {
      pending.current = null;
      if (current()) setUploading(false);
    });
  }

  return { choose, uploading, pending };
}

export function CommentAttachment({ uri, busy, uploading, disabled, onChoose, onRemove }: {
  uri?: string | null; busy: boolean; uploading: boolean; disabled?: boolean; onChoose: () => void; onRemove: () => void;
}) {
  return <View style={{ gap: 4 }}>
    {uri && <View style={{ maxWidth: 180 }}><SocialImage uri={uri} /></View>}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
      <AppButton compact title={uploading ? "Đang tải ảnh…" : uri ? "Thay ảnh" : "Thêm ảnh"} variant="ghost" icon="image"
        loading={uploading} disabled={busy || disabled} onPress={onChoose} />
      {uri && <AppButton compact title="Gỡ ảnh bình luận" variant="ghost" disabled={busy || disabled} onPress={() => confirmAction("Gỡ ảnh bình luận?", "Ảnh sẽ bị gỡ khỏi bình luận đang soạn.", "Gỡ ảnh", onRemove)} />}
    </View>
  </View>;
}

/** Thumbnail of the image attached to the comment being written, with a small remove badge. */
export function CommentImagePreview({ uri, busy, onRemove }: { uri?: string | null; busy: boolean; onRemove: () => void }) {
  const { colors: c } = useAppTheme();
  if (!uri) return null;
  return <View style={{ alignSelf: "flex-start", marginLeft: 42 }}>
    <View style={{ width: 120, borderRadius: 14, overflow: "hidden" }}><SocialImage uri={uri} /></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Gỡ ảnh bình luận" disabled={busy} hitSlop={10}
      onPress={() => confirmAction("Gỡ ảnh bình luận?", "Ảnh sẽ bị gỡ khỏi bình luận đang soạn.", "Gỡ ảnh", onRemove)}
      style={{ position: "absolute", top: 6, right: 6, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.6)" }}>
      <Icon name="close" size={12} color="#FFFFFF" />
    </Pressable>
  </View>;
}

export function CommentImageButton({ uploading, disabled, hasImage, onChoose }: { uploading: boolean; disabled: boolean; hasImage: boolean; onChoose: () => void }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={uploading ? "Đang tải ảnh" : hasImage ? "Thay ảnh" : "Thêm ảnh"} accessibilityState={{ disabled, busy: uploading }}
    disabled={disabled} onPress={onChoose} hitSlop={6} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.4 : pressed ? 0.6 : 1 })}>
    {uploading ? <ActivityIndicator size="small" color={c.primaryDark} /> : <Icon name="image" size={20} color={c.primaryDark} />}
  </Pressable>;
}
