import { useEffect, useRef, useState } from "react";
import { AppState, Image, Text, View } from "react-native";
import { useIsFocused } from "expo-router";
import { AppButton } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { useDataSaver } from "@/store/data-saver.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import type { Media } from "./model";

export function isVideoUrl(uri?: string | null) {
  if (!uri) return false;
  try { const url = new URL(uri); return url.protocol === "https:" && !url.username && !url.password; } catch { return false; }
}
export function PostVideo({ media, active = true, canAccess, label }: { media: Media; active?: boolean; canAccess?: () => boolean; label?: string }) {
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
  const aspect = media.width && media.height && media.width > 0 && media.height > 0 ? Math.max(0.7, Math.min(2.2, media.width / media.height)) : 16 / 9;
  if (playable && opened?.owner === owner && opened.url === media.url) {
    // Native player is created only after Play, not while preloading a feed.
    const Player = (require("./PostVideoPlayer") as typeof import("./PostVideoPlayer")).PostVideoPlayer;
    return <Player key={`${owner}:${media.url}`} uri={media.url!} aspect={aspect} label={label} onClose={() => setOpened(null)} />;
  }
  return <View style={{ gap: 8 }}><View style={{ aspectRatio: aspect, width: "100%", maxHeight: 360, borderRadius: 12, overflow: "hidden", backgroundColor: c.surfaceMuted, alignItems: "center", justifyContent: "center" }}>
    {!saver && !thumbnailFailed && isVideoUrl(media.thumbnail_url) && <Image accessibilityLabel="Ảnh xem trước video" source={{ uri: media.thumbnail_url! }} resizeMode="cover" onError={() => setThumbnailFailed(true)} style={{ position: "absolute", width: "100%", height: "100%" }} />}
    <AppButton icon="play" title={saver && sizeLabel ? `Phát video · ${sizeLabel}` : "Phát video"} disabled={!playable} onPress={() => {
      const now = current.current;
      if (playable && now.active && now.focused && now.owner === owner && owner === questionBankScope() && (!canAccess || canAccess())) setOpened({ owner: owner!, url: media.url! });
    }} />
  </View>{media.name && <Text numberOfLines={2} style={{ color: c.textMuted, fontSize: 12 }}>{media.name}</Text>}
    {!isVideoUrl(media.url) && <Text style={{ color: c.textMuted }}>Video chưa có URL HTTPS hợp lệ.</Text>}
  </View>;
}
