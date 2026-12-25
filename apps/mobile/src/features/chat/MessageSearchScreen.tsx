import { useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { SearchField } from "@/components/Chip";
import { AppButton, EmptyState, ErrorState, LoadingState, ScreenContainer } from "@/components/ui";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDateTime } from "@/utils/date-time";
import { routeId, searchText } from "@/features/questionbank/model";
import { mergeMessages, type Message } from "./model";
import { useChatOwner, useMessages } from "./queries";
import { chatError } from "./service";
import { useHiddenVault } from "./hidden-vault";

/** Messages in the loaded history whose text contains the search, accents ignored. Older messages are searched after loading them. */
export function searchMessages(rows: Message[], term: string) {
  const wanted = searchText(term);
  if (!wanted) return [];
  return rows.filter(m => !m.revoked && m.message_type !== "SYSTEM" && !!m.content && searchText(m.content).includes(wanted))
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
}

export default function MessageSearchScreen() {
  const params = useLocalSearchParams<{ conversationId?: string | string[] }>(); const id = routeId(params.conversationId);
  const owner = useChatOwner(); const online = useNetworkStore(s => s.online); const { colors: c } = useAppTheme();
  const vault = useHiddenVault();
  const hidden = id != null && vault.owner === owner && !!vault.knownHidden[id];
  const query = useMessages(hidden ? null : id);
  const [term, setTerm] = useState("");
  if (id == null || hidden || !owner) return <ScreenContainer><EmptyState title="Không tìm được trong hội thoại này." /></ScreenContainer>;
  const rows = mergeMessages(query.data?.pages ?? []);
  const found = searchMessages(rows, term);
  return <ScreenContainer>
    <SearchField label="Tìm tin nhắn" placeholder="Nhập từ cần tìm" value={term} onChangeText={setTerm} autoFocus />
    {query.isPending && !query.data ? <LoadingState /> : query.error && !query.data ? <ErrorState message={chatError(query.error)} onRetry={() => void query.refetch()} /> : <>
      <Text style={{ color: c.textMuted, fontSize: 12.5, paddingHorizontal: 4 }}>
        {term.trim() ? `${found.length} kết quả trong ${rows.length} tin đã tải` : `Tìm trong ${rows.length} tin đã tải. Tải thêm tin cũ để tìm xa hơn.`}</Text>
      {!!term.trim() && !found.length && <EmptyState title="Không thấy tin nhắn phù hợp" />}
      {!!found.length && <View style={{ borderRadius: 14, backgroundColor: c.surface, overflow: "hidden" }}>
        {found.map((m, i) => <View key={`${m.message_id}:${i}`}>
          <View style={{ paddingVertical: 10, paddingHorizontal: 14, gap: 3 }}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Text numberOfLines={1} style={{ flex: 1, color: c.textPrimary, fontSize: 13.5, fontWeight: "700" }}>{m.sender_name ?? "Thành viên"}</Text>
              {!!formatDateTime(m.created_at) && <Text style={{ color: c.textMuted, fontSize: 12 }}>{formatDateTime(m.created_at)}</Text>}
            </View>
            <Text selectable numberOfLines={4} style={{ color: c.textPrimary, fontSize: 14.5, lineHeight: 20 }}>{m.content}</Text>
          </View>
          {i < found.length - 1 && <View style={{ height: 1, marginLeft: 14, backgroundColor: c.divider }} />}
        </View>)}
      </View>}
      {query.hasNextPage && <AppButton compact variant="ghost" icon="refresh" title="Tải thêm tin cũ để tìm thêm" loading={query.isFetchingNextPage} disabled={online === false} onPress={() => { void query.fetchNextPage(); }} />}
    </>}
  </ScreenContainer>;
}
