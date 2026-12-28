import { mediaFileSchema, presignSchema } from "@sqb/contracts";
import { postWriteSchema } from "../src/features/social/model";

const MB = 1024 * 1024;
const file = (purpose: string, content_type: string, file_size: number) => ({ file_name: content_type.startsWith("video/") ? "clip.mp4" : "photo.png", content_type, file_size, purpose });

test("post videos may reach the 100 MiB ceiling from the API, but not exceed it", () => {
  expect(mediaFileSchema.safeParse(file("POST", "video/mp4", 100 * MB)).success).toBe(true);
  expect(mediaFileSchema.safeParse(file("POST", "video/mp4", 100 * MB + 1)).success).toBe(false);
});

test("chat files stop at the server's 5 MB", () => {
  expect(mediaFileSchema.safeParse(file("CHAT", "video/mp4", 5 * MB)).success).toBe(true);
  expect(mediaFileSchema.safeParse(file("CHAT", "video/mp4", 5 * MB + 1)).success).toBe(false);
});
test("other uploads keep their existing limits", () => {
  expect(mediaFileSchema.safeParse(file("CHAT", "application/pdf", 20 * MB)).success).toBe(false);
  expect(mediaFileSchema.safeParse(file("COMMENT", "video/mp4", 20 * MB)).success).toBe(false);
  expect(mediaFileSchema.safeParse(file("POST", "image/png", 5 * MB)).success).toBe(false);
  expect(mediaFileSchema.safeParse(file("COMMENT", "image/png", 3 * MB)).success).toBe(true);
});

test("the four-photo cap counts photos only, so a video can join four photos", () => {
  const photos = Array.from({ length: 4 }, () => file("POST", "image/png", MB));
  expect(presignSchema.safeParse({ files: [...photos, file("POST", "video/mp4", 10 * MB)] }).success).toBe(true);
  expect(presignSchema.safeParse({ files: [...photos, file("POST", "image/png", MB)] }).success).toBe(false);
});

test("a post carries at most one video", () => {
  const video = { url: "https://example.org/v.mp4", key: "v", type: "VIDEO" as const };
  expect(postWriteSchema.safeParse({ visibility: "PUBLIC", media_urls: [video] }).success).toBe(true);
  expect(postWriteSchema.safeParse({ visibility: "PUBLIC", media_urls: [video, { ...video, key: "w" }] }).success).toBe(false);
});
