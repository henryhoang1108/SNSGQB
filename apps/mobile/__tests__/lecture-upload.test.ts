jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "550e8400-e29b-41d4-a716-446655440000" }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-file-system", () => ({ File: jest.fn(), FileMode: { ReadOnly: "read" } }));
jest.mock("expo/fetch", () => ({ fetch: jest.fn() }));
jest.mock("@/store/network.store", () => ({ assertOnline: jest.fn() }));
jest.mock("@/store/auth.store", () => {
  const { create } = jest.requireActual<typeof import("zustand")>("zustand");
  return { useAuthStore: create(() => ({ user: null })), getAuthSessionVersion: () => 1 };
});
jest.mock("../src/features/relationships/service", () => ({ assertNotBlocked: jest.fn() }));
import { File } from "expo-file-system";
import { fetch as uploadBytes } from "expo/fetch";
import { launchImageLibraryAsync } from "expo-image-picker";
import { API_BASE_URL, configureAuth } from "@/api/client";
import { useAuthStore } from "@/store/auth.store";
import { cancelLectureUpload, pickLectureUpload, uploadLectureVideo } from "../src/features/social/lecture-upload";

const id = "550e8400-e29b-41d4-a716-446655440000";
const path = `${API_BASE_URL}/lecturer/medias/lecture-uploads/${id}`;
const owner = "live:1:7";
const user = { userId: 7, username: "lecturer", fullName: "Lecturer", role: "LECTURER" as const };
const media = { key: "lecture-videos/test.mp4", url: "https://media.example/test.mp4", type: "VIDEO", size: 5 };
const upload = { id, uri: "file:///test.mp4", metadata: { file_name: "test.mp4", file_size: 5, content_type: "video/mp4" as const }, webFile: undefined };
const bytes = Uint8Array.of(10, 11, 12, 13, 14);
const handle = { offset: 0, readBytes: jest.fn((length: number): Promise<Uint8Array<ArrayBuffer>> => Promise.resolve(bytes.slice(handle.offset, handle.offset + length))), close: jest.fn() };
function reply(data: unknown) {
  return { status: 200, ok: true, text: async () => JSON.stringify({ code: "1000", message: "OK", data }) } as Response;
}
const signed = reply({ upload_url: "https://r2.example/part" });
const signal = new AbortController().signal;
const originalFetch = globalThis.fetch;
const backend = jest.fn<ReturnType<typeof fetch>, Parameters<typeof fetch>>();
beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.setState({ user });
  configureAuth({ getAccessToken: () => "test-token", refreshAccessToken: async () => null, onUnauthorized: jest.fn() });
  backend.mockReset().mockRejectedValue(new Error("Unexpected request"));
  globalThis.fetch = backend;
  jest.mocked(File).mockImplementation(() => ({ name: "test.mp4", size: 5, open: () => handle }) as unknown as File);
  jest.mocked(uploadBytes).mockResolvedValue({ ok: true } as Awaited<ReturnType<typeof uploadBytes>>);
});
afterEach(() => { globalThis.fetch = originalFetch; });

test("the picker validates the selected file and never starts an upload on cancel", async () => {
  jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({ canceled: true, assets: null });
  await expect(pickLectureUpload(owner, signal)).resolves.toBeNull();
  const asset = { uri: upload.uri, fileName: "test.mp4", mimeType: "video/mp4", width: 640, height: 360 };
  jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [asset] });
  await expect(pickLectureUpload(owner, signal)).resolves.toEqual(upload);
  jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce({ canceled: false, assets: [{ ...asset, mimeType: "video/quicktime" }] });
  await expect(pickLectureUpload(owner, signal)).rejects.toThrow("MP4");
  expect(backend).not.toHaveBeenCalled();
});
test("resumes server-confirmed parts, reads the exact remaining bytes, and returns the verified media", async () => {
  backend.mockResolvedValueOnce(reply({ id, part_size: 2, uploaded_parts: [2] }))
    .mockResolvedValueOnce(signed).mockResolvedValueOnce(signed).mockResolvedValueOnce(reply(media));
  const progress = jest.fn();
  await expect(uploadLectureVideo(owner, upload, signal, progress)).resolves.toEqual(media);
  expect(backend.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
    [path, "PUT"], [path + "/parts/1", "POST"], [path + "/parts/3", "POST"], [path + "/complete", "POST"],
  ]);
  expect(backend.mock.calls[0]?.[1]?.body).toBe(JSON.stringify(upload.metadata));
  expect(jest.mocked(uploadBytes).mock.calls).toEqual([bytes.slice(0, 2), bytes.slice(4)].map(body => [
    "https://r2.example/part", { method: "PUT", body, credentials: "omit", signal },
  ]));
  expect(handle.close).toHaveBeenCalledTimes(1);
  expect(progress.mock.calls).toEqual([[1, 3], [2, 3], [3, 3]]);
});
test("a failed part skips completion, and retry with the same UUID can recover a completed object", async () => {
  backend.mockResolvedValueOnce(reply({ id, part_size: 2, uploaded_parts: [] })).mockResolvedValueOnce(signed);
  jest.mocked(uploadBytes).mockResolvedValueOnce({ ok: false, status: 503 } as Awaited<ReturnType<typeof uploadBytes>>);
  await expect(uploadLectureVideo(owner, upload, signal, jest.fn())).rejects.toThrow("Tải phần video thất bại");
  expect(backend).toHaveBeenCalledTimes(2);
  expect(handle.close).toHaveBeenCalledTimes(1);
  backend.mockResolvedValueOnce(reply({ id, part_size: 2, media }));
  await expect(uploadLectureVideo(owner, upload, signal, jest.fn())).resolves.toEqual(media);
  expect(backend.mock.calls[2]?.[0]).toBe(path);
  expect(uploadBytes).toHaveBeenCalledTimes(1);
});
test("all acknowledged parts can be finalized after the picker file is gone", async () => {
  backend.mockResolvedValueOnce(reply({ id, part_size: 2, uploaded_parts: [1, 2, 3] })).mockResolvedValueOnce(reply(media));
  await expect(uploadLectureVideo(owner, upload, signal, jest.fn())).resolves.toEqual(media);
  expect(File).not.toHaveBeenCalled();
  expect(uploadBytes).not.toHaveBeenCalled();
  expect(backend.mock.calls.map(([url]) => url)).toEqual([path, path + "/complete"]);
});
test("cancel accepts the documented empty 204 and students cannot start or cancel uploads", async () => {
  backend.mockResolvedValueOnce({ ok: true, status: 204, text: async () => "" } as Response);
  await expect(cancelLectureUpload(owner, id)).resolves.toBeUndefined();
  expect(backend).toHaveBeenCalledWith(path, expect.objectContaining({ method: "DELETE", headers: expect.objectContaining({ Authorization: "Bearer test-token" }) }));
  useAuthStore.setState({ user: { ...user, role: "STUDENT" } });
  await expect(pickLectureUpload(owner, signal)).rejects.toMatchObject({ status: 403 });
  await expect(uploadLectureVideo(owner, upload, signal, jest.fn())).rejects.toMatchObject({ status: 403 });
  await expect(cancelLectureUpload(owner, id)).rejects.toMatchObject({ status: 403 });
  expect(backend).toHaveBeenCalledTimes(1);
});
test("changing account after signing a part prevents reading or uploading it", async () => {
  backend.mockResolvedValueOnce(reply({ id, part_size: 2, uploaded_parts: [] })).mockImplementationOnce(async () => {
    useAuthStore.setState({ user: { ...user, userId: 8 } });
    return signed;
  });
  await expect(uploadLectureVideo(owner, upload, signal, jest.fn())).rejects.toMatchObject({ code: "SESSION_CHANGED" });
  expect(handle.readBytes).not.toHaveBeenCalled();
  expect(uploadBytes).not.toHaveBeenCalled();
  expect(handle.close).toHaveBeenCalledTimes(1);
});
