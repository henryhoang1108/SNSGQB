import { messageCaption, sameMediaUrl } from "../src/features/chat/model";


test("a stand-in word on a photo, video or GIF is not shown as the sender's text", () => {
  expect(messageCaption({ content: "Ảnh", message_type: "IMAGE" })).toBeNull();
  expect(messageCaption({ content: "[Video]", message_type: "VIDEO" })).toBeNull();
  expect(messageCaption({ content: "GIF", message_type: "GIF" })).toBeNull();
  expect(messageCaption({ content: "Ảnh lớp mình nè", message_type: "IMAGE" })).toBe("Ảnh lớp mình nè");
  expect(messageCaption({ content: "Ảnh", message_type: "TEXT" })).toBe("Ảnh");
  expect(messageCaption({ content: "   ", message_type: "TEXT" })).toBeNull();
});

test("a re-signed link to the same file still counts as the same attachment", () => {
  expect(sameMediaUrl("https://cdn.example.com/a.png?sig=1", "https://cdn.example.com/a.png?sig=2")).toBe(true);
  expect(sameMediaUrl("https://cdn.example.com/a.png", "https://cdn.example.com/b.png")).toBe(false);
});

test("a recalled photo or video reads exactly like a recalled text message", () => {
  const { recalledText } = require("../src/features/chat/model");
  expect(recalledText({ sender_name: "My" }, true)).toBe("Bạn đã thu hồi một tin nhắn");
  expect(recalledText({ sender_name: "My" }, false)).toBe("My đã thu hồi một tin nhắn");
});
