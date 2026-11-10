import { useState } from "react";
import { Alert, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { DEMO_MODE } from "@/demo";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { routeId } from "@/features/questionbank/model";
import { canManageGroup, canRemoveMember, type Member } from "./model";
import { useChatMutation, useChatOwner, useMembers } from "./queries";
import { UserPicker } from "./UserPicker";
import { chatError } from "./service";
export default function GroupScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[] }>(); const id = routeId(params.conversationId); const owner = useChatOwner();
  return owner && id != null ? <GroupBody key={`${owner}:${id}`} owner={owner} id={id} /> : <ScreenContainer><EmptyState title="ID nhóm không hợp lệ" /></ScreenContainer>;
}
function GroupBody({ owner, id }: { owner: string; id: number }) {
  const query = useMembers(id); const userId = useAuthStore(s => s.user?.userId); const { colors: c } = useAppTheme();
  const mutation = useChatMutation(); const [name, setName] = useState(""); const [selected, setSelected] = useState<number[]>([]);
  const self = query.data?.find(member => member.user_id === userId); const disabled = mutation.isPending || DEMO_MODE;
  return <ScreenContainer>
    {DEMO_MODE ? <Feedback tone="info" message="Quản lý nhóm cần Live Mode." /> : query.isPending ? <LoadingState /> : query.error ? <ErrorState message={chatError(query.error)} onRetry={() => void query.refetch()} /> : <>
      <AppButton title="Tải lại thành viên" variant="ghost" disabled={query.isFetching} onPress={() => void query.refetch()} />
      {!query.data?.length && <EmptyState title="Backend chưa trả danh sách thành viên" />}
      {query.data?.map((member, i) => <AppCard key={`${member.user_id}:${i}`}><Text style={{ color: c.textPrimary }}>{member.full_name ?? `ID ${member.user_id ?? "?"}`}</Text>
        {member.role != null && <Text style={{ color: c.textMuted }}>{member.role}</Text>}
        {self?.role === "CHIEF" && member.user_id != null && member.user_id !== self.user_id && (["CHIEF", "VILLAGE_ELDER", "VILLAGER"] as const).map(role => role !== member.role ? <AppButton key={role} title={`Đổi vai trò: ${role}`} variant="ghost" disabled={disabled} onPress={() => Alert.alert("Đổi vai trò thành viên?", role === "CHIEF" ? "Bạn sẽ nhường CHIEF và chuyển thành VILLAGE_ELDER theo backend." : `Vai trò mới: ${role}`, [{ text: "Hủy", style: "cancel" }, { text: "Xác nhận", onPress: () => mutation.mutate({ owner, action: { kind: "role", conversationId: id, userId: member.user_id!, role: role as NonNullable<Member["role"]> } }) }])} /> : null)}
        {self && canRemoveMember(self, member) && <AppButton title="Xóa khỏi nhóm" variant="danger" disabled={disabled} onPress={() => Alert.alert("Xóa thành viên?", member.full_name ?? "Thành viên được chọn", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => { if (owner === questionBankScope()) mutation.mutate({ owner, action: { kind: "remove", conversationId: id, userId: member.user_id! } }); } }])} />}
      </AppCard>)}
      {canManageGroup(self?.role) && <AppCard><AppTextInput label="Tên nhóm mới (tối đa 100 ký tự)" value={name} editable={!disabled} onChangeText={setName} />
        <AppButton title="Đổi tên nhóm" disabled={disabled} loading={mutation.isPending && mutation.variables?.action.kind === "rename"} onPress={() => mutation.mutate({ owner, action: { kind: "rename", conversationId: id, name } })} /></AppCard>}
      {self && <View style={{ gap: 12 }}><Feedback tone="info" message="Backend quyết định quyền thêm thành viên và trả riêng từng trường hợp thành công/thất bại." />
        <UserPicker selected={selected} onChange={setSelected} disabled={disabled} excluded={(query.data ?? []).flatMap(m => m.user_id != null ? [m.user_id] : [])} maximum={200} />
        <AppButton title="Thêm thành viên" disabled={disabled || !selected.length} loading={mutation.isPending && mutation.variables?.action.kind === "add"} onPress={() => mutation.mutate({ owner, action: { kind: "add", conversationId: id, userIds: selected } }, { onSuccess: result => { if (owner === questionBankScope() && result.kind === "add") setSelected(values => values.filter(value => !result.data.added_members?.some(member => member.user_id === value))); } })} />
        <AppButton title="Rời nhóm" variant="danger" disabled={disabled} onPress={() => Alert.alert("Rời nhóm?", "Nếu bạn là CHIEF, backend sẽ tự chọn người kế nhiệm theo quy tắc của server.", [{ text: "Hủy", style: "cancel" }, { text: "Rời nhóm", style: "destructive", onPress: () => mutation.mutate({ owner, action: { kind: "leave", conversationId: id } }, { onSuccess: () => { if (owner === questionBankScope()) router.replace("/chat"); } }) }])} />
      </View>}
    </>}
    {mutation.error && <Feedback tone="error" message={chatError(mutation.error)} />}
    {mutation.isSuccess && <Feedback tone="success" message="Server đã xác nhận thao tác. Dữ liệu nhóm được tải lại." />}
    {mutation.data?.kind === "add" && <AppCard><Text style={{ color: c.textPrimary }}>Thành công: {mutation.data.data.added_members?.length ?? "Không có thông tin"}</Text>
      {mutation.data.data.failed_members?.map((member, i) => <Text key={i} style={{ color: c.danger }}>{member.full_name ?? `ID ${member.user_id}`}: {member.reason ?? "Backend chưa trả lý do"}</Text>)}</AppCard>}
  </ScreenContainer>;
}
