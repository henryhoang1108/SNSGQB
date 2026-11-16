import { useEffect, useRef, useState } from "react";
import { Alert, BackHandler, Pressable, ScrollView, Text, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { Icon } from "@/components/design";
import { Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { DEMO_MODE } from "@/demo";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { canWriteLecturerNote, isMine, type Post } from "./model";
import { LecturerNoteForm } from "./LecturerNoteForm";
import { useSocialOwner, useSocialWrite } from "./queries";
import { socialError } from "./service";
import { PostBody } from "./components";
import { CommentsPanel } from "./CommentsPanel";
import { ReportForm } from "./ReportScreen";
import { SocialSheet } from "./SocialSheet";
import { softSurface } from "@/theme/surfaces";

export const postReactions = [
  { value: "LIKE", label: "Thích", symbol: "👍" },
  { value: "LOVE", label: "Yêu thích", symbol: "❤️" },
  { value: "WOW", label: "Wow", symbol: "😮" },
] as const;
type MenuAction = "edit" | "delete" | "report" | "note";
export function postMenuActions(post: Post, userId?: number, role?: string): MenuAction[] {
  const actions: MenuAction[] = isMine(post.author, userId) ? ["edit", "delete"] : ["report"];
  return canWriteLecturerNote(post, role) ? [...actions, "note"] : actions;
}

export function PostCard({ post, postId, detail = false, mediaActive = true, onDeleted }: { post: Post; postId: number; detail?: boolean; mediaActive?: boolean; onDeleted?: () => void }) {
  const owner = useSocialOwner(); const userId = useAuthStore(s => s.user?.userId); const { colors: c, isDark } = useAppTheme(); const mutation = useSocialWrite();
  const role = useAuthStore(state => state.user?.role);
  const [sheet, setSheet] = useState<{ owner: string; kind: "menu" | "comments" | "report" | "note" } | null>(null);
  const [choosing, setChoosing] = useState(false); const [deleted, setDeleted] = useState(false); const lock = useRef(false);
  const focused = useIsFocused();
  const active = useRef(focused); active.current = focused;
  useEffect(() => { active.current = focused; return () => { active.current = false; }; }, [focused]);
  useEffect(() => { if (!focused) { setSheet(null); setChoosing(false); } }, [focused]);
  const live = focused && !DEMO_MODE && !!owner && Number.isSafeInteger(postId) && postId > 0;
  useEffect(() => {
    if (!choosing || !live) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => { setChoosing(false); return true; });
    return () => subscription.remove();
  }, [choosing, live]);
  const current = () => live && active.current && owner === questionBankScope();
  const kind = owner && sheet?.owner === owner ? sheet.kind : null;
  const open = (value: "menu" | "comments" | "report" | "note") => { if (current()) { setChoosing(false); setSheet({ owner: owner!, kind: value }); } };
  const react = (reaction: "LIKE" | "LOVE" | "WOW") => {
    if (!current() || lock.current || mutation.isPending) return;
    lock.current = true; setChoosing(false);
    mutation.mutate({ owner: owner!, action: { kind: "reaction", postId, reaction } }, { onSettled: () => { lock.current = false; } });
  };
  const menu = postMenuActions(post, userId, role);
  const chooseMenu = (action: MenuAction) => {
    if (!current() || !menu.includes(action) || mutation.isPending) return;
    if (action === "report") { open("report"); return; }
    if (action === "note") { open("note"); return; }
    setSheet(null);
    if (action === "edit") { router.push({ pathname: "/social/compose", params: { postId: String(postId) } }); return; }
    Alert.alert("Xóa bài viết?", "Bài chỉ được xóa sau khi backend xác nhận.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => {
      if (!current() || lock.current || mutation.isPending) return;
      lock.current = true;
      mutation.mutate({ owner: owner!, action: { kind: "deletePost", postId } }, { onSuccess: () => { if (current()) { setDeleted(true); onDeleted?.(); } }, onSettled: () => { lock.current = false; } });
    } }]);
  };
  if (deleted) return null;
  return <View style={{ gap: 8 }}>
    <PostBody post={post} collapse={!detail} mediaActive={mediaActive} onMenu={live ? () => open("menu") : undefined}
      onReaction={live ? () => react(post.my_reaction ?? "LIKE") : undefined} onChooseReaction={live ? () => setChoosing(value => !value) : undefined}
      onComments={live ? () => open("comments") : undefined} reactionLabel={postReactions.find(r => r.value === post.my_reaction)?.label ?? (post.reacted_by_me ? "Cảm xúc" : "Thích")}
      reactionSymbol={postReactions.find(r => r.value === post.my_reaction)?.symbol}
      onDismissReactions={() => setChoosing(false)}
      reactionPicker={choosing && live ? <View accessibilityLabel="Chọn cảm xúc cho bài viết" style={{ ...softSurface(c, isDark), flexDirection: "row", gap: 4, padding: 6, borderRadius: 28, backgroundColor: c.surface, shadowOpacity: 0.14, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8 }}>
        {postReactions.map(item => <Pressable key={item.value} accessibilityRole="button" accessibilityLabel={`${item.label}${post.my_reaction === item.value ? ", đang chọn; chạm để gỡ" : ""}`} accessibilityState={{ selected: post.my_reaction === item.value, disabled: mutation.isPending }} disabled={mutation.isPending} onPress={() => react(item.value)} style={({ pressed }) => ({ width: 48, height: 48, justifyContent: "center", alignItems: "center", borderRadius: 22, backgroundColor: post.my_reaction === item.value ? c.primarySoft : c.surface, transform: [{ scale: pressed ? 1.12 : 1 }] })}><Text accessible={false} style={{ fontSize: 30, lineHeight: 38 }}>{item.symbol}</Text></Pressable>)}
      </View> : undefined}
      reactionPending={mutation.isPending} />
    <Feedback tone="error" message={mutation.error && mutation.variables?.owner === owner ? socialError(mutation.error) : null} />
    {kind && live && <SocialSheet title={kind === "menu" ? "Tùy chọn bài viết" : kind === "comments" ? "Bình luận" : kind === "note" ? "Ghi chú giảng viên" : "Báo cáo bài viết"} compact={kind === "menu"} onClose={() => setSheet(null)}>
      {kind === "menu" ? menu.map(action => <Pressable key={action} accessibilityRole="button" accessibilityLabel={menuLabel(action)} accessibilityState={{ disabled: mutation.isPending }} disabled={mutation.isPending} onPress={() => chooseMenu(action)} style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: 10, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
        <Icon name={action === "edit" || action === "note" ? "edit" : action === "delete" ? "trash" : "warning"} size={20} color={action === "delete" ? c.danger : c.textPrimary} />
        <Text style={{ flex: 1, fontSize: 15, fontWeight: "500", color: action === "delete" ? c.danger : c.textPrimary }}>{menuLabel(action)}</Text>
      </Pressable>) : kind === "comments" ? <CommentsPanel key={`${owner}:${postId}`} owner={owner!} postId={postId} /> : <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }}>
        {kind === "note" ? <LecturerNoteForm key={`${owner}:${postId}`} post={post} owner={owner!} postId={postId} onSaved={() => setSheet(null)} /> : <ReportForm key={`${owner}:${postId}`} owner={owner!} postId={postId} embedded />}
      </ScrollView>}
    </SocialSheet>}
  </View>;
}
function menuLabel(action: MenuAction) { return action === "edit" ? "Sửa bài viết" : action === "delete" ? "Xóa bài viết" : action === "note" ? "Ghi chú giảng viên" : "Báo cáo bài viết"; }
