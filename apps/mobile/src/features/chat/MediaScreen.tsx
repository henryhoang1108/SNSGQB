import { useState } from "react";
import { Image, Linking, Pressable, Text, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Icon } from "@/components/design";
import { AppButton, EmptyState, LoadingState, ScreenContainer } from "@/components/ui";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { useVideoThumbnail } from "@/features/social/video-thumbnail";
import { useDataSaver } from "@/store/data-saver.store";
import { mergeMessages, type Message } from "./model";
import { useChatOwner, useMessages } from "./queries";
import { useHiddenVault } from "./hidden-vault";
import { PhotoViewer, VideoViewer } from "./MediaViewer";

type Tab = "images" | "videos" | "links";
const LINK = /https?:\/\/[^\s<>"']+/gi;

/** What was shared in the loaded history: pictures (images and GIFs), videos and links written in messages. */
export function sharedContent(rows: Message[]) {
  const images: { uri: string; at?: string | null }[] = []; const videos: { uri: string; at?: string | null }[] = []; const links: { url: string; sender?: string | null; at?: string | null }[] = [];
  for (const message of rows) {
    if (message.revoked || message.message_type === "SYSTEM") continue;
    for (const uri of message.media_urls ?? []) {
      if (!/^https:\/\//i.test(uri)) continue;
      if (message.message_type === "VIDEO") videos.push({ uri, at: message.created_at });
      else if (message.message_type === "IMAGE" || message.message_type === "GIF") images.push({ uri, at: message.created_at });
    }
    for (const url of message.content?.match(LINK) ?? []) links.push({ url, sender: message.sender_name, at: message.created_at });
  }
  return { images, videos, links };
}

/** Pictures, videos and links shared in a conversation, in three tabs like a chat app's media page. */
export default function MediaScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[] }>(); const id = routeId(params.conversationId);
  const owner = useChatOwner(); const online = useNetworkStore(s => s.online); const { colors: c } = useAppTheme();
  const vault = useHiddenVault();
  const hidden = id != null && vault.owner === owner && !!vault.knownHidden[id];
  const query = useMessages(hidden ? null : id);
  const [tab, setTab] = useState<Tab>("images");
  if (id == null || hidden || !owner) return <ScreenContainer><EmptyState title="Không mở được nội dung của hội thoại này." /></ScreenContainer>;
  const shared = sharedContent(mergeMessages(query.data?.pages ?? []));
  const pictures = newestFirst(shared.images), clips = newestFirst(shared.videos);
  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "images", label: "Ảnh", count: shared.images.length }, { key: "videos", label: "Video", count: shared.videos.length }, { key: "links", label: "Liên kết", count: shared.links.length },
  ];
  return <ScreenContainer>
    <View accessibilityRole="tablist" style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: c.divider, marginHorizontal: -4 }}>
      {tabs.map(item => <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected: tab === item.key }} onPress={() => setTab(item.key)}
        style={{ flex: 1, alignItems: "center", paddingVertical: 12, borderBottomWidth: 2, marginBottom: -1, borderBottomColor: tab === item.key ? c.primaryDark : "transparent" }}>
        <Text style={{ color: tab === item.key ? c.primaryDark : c.textMuted, fontSize: 14.5, fontWeight: tab === item.key ? "700" : "500" }}>{item.label}{item.count ? ` · ${item.count}` : ""}</Text>
      </Pressable>)}
    </View>
    {query.isPending && !query.data ? <LoadingState /> : tab === "images" ? (pictures.length ? <MediaGrid items={pictures} kind="image" />
      : <EmptyState title="Chưa có ảnh nào trong các tin đã tải" />)
    : tab === "videos" ? (clips.length ? <MediaGrid items={clips} kind="video" />
      : <EmptyState title="Chưa có video nào trong các tin đã tải" />)
    : shared.links.length ? <View>{shared.links.map((item, i) => <Pressable key={`${item.url}:${i}`} accessibilityRole="link" onPress={() => { void Linking.openURL(item.url).catch(() => {}); }}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, opacity: pressed ? 0.6 : 1 })}>
        <View style={{ width: 40, height: 40, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceMuted }}><Icon name="globe" size={18} color={c.textSecondary} /></View>
        <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: c.textPrimary, fontWeight: "600" }}>{item.url.replace(/^https?:\/\//i, "")}</Text>
          {item.sender && <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12.5 }}>{item.sender}</Text>}</View>
      </Pressable>)}</View>
      : <EmptyState title="Chưa có liên kết nào trong các tin đã tải" />}
    {query.hasNextPage && <AppButton compact variant="ghost" icon="refresh" title="Tải thêm tin cũ để tìm thêm" loading={query.isFetchingNextPage} disabled={online === false} onPress={() => { void query.fetchNextPage(); }} />}
  </ScreenContainer>;
}

type Shared = { uri: string; at?: string | null };
const newestFirst = (items: Shared[]) => [...items].sort((a, b) => (Date.parse(b.at ?? "") || 0) - (Date.parse(a.at ?? "") || 0));
const monthLabel = (at?: string | null) => { const d = new Date(at ?? ""); return Number.isNaN(d.getTime()) ? "Không rõ thời gian" : `Tháng ${d.getMonth() + 1}, ${d.getFullYear()}`; };

/** Messenger's media page: month headings over an edge-to-edge grid of square tiles; a tap opens it full screen. */
function MediaGrid({ items, kind }: { items: Shared[]; kind: "image" | "video" }) {
  const { colors: c } = useAppTheme(); const { width } = useWindowDimensions();
  const [open, setOpen] = useState<number | null>(null);
  const gap = 2, size = Math.floor((Math.min(width, 640) - gap * 2) / 3);
  const groups: { label: string; rows: { item: Shared; index: number }[] }[] = [];
  items.forEach((item, index) => { const label = monthLabel(item.at); const last = groups[groups.length - 1];
    if (last?.label === label) last.rows.push({ item, index }); else groups.push({ label, rows: [{ item, index }] }); });
  return <View style={{ marginHorizontal: -20, gap: 14 }}>
    {groups.map(group => <View key={group.label} style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 15, fontWeight: "700", paddingHorizontal: 16 }}>{group.label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
        {group.rows.map(({ item, index }) => <Tile key={`${item.uri}:${index}`} uri={item.uri} kind={kind} size={size} onPress={() => setOpen(index)} />)}
      </View>
    </View>)}
    {open != null && (kind === "image" ? <PhotoViewer uris={items.map(item => item.uri)} start={open} onClose={() => setOpen(null)} />
      : <VideoViewer uri={items[open]!.uri} onClose={() => setOpen(null)} />)}
  </View>;
}
function Tile({ uri, kind, size, onPress }: { uri: string; kind: "image" | "video"; size: number; onPress: () => void }) {
  const { colors: c } = useAppTheme(); const online = useNetworkStore(s => s.online !== false); const saver = useDataSaver();
  const thumb = useVideoThumbnail(kind === "video" ? uri : null, kind === "video" && online && !saver);
  const source = kind === "video" ? thumb : uri;
  return <Pressable accessibilityRole="imagebutton" accessibilityLabel={kind === "video" ? "Video đã chia sẻ. Chạm để phát" : "Ảnh đã chia sẻ. Chạm để xem"} onPress={onPress}
    style={({ pressed }) => ({ width: size, height: size, backgroundColor: kind === "video" ? "#16201C" : c.surfaceMuted, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}>
    {source ? <Image source={{ uri: source }} resizeMode="cover" style={{ position: "absolute", width: "100%", height: "100%" }} />
      : <Icon name={kind === "video" ? "play" : "image"} size={22} color={kind === "video" ? "#fff" : c.textMuted} />}
    {kind === "video" && source && <View style={{ position: "absolute", left: 6, bottom: 6, width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.45)" }}>
      <Icon name="play" size={11} color="#fff" />
    </View>}
  </Pressable>;
}
