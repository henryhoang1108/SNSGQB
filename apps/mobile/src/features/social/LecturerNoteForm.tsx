import { useEffect, useRef, useState } from "react";
import { useIsFocused } from "expo-router";
import { AppButton, AppTextInput, Feedback } from "@/components/ui";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { useAuthStore } from "@/store/auth.store";
import { canWriteLecturerNote, lecturerNoteSchema, type Post } from "./model";
import { useSocialWrite } from "./queries";
import { socialError } from "./service";

export function LecturerNoteForm({ post, owner, postId, onSaved }: { post: Post; owner: string; postId: number; onSaved: () => void }) {
  const [content, setContent] = useState(post.lecturer_note ?? ""); const [error, setError] = useState<string | null>(null);
  const role = useAuthStore(state => state.user?.role); const focused = useIsFocused(); const active = useRef(focused); active.current = focused;
  useEffect(() => { active.current = focused; return () => { active.current = false; }; }, [focused]);
  const mutation = useSocialWrite(); const lock = useRef(false);
  const allowed = canWriteLecturerNote(post, role);
  const submit = () => {
    if (!active.current || !allowed || owner !== questionBankScope() || lock.current || mutation.isPending) return;
    const parsed = lecturerNoteSchema.safeParse({ content });
    if (!parsed.success) { setError(parsed.error.issues.map(issue => issue.message).join("\n")); return; }
    lock.current = true; setError(null);
    mutation.mutate({ owner, action: { kind: "lecturerNote", postId, content: parsed.data.content } }, {
      onSuccess: () => { if (active.current && owner === questionBankScope()) onSaved(); }, onSettled: () => { lock.current = false; },
    });
  };
  return <><AppTextInput label="Ghi chú giảng viên" value={content} multiline style={{ minHeight: 120 }} editable={allowed && !mutation.isPending} onChangeText={value => { setContent(value); setError(null); }} />
    <Feedback tone="error" message={error || (mutation.error ? socialError(mutation.error) : null)} />
    <AppButton icon="check" title="Lưu ghi chú" loading={mutation.isPending} disabled={!focused || !allowed || mutation.isPending || !content.trim()} onPress={submit} />
  </>;
}
