import type { ReactNode } from "react";
import { scheduleHideConversation } from "./RoomScreen";
import { Alert, Pressable, Text, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Avatar, EmptyState, Feedback, ScreenContainer } from "@/components/ui";
import { Icon, type IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { routeId } from "@/features/questionbank/model";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { RelationshipButtons } from "@/features/relationships/components";
import { useChatMutation, useChatOwner, useChatPresence, useConversations, useMembers, useMessages } from "./queries";
import { canManageGroup, mergeMessages } from "./model";
import { chatError } from "./service";
import { useHiddenVault } from "./hidden-vault";

export { sharedContent } from "./MediaScreen";

/** Conversation info, laid out like a chat app's info page: round shortcuts on top, then flat rows grouped by topic. Each task opens its own screen. */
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
  const rows = mergeMessages(query.data?.pages ?? []);
  const type = query.data?.pages[0]?.conversation_type ?? summary?.type;
  const members = useMembers(type === "GROUP" && !hidden ? id : null);
  const role = members.data?.find(member => member.user_id === viewerId)?.role;
  const peer = type === "DIRECT" ? rows.find(m => m.sender_id != null && m.sender_id !== viewerId && m.message_type !== "SYSTEM") : undefined;
  const name = type === "GROUP" ? query.data?.pages[0]?.group_name || summary?.display_name || "Nhóm trò chuyện" : peer?.sender_name || summary?.display_name || "Trò chuyện riêng";
  const avatar = type === "GROUP" ? query.data?.pages[0]?.group_avatar_url ?? summary?.display_avatar_url : peer?.avatar_url ?? summary?.display_avatar_url;
  const presence = useChatPresence(type === "DIRECT" && id != null && !hidden ? [id] : []);
  const active = !!presence?.some(row => row.conversation_id === id && row.active);

  if (id == null || hidden || !owner) return <ScreenContainer><EmptyState title="Không mở được tùy chọn của hội thoại này." /></ScreenContainer>;
  const current = () => owner === questionBankScope();
  const params2 = { conversationId: String(id) };
  const memberCount = members.data?.length ?? summary?.member_count ?? undefined;
  const openProfile = peer?.sender_id != null ? () => router.push({ pathname: "/social/user", params: { userId: String(peer.sender_id) } }) : undefined;
  const hide = () => Alert.alert("Ẩn hội thoại?", "Hội thoại sẽ được chuyển vào kho trò chuyện ẩn. Cần mã PIN để mở lại.", [
    { text: "Hủy", style: "cancel" },
    { text: "Ẩn", onPress: () => { if (!current()) return; scheduleHideConversation(id, () => mutation.mutateAsync({ owner, action: { kind: "hide", conversationId: id } })); router.replace("/chat"); } },
  ]);
  const leave = () => {
    if (role === "CHIEF") { router.push({ pathname: "/chat/group", params: params2 }); return; }
    Alert.alert("Rời nhóm?", "Bạn sẽ rời khỏi hội thoại nhóm.", [
      { text: "Hủy", style: "cancel" },
      { text: "Rời nhóm", style: "destructive", onPress: () => {
        if (!current()) return;
        mutation.mutate({ owner, action: { kind: "leave", conversationId: id } }, { onSuccess: () => { if (current()) router.replace("/chat"); } });
      } },
    ]);
  };
  const search = () => router.push({ pathname: "/chat/search", params: params2 });

  return <ScreenContainer>
    <Stack.Screen options={{ title: "" }} />
    <View style={{ alignItems: "center", gap: 6 }}>
      <View>
        <Avatar uri={avatar} name={name} size={92} />
        {active && <View style={{ position: "absolute", right: 4, bottom: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: c.success, borderWidth: 3, borderColor: c.background }} />}
      </View>
      <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 21, fontWeight: "800", textAlign: "center", marginTop: 4 }}>{name}</Text>
      <Text style={{ color: active ? c.success : c.textMuted, fontSize: 13, fontWeight: active ? "600" : "400" }}>
        {type === "GROUP" ? `Nhóm${memberCount ? ` · ${memberCount} thành viên` : ""}` : active ? "Đang hoạt động" : "Trò chuyện riêng"}
      </Text>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 8, marginTop: 12 }}>
        {type === "GROUP" ? <>
          <QuickAction icon="people" label="Thành viên" onPress={() => router.push({ pathname: "/chat/members", params: params2 })} />
          {!!role && <QuickAction icon="groupAdd" label="Thêm" onPress={() => router.push({ pathname: "/chat/group-add", params: params2 })} />}
          <QuickAction icon="search" label="Tìm kiếm" onPress={search} />
        </> : <>
          {openProfile && <QuickAction icon="person" label="Trang cá nhân" onPress={openProfile} />}
          <QuickAction icon="search" label="Tìm kiếm" onPress={search} />
        </>}
      </View>
    </View>

    <Section title="Thông tin về đoạn chat">
      {type === "GROUP" && <Row icon="people" title="Xem thành viên trong đoạn chat" detail={memberCount ? `${memberCount} thành viên` : undefined} onPress={() => router.push({ pathname: "/chat/members", params: params2 })} />}
      <Row icon="image" title="File phương tiện và liên kết" detail="Ảnh, video và liên kết đã gửi" onPress={() => router.push({ pathname: "/chat/media", params: params2 })} />
      <Row icon="refresh" title="Đồng bộ tin nhắn" detail="Tải lại tin mới nhất" chevron={false} disabled={online === false || query.isFetching} onPress={() => { void query.refetch(); void members.refetch(); }} />
    </Section>

    {type === "GROUP" && canManageGroup(role) && <Section title="Tùy chỉnh">
      <Row icon="edit" title="Đổi tên và ảnh nhóm" onPress={() => router.push({ pathname: "/chat/group-info", params: params2 })} />
      <Row icon="identity" title="Quản lý thành viên" detail="Đổi vai trò, xóa thành viên" onPress={() => router.push({ pathname: "/chat/group", params: params2 })} />
    </Section>}

    <Section title="Quyền riêng tư và hỗ trợ">
      <Row icon="lock" title="Ẩn hội thoại" detail="Chuyển vào kho ẩn, mở lại bằng mã PIN" chevron={false} disabled={online === false || mutation.isPending} onPress={hide} />
      <Row icon="lock" title="Kho trò chuyện ẩn" onPress={() => router.push("/chat/hidden")} />
      {peer?.sender_id != null && <Row icon="warning" title="Báo cáo" detail="Gửi báo cáo vi phạm cho quản trị viên" onPress={() => router.push({ pathname: "/social/report", params: { targetType: "USER", targetId: String(peer.sender_id) } })} />}
      {peer?.sender_id != null && <RelationshipButtons owner={owner} userId={peer.sender_id} actions={["block"]} appearance="menu" onSuccess={() => { if (current()) router.replace("/chat"); }} />}
      {type === "GROUP" && !!role && <Row icon="logout" title="Rời nhóm" danger chevron={role === "CHIEF"} detail={role === "CHIEF" ? "Chọn người kế nhiệm trước khi rời" : undefined}
        disabled={mutation.isPending} onPress={leave} />}
    </Section>
    {type === "DIRECT" && peer?.sender_id == null && <Text style={{ color: c.textMuted, fontSize: 12.5, paddingHorizontal: 4 }}>Chặn và báo cáo có trong trang cá nhân của người này, sau khi họ nhắn tin cho bạn.</Text>}
    <Feedback tone="error" message={mutation.error ? chatError(mutation.error) : null} />
  </ScreenContainer>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors: c } = useAppTheme();
  return <View style={{ gap: 2 }}>
    <Text style={{ color: c.textMuted, fontSize: 13, fontWeight: "600", paddingHorizontal: 4, paddingBottom: 4 }}>{title}</Text>
    {children}
  </View>;
}
function QuickAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ alignItems: "center", gap: 6, width: 84, opacity: pressed ? 0.6 : 1 })}>
    <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceMuted }}><Icon name={icon} size={20} color={c.textPrimary} /></View>
    <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 12.5 }}>{label}</Text>
  </Pressable>;
}
function Row({ icon, title, detail, onPress, disabled, danger = false, chevron = true }: {
  icon: IconName; title: string; detail?: string; onPress: () => void; disabled?: boolean; danger?: boolean; chevron?: boolean;
}) {
  const { colors: c } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${title}: ${detail}` : title} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 10, opacity: disabled ? 0.45 : 1, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
    <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceMuted }}><Icon name={icon} size={18} color={danger ? c.danger : c.textPrimary} /></View>
    <View style={{ flex: 1 }}>
      <Text style={{ color: danger ? c.danger : c.textPrimary, fontSize: 15.5, fontWeight: "500" }}>{title}</Text>
      {!!detail && <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12.5 }}>{detail}</Text>}
    </View>
    {chevron && <Icon name="chevron" size={14} color={c.textMuted} />}
  </Pressable>;
}
