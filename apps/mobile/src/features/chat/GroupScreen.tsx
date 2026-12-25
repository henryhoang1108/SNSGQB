import { useState, type ReactNode } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Icon, type IconName } from "@/components/design";
import { AppButton, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { routeId } from "@/features/questionbank/model";
import { canRemoveMember, memberRoleLabels, type Member } from "./model";
import { useChatMutation, useChatOwner, useMembers } from "./queries";
import { chatError } from "./service";
import { sortPeople, type PeopleOrder } from "@/features/relationships/list.model";

type Role = NonNullable<Member["role"]>;
const ROLES: Role[] = ["CHIEF", "VILLAGE_ELDER", "VILLAGER"];

export default function GroupScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[] }>(); const id = routeId(params.conversationId); const owner = useChatOwner();
  return owner && id != null ? <GroupBody key={`${owner}:${id}`} owner={owner} id={id} /> : <ScreenContainer><EmptyState title="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /></ScreenContainer>;
}

/** Managing a group's members: change roles, remove people, and (for the chief) pick a successor before leaving. Viewing, adding and renaming live on their own screens. */
function GroupBody({ owner, id }: { owner: string; id: number }) {
  const query = useMembers(id); const userId = useAuthStore(s => s.user?.userId); const { colors: c } = useAppTheme();
  const mutation = useChatMutation();
  const [order, setOrder] = useState<PeopleOrder>("name");
  const [openId, setOpenId] = useState<number>();
  const [pickSuccessor, setPickSuccessor] = useState(false);
  const [successorId, setSuccessorId] = useState<number>();
  const members = query.data ?? [];
  const self = members.find(member => member.user_id === userId); const disabled = mutation.isPending;
  const successors = members.filter(member => member.user_id != null && member.user_id > 0 && member.user_id !== userId);
  const successor = successors.find(member => member.user_id === successorId);
  const chief = self?.role === "CHIEF";

  function changeRole(member: Member, role: Role) {
    Alert.alert("Đổi vai trò thành viên?", role === "CHIEF" ? "Bạn sẽ nhường vị trí Tù trưởng và trở thành Già làng."
      : `${member.full_name ?? "Thành viên"} sẽ trở thành ${memberRoleLabels[role]}.`, [
      { text: "Hủy", style: "cancel" },
      { text: "Xác nhận", onPress: () => { if (owner === questionBankScope()) mutation.mutate({ owner, action: { kind: "role", conversationId: id, userId: member.user_id!, role } }); } },
    ]);
  }
  function remove(member: Member) {
    Alert.alert("Xóa thành viên?", member.full_name ?? "Thành viên được chọn", [
      { text: "Hủy", style: "cancel" },
      { text: "Xóa", style: "destructive", onPress: () => { if (owner === questionBankScope()) mutation.mutate({ owner, action: { kind: "remove", conversationId: id, userId: member.user_id! } }); } },
    ]);
  }
  function leave() {
    if (disabled || !self || owner !== questionBankScope() || (chief && successorId != null && !successor)) return;
    const newChiefId = chief ? successor?.user_id ?? undefined : undefined;
    const description = newChiefId != null ? "Chuyển quyền Tù trưởng cho " + (successor?.full_name ?? "thành viên đã chọn") + "."
      : chief ? "Hệ thống sẽ tự chọn Tù trưởng mới." : "Bạn sẽ rời khỏi hội thoại nhóm.";
    Alert.alert("Rời nhóm?", description, [
      { text: "Hủy", style: "cancel" },
      { text: "Rời nhóm", style: "destructive", onPress: () => {
        if (owner !== questionBankScope()) return;
        mutation.mutate({ owner, action: { kind: "leave", conversationId: id, ...(newChiefId == null ? {} : { newChiefId }) } }, {
          onSuccess: () => { if (owner === questionBankScope()) router.replace("/chat"); },
        });
      } },
    ]);
  }

  if (query.isPending) return <ScreenContainer><LoadingState /></ScreenContainer>;
  if (query.error) return <ScreenContainer><ErrorState message={chatError(query.error)} onRetry={() => void query.refetch()} /></ScreenContainer>;
  return <ScreenContainer>
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 4 }}>
        <Text style={{ flex: 1, color: c.textSecondary, fontSize: 13, fontWeight: "700" }}>{members.length} thành viên</Text>
        {members.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel={order === "name" ? "Đang xếp theo tên A–Z, chạm để xếp theo thứ tự vào nhóm" : "Đang xếp theo thứ tự vào nhóm, chạm để xếp theo tên A–Z"}
          hitSlop={8} onPress={() => setOrder(order === "name" ? "recent" : "name")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, opacity: pressed ? 0.6 : 1 })}>
          <Icon name="filter" size={13} color={c.primaryDark} />
          <Text style={{ color: c.primaryDark, fontSize: 13, fontWeight: "600" }}>{order === "name" ? "Tên A–Z" : "Thứ tự vào nhóm"}</Text>
        </Pressable>}
      </View>
      {!members.length ? <EmptyState title="Chưa tải được danh sách thành viên" /> : <Group>
        {sortPeople(members, order, m => m.full_name).map((member, i) => {
          const roles = chief && member.user_id != null && member.user_id !== self?.user_id ? ROLES.filter(role => role !== member.role) : [];
          const removable = !!self && canRemoveMember(self, member);
          const actionable = roles.length > 0 || removable;
          const open = actionable && openId === member.user_id;
          return <View key={`${member.user_id}:${i}`}>
            <Pressable accessibilityRole={actionable ? "button" : undefined} accessibilityLabel={`${member.full_name ?? "Thành viên"}${member.role ? `, ${memberRoleLabels[member.role]}` : ""}`}
              accessibilityState={actionable ? { expanded: open } : undefined} disabled={!actionable} onPress={() => setOpenId(open ? undefined : member.user_id ?? undefined)}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
              <Avatar uri={member.avatar_url} frameUri={member.frame_url} name={member.full_name} size={40} />
              <View style={{ flex: 1, gap: 1 }}>
                <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 15, fontWeight: "600" }}>{member.full_name ?? "Thành viên"}{member.user_id === userId ? " (bạn)" : ""}</Text>
                {member.role != null && <Text style={{ color: member.role === "VILLAGER" ? c.textMuted : c.primaryDark, fontSize: 12.5, fontWeight: member.role === "VILLAGER" ? "400" : "600" }}>{memberRoleLabels[member.role]}</Text>}
              </View>
              {actionable && <Icon name={open ? "close" : "more"} size={16} color={c.textMuted} />}
            </Pressable>
            {open && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingLeft: 66, paddingRight: 14, paddingBottom: 12 }}>
              {roles.map(role => <AppButton key={role} compact variant="secondary" title={`Đặt làm ${memberRoleLabels[role]}`} disabled={disabled} onPress={() => changeRole(member, role)} />)}
              {removable && <AppButton compact variant="ghost" title="Xóa khỏi nhóm" disabled={disabled} onPress={() => remove(member)} />}
            </View>}
            {i < members.length - 1 && <View style={{ height: 1, marginLeft: 66, backgroundColor: c.divider }} />}
          </View>;
        })}
      </Group>}
    </View>

    <Feedback tone="error" message={mutation.error ? chatError(mutation.error) : null} />
    {mutation.isSuccess && <Feedback tone="success" message="Đã lưu thay đổi." />}

    {self && <Group>
      {chief && successors.length > 0 && <>
        <LinkRow icon="person" title="Người kế nhiệm khi bạn rời nhóm" detail={successor?.full_name ?? (successorId != null ? "Không còn trong nhóm" : "Để hệ thống chọn")}
          expanded={pickSuccessor} onPress={() => setPickSuccessor(value => !value)} />
        {pickSuccessor && <View style={{ paddingLeft: 52, paddingRight: 14, paddingBottom: 8 }}>
          {[{ id: undefined as number | undefined, name: "Để hệ thống chọn" }, ...successors.map(m => ({ id: m.user_id!, name: m.full_name ?? "Thành viên" }))].map(choice =>
            <Pressable key={choice.id ?? "auto"} accessibilityRole="radio" accessibilityLabel={choice.name} accessibilityState={{ checked: successorId === choice.id }} disabled={disabled}
              onPress={() => { setSuccessorId(choice.id); setPickSuccessor(false); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, opacity: pressed ? 0.6 : 1 })}>
              <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: successorId === choice.id ? c.primaryDark : c.divider, alignItems: "center", justifyContent: "center" }}>
                {successorId === choice.id && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.primaryDark }} />}
              </View>
              <Text style={{ color: c.textPrimary, fontSize: 14.5 }}>{choice.name}</Text>
            </Pressable>)}
        </View>}
        <View style={{ height: 1, marginLeft: 52, backgroundColor: c.divider }} />
      </>}
      {chief && successorId != null && !successor && <View style={{ paddingHorizontal: 14, paddingTop: 8 }}><Feedback tone="error" message="Thành viên đã chọn không còn trong nhóm. Hãy chọn lại." /></View>}
      <LinkRow icon="logout" title="Rời nhóm" danger disabled={disabled || (chief && successorId != null && !successor)} onPress={leave} />
    </Group>}
  </ScreenContainer>;
}

/** Flat grouped list in one surface, rows separated by hairlines instead of a card per row. */
function Group({ children }: { children: ReactNode }) {
  const { colors: c } = useAppTheme();
  return <View style={{ borderRadius: 14, backgroundColor: c.surface, overflow: "hidden" }}>{children}</View>;
}

function LinkRow({ icon, title, detail, onPress, danger = false, disabled = false, expanded }: {
  icon: IconName; title: string; detail?: string; onPress: () => void; danger?: boolean; disabled?: boolean; expanded?: boolean;
}) {
  const { colors: c } = useAppTheme();
  const tint = danger ? c.danger : c.textPrimary;
  return <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${title}: ${detail}` : title} accessibilityState={{ disabled, expanded }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 50, paddingHorizontal: 14, paddingVertical: 10, opacity: disabled ? 0.45 : 1, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
    <Icon name={icon} size={20} color={danger ? c.danger : c.primaryDark} />
    <View style={{ flex: 1, gap: 1 }}>
      <Text style={{ color: tint, fontSize: 15, fontWeight: danger ? "600" : "500" }}>{title}</Text>
      {!!detail && <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 12.5 }}>{detail}</Text>}
    </View>
    {!danger && <Icon name={expanded ? "chevronDown" : "chevron"} size={14} color={c.textMuted} />}
  </Pressable>;
}
