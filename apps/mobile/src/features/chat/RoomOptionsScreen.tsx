import { useState } from "react";
import { scheduleHideConversation } from "./RoomScreen";
import { Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { AppButton, Avatar, EmptyState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { Icon, type IconName } from "@/components/design";
import { ZoomImage } from "@/components/ZoomImage";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { PostVideo } from "@/features/social/PostVideo";
import { RelationshipButtons } from "@/features/relationships/components";
import { useChatMutation, useChatOwner, useChatPresence, useConversations, useMessages } from "./queries";
import { mergeMessages, type Message } from "./model";
import { chatError } from "./service";
import { useHiddenVault } from "./hidden-vault";

type Tab = "images" | "videos" | "links";
const tabs: { key: Tab; label: string; icon: IconName }[] = [
  { key: "images", label: "Ảnh", icon: "image" }, { key: "videos", label: "Video", icon: "play" }, { key: "links", label: "Liên kết", icon: "send" },
];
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

export default function RoomOptionsScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[] }>(); const id = routeId(params.conversationId);
  const owner = useChatOwner(); const viewerId = useAuthStore(s => s.user?.userId); const online = useNetworkStore(s => s.online);
  const { colors: c } = useAppTheme();
  const vault = useHiddenVault();
  const hidden = id != null && vault.owner === owner && !!vault.knownHidden[id];
  const query = useMessages(hidden ? null : id);
  const list = useConversations(false);
  const summary = id == null ? undefined : list?.data?.pages?.flatMap(page => page.items ?? []).find(item => item.conversation_id === id);
  const mutation = useChatMutation();
  const [tab, setTab] = useState<Tab>("images");
  const rows = mergeMessages(query.data?.pages ?? []);
  const type = query.data?.pages[0]?.conversation_type ?? summary?.type;
  const peer = type === "DIRECT" ? rows.find(m => m.sender_id != null && m.sender_id !== viewerId && m.message_type !== "SYSTEM") : undefined;
  const name = type === "GROUP" ? query.data?.pages[0]?.group_name || summary?.display_name || "Nhóm trò chuyện" : peer?.sender_name || summary?.display_name || "Trò chuyện riêng";
  const avatar = type === "GROUP" ? query.data?.pages[0]?.group_avatar_url ?? summary?.display_avatar_url : peer?.avatar_url ?? summary?.display_avatar_url;
  const presence = useChatPresence(type === "DIRECT" && id != null && !hidden ? [id] : []);
  const active = !!presence?.some(row => row.conversation_id === id && row.active);
  const shared = sharedContent(rows);

  if (id == null || hidden || !owner) return <ScreenContainer><EmptyState title="Không mở được tùy chọn của hội thoại này." /></ScreenContainer>;
  const current = () => owner === questionBankScope();
  const openProfile = peer?.sender_id != null ? () => router.push({ pathname: "/social/user", params: { userId: String(peer.sender_id) } }) : undefined;
  const hide = () => Alert.alert("Ẩn hội thoại?", "Hội thoại sẽ được chuyển vào kho trò chuyện ẩn. Cần mã PIN để mở lại.", [
    { text: "Hủy", style: "cancel" },
    { text: "Ẩn", onPress: () => { if (!current()) return; scheduleHideConversation(id, () => mutation.mutateAsync({ owner, action: { kind: "hide", conversationId: id } })); router.replace("/chat"); } },
  ]);
  const count = { images: shared.images.length, videos: shared.videos.length, links: shared.links.length };

  return <ScreenContainer>
    <Stack.Screen options={{ title: "Tùy chọn hội thoại" }} />
    <View style={{ alignItems: "center", gap: 8, paddingTop: 6 }}>
      <View>
        <Avatar uri={avatar} name={name} size={88} />
        {active && <View style={{ position: "absolute", right: 4, bottom: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: c.success, borderWidth: 3, borderColor: c.background }} />}
      </View>
      <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 22, fontWeight: "800", textAlign: "center" }}>{name}</Text>
      <Text style={{ color: active ? c.success : c.textMuted, fontSize: 13, fontWeight: active ? "600" : "400" }}>
        {type === "GROUP" ? `Nhóm${summary?.member_count ? ` · ${summary.member_count} thành viên` : ""}` : active ? "Đang hoạt động" : "Trò chuyện riêng"}
      </Text>
      <View style={{ flexDirection: "row", gap: 10, marginTop: 4 }}>
        {openProfile && <QuickAction icon="person" label="Trang cá nhân" onPress={openProfile} />}
        {type === "GROUP" && <QuickAction icon="people" label="Thành viên" onPress={() => router.push({ pathname: "/chat/group", params: { conversationId: String(id) } })} />}
        <QuickAction icon="refresh" label="Đồng bộ" disabled={online === false || query.isFetching} onPress={() => { void query.refetch(); }} />
      </View>
    </View>

    <Section title="File đã chia sẻ">
      <View style={{ flexDirection: "row", gap: 6 }}>
        {tabs.map(item => <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected: tab === item.key }} onPress={() => setTab(item.key)}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 9, borderRadius: 12, backgroundColor: tab === item.key ? c.primaryDark : c.surfaceMuted }}>
          <Icon name={item.icon} size={15} color={tab === item.key ? c.onHero : c.textSecondary} />
          <Text style={{ color: tab === item.key ? c.onHero : c.textSecondary, fontWeight: "600", fontSize: 13 }}>{item.label} · {count[item.key]}</Text>
        </Pressable>)}
      </View>
      {query.isPending && !query.data ? <LoadingState /> : tab === "images" ? (shared.images.length
        ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{shared.images.map((item, i) => <View key={`${item.uri}:${i}`} style={{ width: "32%" }}><ZoomImage uri={item.uri} height={104} /></View>)}</View>
        : <Empty text="Chưa có ảnh nào trong các tin đã tải." />)
      : tab === "videos" ? (shared.videos.length ? <View style={{ gap: 10 }}>{shared.videos.map((item, i) => <PostVideo key={`${item.uri}:${i}`} media={{ url: item.uri }} label="Video đã chia sẻ" />)}</View>
        : <Empty text="Chưa có video nào trong các tin đã tải." />)
      : shared.links.length ? <View style={{ gap: 6 }}>{shared.links.map((item, i) => <Pressable key={`${item.url}:${i}`} accessibilityRole="link" onPress={() => { void Linking.openURL(item.url).catch(() => {}); }}
          style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: c.surfaceMuted }}>
          <Icon name="send" size={16} color={c.primaryDark} />
          <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: c.primaryDark, fontWeight: "600" }}>{item.url.replace(/^https?:\/\//i, "")}</Text>
            {item.sender && <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12 }}>{item.sender}</Text>}</View>
        </Pressable>)}</View>
        : <Empty text="Chưa có liên kết nào trong các tin đã tải." />}
      {query.hasNextPage && <AppButton compact variant="ghost" icon="refresh" title="Tải thêm tin cũ để tìm thêm" loading={query.isFetchingNextPage} disabled={online === false} onPress={() => { void query.fetchNextPage(); }} />}
    </Section>

    <Section title="Quyền riêng tư và hỗ trợ">
      <Row icon="lock" title="Ẩn hội thoại" detail="Chuyển vào kho trò chuyện ẩn, mở lại bằng mã PIN" disabled={online === false || mutation.isPending} onPress={hide} />
      <Row icon="lock" title="Kho trò chuyện ẩn" detail="Xem các hội thoại đã ẩn" onPress={() => router.push("/chat/hidden")} />
      {peer?.sender_id != null && <Row icon="warning" title="Báo cáo tài khoản" detail="Gửi báo cáo vi phạm cho quản trị viên" onPress={() => router.push({ pathname: "/social/report", params: { targetType: "USER", targetId: String(peer.sender_id) } })} />}
      {peer?.sender_id != null && <RelationshipButtons owner={owner} userId={peer.sender_id} actions={["block"]} appearance="menu" onSuccess={() => { if (current()) router.replace("/chat"); }} />}
      {type === "DIRECT" && peer?.sender_id == null && <Text style={{ color: c.textMuted, fontSize: 12.5 }}>Chặn và báo cáo có trong trang cá nhân của người này, sau khi họ nhắn tin cho bạn.</Text>}
    </Section>
    <Feedback tone="error" message={mutation.error ? chatError(mutation.error) : null} />
  </ScreenContainer>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors: c } = useAppTheme();
  return <View style={{ gap: 10, padding: 14, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.divider }}>
    <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" }}>{title}</Text>
    {children}
  </View>;
}
function QuickAction({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ alignItems: "center", gap: 6, width: 88, opacity: disabled ? 0.45 : pressed ? 0.7 : 1 })}>
    <View style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceMuted }}><Icon name={icon} size={20} color={c.textPrimary} /></View>
    <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: "600" }}>{label}</Text>
  </Pressable>;
}
function Row({ icon, title, detail, onPress, disabled }: { icon: IconName; title: string; detail: string; onPress: () => void; disabled?: boolean }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, opacity: disabled ? 0.45 : pressed ? 0.7 : 1 })}>
    <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceMuted }}><Icon name={icon} size={17} color={c.textPrimary} /></View>
    <View style={{ flex: 1 }}><Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: "600" }}>{title}</Text><Text style={{ color: c.textMuted, fontSize: 12.5 }}>{detail}</Text></View>
    <Icon name="chevron" size={16} color={c.textMuted} />
  </Pressable>;
}
function Empty({ text }: { text: string }) {
  const { colors: c } = useAppTheme();
  return <Text style={{ color: c.textMuted, textAlign: "center", paddingVertical: 14 }}>{text}</Text>;
}
