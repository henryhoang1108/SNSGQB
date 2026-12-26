import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, RefreshControl, Text, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { canDisplayCachedRead } from "@/api/cache-access";
import { queryClient } from "@/api/query-client";
import { AppButton, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { Icon } from "@/components/design";
import { formatTime } from "@/utils/date-time";
import { conversationPreview, conversationTime } from "./inbox";
import { OfflineError, useNetworkStore } from "@/store/network.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { profileKey, useMyProfile } from "@/features/profile/hooks";
import type { Profile } from "@/features/profile/model";
import { getAuthSessionVersion } from "@/store/auth.store";
import { useChatMutation, useChatOwner, useHiddenConversations } from "./queries";
import { chatError, manageChatPin } from "./service";
import { useChatForeground } from "./connection.store";
import { isHiddenVaultOpen, leaveHiddenList, lockHiddenVault, openHiddenRoom, useHiddenVault, unlockHiddenVault } from "./hidden-vault";

export default function HiddenChatsScreen() {
  const owner = useChatOwner();
  return owner ? <HiddenBody key={owner} owner={owner} /> : <LoadingState />;
}
function HiddenBody({ owner }: { owner: string }) {
  const { colors: c } = useAppTheme();
  const focused = useIsFocused(), foreground = useChatForeground();
  const vault = useHiddenVault();
  const unlocked = focused && foreground && isHiddenVaultOpen(owner, vault);
  const pendingLock = vault.owner === owner && vault.pendingLock;
  const lockFailed = vault.owner === owner && vault.lockFailed;
  const [pin, setPin] = useState("");
  const [oldPin, setOldPin] = useState("");
  const [changingPin, setChangingPin] = useState(false);
  const profile = useMyProfile();
  const configured = canDisplayCachedRead(profile.error) ? profile.data?.hidden_chat_pin_configured : undefined;
  const mode = configured === false ? "create" : changingPin ? "change" : "unlock";
  const offline = useNetworkStore(state => state.online) === false;
  const [working, setWorking] = useState(false);
  const [pinSaved, setPinSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const active = useRef(focused);
  active.current = focused;
  const query = useHiddenConversations(unlocked);
  const mutation = useChatMutation();
  useEffect(() => {
    active.current = focused;
    if (!focused) return;
    return () => { active.current = false; leaveHiddenList(owner); };
  }, [owner, focused]);
  useEffect(() => {
    if (!focused || !foreground) { setPin(""); setOldPin(""); setPinSaved(false); }
  }, [focused, foreground]);

  const validPin = /^\d{6}$/.test(pin);
  const needsOldPin = mode === "change" && !/^\d{6}$/.test(oldPin);
  const title = mode === "unlock" ? "Mở khóa" : mode === "create" ? "Cài PIN" : "Đổi PIN";
  const isBlocked = (value: string) => offline || working || !/^\d{6}$/.test(value) || needsOldPin || (mode === "unlock" && pendingLock);
  const blocked = isBlocked(pin);
  const field = needsOldPin ? "old" : "pin";
  const entered = field === "old" ? oldPin : pin;
  const fieldLabel = field === "old" || mode === "unlock" ? "PIN hiện tại" : "PIN mới";

  function choose(change: boolean) {
    setChangingPin(change);
    setPin("");
    setOldPin("");
    setError(null);
    setPinSaved(false);
  }
  function press(digit: string) {
    if (working) return;
    setError(null);
    setPinSaved(false);
    if (field === "old") { setOldPin(value => (value + digit).slice(0, 6)); return; }
    const next = (pin + digit).slice(0, 6);
    setPin(next);
    if (mode === "unlock" && next.length === 6) void submit(next);
  }
  function erase() {
    if (working) return;
    setError(null);
    if (field === "pin" && !pin && mode === "change") setOldPin(value => value.slice(0, -1));
    else if (field === "old") setOldPin(value => value.slice(0, -1));
    else setPin(value => value.slice(0, -1));
  }

  async function submit(value = pin) {
    if (configured == null || isBlocked(value) || !active.current || !foreground || busy.current || owner !== questionBankScope()) return;
    busy.current = true;
    setWorking(true);
    setPinSaved(false);
    setError(null);
    let clearPin = true;
    try {
      if (mode === "unlock") await unlockHiddenVault(owner, value);
      else {
        const key = profileKey(getAuthSessionVersion(), profile.data?.user_id);
        await manageChatPin(owner, "set", { pin: value, ...(mode === "change" ? { old_pin: oldPin } : {}) });
        await queryClient.cancelQueries({ queryKey: key, exact: true });
        if (owner === questionBankScope()) {
          queryClient.setQueryData<Profile>(key, current => current && { ...current, hidden_chat_pin_configured: true });
          if (active.current) { setChangingPin(false); setPinSaved(true); }
        }
      }
    } catch (error) {
      clearPin = !(error instanceof OfflineError);
      if (active.current && owner === questionBankScope()) setError(chatError(error));
    } finally {
      busy.current = false;
      setWorking(false);
      if (clearPin) { setPin(""); setOldPin(""); }
    }
  }

  const items = unlocked && !query.error ? (query.data?.pages.flatMap(page => page.items ?? []) ?? []) : [];
  const heading = mode === "unlock" ? "Nhập mã PIN" : mode === "create" ? "Tạo mã PIN" : field === "old" ? "Nhập PIN hiện tại" : "Nhập PIN mới";
  const subtitle = mode === "unlock" ? "Nhập 6 chữ số để mở các cuộc trò chuyện bạn đã ẩn."
    : mode === "create" ? "Đặt mã 6 chữ số để bảo vệ các cuộc trò chuyện bạn ẩn khỏi hộp thư."
    : field === "old" ? "Bước 1/2 · Xác nhận mã PIN đang dùng." : "Bước 2/2 · Chọn mã PIN mới gồm 6 chữ số.";
  const notices = <>
    {pendingLock && <Feedback tone={lockFailed ? "error" : "info"} message={lockFailed ? "Kho đã khóa trên thiết bị nhưng chưa đồng bộ được với máy chủ." : "Đang khóa kho…"} />}
    {lockFailed && <Pressable accessibilityRole="button" onPress={() => { void lockHiddenVault(owner).catch(() => {}); }} style={{ alignSelf: "center", padding: 8 }}>
      <Text style={{ color: c.primaryDark, fontWeight: "700" }}>Thử khóa lại</Text></Pressable>}
    {vault.owner === owner && vault.serverLocked && !unlocked && <Feedback tone="info" message="Phiên mở kho đã hết hạn. Nhập PIN để mở lại." />}
    <Feedback tone="error" message={error} />
    <Feedback tone="success" message={pinSaved ? "Đã cập nhật mã PIN." : null} />
  </>;

  if (!unlocked) return <ScreenContainer>
    {configured == null ? (offline ? <Feedback tone="info" message="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." />
      : profile.isFetching ? <LoadingState message="Đang kiểm tra mã PIN…" />
      : <ErrorState message="Chưa kiểm tra được mã PIN. Thử lại nhé." onRetry={() => void profile.refetch()} />)
    : <View style={{ alignItems: "center", gap: 22, paddingTop: 8 }}>
      <View style={{ alignItems: "center", gap: 10 }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", backgroundColor: c.hero }}>
          <Icon name="lock" size={32} color={c.onHero} />
        </View>
        <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 22, fontWeight: "800" }}>{heading}</Text>
        <Text style={{ color: c.textMuted, fontSize: 14, lineHeight: 20, textAlign: "center", maxWidth: 300 }}>{subtitle}</Text>
      </View>
      <PinDots label={fieldLabel} length={entered.length} busy={working} failed={!!error} />
      {notices}
      {offline && <Feedback tone="info" message="Không có kết nối mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại." />}
      <Keypad disabled={working} onDigit={press} onErase={erase} />
      <View style={{ alignSelf: "stretch", gap: 4 }}>
        <AppButton title={title} loading={working} disabled={blocked} onPress={() => void submit()} />
        {mode === "unlock" && <AppButton title="Đổi PIN" variant="ghost" disabled={working} onPress={() => choose(true)} />}
        {mode === "change" && <AppButton title="Quay lại mở khóa" variant="ghost" disabled={working} onPress={() => choose(false)} />}
      </View>
    </View>}
  </ScreenContainer>;

  return <ScreenContainer refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={c.primaryDark} />}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}>
        <Icon name="eye" size={20} color={c.primaryDark} />
      </View>
      <View style={{ flex: 1 }}>
        <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 20, fontWeight: "800" }}>Kho đang mở</Text>
        <Text style={{ color: c.textMuted, fontSize: 12 }}>{items.length ? `${items.length} cuộc trò chuyện đã ẩn` : "Các cuộc trò chuyện bạn ẩn sẽ ở đây"}</Text>
      </View>
      <AppButton compact title="Khóa kho hội thoại ẩn" icon="lock" variant="secondary" onPress={() => { void lockHiddenVault(owner).catch(() => {}); }} />
    </View>
    {notices}
    {query.error && <ErrorState message={chatError(query.error)} onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />}
    {query.isPending ? <LoadingState /> : !items.length && !query.error
      ? <EmptyState title="Kho ẩn chưa có hội thoại" description="Trong Tin nhắn, mở một cuộc trò chuyện và chọn Ẩn hội thoại để đưa vào đây." /> : null}
    {items.length > 0 && <View style={{ gap: 2, marginHorizontal: -8 }}>
      {items.map((item, i) => {
        const id = item.conversation_id;
        const name = item.display_name ?? "Hội thoại ẩn";
        const preview = conversationPreview(item.last_message);
        const time = formatTime(conversationTime(item));
        return <View key={String(id) + ":" + i} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Mở hội thoại ${name}`} accessibilityState={{ disabled: id == null }} disabled={id == null}
            onPress={() => { if (id != null && active.current && openHiddenRoom(owner, id)) router.push({ pathname: "/chat/room", params: { conversationId: String(id), vault: "1" } }); }}
            style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 8, paddingVertical: 9, borderRadius: 16, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
            <Avatar uri={item.display_avatar_url} name={name} size={50} />
            <View style={{ flex: 1, gap: 3 }}>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                <Text numberOfLines={1} style={{ flex: 1, color: c.textPrimary, fontSize: 16, fontWeight: "600" }}>{name}</Text>
                {time && <Text style={{ color: c.textMuted, fontSize: 12 }}>{time}</Text>}
              </View>
              {!!preview && <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 14 }}>{preview}</Text>}
            </View>
          </Pressable>
          <AppButton compact title="Bỏ ẩn" variant="ghost" disabled={id == null || mutation.isPending} onPress={() => {
            if (id != null && active.current && isHiddenVaultOpen(owner)) mutation.mutate({ owner, action: { kind: "unhide", conversationId: id } });
          }} />
        </View>;
      })}
    </View>}
    {query.hasNextPage && <AppButton title="Tải thêm" variant="ghost" loading={query.isFetchingNextPage} disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />}
    {mutation.error && <Feedback tone="error" message={chatError(mutation.error)} />}
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" }}>
      <Icon name="lock" size={12} color={c.textMuted} />
      <Text style={{ color: c.textMuted, fontSize: 12 }}>Hội thoại ẩn không hiện trong danh sách Tin nhắn</Text>
    </View>
  </ScreenContainer>;
}

function PinDots({ label, length, busy, failed }: { label: string; length: number; busy: boolean; failed: boolean }) {
  const { colors: c } = useAppTheme();
  return <View accessible accessibilityRole="text" accessibilityLabel={`${label}, đã nhập ${length} trên 6 chữ số`} accessibilityLiveRegion="polite"
    style={{ flexDirection: "row", gap: 16, alignItems: "center", height: 24, opacity: busy ? 0.5 : 1 }}>
    {Array.from({ length: 6 }, (_, i) => <View key={i} style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 2,
      borderColor: failed ? c.danger : i < length ? c.primaryDark : c.border, backgroundColor: i < length ? (failed ? c.danger : c.primaryDark) : "transparent" }} />)}
  </View>;
}

function Keypad({ disabled, onDigit, onErase }: { disabled: boolean; onDigit: (digit: string) => void; onErase: () => void }) {
  const { colors: c } = useAppTheme();
  const key = (content: ReactNode, label: string, onPress: () => void, soft = true) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center",
      backgroundColor: pressed ? c.primarySoft : soft ? c.surfaceMuted : "transparent", opacity: disabled ? 0.5 : 1 })}>{content}</Pressable>;
  const digit = (d: string) => key(<Text style={{ color: c.textPrimary, fontSize: 28, fontWeight: "500", fontVariant: ["tabular-nums"] }}>{d}</Text>, "Số " + d, () => onDigit(d));
  return <View style={{ gap: 14 }}>
    {[["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"]].map(row => <View key={row[0]} style={{ flexDirection: "row", gap: 22 }}>{row.map(digit)}</View>)}
    <View style={{ flexDirection: "row", gap: 22 }}>
      <View style={{ width: 72, height: 72 }} />
      {digit("0")}
      {key(<Icon name="back" size={24} color={c.textPrimary} />, "Xóa chữ số", onErase, false)}
    </View>
  </View>;
}
