jest.mock("react-native", () => ({
  Text: "Text",
  View: "View",
  Pressable: "Pressable",
  StyleSheet: { create: (styles: any) => styles, hairlineWidth: 1 },
  Platform: { OS: "ios" },
  Animated: {
    View: "AnimatedView",
    Value: class {
      current = 0;
      setValue = jest.fn();
      stopAnimation = jest.fn();
      interpolate = jest.fn();
    },
  },
  useWindowDimensions: () => ({ width: 390, height: 844 }),
  AccessibilityInfo: {
    isReduceTransparencyEnabled: jest.fn(async () => false),
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
    isScreenReaderEnabled: jest.fn(async () => false),
    isReduceMotionEnabled: jest.fn(async () => false),
  },
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock("expo-router", () => ({ Redirect: "Redirect", Slot: "Slot", router: { push: jest.fn(), replace: jest.fn() }, Tabs: Object.assign(jest.fn(), { Screen: "TabsScreen" }) }));
jest.mock("@/components/ui", () => ({ LoadingState: "LoadingState", AppButton: "AppButton", Feedback: "Feedback", ScreenContainer: "ScreenContainer" }));
jest.mock("@/components/design", () => ({ FocusIcon: "FocusIcon", Icon: "Icon", useReducedMotionPreference: jest.fn(() => false) }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {} }) }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: Object.assign(jest.fn((mockSelector?: any) => mockSelector ? mockSelector(mockState) : mockState), { subscribe: jest.fn(() => () => undefined), getState: () => mockState }) }));
jest.mock("@/features/social/FeedScreen", () => ({ __esModule: true, default: "FeedScreen" }));
jest.mock("@/features/chat/ConversationsScreen", () => ({ __esModule: true, default: "ConversationsScreen" }));
jest.mock("@/features/chat/queries", () => ({ useUnreadTabBadge: jest.fn() }));
jest.mock("@/features/relationships/queries", () => ({ useFriendRequestTabBadge: jest.fn() }));
import { createElement } from "react";
import IndexScreen from "../app/index";
import AuthLayout from "../app/(auth)/_layout";
import TabsLayout from "../app/(tabs)/_layout";
import HomeTab from "../app/(tabs)/index";
import MessagesTab from "../app/(tabs)/messages";
import { ProtectedLayout, LecturerOnly } from "@/components/Access";
import { useReducedMotionPreference } from "@/components/design";
import { useUnreadTabBadge } from "@/features/chat/queries";
let mockState: any;
const expired = `fixture.${btoa(JSON.stringify({ exp: 1 }))}.fixture`;
function active() { mockState.user = { userId: 7, role: "STUDENT" }; mockState.accessToken = "backend-test-fixture"; }
function elements(node: any): any[] { if (node == null || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap(elements); return [node, ...elements(node.props?.children)]; }
beforeEach(() => { mockState = { hydrated: true, user: null, accessToken: null }; jest.mocked(useReducedMotionPreference).mockReturnValue(false); });
test("the messages tab reflects the unread badge and exposes it to screen readers", () => {
  active();
  for (const badge of [undefined, "3", "99+"]) {
    jest.mocked(useUnreadTabBadge).mockReturnValueOnce(badge);
    const tab = elements(TabsLayout()).find(node => node.props?.name === "messages");
    expect(tab.props.options.tabBarBadge).toBe(badge);
    expect(tab.props.options.tabBarAccessibilityLabel).toBe(badge === "99+" ? "Tin nhắn, hơn 99 tin chưa đọc" : badge ? "Tin nhắn, 3 tin chưa đọc" : "Tin nhắn");
  }
  expect(useUnreadTabBadge).toHaveBeenLastCalledWith(true);
});
test("cold start waits for stored-session hydration before choosing Login", () => {
  mockState.hydrated = false; expect(IndexScreen().type).toBe("LoadingState");
  mockState.hydrated = true; expect(IndexScreen().props.href).toBe("/(auth)/login");
});
test("anonymous Login route mounts its Slot without a Home redirect loop", () => {
  expect(AuthLayout().type).toBe("Slot"); expect(TabsLayout().props.href).toBe("/(auth)/login");
});
test("all auth gates wait while hydration is pending", () => {
  mockState.hydrated = false;
  expect(AuthLayout().type).toBe("LoadingState"); expect(TabsLayout().type).toBe("LoadingState");
  expect(ProtectedLayout({}).type).toBe("LoadingState");
});
test("successful backend session opens Home and redirects away from Login", () => {
  active(); expect(IndexScreen().props.href).toBe("/(tabs)"); expect(AuthLayout().props.href).toBe("/(tabs)");
  expect(elements(TabsLayout()).some(n => n.props?.name === "messages")).toBe(true);
});
test("protected deep links cannot bypass Login through a guest fallback", () => {
  const child = createElement("PrivateContent");
  expect(ProtectedLayout({ children: child }).props.href).toBe("/(auth)/login");
  mockState.user = { userId: 7, role: "STUDENT" };
  expect(ProtectedLayout({ children: child }).props.href).toBe("/(auth)/login");
});
test("Home uses the live Feed and never a sample-post fallback", () => {
  const home = HomeTab(); expect(home.props.fallback).toBeUndefined();
  active(); expect(ProtectedLayout(home.props).props.children.type).toBe("FeedScreen");
});
test("Messages retains the existing live conversation screen behind the gate", () => {
  const screen = MessagesTab(); expect(ProtectedLayout(screen.props).props.href).toBe("/(auth)/login");
  active(); expect(ProtectedLayout(screen.props).props.children.type).toBe("ConversationsScreen");
});
test("known-expired session routes consistently to Login instead of looping", () => {
  active(); mockState.accessToken = expired;
  expect(IndexScreen().props.href).toBe("/(auth)/login"); expect(AuthLayout().type).toBe("Slot");
  expect(TabsLayout().props.href).toBe("/(auth)/login"); expect(ProtectedLayout({}).props.href).toBe("/(auth)/login");
});
test("logout and revoked sessions close protected content", () => {
  active(); const child = createElement("PrivateContent"); expect(ProtectedLayout({ children: child }).props.children).toBe(child);
  mockState.user = null; mockState.accessToken = null;
  expect(ProtectedLayout({ children: child }).props.href).toBe("/(auth)/login");
});
test("student cannot gain lecturer privileges from a route", () => {
  active(); const exams = elements(TabsLayout()).find(n => n.props?.name === "exams"); expect(exams.props.options.href).toBeNull();
  const child = createElement("LecturerContent"); expect(LecturerOnly({ children: child }).props.children).not.toBe(child);
  mockState.user.role = "LECTURER"; expect(LecturerOnly({ children: child }).props.children).toBe(child);
});

test("tab animation respects Reduce Motion without changing authentication gates", () => {
  active(); expect(TabsLayout().props.screenOptions.animation).toBe("fade");
  jest.mocked(useReducedMotionPreference).mockReturnValue(true);
  expect(TabsLayout().props.screenOptions.animation).toBe("none");
  mockState.accessToken = null; expect(TabsLayout().props.href).toBe("/(auth)/login");
});
test("an in-memory user without an access token cannot enter the tabs", () => {
  mockState.user = { userId: 7, role: "STUDENT" };
  expect(IndexScreen().props.href).toBe("/(auth)/login");
  expect(TabsLayout().props.href).toBe("/(auth)/login");
});
