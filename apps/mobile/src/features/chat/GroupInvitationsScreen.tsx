import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { AppButton, AppCard, Avatar, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { formatDateTime } from "@/utils/date-time";
import { canDisplayCachedRead } from "@/api/cache-access";
import { useChatMutation, useChatOwner, useGroupInvitations } from "./queries";
import { chatError } from "./service";

export default function GroupInvitationsScreen() {
  const owner = useChatOwner();
  return owner ? <InvitationList key={owner} owner={owner} /> : <LoadingState />;
}

function InvitationList({ owner }: { owner: string }) {
  const query = useGroupInvitations();
  const mutation = useChatMutation();
  const focused = useIsFocused();
  const active = useRef(focused);
  active.current = focused;
  useEffect(() => { active.current = focused; return () => { active.current = false; }; }, [focused]);
  const lock = useRef(false);
  const [now, setNow] = useState(Date.now);
  const { colors: c } = useAppTheme();
  const seen = new Set<number>();
  const invitations = (canDisplayCachedRead(query.error) ? query.data?.pages.flatMap(page => page.items) ?? [] : []).filter(item => {
    if (Date.parse(item.expires_at) <= now || !Number.isFinite(Date.parse(item.expires_at)) || seen.has(item.invitation_id)) return false;
    seen.add(item.invitation_id);
    return true;
  });
  const nextExpiry = invitations.length ? Math.min(...invitations.map(item => Date.parse(item.expires_at))) : undefined;
  useEffect(() => {
    if (!focused || nextExpiry == null) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, Math.min(nextExpiry - Date.now(), 2_147_483_647)));
    return () => clearTimeout(timer);
  }, [nextExpiry, focused, now]);

  function respond(invitationId: number, expiresAt: string, kind: "acceptInvitation" | "declineInvitation") {
    if (!active.current || owner !== questionBankScope() || lock.current || mutation.isPending || !(Date.parse(expiresAt) > Date.now())) return;
    lock.current = true;
    mutation.mutate({ owner, action: { kind, invitationId } }, {
      onSuccess: result => {
        if (result.kind !== "acceptInvitation" || !active.current || owner !== questionBankScope()) return;
        router.replace({ pathname: "/chat/room", params: { conversationId: String(result.data.conversation_id) } });
      },
      onSettled: () => { lock.current = false; },
    });
  }

  return <ScreenContainer>
    <AppButton title="Tải lại lời mời" icon="refresh" variant="ghost" disabled={query.isFetching} onPress={() => void query.refetch()} />
    {query.isPending && <LoadingState />}
    {query.error && <ErrorState message={chatError(query.error)} onRetry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />}
    {!query.isPending && !query.error && !invitations.length && <EmptyState title="Không có lời mời nhóm còn hiệu lực" />}
    {invitations.map(item => <AppCard key={item.invitation_id}>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <Avatar size={42} uri={item.group_avatar_url} name={item.group_name} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={{ color: c.textPrimary, fontWeight: "700" }}>{item.group_name ?? "Nhóm chat"}</Text>
          {item.inviter_name && <Text style={{ color: c.textMuted }}>Lời mời từ {item.inviter_name}</Text>}
          <Text style={{ color: c.textMuted, fontSize: 12 }}>Hết hạn {formatDateTime(item.expires_at)}</Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <AppButton compact title="Chấp nhận" disabled={mutation.isPending} onPress={() => respond(item.invitation_id, item.expires_at, "acceptInvitation")} />
        <AppButton compact title="Từ chối" variant="secondary" disabled={mutation.isPending} onPress={() => respond(item.invitation_id, item.expires_at, "declineInvitation")} />
      </View>
    </AppCard>)}
    {query.hasNextPage && <AppButton title="Tải thêm lời mời" variant="ghost" disabled={query.isFetching} loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />}
    {mutation.error && <Feedback tone="error" message={chatError(mutation.error)} />}
  </ScreenContainer>;
}
