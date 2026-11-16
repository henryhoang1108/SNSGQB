jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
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
  expect(uploadMedia).toHaveBeenCalledWith([expect.objectContaining({ purpose: "CHAT", file_name: "a.jpg" }), expect.objectContaining({ purpose: "CHAT", file_name: "b.jpg" })], { verify: true, signal: undefined });
  expect(result.map(file => file.url)).toEqual(["https://example.invalid/0", "https://example.invalid/1"]);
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
test("native FILE is copied to owned cache, uploaded as CHAT, and only the cache copy is deleted", async () => {
  const selected = { name: "notes.pdf", size: 5, type: "application/pdf", copy: jest.fn(async () => {}), delete: jest.fn() };
  jest.mocked(File.pickFileAsync).mockResolvedValue({ canceled: false, result: selected } as any);
  fetchMock.mockResolvedValue({ blob: async () => new Blob(["notes"], { type: "application/pdf" }) });
  const result = await pickChatAttachments("owner", 4, "FILE", 1);
  expect(result[0]).toMatchObject({ kind: "FILE", name: "notes.pdf", url: "https://example.invalid/0" });
  expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/^file:\/\/\/cache\/chat-/), expect.anything());
  expect(selected.copy).toHaveBeenCalledWith(native.testCopies[0]); expect(native.testCopies[0].delete).toHaveBeenCalledTimes(1); expect(selected.delete).not.toHaveBeenCalled();
});
test("FILE cancel and >15MB are rejected before upload or copy", async () => {
  jest.mocked(File.pickFileAsync).mockResolvedValueOnce({ canceled: true, result: null } as any);
  expect(await pickChatAttachments("owner", 4, "FILE", 1)).toEqual([]);
  jest.mocked(File.pickFileAsync).mockResolvedValueOnce({ canceled: false, result: { name: "big.pdf", size: 15 * 1024 * 1024 + 1, type: "application/pdf" } } as any);
  await expect(pickChatAttachments("owner", 4, "FILE", 1)).rejects.toThrow(); expect(native.testCopies).toHaveLength(0); expect(uploadMedia).not.toHaveBeenCalled();
});
test("failed verify preserves failure; owned FILE cache is still cleaned", async () => {
  const selected = { name: "notes.pdf", size: 5, type: "application/pdf", copy: jest.fn(async () => {}) };
  jest.mocked(File.pickFileAsync).mockResolvedValue({ canceled: false, result: selected } as any);
  fetchMock.mockResolvedValue({ blob: async () => new Blob(["notes"], { type: "application/pdf" }) });
  jest.mocked(uploadMedia).mockRejectedValueOnce(new Error("Verify failed"));
  await expect(pickChatAttachments("owner", 4, "FILE", 1)).rejects.toThrow("Verify failed"); expect(native.testCopies[0].delete).toHaveBeenCalled();
});
test("401/403 preflight, abort and changed session cannot upload", async () => {
  jest.mocked(getMessages).mockRejectedValueOnce(Object.assign(new Error("Forbidden"), { status: 403 }));
  await expect(pickChatAttachments("owner", 4, "IMAGE", 1)).rejects.toMatchObject({ status: 403 }); expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  const controller = new AbortController(); controller.abort();
  await expect(pickChatAttachments("owner", 4, "IMAGE", 1, controller.signal)).rejects.toThrow();
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockImplementationOnce(async () => { jest.mocked(assertChatOwner).mockImplementation(() => { throw new Error("Session changed"); }); return { canceled: false, assets: [asset] } as any; });
  await expect(pickChatAttachments("owner", 4, "IMAGE", 1)).rejects.toThrow("Session changed"); expect(uploadMedia).not.toHaveBeenCalled();
});
