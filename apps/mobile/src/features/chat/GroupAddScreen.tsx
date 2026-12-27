import { useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { routeId } from "@/features/questionbank/model";
import { useChatMutation, useChatOwner, useMembers } from "./queries";
import { UserPicker } from "./UserPicker";
import { chatError } from "./service";

export default function GroupAddScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[] }>(); const id = routeId(params.conversationId); const owner = useChatOwner();
  return owner && id != null ? <AddBody key={`${owner}:${id}`} owner={owner} id={id} /> : <ScreenContainer><EmptyState title="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /></ScreenContainer>;
}

/** Pick people and add them to an existing group; shows who joined, who was invited and who could not be added. */
function AddBody({ owner, id }: { owner: string; id: number }) {
  const { colors: c } = useAppTheme();
  const query = useMembers(id); const userId = useAuthStore(s => s.user?.userId);
  const mutation = useChatMutation(); const [selected, setSelected] = useState<number[]>([]);
  const disabled = mutation.isPending;
  if (query.isPending) return <ScreenContainer><LoadingState /></ScreenContainer>;
  if (query.error) return <ScreenContainer><ErrorState message={chatError(query.error)} onRetry={() => void query.refetch()} /></ScreenContainer>;
  if (!query.data?.some(member => member.user_id === userId)) return <ScreenContainer><EmptyState title="Bạn không còn trong nhóm này" /></ScreenContainer>;
  const result = mutation.data?.kind === "add" ? mutation.data.data : undefined;
  const bar = <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.divider }}>
    <AppButton title={selected.length ? `Thêm ${selected.length} người vào nhóm` : "Thêm thành viên"} icon="groupAdd" disabled={disabled || !selected.length} loading={disabled}
      onPress={() => mutation.mutate({ owner, action: { kind: "add", conversationId: id, userIds: selected } }, { onSuccess: done => {
        if (owner === questionBankScope() && done.kind === "add") setSelected(values => values.filter(value => done.data.failed_members?.some(member => member.user_id === value)));
      } })} />
  </View>;
  return <ScreenContainer backToTop={{ bottom: 96 }} overlay={bar}>
    <Text style={{ color: c.textMuted, fontSize: 13, lineHeight: 18 }}>Bạn bè được thêm ngay; người khác sẽ nhận lời mời. Nếu ai đó không thêm được, lý do sẽ hiện bên dưới.</Text>
    <UserPicker conversationId={id} selected={selected} onChange={setSelected} disabled={disabled} excluded={query.data.flatMap(m => m.user_id != null ? [m.user_id] : [])} maximum={200} />
    <Feedback tone="error" message={mutation.error ? chatError(mutation.error) : null} />
    {result && <View style={{ gap: 4, padding: 14, borderRadius: 14, backgroundColor: c.surface }}>
      <Text style={{ color: c.textPrimary, fontWeight: "600" }}>Đã thêm trực tiếp: {result.added_members?.length ?? 0} người</Text>
      {result.invited_member_count != null && <Text style={{ color: c.textPrimary }}>Đã gửi lời mời: {result.invited_member_count} người</Text>}
      {result.failed_members?.map((member, i) => <Text key={i} style={{ color: c.danger }}>{member.full_name ?? "Một người dùng"}: {member.reason ?? "Không thêm được"}</Text>)}
    </View>}
  </ScreenContainer>;
}
