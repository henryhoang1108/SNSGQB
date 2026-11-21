import { useEffect, useState } from "react";
import { View } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { AppButton, Feedback, LoadingState } from "@/components/ui";

/** Hook releases native resources on unmount (blur/background/offscreen/account change). */
export function PostVideoPlayer({ uri, aspect, onClose, label = "Video bài giảng" }: { uri: string; aspect: number; onClose: () => void; label?: string }) {
  const player = useVideoPlayer({ uri }, instance => { instance.loop = false; instance.play(); });
  const [loading, setLoading] = useState(player.status === "loading"); const [failed, setFailed] = useState(player.status === "error");
  useEffect(() => {
    const listener = player.addListener("statusChange", event => { setLoading(event.status === "loading"); setFailed(event.status === "error"); });
    return () => listener.remove();
  }, [player]);
  return <View style={{ gap: 8 }}>
    {failed ? <><Feedback tone="error" message="Không tải được video. Kiểm tra kết nối hoặc URL đã hết hạn." /><AppButton icon="refresh" title="Quay lại và thử lại video" variant="secondary" onPress={onClose} /></>
      : <VideoView accessibilityLabel={label} player={player} nativeControls contentFit="contain" fullscreenOptions={{ enable: true }} allowsPictureInPicture={false}
        style={{ width: "100%", aspectRatio: aspect, maxHeight: 360, borderRadius: 12 }} />}
    {loading && !failed && <LoadingState message="Đang tải video…" />}
    <AppButton compact icon="close" title="Đóng video" variant="ghost" onPress={onClose} />
  </View>;
}
