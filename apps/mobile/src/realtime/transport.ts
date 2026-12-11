/** Resolve the native WebSocket transport from the server's public SockJS capabilities. */
export async function resolveChatTransport(endpoint: string, signal?: AbortSignal): Promise<string> {
  const socket = new URL(endpoint);
  if (!["wss:", "ws:"].includes(socket.protocol) || socket.username || socket.password || socket.search || socket.hash) {
    throw new Error("Địa chỉ kết nối chat không hợp lệ.");
  }
  socket.pathname = socket.pathname.replace(/\/+$/, "");
  if (socket.pathname.endsWith("/websocket")) return socket.href;
  const info = new URL(socket.href); info.protocol = socket.protocol === "wss:" ? "https:" : "http:"; info.pathname += "/info";
  const controller = new AbortController(); const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel); if (signal?.aborted) controller.abort();
  const timer = setTimeout(cancel, 5000);
  try {
    if (controller.signal.aborted) throw new Error("Đã dừng kết nối tin nhắn.");
    // No JWT in discovery, URLs or query parameters. Authentication stays in STOMP CONNECT.
    const response = await fetch(info.href, { headers: { Accept: "application/json" }, signal: controller.signal });
    if (controller.signal.aborted) throw new Error("Đã dừng kết nối tin nhắn.");
    if (response.status >= 500) throw new Error(`Máy chủ chat tạm thời không khả dụng.`);
    if (!response.ok) return socket.href; // A raw STOMP endpoint need not expose SockJS /info.
    const capabilities: unknown = await response.json();
    if (controller.signal.aborted) throw new Error("Đã dừng kết nối tin nhắn.");
    if (capabilities && typeof capabilities === "object" && "websocket" in capabilities && typeof capabilities.websocket === "boolean") {
      if (!capabilities.websocket) throw new Error("Trò chuyện trực tiếp tạm thời chưa sẵn sàng. Tin nhắn vẫn được cập nhật định kỳ.");
      socket.pathname += "/websocket";
    }
    return socket.href;
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", cancel); }
}
