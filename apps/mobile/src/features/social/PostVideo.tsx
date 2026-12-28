import { useEffect, useRef, useState } from "react";
import { AppState, Image, Pressable, Text, View, type ViewStyle } from "react-native";
import { Icon } from "@/components/design";
import { useIsFocused } from "expo-router";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { useDataSaver } from "@/store/data-saver.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import type { Media } from "./model";
import { useVideoThumbnail } from "./video-thumbnail";

export function isVideoUrl(uri?: string | null) {
  if (!uri) return false;
  try { const url = new URL(uri); return url.protocol === "https:" && !url.username && !url.password; } catch { return false; }
}
/** "m:ss" or "h:mm:ss" from a duration in seconds. */
export function formatDuration(seconds?: number | null) {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.round(seconds); const h = Math.floor(total / 3600); const m = Math.floor((total % 3600) / 60); const sec = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Size that keeps the video's own shape: a fixed box (chat) or the full width, with tall videos limited in height. */
function naturalSize(aspect: number, frame?: { width: number; maxHeight: number }): ViewStyle {
  if (frame) { const width = Math.min(frame.width, frame.maxHeight * aspect); return { width, height: width / aspect }; }
  return aspect >= 1 ? { width: "100%", aspectRatio: aspect } : { height: 420, aspectRatio: aspect, maxWidth: "100%", alignSelf: "center" };
}
export function PostVideo({ media, active = true, canAccess, label, cover = false, rounded = false, frame, onLongPress }: { media: Media; active?: boolean; canAccess?: () => boolean; label?: string;
  /** Lecture videos only: a fixed 16:9 frame like a video site. Chat and post videos keep their own shape. */ cover?: boolean; rounded?: boolean; frame?: { width: number; maxHeight: number }; onLongPress?: () => void }) {
  useAuthStore(state => state.user); const owner = questionBankScope();
  const focused = useIsFocused(); const online = useNetworkStore(state => state.online); const { colors: c } = useAppTheme();
  const saver = useDataSaver();
  const sizeLabel = media.size && media.size > 0 ? `${Math.max(1, Math.round(media.size / 1024 / 1024))} MB` : null;
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [opened, setOpened] = useState<{ owner: string; url: string } | null>(null); const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const current = useRef({ owner, focused, active }); current.current = { owner, focused, active };
  useEffect(() => { const listener = AppState.addEventListener("change", value => setForeground(value === "active")); return () => listener.remove(); }, []);
  useEffect(() => { if (!active || !focused || !foreground || online === false) setOpened(null); }, [active, focused, foreground, online, owner, media.url]);
  const playable = !!owner && active && focused && foreground && online !== false && isVideoUrl(media.url) && (!canAccess || canAccess());
  const serverThumb = !thumbnailFailed && isVideoUrl(media.thumbnail_url) ? media.thumbnail_url! : null;
  const localThumb = useVideoThumbnail(media.url, !saver && !serverThumb && online !== false && isVideoUrl(media.url));
  const thumb = saver ? null : serverThumb ?? localThumb;
  const given = media.width && media.height && media.width > 0 && media.height > 0 ? media.width / media.height : null;
  const [measured, setMeasured] = useState<number | null>(null);
  const aspect = Math.max(0.4, Math.min(2.5, given ?? measured ?? 16 / 9));
  const size = naturalSize(aspect, frame);
  const learnShape = (event: { nativeEvent: { source?: { width?: number; height?: number } } }) => {
    const { width = 0, height = 0 } = event.nativeEvent.source ?? {}; if (!given && width > 0 && height > 0) setMeasured(width / height);
  };
  if (playable && opened?.owner === owner && opened.url === media.url) {
    // Native player is created only after Play, not while preloading a feed.
    const Player = (require("./PostVideoPlayer") as typeof import("./PostVideoPlayer")).PostVideoPlayer;
    return <Player key={`${owner}:${media.url}`} uri={media.url!} aspect={aspect} size={cover ? undefined : size} rounded={rounded} label={label} framed={cover} onClose={() => setOpened(null)} />;
  }
  const play = () => {
    const now = current.current;
    if (playable && now.active && now.focused && now.owner === owner && owner === questionBankScope() && (!canAccess || canAccess())) setOpened({ owner: owner!, url: media.url! });
  };
  if (cover) {
    // Video-site thumbnail: fixed 16:9, dark frame, round play button and the length in the corner.
    const duration = formatDuration(media.duration);
    return <Pressable accessibilityRole="button" accessibilityLabel={`Phát ${label ?? "video"}${duration ? `, dài ${duration}` : ""}`} accessibilityState={{ disabled: !playable }} disabled={!playable} onPress={play}
      style={{ aspectRatio: 16 / 9, width: "100%", borderRadius: rounded ? 12 : 0, backgroundColor: "#16201C", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {thumb && <Image accessibilityLabel="Ảnh xem trước video" source={{ uri: thumb }} resizeMode="cover" onError={() => { if (thumb === serverThumb) setThumbnailFailed(true); }}
        style={{ position: "absolute", width: "100%", height: "100%" }} />}
      <View style={{ width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.55)", opacity: playable ? 1 : 0.5 }}>
        <Icon name="play" size={26} color="#FFFFFF" />
      </View>
      {(duration || (saver && sizeLabel)) && <View style={{ position: "absolute", right: 8, bottom: 8, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: "rgba(0,0,0,0.75)" }}>
        <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "600" }}>{[duration, saver ? sizeLabel : null].filter(Boolean).join(" · ")}</Text>
      </View>}
      {!isVideoUrl(media.url) && <Text style={{ position: "absolute", bottom: 10, color: "#FFFFFF", fontSize: 12 }}>Video chưa có địa chỉ hợp lệ.</Text>}
    </Pressable>;
  }
  // Like a feed or chat video elsewhere: the whole frame is the play target, with only a soft round play icon on top.
  const length = formatDuration(media.duration);
  return <View style={{ gap: 8 }}><Pressable accessibilityRole="button" accessibilityLabel={`Phát ${label ?? "video"}${length ? `, dài ${length}` : ""}${saver && sizeLabel ? `, ${sizeLabel}` : ""}`}
    accessibilityState={{ disabled: !playable }} disabled={!playable} onPress={play} onLongPress={onLongPress} delayLongPress={300}
    style={({ pressed }) => ({ ...size, borderRadius: frame ? 0 : 12, overflow: "hidden", backgroundColor: thumb ? "#000" : "#16201C", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.9 : 1 })}>
    {thumb && <Image accessibilityLabel="Ảnh xem trước video" source={{ uri: thumb }} resizeMode="cover" onLoad={learnShape} onError={() => { if (thumb === serverThumb) setThumbnailFailed(true); }} style={{ position: "absolute", width: "100%", height: "100%" }} />}
    <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.45)", opacity: playable ? 1 : 0.5 }}>
      <Icon name="play" size={24} color="#FFFFFF" />
    </View>
    {(length || (saver && sizeLabel)) && <View style={{ position: "absolute", right: 8, bottom: 8, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: "rgba(0,0,0,0.6)" }}>
      <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "600" }}>{[length, saver ? sizeLabel : null].filter(Boolean).join(" · ")}</Text>
    </View>}
  </Pressable>{media.name && <Text numberOfLines={2} style={{ color: c.textMuted, fontSize: 12 }}>{media.name}</Text>}
    {!isVideoUrl(media.url) && <Text style={{ color: c.textMuted }}>Video này chưa có đường dẫn hợp lệ.</Text>}
  </View>;
}
