import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AppButton, AppTextInput, Avatar, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { Icon } from "@/components/design";
import { queryClient } from "@/api/query-client";
import { useDebouncedSearch } from "@/hooks/useDebouncedSearch";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { useChatOwner, useConversations, useGroupCandidates } from "./queries";
import { chatError } from "./service";
import type { GroupCandidate } from "./model";
import { directPeerKey } from "./message-cache";
import { rankGroupCandidates, visibleInbox } from "./inbox";
import { useHiddenVault } from "./hidden-vault";

export function UserPicker({ selected, onChange, disabled, excluded = [], maximum, conversationId, showSuggestions = false }: {
  selected: number[]; onChange: (ids: number[]) => void; disabled: boolean;
  excluded?: number[]; maximum: number; conversationId?: number; showSuggestions?: boolean;
}) {
  const [input, setInput] = useState("");
  const [submittedTerm, setTerm] = useState("");
  const [selectedNames, setSelectedNames] = useState<Record<number, string>>({});
  const debouncedTerm = useDebouncedSearch(showSuggestions ? input : "");
  const typed = input.trim();
  const term = showSuggestions ? (typed ? debouncedTerm : "") : submittedTerm;
  const waiting = showSuggestions && typed !== term;
  const suggest = showSuggestions && !typed;
  const owner = useChatOwner();
  const inbox = useConversations(suggest);
  const knownHidden = useHiddenVault(s => s.owner === owner ? s.knownHidden : undefined);
  const query = useGroupCandidates(term, conversationId);
  const viewer = useAuthStore(s => s.user?.userId);
  const { colors: c } = useAppTheme();
  const seen = new Set<number>(excluded);
  if (viewer != null) seen.add(viewer);
  const candidates = (query.data?.pages.flatMap(page => page.items) ?? []).filter(user => {
    if (seen.has(user.user_id) || !(user.friend || user.following || user.follower)) return false;
    seen.add(user.user_id);
    return true;
  });
  const users = suggest && owner ? rankGroupCandidates(candidates, visibleInbox(inbox.data, inbox.error, knownHidden),
    id => queryClient.getQueryData<number>(directPeerKey(owner, id))) : candidates;
  const search = () => {
    if (typed === term) void query.refetch();
    else setTerm(typed);
  };
  const selection = <>
    <Text style={{ color: c.textMuted }}>Đã chọn {selected.length}/{maximum}</Text>
    {selected.map(id => <AppButton key={id} compact title={"Bỏ chọn " + (selectedNames[id] ?? users.find(user => user.user_id === id)?.full_name ?? "tài khoản " + id)}
      variant="ghost" disabled={disabled} onPress={() => onChange(selected.filter(value => value !== id))} />)}
  </>;

  return <View style={{ gap: 10 }}>
    <AppTextInput label={showSuggestions ? "Tìm thành viên" : "Tìm ứng viên tham gia nhóm"} value={input} editable={!disabled} onChangeText={setInput}
      placeholder={showSuggestions ? "Nhập tên để tìm" : undefined} returnKeyType="search" onSubmitEditing={showSuggestions ? undefined : search}
      trailing={showSuggestions ? <View style={{ marginRight: 12 }}><Icon name="search" color={c.textMuted} size={18} /></View> : undefined} />
    {!showSuggestions && <AppButton title="Tìm thành viên" variant="secondary" disabled={disabled} onPress={search} />}
    {suggest && !query.error && users.length > 0 && <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 14, fontWeight: "600" }}>Gợi ý thành viên</Text>}
    {!showSuggestions && selection}
    {(waiting || query.isPending) && <LoadingState />}
    {!waiting && query.error && <ErrorState message={chatError(query.error)} onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />}
    {!waiting && !query.isPending && !query.error && !users.length && <EmptyState title="Không có ứng viên phù hợp" />}
    {!waiting && users.map(user => <CandidateRow key={user.user_id} user={user}
      checked={selected.includes(user.user_id)} disabled={disabled || !!query.error || (!selected.includes(user.user_id) && selected.length >= maximum)}
      onPress={() => {
        if (selected.includes(user.user_id)) onChange(selected.filter(id => id !== user.user_id));
        else {
          const name = user.full_name;
          if (name) setSelectedNames(names => ({ ...names, [user.user_id]: name }));
          onChange([...selected, user.user_id]);
        }
      }} />)}
    {!waiting && query.hasNextPage && <AppButton title="Tải thêm ứng viên" variant="ghost" disabled={disabled || query.isFetching}
      loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />}
    {showSuggestions && selection}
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
    <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: checked ? c.primaryDark : c.border,
      alignItems: "center", justifyContent: "center", backgroundColor: checked ? c.hero : "transparent" }}>
      {checked && <Icon name="check" size={13} color={c.onHero} />}
    </View>
  </Pressable>;
}
