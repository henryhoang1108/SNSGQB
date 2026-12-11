import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { AppButton, AppTextInput, Avatar, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { Icon } from "@/components/design";
import { SearchField } from "@/components/Chip";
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
  const [selectedAvatars, setSelectedAvatars] = useState<Record<number, string>>({});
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
  const selection = <View style={{ gap: 8 }}>
    {(!showSuggestions || selected.length > 0) && <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.3 }}>ĐÃ CHỌN {selected.length}{showSuggestions ? "" : "/" + maximum}</Text>}
    {selected.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingTop: 4 }}>
      {selected.map(id => {
        const person = users.find(user => user.user_id === id);
        const name = selectedNames[id] ?? person?.full_name ?? "Tài khoản " + id;
        return <Pressable key={id} accessibilityRole="button" accessibilityLabel={"Bỏ chọn " + name} disabled={disabled} onPress={() => onChange(selected.filter(value => value !== id))}
          style={({ pressed }) => ({ width: 60, alignItems: "center", gap: 4, opacity: pressed ? 0.7 : 1 })}>
          <View><Avatar size={48} uri={selectedAvatars[id] ?? person?.avatar_url} name={name} />
            <View style={{ position: "absolute", top: -3, right: -3, width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: c.textMuted, borderWidth: 2, borderColor: c.surface }}>
              <Icon name="close" size={9} color={c.surface} /></View></View>
          <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 11 }}>{name.trim().split(/\s+/).pop()}</Text>
        </Pressable>;
      })}
    </ScrollView>}
  </View>;

  return <View style={{ gap: 10 }}>
    {showSuggestions ? <SearchField label="Tìm thành viên" value={input} onChangeText={setInput} placeholder="Tìm bạn bè, người theo dõi…" maxLength={100} />
      : <AppTextInput label="Tìm ứng viên tham gia nhóm" value={input} editable={!disabled} onChangeText={setInput} returnKeyType="search" onSubmitEditing={search} />}
    {!showSuggestions && <AppButton title="Tìm thành viên" variant="secondary" disabled={disabled} onPress={search} />}
    {showSuggestions && selection}
    {suggest && !query.error && users.length > 0 && <Text accessibilityRole="header" style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.3, paddingTop: 4 }}>Gợi ý thành viên</Text>}
    {!showSuggestions && selection}
    {(waiting || query.isPending) && <LoadingState />}
    {!waiting && query.error && <ErrorState message={chatError(query.error)} onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />}
    {!waiting && !query.isPending && !query.error && !users.length && <EmptyState title="Không có ứng viên phù hợp" description="Chỉ thêm được bạn bè và người có theo dõi qua lại với bạn. Muốn mời giảng viên, hãy theo dõi giảng viên đó trước." />}
    {!waiting && users.map(user => <CandidateRow key={user.user_id} user={user}
      checked={selected.includes(user.user_id)} disabled={disabled || !!query.error || (!selected.includes(user.user_id) && selected.length >= maximum)}
      onPress={() => {
        if (selected.includes(user.user_id)) onChange(selected.filter(id => id !== user.user_id));
        else {
          const name = user.full_name;
          if (name) setSelectedNames(names => ({ ...names, [user.user_id]: name }));
          const avatar = user.avatar_url;
          if (avatar) setSelectedAvatars(values => ({ ...values, [user.user_id]: avatar }));
          onChange([...selected, user.user_id]);
        }
      }} />)}
    {!waiting && query.hasNextPage && <AppButton title="Tải thêm ứng viên" variant="ghost" disabled={disabled || query.isFetching}
      loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />}
  </View>;
}

function CandidateRow({ user, checked, disabled, onPress }: { user: GroupCandidate; checked: boolean; disabled: boolean; onPress: () => void }) {
  const { colors: c } = useAppTheme();
  const relationship = user.friend ? "Bạn bè · thêm ngay"
    : [user.following ? "Đang theo dõi" : null, user.follower ? "Theo dõi bạn" : null].filter(Boolean).join(" · ") + " · sẽ gửi lời mời";
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={`${user.full_name ?? "Tài khoản " + user.user_id}, ${relationship}`} accessibilityState={{ checked, disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ paddingVertical: 8, paddingHorizontal: 6, minHeight: 56, borderRadius: 14, backgroundColor: pressed ? c.surfaceMuted : "transparent", flexDirection: "row", alignItems: "center", gap: 12, opacity: disabled && !checked ? 0.5 : 1 })}>
    <Avatar size={44} uri={user.avatar_url} name={user.full_name} />
    <View style={{ flex: 1, gap: 2 }}>
      <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 15, fontWeight: "600" }}>{user.full_name ?? "Tài khoản " + user.user_id}</Text>
      <Text numberOfLines={1} style={{ color: user.friend ? c.primaryDark : c.textMuted, fontSize: 12 }}>{relationship}</Text>
    </View>
    <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: checked ? 0 : 2, borderColor: c.border,
      alignItems: "center", justifyContent: "center", backgroundColor: checked ? c.primaryDark : "transparent" }}>
      {checked && <Icon name="check" size={14} color={c.onHero} />}
    </View>
  </Pressable>;
}
