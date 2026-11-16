import { chatSocket, type ReadMessagePayload, type SendMessagePayload, type TypingPayload } from "@/realtime/stomp";
// Publish fields are documented in OpenAPI info.description. Incoming event/ACK schemas
// remain unspecified: use frames only as hints and confirm persisted messages over REST.
export const chatRealtimeAdapter = {
  canSend: true as const,
  sendText: (conversationId: number, content: string) => chatSocket.sendMessage({ conversation_id: conversationId, content, message_type: "TEXT" }),
  sendMessage: (payload: SendMessagePayload) => chatSocket.sendMessage(payload),
  sendRead: (payload: ReadMessagePayload) => chatSocket.sendRead(payload),
  sendTyping: (payload: TypingPayload) => chatSocket.sendTyping(payload),
  connect: () => chatSocket.connect(), disconnect: () => chatSocket.disconnect(),
  reconnect: () => chatSocket.reconnect(),
  onHint: (handler: () => void) => chatSocket.subscribeMessages(() => handler()),
  onState: chatSocket.subscribeState.bind(chatSocket),
};
