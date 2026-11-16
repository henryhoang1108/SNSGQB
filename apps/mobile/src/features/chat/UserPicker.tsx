import { useState } from "react";
import { Text, View } from "react-native";
import { AppButton, AppTextInput, EmptyState, ErrorState, LoadingState } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { useUserSearch } from "@/features/relationships/queries";
import { relationshipError } from "@/features/relationships/service";
export function UserPicker({ selected, onChange, disabled, excluded = [], maximum }: { selected: number[]; onChange: (ids: number[]) => void; disabled: boolean; excluded?: number[]; maximum: number }) {
  const [input, setInput] = useState(""); const [term, setTerm] = useState(""); const query = useUserSearch(term); const viewer = useAuthStore(s => s.user?.userId); const { colors: c } = useAppTheme();
  const users = query.data?.pages.flatMap(page => page.items?.flatMap(row => row.type === "USER" && row.user?.user_id != null && row.user.user_id !== viewer && !excluded.includes(row.user.user_id) ? [row.user] : []) ?? []) ?? [];
  return <View style={{ gap: 10 }}><AppTextInput label="Tìm người dùng để chọn thành viên" value={input} editable={!disabled} onChangeText={setInput} onSubmitEditing={() => setTerm(input.trim())} />
    <AppButton title="Tìm thành viên" variant="secondary" disabled={disabled || !input.trim()} onPress={() => { const next = input.trim(); if (next === term) void query.refetch(); else setTerm(next); }} />
    <Text style={{ color: c.textMuted }}>Đã chọn {selected.length}/{maximum}: {selected.join(", ") || "Chưa chọn"}</Text>
    {selected.map(id => <AppButton key={id} title={`Bỏ chọn ID ${id}`} variant="ghost" disabled={disabled} onPress={() => onChange(selected.filter(value => value !== id))} />)}
    {term && query.isPending && <LoadingState />}{query.error && <ErrorState message={relationshipError(query.error)} onRetry={() => void query.refetch()} />}
    {term && !query.isPending && !query.error && !users.length && <EmptyState title="Không có thành viên phù hợp" />}
    {users.map((user, i) => <AppButton key={`${user.user_id}:${i}`} title={`${selected.includes(user.user_id!) ? "✓ " : ""}${user.full_name ?? `ID ${user.user_id}`}`} variant="secondary" disabled={disabled || (!selected.includes(user.user_id!) && selected.length >= maximum)} onPress={() => {
      const id = user.user_id!; onChange(selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id]);
    }} />)}
    {query.hasNextPage && <AppButton title="Tải thêm người dùng" variant="ghost" disabled={disabled || query.isFetchingNextPage} loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />}
  </View>;
}
