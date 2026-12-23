// Screens are called as plain functions here, so the network store is read without React hooks.
jest.mock("@/store/network.store", () => ({ ...jest.requireActual("@/store/network.store"),
  useNetworkStore: Object.assign((selector: (s: { online: boolean }) => unknown) => selector({ online: true }), { getState: () => ({ online: true }), setState: () => {} }) }));
jest.mock("react", () => {
  const cells: any[] = []; let cursor = 0;
  function cell(initial: any) { const index = cursor++; if (!(index in cells)) cells[index] = typeof initial === "function" ? initial() : initial; return index; }
  return { ...jest.requireActual("react"), begin: () => { cursor = 0; }, resetState: () => { cursor = 0; cells.length = 0; }, useEffect: jest.fn(),
    useRef: (initial: any) => cells[cell({ current: initial })],
    useState: (initial: any) => { const index = cell(initial); return [cells[index], (value: any) => { cells[index] = typeof value === "function" ? value(cells[index]) : value; }]; } };
});
jest.mock("react-native", () => ({ View: "View", Text: "Text", Pressable: "Pressable", ScrollView: "ScrollView", ActivityIndicator: "ActivityIndicator", Keyboard: { dismiss: jest.fn() }, Alert: { alert: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { replace: jest.fn() }, useLocalSearchParams: jest.fn(() => ({})), useIsFocused: jest.fn(() => true), usePreventRemove: jest.fn() }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", Avatar: "Avatar", AppTextInput: "AppTextInput", ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("@/components/ReferenceArtwork", () => ({ LeafSprig: "LeafSprig" }));
jest.mock("@/components/AnimatedPopover", () => ({ AnimatedPopover: "AnimatedPopover" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {} }) }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: Object.assign((selector: any) => selector({ user: { userId: 7, role: "LECTURER", fullName: "Backend User", avatarUrl: "https://example.org/avatar.png" } }), { subscribe: jest.fn(() => jest.fn()) }) }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: jest.fn(() => "scope") }));
jest.mock("../src/features/social/queries", () => ({ useSocialOwner: () => "scope", usePost: jest.fn(), useSocialWrite: jest.fn() }));
jest.mock("../src/features/social/service", () => ({ socialError: (error: any) => error.issues?.map((issue: any) => issue.message).join("\n") ?? error.message }));
jest.mock("../src/features/social/media", () => ({ MAX_POST_IMAGES: 4, MAX_POST_VIDEO_MB: 100, pickAndUploadPostImages: jest.fn(), pickAndUploadPostVideo: jest.fn() }));
jest.mock("../src/features/social/components", () => ({ PostBody: "PostBody" }));
jest.mock("../src/features/social/ComposerAttachments", () => ({ ComposerAttachments: "ComposerAttachments" }));
jest.mock("../src/features/social/LectureVideoPicker", () => ({ LectureVideoPicker: "LectureVideoPicker" }));
jest.mock("../src/features/social/SocialSheet", () => ({ SocialSheet: "SocialSheet" }));
import { useEffect } from "react";
import { Alert } from "react-native";
import { router, useIsFocused, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { usePost, useSocialWrite } from "../src/features/social/queries";
import { pickAndUploadPostImages, pickAndUploadPostVideo } from "../src/features/social/media";
import PostComposer from "../src/features/social/PostComposer";
import { PostAudience } from "../src/features/social/PostAudience";

const hooks = jest.requireMock<{ begin: () => void; resetState: () => void }>("react");
function elements(node: any): any[] { if (node == null || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap(elements); return [node, ...elements(node.props?.children)]; }
function render() { hooks.begin(); const outer = PostComposer(); return typeof outer.type === "function" ? (outer.type as any)(outer.props) : outer; }
function nodes() { return elements(render()); }
function input(value: string) { nodes().find(node => node.type === "AppTextInput").props.onChangeText(value); }
function button(title: string) { return nodes().find(node => node.props?.title === title); }
function add() { return nodes().find(node => node.props?.accessibilityLabel === "Thêm ảnh (tối đa 4 ảnh, 4 MB/ảnh)"); }
function choose(source: string) { add().props.onPress(); jest.mocked(Alert.alert).mock.calls.at(-1)![2]!.find(option => option.text === source)!.onPress!(); }
async function settle() { for (let index = 0; index < 6; index++) await Promise.resolve(); }
const media = (index: number) => ({ url: `https://example.org/photo-${index}.png`, type: "IMAGE" as const, width: 100, height: 100 });
const mutate = jest.fn(), reset = jest.fn();
beforeEach(() => {
  hooks.resetState(); jest.clearAllMocks(); jest.mocked(questionBankScope).mockReturnValue("scope"); jest.mocked(useIsFocused).mockReturnValue(true);
  jest.mocked(useLocalSearchParams).mockReturnValue({}); jest.mocked(usePost).mockReturnValue({} as any);
  jest.mocked(useSocialWrite).mockReturnValue({ mutate, reset, isPending: false, isSuccess: false } as any);
  jest.mocked(pickAndUploadPostImages).mockResolvedValue([]);
});

test("one Add Photo control offers library and camera without a separate camera button", async () => {
  expect(nodes().some(node => node.props?.title === "Chụp ảnh")).toBe(false);
  add().props.onPress(); add().props.onPress(); expect(Alert.alert).toHaveBeenCalledTimes(1);
  const options = jest.mocked(Alert.alert).mock.calls[0]![2]!; expect(options.map(option => option.text)).toEqual(["Chọn ảnh từ thư viện", "Chụp ảnh", "Hủy"]);
  options[0]!.onPress!(); await settle(); expect(pickAndUploadPostImages).toHaveBeenCalledWith("scope", 0, expect.any(AbortSignal), "library");
  choose("Chụp ảnh"); await settle(); expect(pickAndUploadPostImages).toHaveBeenLastCalledWith("scope", 0, expect.any(AbortSignal), "camera");
});

test("a verified selection appends all images, supports removal and enforces the remaining capacity", async () => {
  jest.mocked(pickAndUploadPostImages).mockResolvedValue([media(1), media(2), media(3), media(4)]);
  choose("Chọn ảnh từ thư viện"); await settle();
  const attachments = nodes().find(node => node.type === "ComposerAttachments"); expect(attachments.props.media).toHaveLength(4); expect(add().props.disabled).toBe(true);
  attachments.props.onRemove(1); expect(nodes().find(node => node.type === "ComposerAttachments").props.media).toEqual([media(1), media(3), media(4)]);
  choose("Chọn ảnh từ thư viện"); expect(pickAndUploadPostImages).toHaveBeenLastCalledWith("scope", 3, expect.any(AbortSignal), "library"); await settle();
});

test("canceling image selection does not create attachments or an unsaved draft", async () => {
  choose("Chọn ảnh từ thư viện"); await settle(); expect(nodes().some(node => node.type === "ComposerAttachments")).toBe(false);
  expect(jest.mocked(usePreventRemove).mock.calls.at(-1)![0]).toBe(false); expect(mutate).not.toHaveBeenCalled();
});

test("preview is unavailable during image verification and a failed batch preserves text", async () => {
  let reject!: (error: Error) => void;
  jest.mocked(pickAndUploadPostImages).mockReturnValue(new Promise((_resolve, fail) => { reject = fail; }));
  input("My draft"); choose("Chọn ảnh từ thư viện"); expect(button("Xem trước bài viết").props.disabled).toBe(true);
  button("Xem trước bài viết").props.onPress(); expect(nodes().some(node => node.type === "SocialSheet")).toBe(false);
  reject(new Error("Verify failed")); await settle();
  expect(nodes().find(node => node.type === "AppTextInput").props.value).toBe("My draft");
  expect(nodes().some(node => node.type === "ComposerAttachments")).toBe(false);
  expect(nodes().some(node => node.props?.message === "Verify failed")).toBe(true); expect(mutate).not.toHaveBeenCalled();
});

test.each(["", Array.from({ length: 501 }, () => "word").join(" ")])("invalid draft never reaches preview or POST", content => {
  if (content) input(content); button("Xem trước bài viết").props.onPress();
  expect(nodes().some(node => node.type === "SocialSheet")).toBe(false); expect(mutate).not.toHaveBeenCalled();
});

test("preview uses the real author and exact audience/content without fabricating a published ID/date", async () => {
  input("Preview text"); nodes().find(node => node.type === PostAudience).props.onChange("FRIENDS");
  jest.mocked(pickAndUploadPostImages).mockResolvedValue([media(1), media(2)]); choose("Chọn ảnh từ thư viện"); await settle();
  expect(button("Đăng bài")).toBeUndefined(); button("Xem trước bài viết").props.onPress();
  const preview = nodes().find(node => node.type === "PostBody"); expect(preview.props).toMatchObject({ preview: true, collapse: false, post: { content: "Preview text", visibility: "FRIENDS", media_urls: [media(1), media(2)], author: { user_id: 7, full_name: "Backend User" } } });
  expect(preview.props.post.post_id).toBeUndefined(); expect(preview.props.post.created_at).toBeUndefined(); expect(mutate).not.toHaveBeenCalled();
});

test("only confirming preview posts the reviewed body once and navigation awaits server ACK", () => {
  input("Ready"); button("Xem trước bài viết").props.onPress(); const send = button("Đăng bài"); send.props.onPress(); send.props.onPress();
  expect(mutate).toHaveBeenCalledTimes(1); expect(mutate.mock.calls[0]![0]).toEqual({ owner: "scope", action: { kind: "createPost", body: { content: "Ready", visibility: "PUBLIC", media_urls: [] } } });
  expect(router.replace).not.toHaveBeenCalled(); mutate.mock.calls[0]![1].onSuccess({ kind: "createPost", data: { post_id: 99 } });
  expect(router.replace).toHaveBeenCalledWith({ pathname: "/social/post", params: { postId: "99" } });
});

test("returning to edit keeps the draft, and changes require a new preview", () => {
  input("Original"); button("Xem trước bài viết").props.onPress(); const oldSend = button("Đăng bài");
  button("Tiếp tục chỉnh sửa").props.onPress(); expect(nodes().some(node => node.type === "SocialSheet")).toBe(false);
  expect(nodes().find(node => node.type === "AppTextInput").props.value).toBe("Original");
  input("Edited"); oldSend.props.onPress(); expect(mutate).not.toHaveBeenCalled();
  button("Xem trước bài viết").props.onPress(); expect(nodes().find(node => node.type === "PostBody").props.post.content).toBe("Edited");
  oldSend.props.onPress(); expect(mutate).not.toHaveBeenCalled();
});

test("a subject-scoped lecture publishes the verified video only after preview confirmation", () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ subjectId: "3" });
  input("Lecture");
  button("Xem trước bài viết").props.onPress();
  expect(button("Đăng bài")).toBeUndefined();
  const video = { key: "lecture-videos/verified.mp4", url: "https://media.example/lecture.mp4", type: "VIDEO" };
  nodes().find(node => node.type === "LectureVideoPicker").props.onReady(video);
  button("Xem trước bài viết").props.onPress();
  expect(mutate).not.toHaveBeenCalled();
  button("Đăng bài").props.onPress();
  expect(mutate.mock.calls[0][0].action).toEqual({ kind: "createPost", body: {
    post_type: "LEARNING_VIDEO", subject_id: 3, content: "Lecture", visibility: "PUBLIC", media_urls: [video],
  } });
});

test("editing an existing post preserves its media and updates its real post ID after preview", () => {
  jest.mocked(useLocalSearchParams).mockReturnValue({ postId: "11" });
  jest.mocked(usePost).mockReturnValue({ data: { post_id: 11, author: { user_id: 7 }, content: "Existing", visibility: "ONLY_ME", media_urls: [media(1)] } } as any);
  button("Xem trước bài viết").props.onPress(); button("Lưu bài viết").props.onPress();
  expect(mutate.mock.calls[0]![0]).toMatchObject({ action: { kind: "updatePost", postId: 11, body: { content: "Existing", visibility: "ONLY_ME", media_urls: [media(1)] } } });
});

test("backend errors remain in preview without losing the draft or navigating as success", () => {
  input("Retain me"); button("Xem trước bài viết").props.onPress();
  jest.mocked(useSocialWrite).mockReturnValue({ mutate, reset, error: new Error("Network error"), isPending: false } as any);
  expect(nodes().find(node => node.type === "PostBody").props.post.content).toBe("Retain me");
  expect(nodes().some(node => node.props?.message === "Network error")).toBe(true); expect(router.replace).not.toHaveBeenCalled();
});

test("account changes reject old preview confirmation and source-picker callbacks", () => {
  input("Private draft"); add().props.onPress(); const source = jest.mocked(Alert.alert).mock.calls[0]![2]![0]!;
  button("Xem trước bài viết").props.onPress(); const send = button("Đăng bài");
  jest.mocked(questionBankScope).mockReturnValue(null); send.props.onPress(); source.onPress!();
  expect(mutate).not.toHaveBeenCalled(); expect(pickAndUploadPostImages).not.toHaveBeenCalled(); expect(render().type).toBe("LoadingState");
});

test("leaving the composer aborts an in-flight batch and ignores a late upload result", async () => {
  let finish!: (value: any) => void; jest.mocked(pickAndUploadPostImages).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(); const cleanup = jest.mocked(useEffect).mock.calls[0]![0]()!; choose("Chọn ảnh từ thư viện");
  const signal = jest.mocked(pickAndUploadPostImages).mock.calls[0]![2]!; cleanup(); expect(signal.aborted).toBe(true);
  finish([media(1)]); await settle(); expect(mutate).not.toHaveBeenCalled(); expect(router.replace).not.toHaveBeenCalled();
  expect(useAuthStore.subscribe).toHaveBeenCalledTimes(1);
});

test("audience is one compact selector; its dropdown keeps all three real visibility values", () => {
  const onChange = jest.fn(); const audience = () => { hooks.begin(); return elements(PostAudience({ value: "PUBLIC", onChange })); };
  expect(audience().filter(node => node.props?.accessibilityRole === "radio")).toHaveLength(0);
  audience().find(node => node.props?.accessibilityLabel === "Quyền xem: Công khai").props.onPress();
  const options = audience().filter(node => node.props?.accessibilityRole === "radio"); expect(options.map(node => node.props.accessibilityLabel)).toEqual(["Công khai", "Bạn bè", "Chỉ mình tôi"]);
  options[2]!.props.onPress(); expect(onChange).toHaveBeenCalledWith("ONLY_ME"); expect(audience().filter(node => node.props?.accessibilityRole === "radio")).toHaveLength(0);
});

test("an ordinary post accepts one uploaded video, alongside images, and blocks a second video", async () => {
  const video = { key: "users/7/posts/v.mp4", url: "https://example.org/v.mp4", type: "VIDEO" as const, size: 5_000_000, name: "clip.mp4" };
  jest.mocked(pickAndUploadPostVideo).mockResolvedValue(video);
  jest.mocked(pickAndUploadPostImages).mockResolvedValue([media(1)]);
  const videoButton = () => nodes().find(node => node.props?.accessibilityLabel === "Thêm video (1 video, tối đa 100 MB)");
  expect(videoButton().props.disabled).toBe(false);
  videoButton().props.onPress(); await settle();
  expect(pickAndUploadPostVideo).toHaveBeenCalledWith("scope", expect.any(AbortSignal), expect.any(Function));
  choose("Chọn ảnh từ thư viện"); await settle();
  expect(nodes().find(node => node.type === "ComposerAttachments").props.media).toEqual([video, media(1)]);
  expect(videoButton().props.disabled).toBe(true);
});

test("a canceled or failed video keeps the draft text and adds nothing", async () => {
  input("Bài có video");
  jest.mocked(pickAndUploadPostVideo).mockRejectedValue(new Error("Video phải nhỏ hơn 100 MB. Hãy chọn video ngắn hơn."));
  nodes().find(node => node.props?.accessibilityLabel === "Thêm video (1 video, tối đa 100 MB)").props.onPress(); await settle();
  expect(nodes().find(node => node.type === "Feedback").props.message).toBe("Video phải nhỏ hơn 100 MB. Hãy chọn video ngắn hơn.");
  expect(nodes().some(node => node.type === "ComposerAttachments")).toBe(false);
  expect(nodes().find(node => node.type === "AppTextInput").props.value).toBe("Bài có video");
});
