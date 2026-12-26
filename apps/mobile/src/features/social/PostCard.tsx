import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { Icon } from "@/components/design";
import { Feedback } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { canWriteLecturerNote, isMine, type Post } from "./model";
import { LecturerNoteForm } from "./LecturerNoteForm";
import { useSocialOwner, useSocialWrite } from "./queries";
import { socialError } from "./service";
import { PostBody } from "./components";
import { CommentsPanel } from "./CommentsPanel";
import { ReportForm } from "./ReportScreen";
import { SocialSheet } from "./SocialSheet";
import { useReactionControls } from "./TargetReactions";
import { scheduleUndoable, useUndoHidden } from "@/store/undo.store";
import { showToast } from "@/components/Toast";

type MenuAction = "edit" | "delete" | "report" | "note";
export function postMenuActions(post: Post, userId?: number, role?: string): MenuAction[] {
  const actions: MenuAction[] = isMine(post.author, userId) ? ["edit", "delete"] : ["report"];
  return canWriteLecturerNote(post, role) ? [...actions, "note"] : actions;
}

export function PostCard({ post, postId, detail = false, mediaActive = true, onDeleted }: { post: Post; postId: number; detail?: boolean; mediaActive?: boolean; onDeleted?: () => void }) {
  const owner = useSocialOwner(); const userId = useAuthStore(s => s.user?.userId); const { colors: c } = useAppTheme(); const mutation = useSocialWrite();
  const role = useAuthStore(state => state.user?.role);
  const [sheet, setSheet] = useState<{ owner: string; kind: "menu" | "comments" | "report" | "note" } | null>(null);
  const [deleted, setDeleted] = useState(false); const lock = useRef(false);
  const undoHidden = useUndoHidden(`post:${postId}`);
  const focused = useIsFocused();
  const active = useRef(focused); active.current = focused;
  useEffect(() => { active.current = focused; return () => { active.current = false; }; }, [focused]);
  useEffect(() => { if (!focused) setSheet(null); }, [focused]);
  const live = focused && !!owner && Number.isSafeInteger(postId) && postId > 0;
  const reaction = useReactionControls(owner, { type: "POST", id: postId }, {
    my_reaction: post.my_reaction, total_count: post.react_count, reaction_counts: post.reaction_counts,
  }, live && !mutation.isPending, post.reacted_by_me === true);
  const current = () => live && active.current && owner === questionBankScope();
  const kind = owner && sheet?.owner === owner ? sheet.kind : null;
  const open = (value: "menu" | "comments" | "report" | "note") => { if (current()) { reaction.close(); setSheet({ owner: owner!, kind: value }); } };
  const menu = postMenuActions(post, userId, role);
  const chooseMenu = (action: MenuAction) => {
    if (!current() || !menu.includes(action) || mutation.isPending || reaction.pending) return;
    if (action === "report") { open("report"); return; }
    if (action === "note") { open("note"); return; }
    setSheet(null);
    if (action === "edit") { router.push({ pathname: "/social/compose", params: { postId: String(postId) } }); return; }
    Alert.alert("Xóa bài viết?", "Bài viết sẽ bị xóa vĩnh viễn.", [{ text: "Hủy", style: "cancel" }, { text: "Xóa", style: "destructive", onPress: () => {
      if (!current() || lock.current || mutation.isPending || reaction.pending) return;
      // Hidden at once with "Hoàn tác" for a few seconds; the delete request goes out only when that time is up.
      const scope = owner!;
      onDeleted?.();
      scheduleUndoable({ key: `post:${postId}`, label: "Đã xóa bài viết",
        commit: () => mutation.mutateAsync({ owner: scope, action: { kind: "deletePost", postId } }).then(() => { setDeleted(true); return true; }, () => false),
        onFail: () => showToast("Chưa xóa được bài viết. Vui lòng thử lại.", "error") });
    } }]);
  };
  if (deleted || undoHidden) return null;
  return <View style={{ gap: 8 }}>
    <PostBody post={{ ...post, my_reaction: reaction.selected, react_count: reaction.total, reaction_counts: reaction.counts }}
      collapse={!detail} mediaActive={mediaActive} onMenu={live ? () => open("menu") : undefined}
      onReaction={live ? reaction.toggle : undefined} onChooseReaction={live ? reaction.togglePicker : undefined}
      onComments={live ? () => open("comments") : undefined} reactionLabel={reaction.label}
      reactionIcon={reaction.icon} reactionTint={reaction.tint} onDismissReactions={reaction.close}
      reactionPicker={reaction.picker} reactionPending={reaction.pending} />
    <Feedback tone="error" message={reaction.error ?? (mutation.error && mutation.variables?.owner === owner ? socialError(mutation.error) : null)} />
    {kind && live && <SocialSheet title={kind === "menu" ? "Tùy chọn bài viết" : kind === "comments" ? "Bình luận" : kind === "note" ? "Ghi chú giảng viên" : "Báo cáo bài viết"} compact={kind === "menu"} onClose={() => setSheet(null)}>
      {kind === "menu" ? menu.map(action => <Pressable key={action} accessibilityRole="button" accessibilityLabel={menuLabel(action)} accessibilityState={{ disabled: mutation.isPending }} disabled={mutation.isPending} onPress={() => chooseMenu(action)} style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: 10, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
        <Icon name={action === "edit" || action === "note" ? "edit" : action === "delete" ? "trash" : "warning"} size={20} color={action === "delete" ? c.danger : c.textPrimary} />
        <Text style={{ flex: 1, fontSize: 15, fontWeight: "500", color: action === "delete" ? c.danger : c.textPrimary }}>{menuLabel(action)}</Text>
      </Pressable>) : kind === "comments" ? <CommentsPanel key={`${owner}:${postId}`} owner={owner!} target={{ type: "POST", id: postId }} /> : <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16 }}>
        {kind === "note" ? <LecturerNoteForm key={`${owner}:${postId}`} post={post} owner={owner!} postId={postId} onSaved={() => setSheet(null)} /> : <ReportForm key={`${owner}:${postId}`} owner={owner!} postId={postId} embedded />}
      </ScrollView>}
    </SocialSheet>}
  </View>;
}
function menuLabel(action: MenuAction) { return action === "edit" ? "Sửa bài viết" : action === "delete" ? "Xóa bài viết" : action === "note" ? "Ghi chú giảng viên" : "Báo cáo bài viết"; }
