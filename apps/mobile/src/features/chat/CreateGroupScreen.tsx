import { useRef, useState } from "react";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { Feedback, LoadingState } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useChatMutation, useChatOwner } from "./queries";
import { UserPicker } from "./UserPicker";
import { GroupInfoEditor } from "./GroupInfoEditor";
import { groupSchema } from "./model";
import { chatError } from "./service";
export default function CreateGroupScreen() {
  const owner = useChatOwner(); return owner ? <CreateGroup key={owner} owner={owner} /> : <LoadingState />;
}
function CreateGroup({ owner }: { owner: string }) {
  const { colors: c } = useAppTheme();
  const [ids, setIds] = useState<number[]>([]); const [error, setError] = useState<string | null>(null); const mutation = useChatMutation();
  const sending = useRef(false);
  const disabled = mutation.isPending || mutation.isSuccess;
  return <GroupInfoEditor owner={owner} creating pending={disabled} memberCount={ids.length} minimumMembers={2} onSave={({ name = "", avatarUrl }) => {
      if (disabled || sending.current || owner !== questionBankScope()) return;
      const parsed = groupSchema.safeParse({ name, member_ids: ids, avatar_url: avatarUrl }); if (!parsed.success) { setError(chatError(parsed.error)); return; } setError(null);
      sending.current = true;
      mutation.mutate({ owner, action: { kind: "group", name, memberIds: ids, avatarUrl } }, { onSuccess: result => {
        if (owner === questionBankScope() && result.kind === "group" && result.data.conversation_id != null) router.replace({ pathname: "/chat/room", params: { conversationId: String(result.data.conversation_id) } });
      }, onSettled: () => { sending.current = false; } });
    }}>
      <Feedback tone="error" message={error || (mutation.error ? chatError(mutation.error) : null)} />
      {mutation.isSuccess && <Feedback tone="success" message="Đã tạo nhóm. Bạn có thể mở nhóm từ danh sách hội thoại." />}
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 17, fontWeight: "800" }}>Thêm thành viên</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="info" size={13} color={c.textMuted} />
          <Text style={{ flex: 1, color: c.textMuted, fontSize: 12, lineHeight: 17 }}>Bạn bè vào nhóm ngay · người theo dõi sẽ nhận lời mời</Text>
        </View>
      </View>
      <UserPicker selected={ids} onChange={setIds} disabled={disabled} maximum={99} showSuggestions />
    </GroupInfoEditor>;
}
