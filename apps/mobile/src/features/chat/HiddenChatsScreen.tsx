import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import { router, useIsFocused } from "expo-router";
import { AppButton, AppCard, AppTextInput, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { queryClient } from "@/api/query-client";
import { DEMO_MODE } from "@/demo";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { chatKeys, useChatMutation, useChatOwner, useHiddenConversations } from "./queries";
import { chatError, manageChatPin } from "./service";
import { useChatForeground } from "./connection.store";
export default function HiddenChatsScreen() {
  const owner = useChatOwner(); return owner ? <HiddenBody key={owner} owner={owner} /> : <LoadingState />;
}
function HiddenBody({ owner }: { owner: string }) {
  const { colors: c } = useAppTheme(); const focused = useIsFocused(); const foreground = useChatForeground();
  const [pin, setPin] = useState(""); const [oldPin, setOldPin] = useState(""); const [unlocked, setUnlocked] = useState(false); const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<string | null>(null); const [error, setError] = useState<string | null>(null); const busy = useRef(false);
  const query = useHiddenConversations(unlocked && focused && foreground); const mutation = useChatMutation();
  useEffect(() => {
    if (!focused || !foreground) { setUnlocked(false); setPin(""); setOldPin(""); queryClient.removeQueries({ queryKey: chatKeys.hidden(owner), exact: true }); }
    return () => { queryClient.removeQueries({ queryKey: chatKeys.hidden(owner), exact: true }); };
  }, [owner, focused, foreground]);
  const submit = (action: "set" | "unlock") => {
    if (busy.current || DEMO_MODE || owner !== questionBankScope()) return;
    busy.current = true; setWorking(true); setMessage(null); setError(null);
    void manageChatPin(owner, action, { pin, ...(oldPin ? { old_pin: oldPin } : {}) }).then(() => {
      if (owner !== questionBankScope()) return;
      if (action === "unlock") setUnlocked(true); setMessage(action === "unlock" ? "Server đã mở khóa danh sách ẩn." : "Server đã xác nhận cài/đổi PIN.");
    }).catch(value => { if (owner === questionBankScope()) setError(chatError(value)); }).finally(() => { busy.current = false; setWorking(false); setPin(""); setOldPin(""); });
  };
  return <ScreenContainer>
    <Feedback tone="info" message="PIN chỉ dùng trong yêu cầu hiện tại, không lưu vào cache, file hoặc token store. Rời màn hình/background sẽ khóa lại giao diện danh sách." />
    <AppTextInput label="PIN 6 chữ số" keyboardType="number-pad" secureTextEntry value={pin} editable={!working && !DEMO_MODE} onChangeText={setPin} />
    <AppButton title="Mở khóa danh sách ẩn" loading={working} disabled={working || DEMO_MODE} onPress={() => submit("unlock")} />
    <AppTextInput label="PIN cũ (chỉ khi đổi PIN đã cài)" keyboardType="number-pad" secureTextEntry value={oldPin} editable={!working && !DEMO_MODE} onChangeText={setOldPin} />
    <AppButton title="Cài / đổi PIN" variant="secondary" disabled={working || DEMO_MODE} onPress={() => submit("set")} />
    <Feedback tone="error" message={error} /><Feedback tone="success" message={message} />
    {unlocked && <><AppButton title="Làm mới hội thoại ẩn" variant="ghost" disabled={query.isFetching} onPress={() => void query.refetch()} />
      {query.error && <ErrorState message={chatError(query.error)} onRetry={() => void query.refetch()} />}
      {query.isPending ? <LoadingState /> : !query.data?.pages.some(page => page.items?.length) && !query.error ? <EmptyState title="Kho ẩn chưa có hội thoại" /> : null}
      {query.data?.pages.flatMap(page => page.items ?? []).map((item, i) => <AppCard key={`${item.conversation_id}:${i}`}><Text style={{ color: c.textPrimary }}>{item.display_name ?? "Hội thoại ẩn"}</Text>
        <AppButton icon="chat" title="Mở hội thoại" disabled={item.conversation_id == null} onPress={() => router.push({ pathname: "/chat/room", params: { conversationId: String(item.conversation_id) } })} />
        <AppButton title="Bỏ ẩn" variant="secondary" disabled={item.conversation_id == null || mutation.isPending} onPress={() => mutation.mutate({ owner, action: { kind: "unhide", conversationId: item.conversation_id! } })} />
      </AppCard>)}
      {query.hasNextPage && <AppButton icon="plus" title="Tải thêm" disabled={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />}
      {mutation.error && <Feedback tone="error" message={chatError(mutation.error)} />}
    </>}
  </ScreenContainer>;
}
