jest.mock("@/api/client", () => ({ WS_URL: "wss://example.invalid/api/v1/ws" }));
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { getAuthSessionVersion: jest.fn(() => 1), refreshSession: jest.fn(async () => "REFRESHED_TEST_TOKEN"), useAuthStore: create(() => ({ user: { userId: 1 }, accessToken: "TEST_TOKEN" })) };
});
jest.mock("@/store/network.store", () => ({ assertOnline: jest.fn() }));
jest.mock("../src/realtime/transport", () => ({ resolveChatTransport: jest.fn(async (endpoint: string) => `${endpoint}/websocket`) }));
jest.mock("@stomp/stompjs", () => {
  const instances: any[] = [];
  class FakeClient {
    active = false; connected = false; reconnectDelay: number;
    connectHeaders: Record<string, string> = {}; callbacks = new Map<string, (mockFrame: { body: string }) => void>();
    beforeConnect: () => Promise<void> = async () => {}; onConnect = () => {}; onWebSocketClose = () => {}; onStompError = () => {};
    activate = jest.fn(() => { this.active = true; }); deactivate = jest.fn(async () => { this.active = false; this.connected = false; });
    forceDisconnect = jest.fn(() => { this.connected = false; this.onWebSocketClose(); }); publish = jest.fn();
    subscribe = jest.fn((destination: string, callback: (mockFrame: { body: string }) => void) => { this.callbacks.set(destination, callback); return { unsubscribe: jest.fn(() => this.callbacks.delete(destination)) }; });
    constructor(config: any) { this.reconnectDelay = config.reconnectDelay; instances.push(this); }
  }
  return { Client: FakeClient, testClients: instances };
});
import { getAuthSessionVersion, refreshSession, useAuthStore } from "@/store/auth.store";
import { assertOnline } from "@/store/network.store";
import { ChatSocket } from "@/realtime/stomp";
import { resolveChatTransport } from "../src/realtime/transport";
import { chatRealtimeAdapter } from "../src/features/chat/realtime.adapter";
const clients = jest.requireMock<{ testClients: any[] }>("@stomp/stompjs").testClients;
beforeEach(() => { jest.clearAllMocks(); clients.length = 0; jest.mocked(getAuthSessionVersion).mockReturnValue(1); useAuthStore.setState({ user: { userId: 1 } as any, accessToken: "TEST_TOKEN" }); });
async function connected(socket: ChatSocket) { socket.connect(); await Promise.resolve(); await Promise.resolve(); const client = clients.at(-1)!; await client.beforeConnect(); client.connected = true; client.onConnect(); return client; }
test("CONNECT carries bearer in STOMP headers, with one user queue subscription", async () => {
  const socket = new ChatSocket(); const state = jest.fn(); const subscription = socket.subscribeState(state); const client = await connected(socket);
  expect(client.connectHeaders).toEqual({ Authorization: "Bearer TEST_TOKEN" }); expect(client.subscribe).toHaveBeenCalledTimes(1); expect(client.subscribe.mock.calls[0][0]).toBe("/user/queue/messages");
  expect(client.brokerURL).toBe("wss://example.invalid/api/v1/ws/websocket");
  expect(resolveChatTransport).toHaveBeenCalledWith("wss://example.invalid/api/v1/ws", expect.any(AbortSignal));
  expect(state).toHaveBeenLastCalledWith("connected"); subscription.unsubscribe(); socket.disconnect();
});
test("multiple consumers share one STOMP subscription and own their cleanup", async () => {
  const socket = new ChatSocket(); const handler = jest.fn(); const a = socket.subscribeMessages(handler); const b = socket.subscribeMessages(handler); const client = await connected(socket);
  expect(client.subscribe).toHaveBeenCalledTimes(1); const frame = client.callbacks.get("/user/queue/messages"); frame({ body: '{"unknown":"payload"}' }); expect(handler).toHaveBeenCalledTimes(2);
  a.unsubscribe(); frame({ body: '{}' }); expect(handler).toHaveBeenCalledTimes(3); b.unsubscribe(); socket.disconnect();
});
test("typing subscription destination is known but payload remains opaque; unsubscribe removes it", async () => {
  const socket = new ChatSocket(); const client = await connected(socket); const handler = jest.fn(); const sub = socket.subscribeTyping(4, handler);
  expect(client.subscribe).toHaveBeenLastCalledWith("/topic/conv.4.typing", expect.any(Function)); client.callbacks.get("/topic/conv.4.typing")({ body: '{"unverified":true}' }); expect(handler).toHaveBeenCalledWith({ unverified: true });
  sub.unsubscribe(); expect(client.callbacks.has("/topic/conv.4.typing")).toBe(false); socket.disconnect();
});
test("reconnect rebinds desired destinations once, refreshes auth and never republishes messages", async () => {
  const socket = new ChatSocket(); const client = await connected(socket); const sub = socket.subscribeTyping(4, jest.fn());
  client.connected = false; client.onWebSocketClose(); expect(client.reconnectDelay).toBeGreaterThan(3000);
  await client.beforeConnect(); expect(refreshSession).toHaveBeenCalledTimes(1); client.connected = true; client.onConnect();
  expect(client.subscribe.mock.calls.filter((call: any[]) => call[0] === "/user/queue/messages")).toHaveLength(2); expect(client.publish).not.toHaveBeenCalled(); sub.unsubscribe(); socket.disconnect();
});
test("late event/old subscription after account switch is ignored", async () => {
  const socket = new ChatSocket(); const handler = jest.fn(); const sub = socket.subscribeMessages(handler); const client = await connected(socket); const callback = client.callbacks.get("/user/queue/messages");
  useAuthStore.setState({ user: { userId: 2 } as any }); callback({ body: '{"content":"old private content"}' }); expect(handler).not.toHaveBeenCalled();
  sub.unsubscribe(); socket.disconnect(); expect(client.deactivate).toHaveBeenCalled();
});
test("old transport callback on same-owner reconnect cannot update current consumers", async () => {
  const socket = new ChatSocket(); const handler = jest.fn(); const sub = socket.subscribeMessages(handler); const previous = await connected(socket); const old = previous.callbacks.get("/user/queue/messages");
  socket.disconnect(); await connected(socket); old({ body: '{}' }); expect(handler).not.toHaveBeenCalled(); sub.unsubscribe(); socket.disconnect();
});
test("beforeConnect waiting for refresh cannot attach new-account credentials to old socket", async () => {
  const socket = new ChatSocket(); const client = await connected(socket); let finish!: (value: string | null) => void;
  jest.mocked(refreshSession).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); const pending = client.beforeConnect();
  jest.mocked(getAuthSessionVersion).mockReturnValue(2); useAuthStore.setState({ user: { userId: 2 } as any, accessToken: "OTHER_TEST_TOKEN" }); finish("OTHER_TEST_TOKEN"); await pending;
  expect(client.connectHeaders.Authorization).toBe("Bearer TEST_TOKEN"); expect(client.deactivate).toHaveBeenCalled(); socket.disconnect();
});
test("offline reconnect retry is cancelled on disconnect/logout", async () => {
  jest.useFakeTimers();
  try { const socket = new ChatSocket(); socket.connect(); const client = clients.at(-1)!; jest.mocked(assertOnline).mockImplementationOnce(() => { throw new Error("Offline"); }); await client.beforeConnect(); socket.disconnect();
    useAuthStore.setState({ user: null, accessToken: null }); await jest.advanceTimersByTimeAsync(6000); expect(clients).toHaveLength(1);
  } finally { jest.useRealTimers(); }
});
test("application adapter exposes documented outbound payloads, without an invented inbound receipt parser", () => {
  expect(chatRealtimeAdapter.canSend).toBe(true);
  for (const method of ["sendText", "sendMessage", "sendRead", "sendTyping"] as const) expect(chatRealtimeAdapter[method]).toEqual(expect.any(Function));
  expect(chatRealtimeAdapter).not.toHaveProperty("onReadReceipt");
});

test("IMAGE, VIDEO, GIF and replies publish exact documented payloads; read/typing use the new field name", async () => {
  const socket = new ChatSocket(); const client = await connected(socket);
  for (const message_type of ["IMAGE", "VIDEO", "GIF"] as const) {
    const payload = { conversation_id: 4, content: "", message_type, media_urls: ["https://example.invalid/file"], reply_to_message_id: 9 };
    socket.sendMessage(payload); expect(client.publish).toHaveBeenLastCalledWith({ destination: "/app/chat.send", body: JSON.stringify(payload) });
  }
  socket.sendTyping({ conversation_id: 4, typing: true });
  expect(client.publish).toHaveBeenLastCalledWith({ destination: "/app/chat.typing", body: '{"conversation_id":4,"typing":true}' });
  socket.sendRead({ conversation_id: 4, message_id: 9 });
  expect(client.publish).toHaveBeenLastCalledWith({ destination: "/app/chat.read", body: '{"conversation_id":4,"message_id":9}' });
  expect(() => socket.sendTyping({ conversation_id: 4, is_typing: true } as any)).toThrow();
  socket.disconnect(); expect(() => socket.sendRead({ conversation_id: 4, message_id: 10 })).toThrow();
});

test("text publish uses the exact info.description payload without a guessed ACK", async () => {
  const socket = new ChatSocket(); const client = await connected(socket);
  socket.sendMessage({ conversation_id: 4, content: "Hello", message_type: "TEXT" });
  expect(client.publish).toHaveBeenCalledWith({ destination: "/app/chat.send", body: JSON.stringify({ conversation_id: 4, content: "Hello", message_type: "TEXT", media_urls: [] }) });
  socket.disconnect();
});
test("a guest cannot establish WebSocket", () => {
  useAuthStore.setState({ user: null, accessToken: null });
  const socket = new ChatSocket(); socket.connect(); expect(clients).toHaveLength(0); socket.disconnect();
});

test("manual reconnect rediscovers the native endpoint without resending any message", async () => {
  const socket = new ChatSocket(); const previous = await connected(socket);
  socket.reconnect(); await Promise.resolve(); await Promise.resolve(); const next = clients.at(-1)!; await next.beforeConnect(); next.connected = true; next.onConnect();
  expect(previous.deactivate).toHaveBeenCalled(); expect(resolveChatTransport).toHaveBeenCalledTimes(2);
  expect(next.brokerURL).toBe("wss://example.invalid/api/v1/ws/websocket"); expect(next.connectHeaders).toEqual({ Authorization: "Bearer TEST_TOKEN" }); expect(next.publish).not.toHaveBeenCalled(); socket.disconnect();
});

test("disconnect aborts discovery and a late result cannot attach credentials or revive the old socket", async () => {
  let finish!: (url: string) => void; jest.mocked(resolveChatTransport).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const socket = new ChatSocket(); socket.connect(); const old = clients.at(-1)!; const pending = old.beforeConnect();
  const signal = jest.mocked(resolveChatTransport).mock.calls[0]![1]!; socket.disconnect(); expect(signal.aborted).toBe(true);
  finish("wss://example.invalid/api/v1/ws/websocket"); await pending;
  expect(old.connectHeaders).toEqual({}); expect(old.deactivate).toHaveBeenCalled(); expect(old.subscribe).not.toHaveBeenCalled();
});

test("discovery failure retries with a fresh transport lookup and stops after logout", async () => {
  jest.useFakeTimers();
  try {
    jest.mocked(resolveChatTransport).mockRejectedValueOnce(new Error("HTTP 502"));
    const socket = new ChatSocket(); socket.connect(); await clients.at(-1)!.beforeConnect();
    await jest.advanceTimersByTimeAsync(5000); const retry = clients.at(-1)!; await retry.beforeConnect();
    expect(resolveChatTransport).toHaveBeenCalledTimes(2); expect(retry.brokerURL).toBe("wss://example.invalid/api/v1/ws/websocket");
    socket.disconnect(); await jest.advanceTimersByTimeAsync(10000); expect(clients).toHaveLength(2);
  } finally { jest.useRealTimers(); }
});

test("rotation serializes shutdown, coalesces newer tokens and ignores stale queue frames", async () => {
  const socket = new ChatSocket();
  const hint = jest.fn();
  const subscription = socket.subscribeMessages(hint);
  const old = await connected(socket);
  const oldFrame = old.callbacks.get("/user/queue/messages");
  let finish!: () => void;
  old.deactivate.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
  useAuthStore.setState({ accessToken: "ROTATED_1" });
  useAuthStore.setState({ accessToken: "ROTATED_2" });
  socket.connect();
  oldFrame({ body: "{}" });
  expect(hint).not.toHaveBeenCalled();
  expect(clients).toHaveLength(1);
  expect(old.deactivate).toHaveBeenCalledTimes(1);
  finish();
  await Promise.resolve(); await Promise.resolve();
  expect(clients).toHaveLength(2);
  const current = clients.at(-1)!;
  await current.beforeConnect();
  expect(current.connectHeaders).toEqual({ Authorization: "Bearer ROTATED_2" });
  current.connected = true; current.onConnect(); current.onConnect();
  expect(current.subscribe).toHaveBeenCalledTimes(1);
  current.callbacks.get("/user/queue/messages")({ body: "{}" });
  expect(hint).toHaveBeenCalledTimes(1);
  subscription.unsubscribe(); socket.disconnect();
});

test("logout during rotation cannot restart the old session", async () => {
  const socket = new ChatSocket();
  const old = await connected(socket);
  let finish!: () => void;
  old.deactivate.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
  useAuthStore.setState({ accessToken: "ROTATED" });
  useAuthStore.setState({ user: null, accessToken: null } as any);
  finish();
  await Promise.resolve(); await Promise.resolve();
  expect(clients).toHaveLength(1);
});

test("a frame from the previous subscription on the auto-reconnecting client is ignored", async () => {
  const socket = new ChatSocket();
  const hint = jest.fn();
  const subscription = socket.subscribeMessages(hint);
  const client = await connected(socket);
  const oldFrame = client.callbacks.get("/user/queue/messages");
  client.connected = false; client.onWebSocketClose();
  await client.beforeConnect(); client.connected = true; client.onConnect();
  oldFrame({ body: "{}" });
  client.callbacks.get("/user/queue/messages")({ body: "{}" });
  expect(hint).toHaveBeenCalledTimes(1);
  subscription.unsubscribe(); socket.disconnect();
});
