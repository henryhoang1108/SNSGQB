import type { UploadMediaProgress } from "@/api/media";
import { useEffect, useRef, useState } from "react";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { pickChatAttachments, MAX_CHAT_ATTACHMENTS, type ChatAttachment } from "./attachments";
import { confirmMessageAttempt, sendChatMessage, storedMessageAttempt, UnconfirmedMessageError, watchUnconfirmed, type MessageAttempt } from "./send";
import { chatError } from "./service";
import { invalidateChat } from "./queries";

export function attachmentName(url: string) {
  try { return decodeURIComponent(new URL(url).pathname.split("/").pop() || "Tệp đính kèm"); } catch { return "Tệp đính kèm"; }
}
export function useRoomComposer(owner: string, id: number | null, active: boolean, canAccess?: () => boolean) {
  const [saved] = useState(() => id == null ? null : storedMessageAttempt(owner, id));
  const [draft, setDraft] = useState(saved?.content ?? "");
  const [attachments, setAttachments] = useState<ChatAttachment[]>(() => {
    const kind = saved?.messageType;
    if (kind !== "IMAGE" && kind !== "VIDEO" && kind !== "GIF") return [];
    return (saved?.mediaUrls ?? []).map(url => ({ kind, url, name: attachmentName(url), size: 0 }));
  });
  const [replyId, setReplyId] = useState<number | null>(saved?.replyToMessageId ?? null);
  const [busy, setBusy] = useState(false); const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<UploadMediaProgress | null>(null);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null); const [notice, setNotice] = useState<string | null>(null); const [confirmed, setConfirmed] = useState(false);
  const [uncertain, setUncertain] = useState(!!saved);
  const attempt = useRef<MessageAttempt | null>(saved); const lock = useRef(false); const abort = useRef<AbortController | null>(null);
  const available = useRef(active); available.current = active;
  const current = () => available.current && owner === questionBankScope() && (!canAccess || canAccess());
  useEffect(() => { if (!active) abort.current?.abort(); return () => abort.current?.abort(); }, [active]);
  useEffect(() => useAuthStore.subscribe(() => { if (owner !== questionBankScope()) abort.current?.abort(); }), [owner]);
  useEffect(() => id == null ? undefined : watchUnconfirmed(owner, id, left => {
    if (attempt.current || lock.current) return; attempt.current = left; setUncertain(true);
  }), [owner, id]);
  const clear = () => { setNotice(null); attempt.current = null; setUncertain(false); setDraft(""); setAttachments([]); setReplyId(null); setError(null); setConfirmed(true); };
  const start = () => { lock.current = true; setBusy(true); setError(null); setConfirmed(false); const controller = new AbortController(); abort.current = controller; return controller; };
  const finish = () => { lock.current = false; setBusy(false); setUploading(false); setUploadProgress(null); };
  return { draft, attachments, replyId, busy, uploading, uploadProgress, uploadFailed, error, notice, confirmed, uncertain,
    change: (text: string) => { if (lock.current || uncertain) return; setDraft(text); if (!uploadFailed) setError(null); setConfirmed(false); },
    reply: (messageId: number | null) => { if (!lock.current && !uncertain) { setReplyId(messageId); setConfirmed(false); } },
    remove: (index: number) => { if (!lock.current && !uncertain) setAttachments(items => items.filter((_, i) => i !== index)); },
    discardFailedUpload: () => { if (!lock.current) { setUploadFailed(false); setError(null); } },
    attach: async (kind: ChatAttachment["kind"]) => {
      if (!current() || !id || lock.current || uncertain) return;
      if (attachments.length && attachments[0]!.kind !== kind) { setError("Ảnh, video và GIF được gửi thành các tin nhắn riêng."); return; }
      const controller = start(); setUploading(true); setNotice(null);
      try { const picked = await pickChatAttachments(owner, id, kind, MAX_CHAT_ATTACHMENTS - attachments.length, controller.signal, { canAccess: current, onProgress: setUploadProgress,
          onNotice: text => { if (current()) setNotice(text); } });
        if (current() && !controller.signal.aborted && picked.length) {
          setAttachments(items => [...items, ...picked]);
          setUploadFailed(false);
        }
      } catch (e) { if (current()) { setError(chatError(e)); setUploadFailed(true); } } finally { finish(); }
    },
    /** Sends the draft; `text` sends a one-off message (the 👍 button) and leaves the draft untouched. */
    send: async (text?: string) => {
      const quick = text != null;
      if (!current() || !id || lock.current || uncertain || uploadFailed || (quick ? !text.trim() : !draft.trim() && !attachments.length)) return;
      const controller = start();
      try {
        await sendChatMessage(owner, id, quick ? { content: text, message_type: "TEXT" } : { content: draft, message_type: attachments[0]?.kind ?? "TEXT",
          ...(attachments.length ? { media_urls: attachments.map(item => item.url) } : {}), ...(replyId == null ? {} : { reply_to_message_id: replyId }) }, controller.signal, current);
        if (current()) { clear(); void invalidateChat(owner, id); }
      } catch (e) { if (current()) {
        if (e instanceof UnconfirmedMessageError) { attempt.current = e.attempt; setUncertain(true); }
        setError(chatError(e));
      } } finally { finish(); }
    },
    check: async () => {
      if (!current() || !attempt.current || lock.current) return;
      const controller = start();
      try { const result = await confirmMessageAttempt(attempt.current, controller.signal);
        if (!current()) return;
        if (result) { clear(); void invalidateChat(owner, id!); }
        else setError("Chưa tìm được bản ghi khớp duy nhất. Không gửi lại để tránh trùng; hãy kiểm tra lịch sử.");
      } catch (e) { if (current()) setError(chatError(e)); } finally { finish(); }
    },
  };
}
