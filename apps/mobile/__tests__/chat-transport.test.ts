import { resolveChatTransport } from "../src/realtime/transport";

let fetchMock: jest.SpiedFunction<typeof fetch>;
function response(status: number, json: unknown) { return { ok: status >= 200 && status < 300, status, json: async () => json } as Response; }
beforeEach(() => { fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue(response(200, { websocket: true, cookie_needed: false, origins: ["*:*"], entropy: 1 })); });
afterEach(() => { fetchMock.mockRestore(); jest.useRealTimers(); });

test("SockJS discovery selects the native WebSocket transport without sending API bearer headers", async () => {
  await expect(resolveChatTransport("wss://chat.example.invalid/api/v1/ws")).resolves.toBe("wss://chat.example.invalid/api/v1/ws/websocket");
  expect(fetchMock).toHaveBeenCalledWith("https://chat.example.invalid/api/v1/ws/info", { headers: { Accept: "application/json" }, signal: expect.any(AbortSignal) });
});

test("already configured native transport is preserved without appending websocket twice", async () => {
  await expect(resolveChatTransport("wss://chat.example.invalid/api/v1/ws/websocket/")).resolves.toBe("wss://chat.example.invalid/api/v1/ws/websocket");
  expect(fetchMock).not.toHaveBeenCalled();
});

test.each([404, 405])("a raw STOMP endpoint without SockJS info (%s) keeps its configured URL", async status => {
  fetchMock.mockResolvedValue(response(status, null));
  await expect(resolveChatTransport("wss://chat.example.invalid/custom-stomp")).resolves.toBe("wss://chat.example.invalid/custom-stomp");
});

test("an ordinary JSON envelope is not mistaken for SockJS capabilities", async () => {
  fetchMock.mockResolvedValue(response(200, { code: "0000", data: { websocket: true } }));
  await expect(resolveChatTransport("wss://chat.example.invalid/stomp")).resolves.toBe("wss://chat.example.invalid/stomp");
});

test("a server that explicitly disables WebSocket is not falsely reported as ready", async () => {
  fetchMock.mockResolvedValue(response(200, { websocket: false }));
  await expect(resolveChatTransport("wss://chat.example.invalid/ws")).rejects.toThrow("chưa sẵn sàng");
});

test("gateway failure remains an error rather than caching an endpoint that cannot connect", async () => {
  fetchMock.mockResolvedValue(response(502, null));
  await expect(resolveChatTransport("wss://chat.example.invalid/ws")).rejects.toThrow("tạm thời không khả dụng");
});

test("discovery timeout covers reading capabilities and aborts its network request", async () => {
  jest.useFakeTimers(); let finish!: (data: unknown) => void;
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: () => new Promise(resolve => { finish = resolve; }) } as Response);
  const pending = resolveChatTransport("wss://chat.example.invalid/ws"); await Promise.resolve();
  const signal = fetchMock.mock.calls[0]![1]!.signal!;
  await jest.advanceTimersByTimeAsync(5000); expect(signal.aborted).toBe(true);
  finish({ websocket: true }); await expect(pending).rejects.toThrow("Đã dừng kết nối");
});

test("a cancelled discovery does not issue network calls", async () => {
  const abort = new AbortController(); abort.abort();
  await expect(resolveChatTransport("wss://chat.example.invalid/ws", abort.signal)).rejects.toThrow("Đã dừng kết nối"); expect(fetchMock).not.toHaveBeenCalled();
});

test.each(["https://chat.example.invalid/ws", "wss://user:password@chat.example.invalid/ws", "wss://chat.example.invalid/ws?access_token=test", "wss://chat.example.invalid/ws#token"])("invalid transport or URL credentials are rejected: %s", async url => {
  await expect(resolveChatTransport(url)).rejects.toThrow("không hợp lệ"); expect(fetchMock).not.toHaveBeenCalled();
});
