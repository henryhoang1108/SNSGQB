import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View, type ViewStyle } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { Icon } from "@/components/design";

/** Hook releases native resources on unmount (blur/background/offscreen/account change). */
export function PostVideoPlayer({ uri, aspect, onClose, label = "Video bài giảng", framed = false, size, rounded = false }: { uri: string; aspect: number; onClose: () => void; label?: string; framed?: boolean; size?: ViewStyle; rounded?: boolean }) {
  const [attempt, setAttempt] = useState(0);
  return <View style={{ ...(framed ? { width: "100%", aspectRatio: 16 / 9, borderRadius: rounded ? 12 : 0 } : size ?? { width: "100%", aspectRatio: aspect }), backgroundColor: "#000000", overflow: "hidden" }}>
    <Screen key={attempt} uri={uri} label={label} onRetry={() => setAttempt(value => value + 1)} />
    <Pressable accessibilityRole="button" accessibilityLabel="Đóng video" hitSlop={8} onPress={onClose}
      style={({ pressed }) => ({ position: "absolute", top: 8, right: 8, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.55)", opacity: pressed ? 0.6 : 1 })}>
      <Icon name="close" size={16} color="#FFFFFF" />
    </Pressable>
  </View>;
}

function Screen({ uri, label, onRetry }: { uri: string; label: string; onRetry: () => void }) {
  const player = useVideoPlayer({ uri }, instance => { instance.loop = false; instance.play(); });
  const [loading, setLoading] = useState(player.status === "loading"); const [failed, setFailed] = useState(player.status === "error");
  useEffect(() => {
    const listener = player.addListener("statusChange", event => { setLoading(event.status === "loading"); setFailed(event.status === "error"); });
    return () => listener.remove();
  }, [player]);
  if (failed) return <View accessibilityRole="alert" style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 16 }}>
    <Icon name="warning" size={24} color="rgba(255,255,255,0.8)" />
    <Text style={{ color: "#FFFFFF", fontSize: 14, fontWeight: "600", textAlign: "center" }}>Không phát được video</Text>
    <Text style={{ color: "rgba(255,255,255,0.7)", fontSize: 12, textAlign: "center" }}>Kiểm tra Wi-Fi hoặc 4G rồi thử lại.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Thử lại video" onPress={onRetry}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2, paddingHorizontal: 14, height: 34, borderRadius: 17, backgroundColor: "rgba(255,255,255,0.16)", opacity: pressed ? 0.6 : 1 })}>
      <Icon name="refresh" size={15} color="#FFFFFF" /><Text style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "600" }}>Thử lại</Text>
    </Pressable>
  </View>;
  return <>
    <VideoView accessibilityLabel={label} player={player} nativeControls contentFit="contain" fullscreenOptions={{ enable: true }} allowsPictureInPicture={false} style={{ flex: 1 }} />
    {loading && <View pointerEvents="none" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" }}>
      <ActivityIndicator accessibilityLabel="Đang tải video" color="#FFFFFF" />
    </View>}
  </>;
}
