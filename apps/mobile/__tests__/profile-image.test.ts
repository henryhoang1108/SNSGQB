const mockCleanups: (() => void)[] = [];
jest.mock("react", () => ({ useRef: (value: unknown) => ({ current: value }), useEffect: (effect: () => () => void) => { mockCleanups.push(effect()); } }));
jest.mock("@tanstack/react-query", () => ({ useMutation: (options: unknown) => options }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("@/api/media", () => ({ uploadMedia: jest.fn() }));
jest.mock("@/store/auth.store", () => ({ getAuthSessionVersion: jest.fn(() => 1) }));
jest.mock("@/store/network.store", () => ({ assertOnline: jest.fn() }));
jest.mock("../src/features/profile/hooks", () => ({ acceptProfile: jest.fn() }));
jest.mock("../src/features/profile/service", () => ({ updateMyProfile: jest.fn() }));

import * as Picker from "expo-image-picker";
import { uploadMedia } from "@/api/media";
import { getAuthSessionVersion } from "@/store/auth.store";
import { acceptProfile } from "../src/features/profile/hooks";
import { updateMyProfile } from "../src/features/profile/service";
import { useProfileImage } from "../src/features/profile/image";
import type { Profile } from "../src/features/profile/model";

const url = "https://media.example.invalid/profile/image.jpg";
const asset = { uri: "file:///picker/image.jpg", fileName: "image.jpg", mimeType: "image/jpeg", fileSize: 1024, width: 100, height: 100 };
const blob = { type: "image/jpeg", size: 1024 } as Blob;
const profile: Profile = { user_id: 7, role: "STUDENT", avatar_url: url, cover_url: url };
let fetchMock: jest.SpiedFunction<typeof fetch>;
function mutation() {
  return useProfileImage() as unknown as { retry: boolean; mutationFn: (purpose: "AVATAR" | "COVER") => Promise<Profile | null> };
}
beforeEach(() => {
  jest.clearAllMocks(); mockCleanups.length = 0; jest.mocked(getAuthSessionVersion).mockReturnValue(1);
  jest.mocked(Picker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [asset] });
  jest.mocked(uploadMedia).mockResolvedValue([url]); jest.mocked(updateMyProfile).mockResolvedValue(profile);
  fetchMock = jest.spyOn(globalThis, "fetch").mockResolvedValue({ blob: async () => blob } as Response);
});
afterEach(() => { mockCleanups.splice(0).forEach(cleanup => cleanup()); fetchMock.mockRestore(); });

test.each(["AVATAR", "COVER"] as const)("%s selects, uploads/verifies, updates only its URL and accepts the server profile", async purpose => {
  const operation = mutation(); expect(operation.retry).toBe(false);
  await expect(operation.mutationFn(purpose)).resolves.toEqual(profile);
  expect(Picker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ allowsEditing: true, aspect: purpose === "AVATAR" ? [1, 1] : [16, 7], exif: false, base64: false }));
  expect(uploadMedia).toHaveBeenCalledWith([{ data: blob, content_type: "image/jpeg", file_name: `${purpose.toLowerCase()}.jpg`, purpose }], expect.objectContaining({ verify: true, signal: expect.any(AbortSignal) }));
  expect(updateMyProfile).toHaveBeenCalledWith(purpose === "AVATAR" ? { avatar_url: url } : { cover_url: url }, expect.any(AbortSignal));
  expect(acceptProfile).toHaveBeenCalledWith(profile, 1);
  expect(jest.mocked(uploadMedia).mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(updateMyProfile).mock.invocationCallOrder[0]!);
});

test("cancelled selection performs no file read, upload or profile write", async () => {
  jest.mocked(Picker.launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null });
  await expect(mutation().mutationFn("AVATAR")).resolves.toBeNull();
  expect(fetchMock).not.toHaveBeenCalled(); expect(uploadMedia).not.toHaveBeenCalled(); expect(updateMyProfile).not.toHaveBeenCalled(); expect(acceptProfile).not.toHaveBeenCalled();
});

test.each([{ fileName: "image.gif" }, { fileSize: 4 * 1024 * 1024 + 1 }])("invalid assets fail before upload: %j", invalid => {
  jest.mocked(Picker.launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ ...asset, ...invalid }] });
  return expect(mutation().mutationFn("AVATAR")).rejects.toThrow().then(() => {
    expect(fetchMock).not.toHaveBeenCalled(); expect(uploadMedia).not.toHaveBeenCalled(); expect(updateMyProfile).not.toHaveBeenCalled();
  });
});

test("duplicate picker requests are rejected and cancelling releases the lock", async () => {
  let cancel!: (value: Picker.ImagePickerResult) => void;
  jest.mocked(Picker.launchImageLibraryAsync).mockReturnValueOnce(new Promise(resolve => { cancel = resolve; }));
  const operation = mutation(); const pending = operation.mutationFn("AVATAR");
  await expect(operation.mutationFn("COVER")).rejects.toThrow("đang được xử lý"); expect(Picker.launchImageLibraryAsync).toHaveBeenCalledTimes(1);
  cancel({ canceled: true, assets: null }); await pending;
  await expect(operation.mutationFn("COVER")).resolves.toEqual(profile); expect(Picker.launchImageLibraryAsync).toHaveBeenCalledTimes(2);
});

test("upload/verify failure never writes a profile or accepts success", async () => {
  jest.mocked(uploadMedia).mockRejectedValue(new Error("Verify failed"));
  await expect(mutation().mutationFn("COVER")).rejects.toThrow("Verify failed");
  expect(updateMyProfile).not.toHaveBeenCalled(); expect(acceptProfile).not.toHaveBeenCalled();
});

test("profile update failure is retained without accepting the uploaded URL as a saved profile", async () => {
  jest.mocked(updateMyProfile).mockRejectedValue(new Error("HTTP 403"));
  await expect(mutation().mutationFn("AVATAR")).rejects.toThrow("HTTP 403"); expect(acceptProfile).not.toHaveBeenCalled();
});

test("a stale session cannot open the system picker", async () => {
  const operation = mutation(); jest.mocked(getAuthSessionVersion).mockReturnValue(2);
  await expect(operation.mutationFn("AVATAR")).rejects.toThrow("tài khoản đăng nhập thay đổi"); expect(Picker.launchImageLibraryAsync).not.toHaveBeenCalled();
});

test("logout while choosing an image prevents reading or uploading it", async () => {
  jest.mocked(Picker.launchImageLibraryAsync).mockImplementationOnce(async () => { jest.mocked(getAuthSessionVersion).mockReturnValue(2); return { canceled: false, assets: [asset] }; });
  await expect(mutation().mutationFn("COVER")).rejects.toThrow("tài khoản đăng nhập thay đổi"); expect(fetchMock).not.toHaveBeenCalled(); expect(uploadMedia).not.toHaveBeenCalled();
});

test("unmounting aborts a pending picker operation before it can upload or write a profile", async () => {
  let finish!: (value: Picker.ImagePickerResult) => void;
  jest.mocked(Picker.launchImageLibraryAsync).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const pending = mutation().mutationFn("AVATAR"); mockCleanups.splice(0).forEach(cleanup => cleanup());
  finish({ canceled: false, assets: [asset] }); await expect(pending).rejects.toThrow("đã bị hủy");
  expect(uploadMedia).not.toHaveBeenCalled(); expect(updateMyProfile).not.toHaveBeenCalled();
});

test("changing account during the profile write cannot restore its image to the new session", async () => {
  jest.mocked(updateMyProfile).mockImplementationOnce(async () => { jest.mocked(getAuthSessionVersion).mockReturnValue(2); return profile; });
  await expect(mutation().mutationFn("AVATAR")).rejects.toThrow("tài khoản đăng nhập thay đổi"); expect(acceptProfile).not.toHaveBeenCalled();
});
