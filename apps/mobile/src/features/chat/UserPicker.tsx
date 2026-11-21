import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AppButton, AppTextInput, Avatar, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { useGroupCandidates } from "./queries";
import { chatError } from "./service";
import type { GroupCandidate } from "./model";

export function UserPicker({ selected, onChange, disabled, excluded = [], maximum, conversationId }: {
  selected: number[]; onChange: (ids: number[]) => void; disabled: boolean;
  excluded?: number[]; maximum: number; conversationId?: number;
}) {
  const [input, setInput] = useState("");
  const [term, setTerm] = useState("");
  const query = useGroupCandidates(term, conversationId);
  const viewer = useAuthStore(s => s.user?.userId);
  const { colors: c } = useAppTheme();
  const seen = new Set<number>(excluded);
  if (viewer != null) seen.add(viewer);
  const users = (query.data?.pages.flatMap(page => page.items) ?? []).filter(user => {
    if (seen.has(user.user_id) || !(user.friend || user.following || user.follower)) return false;
    seen.add(user.user_id);
    return true;
  });
  const search = () => {
    const value = input.trim();
    if (value === term) void query.refetch();
    else setTerm(value);
  };

  return <View style={{ gap: 10 }}>
    <AppTextInput label="Tìm ứng viên tham gia nhóm" value={input} editable={!disabled} onChangeText={setInput} onSubmitEditing={search} />
    <AppButton title="Tìm thành viên" variant="secondary" disabled={disabled} onPress={search} />
    <Text style={{ color: c.textMuted }}>Đã chọn {selected.length}/{maximum}</Text>
    {selected.map(id => <AppButton key={id} compact title={"Bỏ chọn " + (users.find(user => user.user_id === id)?.full_name ?? "ID " + id)}
      variant="ghost" disabled={disabled} onPress={() => onChange(selected.filter(value => value !== id))} />)}
    {query.isPending && <LoadingState />}
    {query.error && <ErrorState message={chatError(query.error)} onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />}
    {!query.isPending && !query.error && !users.length && <EmptyState title="Không có ứng viên phù hợp" />}
    {users.map(user => <CandidateRow key={user.user_id} user={user}
      checked={selected.includes(user.user_id)} disabled={disabled || !!query.error || (!selected.includes(user.user_id) && selected.length >= maximum)}
      onPress={() => onChange(selected.includes(user.user_id) ? selected.filter(id => id !== user.user_id) : [...selected, user.user_id])} />)}
    {query.hasNextPage && <AppButton title="Tải thêm ứng viên" variant="ghost" disabled={disabled || query.isFetching}
      loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />}
  </View>;
}

function CandidateRow({ user, checked, disabled, onPress }: { user: GroupCandidate; checked: boolean; disabled: boolean; onPress: () => void }) {
  const { colors: c } = useAppTheme();
  const relationship = user.friend ? "Bạn bè · Thêm trực tiếp"
    : [user.following ? "Đang theo dõi" : null, user.follower ? "Người theo dõi" : null, "Gửi lời mời"].filter(Boolean).join(" · ");
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked, disabled }} disabled={disabled} onPress={onPress}
    style={{ padding: 10, minHeight: 52, borderRadius: 12, backgroundColor: checked ? c.primarySoft : c.surfaceMuted, flexDirection: "row", alignItems: "center", gap: 10 }}>
    <Avatar size={36} uri={user.avatar_url} name={user.full_name} />
    <View style={{ flex: 1 }}>
      <Text style={{ color: c.textPrimary }}>{user.full_name ?? "ID " + user.user_id}</Text>
      <Text style={{ color: c.textMuted, fontSize: 12 }}>{relationship}</Text>
    </View>
  </Pressable>;
}
