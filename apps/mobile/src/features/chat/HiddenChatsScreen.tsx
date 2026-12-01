import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import { router, useIsFocused } from "expo-router";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope } from "@/features/questionbank/selection.store";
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

  async function submit(action: "set" | "unlock") {
    if (!active.current || !foreground || busy.current || owner !== questionBankScope()) return;
    busy.current = true;
    setWorking(true);
    setPinSaved(false);
    setError(null);
    try {
      if (action === "unlock") await unlockHiddenVault(owner, pin);
      else {
        await manageChatPin(owner, "set", { pin, ...(oldPin ? { old_pin: oldPin } : {}) });
        if (active.current && owner === questionBankScope()) setPinSaved(true);
      }
    } catch (error) {
      if (active.current && owner === questionBankScope()) setError(chatError(error));
    } finally {
      busy.current = false;
      setWorking(false);
      setPin("");
      setOldPin("");
    }
  }

  const items = unlocked && !query.error ? (query.data?.pages.flatMap(page => page.items ?? []) ?? []) : [];
  return <ScreenContainer>
    {!unlocked && <>
      <AppTextInput label="PIN 6 chữ số" keyboardType="number-pad" secureTextEntry maxLength={6} value={pin} editable={!working} onChangeText={setPin} />
      <AppButton title="Mở khóa danh sách ẩn" loading={working} disabled={working || pendingLock || !/^\d{6}$/.test(pin)} onPress={() => void submit("unlock")} />
      <AppTextInput label="PIN cũ khi đổi PIN" keyboardType="number-pad" secureTextEntry maxLength={6} value={oldPin} editable={!working} onChangeText={setOldPin} />
      <AppButton title="Cài / đổi PIN" variant="secondary" disabled={working || !/^\d{6}$/.test(pin) || (!!oldPin && !/^\d{6}$/.test(oldPin))} onPress={() => void submit("set")} />
    </>}
    {pendingLock && <Feedback tone={lockFailed ? "error" : "info"} message={lockFailed ? "Kho đã khóa trên thiết bị. Chưa xác nhận khóa với máy chủ." : "Đang đồng bộ khóa kho với máy chủ."} />}
    {lockFailed && <AppButton title="Thử đồng bộ khóa" variant="ghost" onPress={() => { void lockHiddenVault(owner).catch(() => {}); }} />}
    {vault.owner === owner && vault.serverLocked && !unlocked && <Feedback tone="info" message="Máy chủ đã từ chối quyền mở kho. Hãy nhập PIN để mở lại." />}
    <Feedback tone="error" message={error} />
    <Feedback tone="success" message={pinSaved ? "Đã cập nhật PIN." : null} />
    {unlocked && <>
      <AppButton title="Khóa kho hội thoại ẩn" icon="lock" onPress={() => { void lockHiddenVault(owner).catch(() => {}); }} />
      <AppButton title="Làm mới hội thoại ẩn" variant="ghost" disabled={query.isFetching} onPress={() => void query.refetch()} />
      {query.error && <ErrorState message={chatError(query.error)} onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />}
      {query.isPending ? <LoadingState /> : !items.length && !query.error ? <EmptyState title="Kho ẩn chưa có hội thoại" /> : null}
      {items.map((item, i) => <AppCard key={String(item.conversation_id) + ":" + i}>
        <Text style={{ color: c.textPrimary }}>{item.display_name ?? "Hội thoại ẩn"}</Text>
        <AppButton icon="chat" title="Mở hội thoại" disabled={item.conversation_id == null} onPress={() => {
          const id = item.conversation_id;
          if (id != null && active.current && openHiddenRoom(owner, id)) router.push({ pathname: "/chat/room", params: { conversationId: String(id), vault: "1" } });
        }} />
        <AppButton title="Bỏ ẩn" variant="secondary" disabled={item.conversation_id == null || mutation.isPending} onPress={() => {
          if (item.conversation_id != null && active.current && isHiddenVaultOpen(owner)) mutation.mutate({ owner, action: { kind: "unhide", conversationId: item.conversation_id } });
        }} />
      </AppCard>)}
      {query.hasNextPage && <AppButton icon="plus" title="Tải thêm" disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />}
      {mutation.error && <Feedback tone="error" message={chatError(mutation.error)} />}
    </>}
  </ScreenContainer>;
}
