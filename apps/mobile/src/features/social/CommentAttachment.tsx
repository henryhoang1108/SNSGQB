import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { AppButton } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { SocialImage } from "./components";
import { pickAndUploadCommentImage } from "./media";
import { socialError } from "./service";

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
      {uri && <AppButton compact title="Gỡ ảnh bình luận" variant="ghost" disabled={busy || disabled} onPress={onRemove} />}
    </View>
  </View>;
}
