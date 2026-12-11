jest.mock("@/api/client", () => ({ api: { post: jest.fn() } }));
jest.mock("@/store/network.store", () => ({ assertOnline: jest.fn() }));
import { api } from "@/api/client";
import { uploadMedia } from "../src/api/media";

const file = { file_name: "avatar.jpg", content_type: "image/jpeg", purpose: "AVATAR" as const,
  data: { size: 1024, type: "image/jpeg" } as Blob };
const signed = { presigned_urls: [{ object_key: "avatar/test.jpg", upload_url: "https://upload.example.org/signed",
  public_url: "https://media.example.org/avatar.jpg", expires_in_seconds: 900 }] };
let fetchMock: jest.SpiedFunction<typeof fetch>;
beforeEach(() => {
  jest.clearAllMocks();
  fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, status: 200 } as Response);
});
afterEach(() => fetchMock.mockRestore());
test("presigns, PUTs binary without bearer and verifies before returning a profile image URL", async () => {
  jest.mocked(api.post).mockResolvedValueOnce(signed).mockResolvedValueOnce({ missing_urls: [] });
  await expect(uploadMedia([file], { verify: true })).resolves.toEqual([signed.presigned_urls[0]!.public_url]);
  expect(api.post).toHaveBeenNthCalledWith(1, "/medias/presign", { files: [{ file_name: "avatar.jpg", content_type: "image/jpeg", purpose: "AVATAR", file_size: 1024 }] }, { signal: undefined });
  expect(fetchMock).toHaveBeenCalledWith(signed.presigned_urls[0]!.upload_url, expect.objectContaining({ method: "PUT", body: file.data, headers: { "Content-Type": "image/jpeg" } }));
  expect(api.post).toHaveBeenNthCalledWith(2, "/medias/verify", { urls: [signed.presigned_urls[0]!.public_url] }, { signal: undefined });
  expect(fetchMock.mock.invocationCallOrder[0]!).toBeLessThan(jest.mocked(api.post).mock.invocationCallOrder[1]!);
});
test("a missing uploaded object fails rather than pretending the upload succeeded", async () => {
  jest.mocked(api.post).mockResolvedValueOnce(signed).mockResolvedValueOnce({ missing_urls: [signed.presigned_urls[0]!.public_url] });
  await expect(uploadMedia([file], { verify: true })).rejects.toThrow("chưa tìm thấy ảnh");
});
test("a failed binary upload never reaches verification", async () => {
  jest.mocked(api.post).mockResolvedValueOnce(signed);
  fetchMock.mockResolvedValue({ ok: false, status: 403 } as Response);
  await expect(uploadMedia([file], { verify: true })).rejects.toThrow("Tải tệp thất bại");
  expect(api.post).toHaveBeenCalledTimes(1);
});
test("rejects GIF and oversized images before requesting a URL", async () => {
  await expect(uploadMedia([{ ...file, file_name: "avatar.gif", content_type: "image/gif" }])).rejects.toThrow();
  await expect(uploadMedia([{ ...file, data: { size: 4 * 1024 * 1024 + 1, type: "image/jpeg" } as Blob }])).rejects.toThrow();
  expect(api.post).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});
