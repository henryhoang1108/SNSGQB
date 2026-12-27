import "fast-text-encoding";
import { Client, type StompSubscription } from "@stomp/stompjs";
import { z } from "zod";
import { positiveIdSchema } from "@sqb/contracts";
import { WS_URL } from "@/api/client";
import { getAuthSessionVersion, refreshSession, useAuthStore } from "@/store/auth.store";
import { isKnownExpiredToken } from "@/features/auth/access-policy";
import { assertOnline } from "@/store/network.store";
import { sendMessageType } from "@/features/chat/model";
import { resolveChatTransport } from "./transport";

const sendSchema = z.object({ conversation_id: positiveIdSchema, content: z.string(), message_type: sendMessageType,
  media_urls: z.array(z.string().url().startsWith("https://")).max(10).default([]), reply_to_message_id: positiveIdSchema.optional() });
const readSchema = z.object({ conversation_id: positiveIdSchema, message_id: positiveIdSchema });
// Live Swagger (hieudv.id.vn) uses `typing`; the older bundled spec used `is_typing`.
const typingSchema = z.object({ conversation_id: positiveIdSchema, typing: z.boolean() });
export type SendMessagePayload = z.input<typeof sendSchema>;
export type ReadMessagePayload = z.infer<typeof readSchema>;
export type TypingPayload = z.infer<typeof typingSchema>;
type Handler = (body: unknown) => void;
type SubscriptionHandle = { unsubscribe: () => void };
export type SocketState = "disconnected" | "connecting" | "connected" | "error";
function socketOwner() { return `${getAuthSessionVersion()}:${useAuthStore.getState().user?.userId ?? "none"}`; }

export class ChatSocket {
  private client: Client | null = null;
  private closing: Promise<void> | null = null;
  private restart: Promise<void> | null = null;
  private stopWatchingAuth: (() => void) | null = null;
  private connectionToken: string | null = null;
  private desired = new Map<string, Set<Handler>>();
  private active = new Map<string, StompSubscription>();
  private retry: ReturnType<typeof setTimeout> | null = null;
  private owner: string | null = null;
  private brokerUrl: string | null = null;
  private connecting: AbortController | null = null;
  private stateListeners = new Set<(state: SocketState) => void>();
  private state: SocketState = "disconnected";
  subscribeState(handler: (state: SocketState) => void): SubscriptionHandle {
    this.stateListeners.add(handler); handler(this.owner === socketOwner() ? this.state : "disconnected"); return { unsubscribe: () => { this.stateListeners.delete(handler); } };
  }
  private setState(state: SocketState) { this.state = state; this.stateListeners.forEach(listener => listener(state)); }
  onMessage: Handler | null = null;
  onError: ((error: Error) => void) | null = null;

  constructor() { this.desired.set("/user/queue/messages", new Set([body => this.onMessage?.(body)])); }
  connect(): void {
    if (!useAuthStore.getState().user) return;
    if (this.owner && this.owner !== socketOwner()) this.disconnect();
    if (this.client || !useAuthStore.getState().accessToken) return;
    if (this.closing) {
      if (this.restart) return;
      const owner = socketOwner();
      const restart = this.closing.then(() => {
        if (this.restart !== restart) return;
        this.restart = null;
        if (owner === socketOwner()) this.connect();
      });
      this.restart = restart;
      return;
    }
    const owner = socketOwner(); this.owner = owner;
    // Session-bound handlers must not survive a logout/account change.
    const currentOwner = () => owner === socketOwner();
    if (this.retry) { clearTimeout(this.retry); this.retry = null; }
    let attempted = false;
    const client = new Client({ brokerURL: WS_URL, reconnectDelay: 3000, connectionTimeout: 15000,
      heartbeatIncoming: 10000, heartbeatOutgoing: 10000,
      forceBinaryWSFrames: true, appendMissingNULLonIncoming: true, debug: () => {} });
    this.client = client;
    this.stopWatchingAuth = useAuthStore.subscribe(state => {
      if (this.client !== client) return;
      if (!currentOwner() || !state.accessToken) { this.disconnect(); return; }
      if (this.connectionToken && state.accessToken !== this.connectionToken) this.replaceConnection();
    });
    this.setState("connecting");
    client.beforeConnect = async () => {
      if (this.client !== client || !currentOwner()) { void client.deactivate(); return; }
      this.connectionToken = null;
      const abort = new AbortController(); this.connecting?.abort(); this.connecting = abort;
      try {
        if (this.client !== client || !currentOwner()) { void client.deactivate(); return; }
        assertOnline();
        const brokerUrl = this.brokerUrl ?? await resolveChatTransport(WS_URL, abort.signal);
        if (this.client !== client || !currentOwner() || abort.signal.aborted) { void client.deactivate(); return; }
        this.brokerUrl = brokerUrl; client.brokerURL = brokerUrl;
        const existing = useAuthStore.getState().accessToken;
        const refreshed = attempted || isKnownExpiredToken(existing) ? await refreshSession() : existing;
        const latest = useAuthStore.getState().accessToken;
        const token = latest !== existing ? latest : refreshed;
        attempted = true;
        if (this.client !== client || !currentOwner()) { void client.deactivate(); return; }
        if (!token || isKnownExpiredToken(token)) { this.disconnect(); return; }
        this.connectionToken = token;
        client.connectHeaders = { Authorization: `Bearer ${token}` };
        this.setState("connecting");
      } catch (error) {
        if (this.client !== client) return;
        this.onError?.(error instanceof Error ? error : new Error("Không thể kết nối tin nhắn."));
        this.disconnect();
        this.setState("error");
        this.retry = setTimeout(() => { this.retry = null; if (currentOwner()) this.connect(); }, 5000);
      } finally { if (this.connecting === abort) this.connecting = null; }
    };
    client.onConnect = () => {
      if (this.client !== client || !currentOwner()) return;
      if (this.active.size) return;
      client.reconnectDelay = 3000;
      this.desired.forEach((_handlers, destination) => this.bind(destination));
      this.setState("connected");
    };
    client.onWebSocketClose = () => {
      if (this.client !== client || !currentOwner()) return;
      this.active.clear();
      client.reconnectDelay = Math.min((client.reconnectDelay || 3000) * 2, 30000);
      this.setState("disconnected");
    };
    client.onStompError = () => {
      if (this.client !== client || !currentOwner()) return;
      this.setState("error");
      this.onError?.(new Error("Kết nối tin nhắn bị từ chối. Đang kết nối lại."));
      client.forceDisconnect(); // beforeConnect refreshes credentials for the next attempt.
    };
    client.activate();
  }
  disconnect(): void {
    this.restart = null;
    this.stopWatchingAuth?.(); this.stopWatchingAuth = null;
    this.connectionToken = null;
    this.connecting?.abort(); this.connecting = null;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    const client = this.client;
    this.client = null;
    this.owner = null;
    this.active.clear();
    if (client) {
      const closing = client.deactivate({ force: true }).then(() => {}, () => {});
      this.closing = closing;
      void closing.then(() => { if (this.closing === closing) this.closing = null; });
    }
    this.setState("disconnected");
  }
  private replaceConnection(): void { this.disconnect(); this.connect(); }
  reconnect(): void { this.brokerUrl = null; this.replaceConnection(); }
  private publish(destination: string, payload: unknown) {
    assertOnline();
    if (this.owner !== socketOwner()) throw new Error("Tài khoản trò chuyện đã thay đổi.");
    if (!this.client?.connected || this.state !== "connected") throw new Error("Tin nhắn chưa được gửi. Vui lòng chờ kết nối rồi thử lại.");
    this.client.publish({ destination, body: JSON.stringify(payload) });
  }
  sendMessage(payload: SendMessagePayload) { this.publish("/app/chat.send", sendSchema.parse(payload)); }
  sendRead(payload: ReadMessagePayload) { this.publish("/app/chat.read", readSchema.parse(payload)); }
  sendTyping(payload: TypingPayload) { this.publish("/app/chat.typing", typingSchema.parse(payload)); }
  /** Legacy destination retained for callers; current application listens only on the user queue. */
  subscribeTyping(conversationId: number, handler: Handler): SubscriptionHandle {
    return this.subscribe(`/topic/conv.${positiveIdSchema.parse(conversationId)}.typing`, handler);
  }
  subscribeMessages(handler: Handler): SubscriptionHandle { return this.subscribe("/user/queue/messages", handler); }
  private subscribe(destination: string, handler: Handler): SubscriptionHandle {
    // Each caller owns its subscription, even when passing the same callback.
    const owner = socketOwner();
    const listener: Handler = body => { if (owner === socketOwner()) handler(body); };
    const handlers = this.desired.get(destination) ?? new Set<Handler>();
    handlers.add(listener);
    this.desired.set(destination, handlers);
    this.bind(destination);
    return { unsubscribe: () => {
      handlers.delete(listener);
      if (!handlers.size) {
        this.desired.delete(destination);
        if (this.client?.connected) this.active.get(destination)?.unsubscribe();
        this.active.delete(destination);
      }
    } };
  }
  private bind(destination: string) {
    if (!this.client?.connected || this.active.has(destination)) return;
    const client = this.client; const owner = this.owner;
    const sub = client.subscribe(destination, frame => {
      if (this.client !== client || this.owner !== owner || owner !== socketOwner() || this.active.get(destination) !== sub || this.state !== "connected") return;
      let body: unknown;
      try { body = JSON.parse(frame.body); } catch { body = frame.body; }
      this.desired.get(destination)?.forEach(handler => {
        try { handler(body); } catch { this.onError?.(new Error("Không thể xử lý tin nhắn.")); }
      });
    });
    this.active.set(destination, sub);
  }
}
export const chatSocket = new ChatSocket();
