import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Icon } from "@/components/design";
import { SearchField } from "@/components/Chip";
import { Avatar, EmptyState, ErrorState, LoadingState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId, searchText } from "@/features/questionbank/model";
import { sortPeople, type PeopleOrder } from "@/features/relationships/list.model";
import { memberRoleLabels } from "./model";
import { useMembers } from "./queries";
import { chatError } from "./service";

/** Read-only member list of a group. Tapping someone opens their profile; managing roles lives on its own screen. */
export default function MembersScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[] }>(); const id = routeId(params.conversationId);
  const { colors: c } = useAppTheme(); const userId = useAuthStore(s => s.user?.userId);
  const query = useMembers(id);
  const [order, setOrder] = useState<PeopleOrder>("name");
  const [search, setSearch] = useState("");
  if (id == null) return <ScreenContainer><EmptyState title="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /></ScreenContainer>;
  if (query.isPending) return <ScreenContainer><LoadingState /></ScreenContainer>;
  if (query.error) return <ScreenContainer><ErrorState message={chatError(query.error)} onRetry={() => void query.refetch()} /></ScreenContainer>;
  const members = query.data ?? [];
  const shown = sortPeople(members, order, m => m.full_name).filter(m => searchText(m.full_name ?? "").includes(searchText(search)));
  return <ScreenContainer>
    {members.length > 6 && <SearchField label="Tìm thành viên" value={search} onChangeText={setSearch} />}
    <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 4 }}>
      <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13, fontWeight: "700" }}>{members.length} thành viên</Text>
      {members.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel={order === "name" ? "Đang xếp theo tên A–Z, chạm để xếp theo thứ tự vào nhóm" : "Đang xếp theo thứ tự vào nhóm, chạm để xếp theo tên A–Z"}
        hitSlop={8} onPress={() => setOrder(order === "name" ? "recent" : "name")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, opacity: pressed ? 0.6 : 1 })}>
        <Icon name="filter" size={13} color={c.primaryDark} />
        <Text style={{ color: c.primaryDark, fontSize: 13, fontWeight: "600" }}>{order === "name" ? "Tên A–Z" : "Thứ tự vào nhóm"}</Text>
      </Pressable>}
    </View>
    {!shown.length ? <EmptyState title={search.trim() ? "Không tìm thấy thành viên" : "Chưa tải được danh sách thành viên"} />
      : <View style={{ borderRadius: 14, backgroundColor: c.surface, overflow: "hidden" }}>
        {shown.map((member, i) => {
          const self = member.user_id === userId;
          const open = !self && member.user_id != null ? () => router.push({ pathname: "/social/user", params: { userId: String(member.user_id) } }) : undefined;
          return <View key={`${member.user_id}:${i}`}>
            <Pressable accessibilityRole={open ? "button" : undefined} accessibilityLabel={`${member.full_name ?? "Thành viên"}${member.role ? `, ${memberRoleLabels[member.role]}` : ""}${self ? ", bạn" : ""}`}
              disabled={!open} onPress={open} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
              <Avatar uri={member.avatar_url} frameUri={member.frame_url} name={member.full_name} size={40} />
              <View style={{ flex: 1, gap: 1 }}>
                <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 15, fontWeight: "600" }}>{member.full_name ?? "Thành viên"}{self ? " (bạn)" : ""}</Text>
                {member.role != null && <Text style={{ color: member.role === "VILLAGER" ? c.textMuted : c.primaryDark, fontSize: 12.5, fontWeight: member.role === "VILLAGER" ? "400" : "600" }}>{memberRoleLabels[member.role]}</Text>}
              </View>
              {open && <Icon name="chevron" size={14} color={c.textMuted} />}
            </Pressable>
            {i < shown.length - 1 && <View style={{ height: 1, marginLeft: 66, backgroundColor: c.divider }} />}
          </View>;
        })}
      </View>}
  </ScreenContainer>;
}
