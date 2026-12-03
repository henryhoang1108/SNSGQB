import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import { router, useIsFocused } from "expo-router";
import { canDisplayCachedRead } from "@/api/cache-access";
import { queryClient } from "@/api/query-client";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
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
  const blocked = offline || working || !validPin || needsOldPin || (mode === "unlock" && pendingLock);

  function choose(change: boolean) {
    setChangingPin(change);
    setPin("");
    setOldPin("");
    setError(null);
    setPinSaved(false);
  }

  async function submit() {
    if (configured == null || blocked || !active.current || !foreground || busy.current || owner !== questionBankScope()) return;
    busy.current = true;
    setWorking(true);
    setPinSaved(false);
    setError(null);
    let clearPin = true;
    try {
      if (mode === "unlock") await unlockHiddenVault(owner, pin);
      else {
        const key = profileKey(getAuthSessionVersion(), profile.data?.user_id);
        await manageChatPin(owner, "set", { pin, ...(mode === "change" ? { old_pin: oldPin } : {}) });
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
  return <ScreenContainer>
    {!unlocked && configured == null && (offline ? <Feedback tone="info" message="Kết nối mạng để kiểm tra tài khoản đã cài PIN chưa." />
      : profile.isFetching ? <LoadingState message="Đang kiểm tra trạng thái PIN…" />
      : <ErrorState message="Chưa xác định được tài khoản đã cài PIN chưa." onRetry={() => void profile.refetch()} />)}
    {!unlocked && configured != null && <AppCard>
      <Text accessibilityRole="header" style={{ color: c.textPrimary, fontWeight: "600" }}>{title} hội thoại ẩn</Text>
      {mode === "change" && <AppTextInput label="PIN hiện tại" keyboardType="number-pad" secureTextEntry maxLength={6} value={oldPin} editable={!working}
        status={!needsOldPin ? "complete" : oldPin ? "incomplete" : "neutral"}
        onChangeText={value => setOldPin(value.replace(/\D/g, ""))} />}
      <AppTextInput label={mode === "unlock" ? "PIN hiện tại" : "PIN mới"} keyboardType="number-pad" secureTextEntry maxLength={6} value={pin} editable={!working}
        status={validPin ? "complete" : pin ? "incomplete" : "neutral"}
        onChangeText={value => { setPin(value.replace(/\D/g, "")); setError(null); setPinSaved(false); }} />
      <Feedback tone={validPin && !needsOldPin ? "success" : pin.length >= 4 ? "warning" : "info"}
        message={!validPin ? `Đã nhập ${pin.length}/6 chữ số.` : needsOldPin ? "Nhập đủ 6 chữ số của PIN hiện tại." : "Đã nhập đủ 6 chữ số cho mỗi mã PIN."} />
      {offline && <Feedback tone="info" message="Kết nối mạng để xác minh PIN." />}
      <AppButton title={title} loading={working} disabled={blocked} onPress={() => void submit()} />
      {mode === "unlock" && <AppButton title="Đổi PIN" variant="ghost" disabled={working} onPress={() => choose(true)} />}
      {mode === "change" && <AppButton title="Quay lại mở khóa" variant="ghost" disabled={working} onPress={() => choose(false)} />}
    </AppCard>}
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
