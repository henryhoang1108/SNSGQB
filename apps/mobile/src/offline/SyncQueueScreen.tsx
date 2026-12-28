import { Alert, Text, View } from "react-native";
import { Stack } from "expo-router";
import { AppButton, EmptyState, ScreenContainer } from "@/components/ui";
import { Icon, type IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { useNetworkStore } from "@/store/network.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { reactionOptions } from "@/features/social/ReactionPicker";
import { removeQueued, retryQueued, useOutbox } from "@/features/chat/outbox";
import { formatDateTime } from "@/utils/date-time";
import { flushSyncQueue, removeSyncItem, retrySyncItem, useMySyncItems, useSyncQueue, type SyncItem } from "./sync-queue";

type Row = { id: string; icon: IconName; title: string; detail: string; at: string; error?: string; retry: () => void; remove: () => void };

function describe(item: SyncItem): Pick<Row, "icon" | "title" | "detail"> {
  if (item.kind === "reaction") {
    const label = reactionOptions.find(option => option.value === item.desired)?.label;
    return { icon: "like", title: "Cảm xúc", detail: label ? `${label} một bài viết` : "Bỏ cảm xúc trên một bài viết" };
  }
  if (item.kind === "comment") return { icon: "comment", title: item.parent ? "Phản hồi bình luận" : "Bình luận", detail: item.content || "Bình luận kèm ảnh" };
  if (item.kind === "post") return { icon: "edit", title: "Bài viết mới", detail: item.body.content?.trim() || "Bài viết kèm ảnh" };
  return { icon: "person", title: "Hồ sơ cá nhân", detail: "Cập nhật thông tin hồ sơ" };
}

/** Everything done offline that is still waiting to reach the server, in the order it will be sent. */
export default function SyncQueueScreen() {
  const { colors: c } = useAppTheme();
  const online = useNetworkStore(s => s.online);
  const running = useSyncQueue(s => s.running);
  const userId = useAuthStore(s => s.user?.userId);
  const items = useMySyncItems();
  const messages = useOutbox(s => s.items).filter(item => item.userId === userId);
  const confirmRemove = (what: string, remove: () => void) => Alert.alert(`Xóa ${what}?`, "Thao tác này sẽ không được gửi nữa.", [
    { text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: remove }]);
  const rows: Row[] = [
    ...items.map(item => ({
      id: item.id, ...describe(item), at: item.createdAt, error: item.error,
      retry: () => retrySyncItem(item.id), remove: () => confirmRemove(describe(item).title.toLowerCase(), () => removeSyncItem(item.id))
    })),
    ...messages.map(item => ({
      id: item.localId, icon: "send" as IconName, title: "Tin nhắn", detail: item.content, at: item.createdAt, error: item.error,
      retry: () => retryQueued(item.localId), remove: () => confirmRemove("tin nhắn", () => removeQueued(item.localId))
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const failed = rows.filter(row => row.error);
  const waiting = rows.filter(row => !row.error);

  return <ScreenContainer>
    <Stack.Screen options={{ title: "Đang chờ đồng bộ" }} />
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 20, backgroundColor: online === false ? c.surfaceMuted : c.primarySoft }}>
      <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: online === false ? c.textPrimary : c.primaryDark }}>
        <Icon name={online === false ? "warning" : running ? "refresh" : "check"} size={20} color={c.surface} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.textPrimary, fontSize: 16, fontWeight: "700" }}>{online === false ? "Mất kết nối" : running ? "Đang đồng bộ…" : rows.length ? "Đã kết nối lại" : "Đã đồng bộ"}</Text>
        <Text style={{ color: c.textSecondary, fontSize: 13 }}>{online === false ? "Các thao tác dưới đây sẽ tự gửi khi kết nối lại." : waiting.length ? `${waiting.length} thao tác đang được gửi lần lượt.` : failed.length ? "Một số thao tác chưa gửi được, xem bên dưới." : "Mọi thay đổi của bạn đã lên hệ thống."}</Text>
      </View>
    </View>
    {online !== false && waiting.length > 0 && !running && <AppButton compact icon="refresh" title="Đồng bộ ngay" variant="secondary" onPress={() => { const owner = questionBankScope(); if (owner) void flushSyncQueue(owner); }} />}

    {!rows.length ? <EmptyState title="Không có gì đang chờ" description="Khi mất kết nối, bình luận, cảm xúc, bài viết, tin nhắn và thay đổi hồ sơ sẽ được giữ ở đây rồi tự gửi khi kết nối lại." /> : <>
      {failed.length > 0 && <Group title={`Chưa gửi được · ${failed.length}`} rows={failed} />}
      {waiting.length > 0 && <Group title={`Đang chờ · ${waiting.length}`} rows={waiting} />}
    </>}
  </ScreenContainer>;
}

function Group({ title, rows }: { title: string; rows: Row[] }) {
  const { colors: c } = useAppTheme();
  return <View style={{ gap: 8 }}>
    <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" }}>{title}</Text>
    {rows.map(row => <View key={row.id} style={{ gap: 8, padding: 14, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1, borderColor: row.error ? c.danger : c.divider }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
        <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceMuted }}><Icon name={row.icon} size={17} color={c.textPrimary} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <Text style={{ color: c.textPrimary, fontSize: 15, fontWeight: "700" }}>{row.title}</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>{formatDateTime(row.at)?.split(" · ").reverse().join(" · ") ?? ""}</Text>
          </View>
          <Text numberOfLines={2} style={{ color: c.textSecondary, fontSize: 13.5, lineHeight: 19 }}>{row.detail}</Text>
          <Text style={{ color: row.error ? c.danger : c.textMuted, fontSize: 12 }}>{row.error ?? "Đang chờ gửi"}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 4 }}>
        {row.error && <AppButton compact icon="refresh" title="Thử lại" variant="ghost" onPress={row.retry} />}
        <AppButton compact title="Xóa" variant="ghost" onPress={row.remove} />
      </View>
    </View>)}
  </View>;
}
