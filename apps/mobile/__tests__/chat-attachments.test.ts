jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn(), VideoExportPreset: { MediumQuality: 2 } }));
jest.mock("expo-file-system", () => {
  const copies: any[] = [];
  class File {
    static pickFileAsync = jest.fn(); uri: string; exists = true; delete = jest.fn(async () => { this.exists = false; });
    constructor(_directory: string, name: string) { this.uri = `file:///cache/${name}`; copies.push(this); }
  }
  return { File, Paths: { cache: "file:///cache" }, testCopies: copies };
});
jest.mock("@/api/media", () => ({ uploadMedia: jest.fn() }));
jest.mock("../src/features/chat/service", () => ({ assertChatOwner: jest.fn(), getMessages: jest.fn() }));
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { uploadMedia } from "@/api/media";
import { getMessages, assertChatOwner } from "../src/features/chat/service";
import { pickChatAttachments } from "../src/features/chat/attachments";
const native = jest.requireMock<{ testCopies: any[] }>("expo-file-system");
const fetchMock = jest.fn(); const originalFetch = global.fetch;
const asset = { uri: "file:///library/a.jpg", fileName: "a.jpg", fileSize: 100, mimeType: "image/jpeg" };
beforeEach(() => {
  jest.resetAllMocks(); native.testCopies.length = 0; global.fetch = fetchMock;
  jest.mocked(getMessages).mockResolvedValue({ conversation_type: "GROUP" });
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [asset] } as any);
  fetchMock.mockResolvedValue({ blob: async () => new Blob(["image"], { type: "image/jpeg" }) });
  jest.mocked(uploadMedia).mockImplementation(async files => files.map((_, i) => `https://example.invalid/${i}`));
});
afterAll(() => { global.fetch = originalFetch; });
test("multi-image selection uses CHAT presign/PUT/verify service, returns only verified URLs", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [asset, { ...asset, uri: "file:///library/b.jpg", fileName: "b.jpg" }] } as any);
  const result = await pickChatAttachments("owner", 4, "IMAGE", 3);
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ allowsMultipleSelection: true, selectionLimit: 3, exif: false, base64: false }));
  // Each file gets its own fresh upload link, one after another.
  expect(uploadMedia).toHaveBeenNthCalledWith(1, [expect.objectContaining({ purpose: "CHAT", file_name: "a.jpg" })], { verify: true, signal: undefined });
  expect(uploadMedia).toHaveBeenNthCalledWith(2, [expect.objectContaining({ purpose: "CHAT", file_name: "b.jpg" })], { verify: true, signal: undefined });
  expect(result.map(file => file.name)).toEqual(["a.jpg", "b.jpg"]);
});
test("cancel and excess selection upload nothing", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({ canceled: true, assets: null });
  expect(await pickChatAttachments("owner", 4, "IMAGE", 3)).toEqual([]);
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [asset, asset] } as any);
  await expect(pickChatAttachments("owner", 4, "IMAGE", 1)).rejects.toThrow();
  expect(uploadMedia).not.toHaveBeenCalled();
});
test("image byte limit is checked using metadata and the actual blob", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [{ ...asset, fileSize: 4 * 1024 * 1024 + 1 }] } as any);
  await expect(pickChatAttachments("owner", 4, "IMAGE", 1)).rejects.toThrow(); expect(fetchMock).not.toHaveBeenCalled();
  fetchMock.mockResolvedValueOnce({ blob: async () => new Blob([new Uint8Array(4 * 1024 * 1024 + 1)], { type: "image/jpeg" }) });
  await expect(pickChatAttachments("owner", 4, "IMAGE", 1)).rejects.toThrow(); expect(uploadMedia).not.toHaveBeenCalled();
});
test("native GIF is copied to owned cache, uploaded as CHAT, and only the cache copy is deleted", async () => {
  const selected = { name: "original.gif", size: 5, type: "image/gif", copy: jest.fn(async () => {}), delete: jest.fn() };
  jest.mocked(File.pickFileAsync).mockResolvedValue({ canceled: false, result: selected } as any);
  fetchMock.mockResolvedValue({ blob: async () => new Blob(["GIF89a"], { type: "image/gif" }) });
  const result = await pickChatAttachments("owner", 4, "GIF", 1);
  expect(result[0]).toMatchObject({ kind: "GIF", name: "original.gif", url: "https://example.invalid/0" });
  expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/^file:\/\/\/cache\/chat-/), expect.anything());
  expect(selected.copy).toHaveBeenCalledWith(native.testCopies[0]); expect(native.testCopies[0].delete).toHaveBeenCalledTimes(1); expect(selected.delete).not.toHaveBeenCalled();
});
test("GIF cancel and >4 MiB are rejected before upload or copy", async () => {
  jest.mocked(File.pickFileAsync).mockResolvedValueOnce({ canceled: true, result: null } as any);
  expect(await pickChatAttachments("owner", 4, "GIF", 1)).toEqual([]);
  jest.mocked(File.pickFileAsync).mockResolvedValueOnce({ canceled: false, result: { name: "big.gif", size: 4 * 1024 * 1024 + 1, type: "image/gif" } } as any);
  await expect(pickChatAttachments("owner", 4, "GIF", 1)).rejects.toThrow(); expect(native.testCopies).toHaveLength(0); expect(uploadMedia).not.toHaveBeenCalled();
});
test("failed verify preserves failure; owned GIF cache is still cleaned", async () => {
  const selected = { name: "original.gif", size: 5, type: "image/gif", copy: jest.fn(async () => {}) };
  jest.mocked(File.pickFileAsync).mockResolvedValue({ canceled: false, result: selected } as any);
  fetchMock.mockResolvedValue({ blob: async () => new Blob(["GIF89a"], { type: "image/gif" }) });
  jest.mocked(uploadMedia).mockRejectedValueOnce(new Error("Verify failed"));
  await expect(pickChatAttachments("owner", 4, "GIF", 1)).rejects.toThrow("Verify failed"); expect(native.testCopies[0].delete).toHaveBeenCalled();
});
test("401/403 preflight, abort and changed session cannot upload", async () => {
  jest.mocked(getMessages).mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { status: 403 }));
  await expect(pickChatAttachments("owner", 4, "IMAGE", 1)).rejects.toMatchObject({ status: 403 }); expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  const controller = new AbortController(); controller.abort();
  await expect(pickChatAttachments("owner", 4, "IMAGE", 1, controller.signal)).rejects.toThrow();
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockImplementationOnce(async () => { jest.mocked(assertChatOwner).mockImplementation(() => { throw new Error("Session changed"); }); return { canceled: false, assets: [asset] } as any; });
  await expect(pickChatAttachments("owner", 4, "IMAGE", 1)).rejects.toThrow("Session changed"); expect(uploadMedia).not.toHaveBeenCalled();
});

test("video selection validates MIME and size, then uploads unchanged with progress", async () => {
  const video = { ...asset, fileName: "sample.mp4", mimeType: "video/mp4" };
  const blob = new Blob(["video"], { type: "video/mp4" });
  const limit = 5 * 1024 * 1024;
  const selectVideo = (fileSize: number) => jest.mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValueOnce({ canceled: false, assets: [{ ...video, fileSize }] } as any);
  selectVideo(limit + 1);
  await expect(pickChatAttachments("owner", 4, "VIDEO", 1)).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
  selectVideo(100);
  await expect(pickChatAttachments("owner", 4, "VIDEO", 1)).rejects.toThrow();
  selectVideo(100);
  fetchMock.mockResolvedValueOnce({ blob: async () => ({ size: limit + 1, type: "video/mp4" }) });
  await expect(pickChatAttachments("owner", 4, "VIDEO", 1)).rejects.toThrow();
  expect(uploadMedia).not.toHaveBeenCalled();

  selectVideo(100);
  fetchMock.mockResolvedValueOnce({ blob: async () => blob });
  const onProgress = jest.fn();
  jest.mocked(uploadMedia).mockImplementationOnce(async (files, options) => {
    expect(files[0]).toEqual({ data: blob, content_type: "video/mp4", file_name: "sample.mp4", purpose: "CHAT" });
    options?.onProgress?.({ step: "verify", completed: 1, total: 1 });
    return ["https://example.invalid/sample.mp4"];
  });
  await expect(pickChatAttachments("owner", 4, "VIDEO", 1, undefined, { onProgress }))
    .resolves.toEqual([{ name: "sample.mp4", size: blob.size, kind: "VIDEO", url: "https://example.invalid/sample.mp4" }]);
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenLastCalledWith(expect.objectContaining({ mediaTypes: ["videos"], allowsEditing: false }));
  expect(onProgress).toHaveBeenCalledWith({ step: "upload", completed: 0, total: 1, noun: "video" });
});
test("revoked hidden access while choosing video prevents upload", async () => {
  let allowed = true;
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockImplementationOnce(async () => {
    allowed = false;
    return { canceled: false, assets: [asset] } as any;
  });
  await expect(pickChatAttachments("owner", 4, "VIDEO", 1, undefined, { canAccess: () => allowed })).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(uploadMedia).not.toHaveBeenCalled();
});

test("oversized videos are skipped and the rest still upload, with a plain note", async () => {
  const video = { uri: "file:///library/v.mp4", fileName: "v.mp4", fileSize: 1000, mimeType: "video/mp4" };
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [video, { ...video, fileName: "big.mp4", fileSize: 12 * 1024 * 1024 }, { ...video, fileName: "w.mp4" }] } as any);
  fetchMock.mockResolvedValue({ blob: async () => new Blob(["video"], { type: "video/mp4" }) });
  const notes: string[] = [];
  const steps: string[] = [];
  const result = await pickChatAttachments("owner", 4, "VIDEO", 10, undefined, { onNotice: text => notes.push(text), onProgress: p => steps.push(`${p.completed + 1}/${p.total}`) });
  expect(steps).toEqual(["1/3", "3/3"]);
  expect(result.map(file => file.name)).toEqual(["v.mp4", "w.mp4"]); expect(uploadMedia).toHaveBeenCalledTimes(2);
  expect(notes[0]).toBe("Đã thêm 2 video. 1 video quá nặng nên chưa gửi được. Tin nhắn chỉ nhận video dưới 5 MB. Bạn có thể cắt ngắn video, hoặc đăng lên bài viết (video tới 100 MB).");
});
test("when every video is too large nothing uploads and the message says why", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: "file:///v.mp4", fileName: "v.mp4", fileSize: 20 * 1024 * 1024, mimeType: "video/mp4" }] } as any);
  await expect(pickChatAttachments("owner", 4, "VIDEO", 10)).rejects.toThrow("Video này quá nặng nên chưa gửi được. Tin nhắn chỉ nhận video dưới 5 MB."); expect(uploadMedia).not.toHaveBeenCalled();
});
test("a failure midway keeps the videos already uploaded", async () => {
  const video = { uri: "file:///library/v.mp4", fileName: "v.mp4", fileSize: 1000, mimeType: "video/mp4" };
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [video, { ...video, fileName: "w.mp4" }] } as any);
  fetchMock.mockResolvedValue({ blob: async () => new Blob(["video"], { type: "video/mp4" }) });
  jest.mocked(uploadMedia).mockResolvedValueOnce(["https://example.invalid/v"]).mockRejectedValueOnce(new TypeError("Network request failed"));
  const notes: string[] = [];
  const result = await pickChatAttachments("owner", 4, "VIDEO", 10, undefined, { onNotice: text => notes.push(text) });
  expect(result.map(file => file.url)).toEqual(["https://example.invalid/v"]); expect(notes[0]).toContain("1 video chưa tải lên được");
});

test("a video whose size the phone did not report is still caught as too heavy", async () => {
  const video = { uri: "file:///library/v.mp4", fileName: "v.mp4", fileSize: null, mimeType: "video/mp4" };
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [video, { ...video, fileName: "w.mp4", fileSize: 1000 }] } as any);
  fetchMock.mockResolvedValueOnce({ blob: async () => ({ size: 5 * 1024 * 1024 + 1, type: "video/mp4" }) })
    .mockResolvedValueOnce({ blob: async () => new Blob(["video"], { type: "video/mp4" }) });
  const notes: string[] = [];
  const result = await pickChatAttachments("owner", 4, "VIDEO", 10, undefined, { onNotice: text => notes.push(text) });
  expect(result.map(file => file.name)).toEqual(["w.mp4"]); expect(notes[0]).toContain("1 video quá nặng nên chưa gửi được");
});

test("MEDIA gallery opens both images and videos, resolves kind, and rejects mixed selection", async () => {
  const video = { uri: "file:///library/v.mp4", fileName: "v.mp4", fileSize: 1000, mimeType: "video/mp4", type: "video" };
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [video] } as any);
  fetchMock.mockResolvedValueOnce({ blob: async () => new Blob(["video"], { type: "video/mp4" }) });
  const result = await pickChatAttachments("owner", 4, "MEDIA", 5);
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ["images", "videos"], allowsMultipleSelection: true, selectionLimit: 5 }));
  expect(result[0]).toMatchObject({ kind: "VIDEO", name: "v.mp4" });

  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [asset, video] } as any);
  await expect(pickChatAttachments("owner", 4, "MEDIA", 5)).rejects.toThrow("tin nhắn riêng");
});
