import { chatRealtimeAdapter } from "./realtime.adapter";
import { assertChatOwner } from "./service";

/** Only documented outbound payloads. No incoming typing/read JSON is guessed. */
export function createChatActivity(owner: string, conversationId: number, canPublish: () => boolean, canStop = canPublish) {
  let disposed = false; let typing = false; let timer: ReturnType<typeof setTimeout> | undefined; let lastTypingAt = 0; let lastRead = 0;
  const allowed = (permission = canPublish) => { if (disposed || !permission()) return false; try { assertChatOwner(owner); return true; } catch { return false; } };
  const stop = () => {
    if (timer) clearTimeout(timer); timer = undefined;
    if (typing && allowed(canStop)) { try { chatRealtimeAdapter.sendTyping({ conversation_id: conversationId, typing: false }); } catch { /* best effort, never queue presence */ } }
    typing = false; lastTypingAt = 0;
  };
  return {
    typing: (value: boolean) => {
      if (!value) { stop(); return; }
      if (!allowed()) return;
      if (!typing || Date.now() - lastTypingAt >= 3000) {
        try { chatRealtimeAdapter.sendTyping({ conversation_id: conversationId, typing: true }); typing = true; lastTypingAt = Date.now(); } catch { return; }
      }
      if (timer) clearTimeout(timer); timer = setTimeout(stop, 4000);
    },
    read: (messageId: number) => {
      if (!allowed() || !Number.isSafeInteger(messageId) || messageId <= lastRead) return;
      try { chatRealtimeAdapter.sendRead({ conversation_id: conversationId, message_id: messageId }); lastRead = messageId; } catch { /* next successful connection/view retries */ }
    },
    resetConnection: stop,
    stop,
    dispose: () => { stop(); disposed = true; },
  };
}
