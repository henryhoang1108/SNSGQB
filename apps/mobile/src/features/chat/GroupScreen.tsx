import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AppButton, AppCard, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { routeId } from "@/features/questionbank/model";
import { canManageGroup, canRemoveMember, memberRoleLabels } from "./model";
import { useChatMutation, useChatOwner, useMembers } from "./queries";
import { GroupInfoEditor } from "./GroupInfoEditor";
import { UserPicker } from "./UserPicker";
import { chatError } from "./service";
import { sortPeople, type PeopleOrder } from "@/features/relationships/list.model";
export default function GroupScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[] }>(); const id = routeId(params.conversationId); const owner = useChatOwner();
  return owner && id != null ? <GroupBody key={`${owner}:${id}`} owner={owner} id={id} /> : <ScreenContainer><EmptyState title="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /></ScreenContainer>;
}
function GroupBody({ owner, id }: { owner: string; id: number }) {
  const query = useMembers(id); const userId = useAuthStore(s => s.user?.userId); const { colors: c } = useAppTheme();
  const mutation = useChatMutation(); const [selected, setSelected] = useState<number[]>([]);
  const [showSuccessors, setShowSuccessors] = useState(false);
  const [order, setOrder] = useState<PeopleOrder>("name");
  const [successorId, setSuccessorId] = useState<number>();
  const self = query.data?.find(member => member.user_id === userId); const disabled = mutation.isPending;
  const successors = (query.data ?? []).filter(member => member.user_id != null && member.user_id > 0 && member.user_id !== userId);
  const successor = successors.find(member => member.user_id === successorId);
  const chief = self?.role === "CHIEF";

  function leave() {
    if (disabled || !self || owner !== questionBankScope() || (chief && successorId != null && !successor)) return;
    const newChiefId = chief ? successor?.user_id ?? undefined : undefined;
    const description = newChiefId != null ? "Chuyển quyền cho " + (successor?.full_name ?? "ID " + newChiefId) + "."
      : chief ? "Hệ thống sẽ tự chọn trưởng nhóm mới." : "Bạn sẽ rời khỏi hội thoại nhóm.";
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
  return <ScreenContainer>
    {query.isPending ? <LoadingState /> : query.error ? <ErrorState message={chatError(query.error)} onRetry={() => void query.refetch()} /> : <>
      <AppButton title="Tải lại thành viên" variant="ghost" disabled={query.isFetching} onPress={() => void query.refetch()} />
      {!query.data?.length && <EmptyState title="Chưa tải được danh sách thành viên" />}
      {!!query.data?.length && <View accessibilityRole="radiogroup" accessibilityLabel="Sắp xếp thành viên" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <Text style={{ color: c.textMuted, fontSize: 13 }}>Sắp xếp:</Text>
        {([["name", "Tên A–Z"], ["recent", "Thứ tự vào nhóm"]] as const).map(([value, label]) => <AppButton key={value} compact title={label} selected={order === value}
          variant={order === value ? "primary" : "secondary"} onPress={() => setOrder(value)} />)}
      </View>}
      {sortPeople(query.data ?? [], order, m => m.full_name).map((member, i) => <AppCard key={`${member.user_id}:${i}`}><Text style={{ color: c.textPrimary }}>{member.full_name ?? "Thành viên"}</Text>
        {member.role != null && <Text style={{ color: c.textMuted }}>{memberRoleLabels[member.role]}</Text>}
        {self?.role === "CHIEF" && member.user_id != null && member.user_id !== self.user_id && (["CHIEF", "VILLAGE_ELDER", "VILLAGER"] as const).map(role => role !== member.role ? <AppButton key={role} title={"Đổi vai trò: " + memberRoleLabels[role]} variant="ghost" disabled={disabled} onPress={() => Alert.alert("Đổi vai trò thành viên?", role === "CHIEF" ? "Bạn sẽ nhường vị trí Tù trưởng và trở thành Già làng." : memberRoleLabels[role], [{ text: "Hủy", style: "cancel" }, { text: "Xác nhận", onPress: () => mutation.mutate({ owner, action: { kind: "role", conversationId: id, userId: member.user_id!, role } }) }])} /> : null)}
        {self && canRemoveMember(self, member) && <AppButton title="Xóa khỏi nhóm" variant="danger" disabled={disabled} onPress={() => Alert.alert("Xóa thành viên?", member.full_name ?? "Thành viên được chọn", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => { if (owner === questionBankScope()) mutation.mutate({ owner, action: { kind: "remove", conversationId: id, userId: member.user_id! } }); } }])} />}
      </AppCard>)}
      {canManageGroup(self?.role) && <GroupInfoEditor owner={owner} pending={disabled} onSave={(updates, onSaved) => {
        if (owner === questionBankScope() && canManageGroup(self?.role)) {
          mutation.mutate({ owner, action: { kind: "rename", conversationId: id, ...updates } }, { onSuccess: onSaved });
        }
      }} />}
      {self && <View style={{ gap: 12 }}><Feedback tone="info" message="Một số người có thể không thêm được vào nhóm; kết quả sẽ hiện cho từng người." />
        <UserPicker conversationId={id} selected={selected} onChange={setSelected} disabled={disabled} excluded={(query.data ?? []).flatMap(m => m.user_id != null ? [m.user_id] : [])} maximum={200} />
        <AppButton title="Thêm thành viên" disabled={disabled || !selected.length} loading={mutation.isPending && mutation.variables?.action.kind === "add"} onPress={() => mutation.mutate({ owner, action: { kind: "add", conversationId: id, userIds: selected } }, { onSuccess: result => { if (owner === questionBankScope() && result.kind === "add") setSelected(values => values.filter(value => result.data.failed_members?.some(member => member.user_id === value))); } })} />
        {chief && successors.length > 0 && <>
          <AppButton title={showSuccessors ? "Ẩn danh sách kế nhiệm" : "Chọn người kế nhiệm"} variant="secondary"
            disabled={disabled} onPress={() => setShowSuccessors(value => !value)} />
          {successor && <Text style={{ color: c.textMuted }}>Kế nhiệm: {successor.full_name ?? "ID " + successor.user_id}</Text>}
          {showSuccessors && <AppCard>
            <AppButton title="Để hệ thống chọn" variant="ghost" selected={successorId == null} disabled={disabled} onPress={() => setSuccessorId(undefined)} />
            {successors.map(member => <AppButton key={member.user_id} title={member.full_name ?? "ID " + member.user_id}
              description={member.role == null ? undefined : memberRoleLabels[member.role]} variant="secondary"
              selected={successorId === member.user_id} disabled={disabled} onPress={() => { setSuccessorId(member.user_id!); setShowSuccessors(false); }} />)}
          </AppCard>}
        </>}
        {chief && successorId != null && !successor && <Feedback tone="error" message="Thành viên đã chọn không còn trong nhóm. Hãy chọn lại." />}
        <AppButton title="Rời nhóm" variant="danger" disabled={disabled || (chief && successorId != null && !successor)} onPress={leave} />
      </View>}
    </>}
    {mutation.error && <Feedback tone="error" message={chatError(mutation.error)} />}
    {mutation.isSuccess && <Feedback tone="success" message="Đã lưu thay đổi." />}
    {mutation.data?.kind === "add" && <AppCard><Text style={{ color: c.textPrimary }}>Đã thêm trực tiếp: {mutation.data.data.added_members?.length ?? "Chưa có số liệu"}</Text>
      {mutation.data.data.invited_member_count != null && <Text style={{ color: c.textPrimary }}>Đã gửi lời mời: {mutation.data.data.invited_member_count}</Text>}
      {mutation.data.data.failed_members?.map((member, i) => <Text key={i} style={{ color: c.danger }}>{member.full_name ?? "Một người dùng"}: {member.reason ?? "Không rõ lý do"}</Text>)}</AppCard>}
  </ScreenContainer>;
}
