// Screens are called as plain functions here, so the network store is read without React hooks.
jest.mock("@/store/network.store", () => ({ ...jest.requireActual("@/store/network.store"),
  useNetworkStore: Object.assign((selector: (s: { online: boolean }) => unknown) => selector({ online: true }), { getState: () => ({ online: true }), setState: () => {} }) }));
jest.mock("react", () => {
  const cells: any[] = []; let cursor = 0;
  function cell(initial: any) { const index = cursor++; if (!(index in cells)) cells[index] = typeof initial === "function" ? initial() : initial; return index; }
  return { ...jest.requireActual("react"), begin: () => { cursor = 0; }, reset: () => { cursor = 0; cells.length = 0; }, useEffect: jest.fn(),
    useRef: (initial: any) => cells[cell({ current: initial })], useState: (initial: any) => { const index = cell(initial); return [cells[index], (value: any) => { cells[index] = typeof value === "function" ? value(cells[index]) : value; }]; } };
});
jest.mock("react-native", () => ({ Alert: { alert: jest.fn() }, View: "View", Text: "Text", Pressable: "Pressable", Image: "Image", ScrollView: "ScrollView" }));
jest.mock("expo-router", () => ({ useIsFocused: jest.fn(() => true), usePreventRemove: jest.fn(), router: { push: jest.fn(), replace: jest.fn(), canDismiss: jest.fn(() => true), dismissAll: jest.fn() } }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", AppTextInput: "AppTextInput", Avatar: "Avatar", ConfirmationDialog: "ConfirmationDialog", ErrorState: "ErrorState", Feedback: "Feedback", LoadingState: "LoadingState", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/design", () => ({ Brand: "Brand", Icon: "Icon" }));
jest.mock("@/components/ExitApp", () => ({ ExitApp: "ExitApp" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {}, typography: {}, spacing: {} }) }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: (selector: any) => selector(mockAuth) }));
jest.mock("@/api/query-client", () => ({ queryClient: { invalidateQueries: jest.fn() } }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: jest.fn(() => "scope") }));
jest.mock("../src/features/social/queries", () => ({ useSocialOwner: jest.fn(() => "scope") }));
jest.mock("../src/features/social/PostCollectionsScreen", () => ({ PostList: "PostList" }));
jest.mock("../src/features/social/SocialSheet", () => ({ SocialSheet: "SocialSheet" }));
jest.mock("../src/features/profile/hooks", () => ({ useMyProfile: jest.fn(), useUpdateMyProfile: jest.fn() }));
jest.mock("../src/features/profile/image", () => ({ useProfileImage: jest.fn() }));
jest.mock("../src/features/profile/AccountDeletionStatus", () => ({ AccountDeletionStatus: "AccountDeletionStatus" }));
jest.mock("../src/features/relationships/queries", () => ({ useMyRelationshipStats: jest.fn() }));
jest.mock("@/features/badges/components", () => ({ BadgePreview: "BadgePreview" }));
jest.mock("../src/features/profile/ProfileHighlights", () => ({ ProfileHighlights: "ProfileHighlights" }));
jest.mock("@/features/chat/MediaViewer", () => ({ PhotoViewer: "PhotoViewer" }));
import { useMyRelationshipStats } from "../src/features/relationships/queries";
import { Alert } from "react-native";
import { router, useIsFocused, usePreventRemove } from "expo-router";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { useSocialOwner } from "../src/features/social/queries";
import { useMyProfile, useUpdateMyProfile } from "../src/features/profile/hooks";
import { useProfileImage } from "../src/features/profile/image";
import ProfileScreen from "../src/features/profile/ProfileScreen";
import EditProfileScreen from "../src/features/profile/EditProfileScreen";
import { ProfileDetails } from "../src/features/profile/ProfileDetails";
import type { Profile } from "../src/features/profile/model";
const hooks = jest.requireMock<{ begin: () => void; reset: () => void }>("react");
const profile: Profile = { user_id: 7, full_name: "Test User", role: "STUDENT", email: "test@example.invalid", student_lecturer_code: "20230000", timezone: "Asia/Ho_Chi_Minh", date_of_birth: "2000-01-02", bio: "User biography", verified: true };
let mockAuth: any; let currentKey: unknown;
const mutateAsync = jest.fn(), refetch = jest.fn(), refetchStats = jest.fn(), logout = jest.fn();
function render() {
  const outer = ProfileScreen();
  if (outer.key !== currentKey) { hooks.reset(); currentKey = outer.key; }
  hooks.begin(); return (outer.type as any)(outer.props);
}
function nodes(node: any): any[] { if (!node || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap(nodes); return [node, ...nodes(node.props?.profileHeader), ...nodes(node.props?.children)]; }
function text(node: any): string { if (node == null || typeof node === "boolean") return ""; if (typeof node !== "object") return String(node); if (Array.isArray(node)) return node.map(text).join(""); return text(node.props?.profileHeader) + text(node.props?.children); }
function button(title: string) { return nodes(render()).find(node => node.props?.title === title); }
function openMenu() { button("Tùy chọn hồ sơ cá nhân").props.onPress(); }
function dismissMenu() { nodes(render()).find(node => node.type === "SocialSheet").props.onClose(); }
beforeEach(() => {
  hooks.reset(); currentKey = undefined; jest.clearAllMocks();
  mockAuth = { user: { userId: 7, fullName: "Test User", role: "STUDENT" }, logout };
  jest.mocked(questionBankScope).mockReturnValue("scope"); jest.mocked(useSocialOwner).mockReturnValue("scope"); jest.mocked(useIsFocused).mockReturnValue(true);
  jest.mocked(useMyRelationshipStats).mockReturnValue({ refetch: refetchStats } as any);
  jest.mocked(useMyProfile).mockReturnValue({ data: profile, refetch } as any); jest.mocked(useProfileImage).mockReturnValue({ mutateAsync } as any); mutateAsync.mockResolvedValue(profile);
  logout.mockImplementation(async () => { jest.mocked(questionBankScope).mockReturnValue(null); mockAuth.user = null; });
});
async function settle() { for (let index = 0; index < 6; index++) await Promise.resolve(); }
test("main profile keeps the inline feed and hides biography/edit controls from its header", () => {
  const tree = render(); expect(tree.type).toBe("PostList"); expect(tree.props).toMatchObject({ collection: { kind: "mine" }, enabled: true, fullSafeArea: true });
  const main = nodes(tree.props.profileHeader); expect(main.some(node => node.props?.title === "Chỉnh sửa hồ sơ")).toBe(false);
  expect(main.filter(node => node.type === "ProfileHighlights")).toHaveLength(1);
  expect(main.filter(node => node.type === "BadgePreview")).toHaveLength(0);
  for (const title of ["Bài viết của tôi", "Đổi avatar", "Đổi ảnh bìa", "Đăng xuất", "Cài đặt thông báo"]) expect(main.some(node => node.props?.title === title)).toBe(false);
  expect(text(tree.props.profileHeader)).toContain("Sinh viên"); expect(text(tree.props.profileHeader)).not.toContain(profile.email); expect(text(tree.props.profileHeader)).not.toContain(profile.timezone); expect(text(tree.props.profileHeader)).not.toContain(profile.bio);
  tree.props.onRefresh(); expect(refetch).toHaveBeenCalledTimes(1);
});
test("full personal details remain accessible from the menu, including localized timezone and birth date", () => {
  openMenu(); button("Thông tin cá nhân").props.onPress(); const sheet = nodes(render()).find(node => node.type === "SocialSheet"); expect(sheet.props.title).toBe("Thông tin cá nhân");
  const detail = nodes(sheet).find(node => node.type === ProfileDetails); const visible = text(ProfileDetails(detail.props));
  expect(visible).toContain(profile.email); expect(visible).toContain("Mã sinh viên"); expect(visible).toContain("Giờ Việt Nam (UTC+7)"); expect(visible).toContain("02/01/2000"); expect(visible).toContain(profile.bio);
  expect(text(ProfileDetails({ profile: { ...profile, badges_count: 3 } }))).not.toContain("Huy hiệu");
});
test("profile passes the server-confirmed frame to Avatar and omits quick Túi đồ/Bạn bè buttons", () => {
  const frame = "https://example.invalid/frame.png";
  jest.mocked(useMyProfile).mockReturnValue({ data: { ...profile, frame_url: frame }, refetch } as any);
  const avatar = nodes(render()).find(node => node.type === "Avatar");
  expect(avatar.props.frameUri).toBe(frame);
  expect(button("Túi đồ")).toBeUndefined();
  expect(button("Bạn bè")).toBeUndefined();
});
test("profile menu opens edit, the single Settings screen and Help (friends moved to tab bar)", () => {
  openMenu(); button("Chỉnh sửa hồ sơ").props.onPress(); expect(router.push).toHaveBeenLastCalledWith("/profile/edit");
  openMenu(); button("Cài đặt").props.onPress(); expect(router.push).toHaveBeenLastCalledWith("/settings");
  openMenu(); button("Trợ giúp").props.onPress(); expect(router.push).toHaveBeenLastCalledWith("/help");
  openMenu(); expect(button("Cài đặt thông báo")).toBeUndefined(); expect(button("Tiết kiệm dữ liệu")).toBeUndefined();
  expect(button("Bạn bè và lời mời")).toBeUndefined();
});

test("profile hides the verified check badge next to avatar and opens full-screen viewer on avatar/cover tap", () => {
  const avatarUrl = "https://example.invalid/avatar.jpg";
  const coverUrl = "https://example.invalid/cover.jpg";
  jest.mocked(useMyProfile).mockReturnValue({ data: { ...profile, avatar_url: avatarUrl, cover_url: coverUrl, verified: true }, refetch } as any);
  const tree = nodes(render());
  expect(tree.some(node => node.props?.accessibilityLabel === "Tài khoản đã xác minh")).toBe(false);
  tree.find(node => node.props?.accessibilityLabel === "Xem ảnh đại diện").props.onPress();
  expect(nodes(render()).find(node => node.type === "PhotoViewer").props.uris).toEqual([avatarUrl]);
  nodes(render()).find(node => node.type === "PhotoViewer").props.onClose();
  nodes(render()).find(node => node.props?.accessibilityLabel === "Xem ảnh bìa").props.onPress();
  expect(nodes(render()).find(node => node.type === "PhotoViewer").props.uris).toEqual([coverUrl]);
});
test("profile edits prevent leaving until discarded or saved", async () => {
  const save = jest.fn().mockResolvedValue({ ...profile, bio: "Saved biography" });
  jest.mocked(useUpdateMyProfile).mockReturnValue({ mutateAsync: save, reset: jest.fn(), isPending: false } as any);
  const edit = () => {
    const form = nodes(EditProfileScreen()).find(node => typeof node.type === "function");
    hooks.begin();
    return nodes(form.type(form.props));
  };
  const field = () => edit().find(node => node.props?.label === "Giới thiệu");
  expect(field().props.value).toBe(profile.bio);
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(false);
  field().props.onChangeText("Saved biography");
  expect(field().props.value).toBe("Saved biography");
  const [guarded, onRemove] = jest.mocked(usePreventRemove).mock.lastCall!;
  expect(guarded).toBe(true);
  const repeat = jest.fn();
  onRemove!({ data: { action: { type: "GO_BACK" } }, repeat });
  expect(Alert.alert).toHaveBeenCalledWith("Bỏ thay đổi chưa lưu?", expect.any(String), [
    { text: "Ở lại", style: "cancel" },
    expect.objectContaining({ text: "Bỏ thay đổi" }),
  ]);
  expect(repeat).not.toHaveBeenCalled();
  edit().find(node => node.props?.title === "Lưu thay đổi").props.onPress();
  await settle();
  expect(field().props.value).toBe("Saved biography");
  expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(false);
  field().props.onChangeText("Another draft");
  edit();
  jest.mocked(usePreventRemove).mock.lastCall![1]!({ data: { action: { type: "GO_BACK" } }, repeat });
  jest.mocked(Alert.alert).mock.lastCall?.[2]?.find(action => action.text === "Bỏ thay đổi")?.onPress?.();
  expect(repeat).toHaveBeenCalledTimes(1);
});
test.each([["Đổi ảnh đại diện", "AVATAR"], ["Đổi ảnh bìa", "COVER"]] as const)("%s still calls the existing upload flow with %s", async (title, purpose) => {
  openMenu(); button(title).props.onPress(); expect(mutateAsync).not.toHaveBeenCalled();
  expect(nodes(render()).find(node => node.type === "SocialSheet").props.closeRequested).toBe(true);
  dismissMenu(); await settle(); expect(mutateAsync).toHaveBeenCalledWith(purpose);
  expect(nodes(render()).some(node => node.type === "Feedback" && node.props.tone === "success")).toBe(false);
  expect(nodes(render()).some(node => node.type === "Feedback" && node.props.message?.startsWith("Đã cập nhật ảnh"))).toBe(true);
});
test("duplicate image actions are locked; cancel and upload failure never claim success", async () => {
  let finish!: (value: unknown) => void; mutateAsync.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  openMenu(); const old = button("Đổi ảnh đại diện"); old.props.onPress(); old.props.onPress(); expect(mutateAsync).not.toHaveBeenCalled();
  const close = nodes(render()).find(node => node.type === "SocialSheet").props.onClose; close(); close(); expect(mutateAsync).toHaveBeenCalledTimes(1); finish(null); await settle();
  expect(nodes(render()).some(node => node.props?.message?.startsWith("Đã cập nhật ảnh"))).toBe(false);
  jest.mocked(useProfileImage).mockReturnValue({ mutateAsync, error: new Error("Upload failed") } as any);
  expect(nodes(render()).some(node => node.props?.message === "Không cập nhật được ảnh. Vui lòng thử lại.")).toBe(true);
});
test("pending/mismatched profiles do not enable posts, details or image updates", () => {
  jest.mocked(useMyProfile).mockReturnValue({ data: { ...profile, user_id: 99 }, refetch } as any);
  expect(render().props.enabled).toBe(false);
  openMenu(); expect(button("Chỉnh sửa hồ sơ").props.disabled).toBe(true); button("Chỉnh sửa hồ sơ").props.onPress(); expect(router.push).not.toHaveBeenCalled();
  expect(button("Thông tin cá nhân").props.disabled).toBe(true); button("Đổi ảnh đại diện").props.onPress(); expect(mutateAsync).not.toHaveBeenCalled();
});
test("logout stays confirmed, locked against duplicate requests and returns to Login", async () => {
  let finish!: () => void; logout.mockImplementationOnce(() => new Promise<void>(resolve => { finish = () => { jest.mocked(questionBankScope).mockReturnValue(null); resolve(); }; }));
  openMenu(); button("Đăng xuất").props.onPress(); expect(logout).not.toHaveBeenCalled();
  const dialog = nodes(render()).find(node => node.type === "ConfirmationDialog"); expect(dialog.props.visible).toBe(true); dialog.props.onConfirm(); dialog.props.onConfirm(); expect(logout).toHaveBeenCalledTimes(1);
  finish(); await settle(); expect(router.replace).toHaveBeenCalledWith("/(auth)/login"); expect(router.dismissAll).toHaveBeenCalled();
});
test("a late logout response cannot navigate a newly authenticated account to Login", async () => {
  let finish!: () => void; logout.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
  openMenu(); button("Đăng xuất").props.onPress(); nodes(render()).find(node => node.type === "ConfirmationDialog").props.onConfirm();
  jest.mocked(questionBankScope).mockReturnValue("other-session"); finish(); await settle(); expect(router.replace).not.toHaveBeenCalled();
});
test("account changes and blur close menus and discard late image feedback", async () => {
  let finish!: (value: unknown) => void; mutateAsync.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  openMenu(); const stale = button("Đổi ảnh đại diện"); stale.props.onPress(); dismissMenu();
  jest.mocked(questionBankScope).mockReturnValue("other-session"); jest.mocked(useSocialOwner).mockReturnValue("other-session"); mockAuth.user = { userId: 8, fullName: "Other User", role: "STUDENT" };
  finish(profile); await settle(); expect(nodes(render()).some(node => node.props?.message?.startsWith("Đã cập nhật ảnh"))).toBe(false); expect(render().props.enabled).toBe(false);
  openMenu(); jest.mocked(useIsFocused).mockReturnValue(false); expect(nodes(render()).some(node => node.type === "SocialSheet")).toBe(false);
});

test.each(["account", "blur"])("a queued image action is discarded on %s before the menu closes", async change => {
  openMenu(); button("Đổi ảnh đại diện").props.onPress();
  const close = nodes(render()).find(node => node.type === "SocialSheet").props.onClose;
  if (change === "account") jest.mocked(questionBankScope).mockReturnValue("other-session");
  else { jest.mocked(useIsFocused).mockReturnValue(false); render(); }
  close(); await settle(); expect(mutateAsync).not.toHaveBeenCalled();
});
test("missing profile data does not create a person or enable image changes", () => {
  jest.mocked(useMyProfile).mockReturnValue({ isPending: true } as any);
  const tree = render();
  expect(nodes(tree).some(node => node.type === "LoadingState" || node.props?.refreshing !== undefined)).toBe(true);
  openMenu(); expect(button("Đổi ảnh đại diện")?.props.disabled).toBe(true); expect(button("Cài đặt")).toBeDefined();
});

test("personal stats show backend totals including zero and open the matching relationship lists", () => {
  jest.mocked(useMyRelationshipStats).mockReturnValue({ data: { friends_count: 0, followers_count: 3, following_count: 8 }, refetch: refetchStats } as any);
  const tree = render();
  for (const [label, kind] of [["Bạn bè 0", "friends"], ["Người theo dõi 3", "followers"], ["Đang theo dõi 8", "following"]]) {
    nodes(tree).find(node => node.props?.accessibilityLabel === label).props.onPress();
    expect(router.push).toHaveBeenLastCalledWith({ pathname: "/social/relationships", params: { kind } });
  }
  tree.props.onRefresh();
  expect(refetchStats).toHaveBeenCalledTimes(1);
});

test("missing stats do not create zero counts", () => {
  jest.mocked(useMyRelationshipStats).mockReturnValue({ data: { followers_count: 2 }, refetch: refetchStats } as any);
  const labels = nodes(render()).map(node => node.props?.accessibilityLabel);
  expect(labels).toContain("Người theo dõi 2");
  expect(labels).not.toContain("Bạn bè 0");
  expect(labels).not.toContain("Đang theo dõi 0");
});
