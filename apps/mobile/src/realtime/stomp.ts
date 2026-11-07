import "fast-text-encoding";
import { Client, type StompSubscription } from "@stomp/stompjs";
import { z } from "zod";
import { positiveIdSchema } from "@sqb/contracts";
import { WS_URL } from "@/api/client";
import { refreshSession, useAuthStore } from "@/store/auth.store";
import { assertOnline } from "@/store/network.store";

const sendSchema = z.object({ conversation_id: positiveIdSchema, content: z.string(), message_type: z.enum(["TEXT", "IMAGE", "FILE"]),
  media_urls: z.array(z.string().url()).optional(), reply_to_message_id: positiveIdSchema.optional() });
const readSchema = z.object({ conversation_id: positiveIdSchema, message_id: positiveIdSchema });
const typingSchema = z.object({ conversation_id: positiveIdSchema, is_typing: z.boolean() });
export type SendMessagePayload = z.infer<typeof sendSchema>;
export type ReadMessagePayload = z.infer<typeof readSchema>;
export type TypingPayload = z.infer<typeof typingSchema>;
type Handler = (body: unknown) => void;
type SubscriptionHandle = { unsubscribe: () => void };

export class ChatSocket {
  private client: Client | null = null;
  private desired = new Map<string, Set<Handler>>();
  private active = new Map<string, StompSubscription>();
  private retry: ReturnType<typeof setTimeout> | null = null;
  onMessage: Handler | null = null;
  onError: ((error: Error) => void) | null = null;

  constructor() { this.desired.set("/user/queue/messages", new Set([body => this.onMessage?.(body)])); }
  connect(): void {
    if (this.client?.active || !useAuthStore.getState().accessToken) return;
    if (this.retry) { clearTimeout(this.retry); this.retry = null; }
    let attempted = false;
    const client = new Client({ brokerURL: WS_URL, reconnectDelay: 3000, connectionTimeout: 15000,
      heartbeatIncoming: 10000, heartbeatOutgoing: 10000,
      forceBinaryWSFrames: true, appendMissingNULLonIncoming: true, debug: () => {} });
    this.client = client;
    client.beforeConnect = async () => {
      try {
        assertOnline();
        const token = attempted ? await refreshSession() : useAuthStore.getState().accessToken;
        attempted = true;
        if (this.client !== client) return;
        if (!token) { this.disconnect(); return; }
        client.connectHeaders = { Authorization: `Bearer ${token}` };
      } catch (error) {
        if (this.client !== client) return;
        this.onError?.(error instanceof Error ? error : new Error("Không thể kết nối tin nhắn."));
        this.disconnect();
        this.retry = setTimeout(() => { this.retry = null; this.connect(); }, 5000);
      }
    };
    client.onConnect = () => {
      if (this.client !== client) return;
      this.active.clear();
      client.reconnectDelay = 3000;
      this.desired.forEach((_handlers, destination) => this.bind(destination));
    };
    client.onWebSocketClose = () => {
      if (this.client !== client) return;
      this.active.clear();
      client.reconnectDelay = Math.min((client.reconnectDelay || 3000) * 2, 30000);
    };
    client.onStompError = () => {
      this.onError?.(new Error("Kết nối tin nhắn bị từ chối. Đang kết nối lại."));
      client.forceDisconnect(); // beforeConnect refreshes credentials for the next attempt.
    };
    client.activate();
  }
  disconnect(): void {
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    const client = this.client;
    this.client = null;
    this.active.clear();
    void client?.deactivate();
  }
  private publish(destination: string, payload: unknown) {
    assertOnline();
    if (!this.client?.connected) throw new Error("Tin nhắn chưa được gửi. Vui lòng chờ kết nối rồi thử lại.");
    this.client.publish({ destination, body: JSON.stringify(payload) });
  }
  sendMessage(payload: SendMessagePayload) { this.publish("/app/chat.send", sendSchema.parse(payload)); }
  sendRead(payload: ReadMessagePayload) { this.publish("/app/chat.read", readSchema.parse(payload)); }
  sendTyping(payload: TypingPayload) { this.publish("/app/chat.typing", typingSchema.parse(payload)); }
  subscribeTyping(conversationId: number, handler: Handler): SubscriptionHandle {
    return this.subscribe(`/topic/conv.${positiveIdSchema.parse(conversationId)}.typing`, handler);
  }
  subscribeMessages(handler: Handler): SubscriptionHandle { return this.subscribe("/user/queue/messages", handler); }
  private subscribe(destination: string, handler: Handler): SubscriptionHandle {
    // Each caller owns its subscription, even when passing the same callback.
    const listener: Handler = body => handler(body);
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
    const sub = this.client.subscribe(destination, frame => {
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
