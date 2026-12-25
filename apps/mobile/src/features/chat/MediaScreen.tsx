import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Icon } from "@/components/design";
import { ZoomImage } from "@/components/ZoomImage";
import { AppButton, EmptyState, LoadingState, ScreenContainer } from "@/components/ui";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { PostVideo } from "@/features/social/PostVideo";
import { mergeMessages, type Message } from "./model";
import { useChatOwner, useMessages } from "./queries";
import { useHiddenVault } from "./hidden-vault";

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
    {query.isPending && !query.data ? <LoadingState /> : tab === "images" ? (shared.images.length
      ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3 }}>{shared.images.map((item, i) => <View key={`${item.uri}:${i}`} style={{ width: "32.6%" }}><ZoomImage uri={item.uri} height={112} /></View>)}</View>
      : <EmptyState title="Chưa có ảnh nào trong các tin đã tải" />)
    : tab === "videos" ? (shared.videos.length ? <View style={{ gap: 10 }}>{shared.videos.map((item, i) => <PostVideo key={`${item.uri}:${i}`} media={{ url: item.uri }} label="Video đã chia sẻ" />)}</View>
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
