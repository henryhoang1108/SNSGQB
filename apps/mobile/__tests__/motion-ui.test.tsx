type Attempt = { config: { toValue: number }; complete: (result: { finished: boolean }) => void };
const mockAttempts: Attempt[] = [];
const mockEffects: (() => void | (() => void))[] = [];
const mockCleanups: (() => void)[] = [];
let mockReducedListener: (reduced: boolean) => void;

jest.mock("react", () => ({ ...jest.requireActual("react"),
  useRef: (value: unknown) => ({ current: value }),
  useState: (value: unknown) => [value, jest.fn()],
  useEffect: (effect: () => void | (() => void)) => { mockEffects.push(effect); },
}));
jest.mock("react-native", () => ({
  View: "View", Text: "Text", Pressable: "Pressable", Modal: "Modal", KeyboardAvoidingView: "KeyboardAvoidingView",
  Platform: { OS: "ios" }, useWindowDimensions: () => ({ width: 390, height: 844 }), Keyboard: { dismiss: jest.fn() },
  AccessibilityInfo: { isReduceMotionEnabled: jest.fn(), addEventListener: jest.fn((_event, callback) => { mockReducedListener = callback; return { remove: jest.fn() }; }) },
  Easing: { cubic: jest.fn(), in: (value: unknown) => value, out: (value: unknown) => value },
  Animated: {
    View: "AnimatedView",
    Value: class { setValue = jest.fn(); stopAnimation = jest.fn(); interpolate = jest.fn(); },
    timing: jest.fn((_value, config) => ({ start: (complete = () => {}) => { mockAttempts.push({ config, complete }); } })),
  },
}));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView" }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton" }));
jest.mock("@/components/design", () => ({ MotionView: "MotionView", Icon: "Icon", useReducedMotionPreference: () => false }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {} }) }));
import { AccessibilityInfo, Platform } from "react-native";
import { SocialSheet } from "../src/features/social/SocialSheet";
import { SegmentedControl } from "../src/components/SegmentedControl";

function elements(node: any): any[] {
  if (node == null || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(elements);
  return [node, ...elements(node.props?.children)];
}
function runEffects() { mockEffects.splice(0).forEach(effect => { const cleanup = effect(); if (cleanup) mockCleanups.push(cleanup); }); }
function mountSheet(busy = false, closeRequested = false) {
  const onClose = jest.fn(); const tree = SocialSheet({ title: "Bình luận", children: null, onClose, busy, closeRequested }); runEffects();
  return { onClose, close: () => tree.props.onRequestClose(), dismissNative: () => tree.props.onDismiss(), backdrop: () => elements(tree).find(n => n.props?.accessibilityLabel === "Đóng bảng thao tác").props.onPress() };
}
beforeEach(() => { mockAttempts.length = 0; mockEffects.length = 0; mockCleanups.length = 0; jest.clearAllMocks(); jest.replaceProperty(Platform, "OS", "ios"); jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false); });
afterEach(() => { mockCleanups.splice(0).forEach(cleanup => cleanup()); });

test("sheet stays mounted through exit, ignores duplicate dismissals and closes only once", async () => {
  const sheet = mountSheet(); await Promise.resolve();
  sheet.close(); sheet.backdrop(); expect(sheet.onClose).not.toHaveBeenCalled();
  const exits = mockAttempts.filter(attempt => attempt.config.toValue === 0); expect(exits).toHaveLength(1);
  exits[0]!.complete({ finished: true }); exits[0]!.complete({ finished: true }); expect(sheet.onClose).not.toHaveBeenCalled();
  sheet.dismissNative(); sheet.dismissNative(); expect(sheet.onClose).toHaveBeenCalledTimes(1);
});

test("busy sheet blocks both Back and backdrop while a write is pending", async () => {
  const sheet = mountSheet(true); await Promise.resolve(); sheet.close(); sheet.backdrop();
  expect(mockAttempts.filter(attempt => attempt.config.toValue === 0)).toHaveLength(0); expect(sheet.onClose).not.toHaveBeenCalled();
});

test("Reduce Motion dismisses immediately without waiting for an animation callback", async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  const sheet = mountSheet(); await Promise.resolve(); sheet.backdrop(); sheet.close();
  expect(mockAttempts).toHaveLength(0); expect(sheet.onClose).not.toHaveBeenCalled(); sheet.dismissNative(); expect(sheet.onClose).toHaveBeenCalledTimes(1);
});

test("turning Reduce Motion on during dismissal completes it without getting stuck", async () => {
  const sheet = mountSheet(); await Promise.resolve(); sheet.close(); const exit = mockAttempts.find(attempt => attempt.config.toValue === 0)!;
  mockReducedListener(true); exit.complete({ finished: true }); expect(sheet.onClose).not.toHaveBeenCalled(); sheet.dismissNative(); expect(sheet.onClose).toHaveBeenCalledTimes(1);
});

test("unmount on logout/navigation cancels a pending dismissal instead of closing a later screen", async () => {
  const sheet = mountSheet(); await Promise.resolve(); sheet.close(); const exit = mockAttempts.find(attempt => attempt.config.toValue === 0)!;
  mockCleanups.splice(0).forEach(cleanup => cleanup()); exit.complete({ finished: true }); sheet.dismissNative(); expect(sheet.onClose).not.toHaveBeenCalled();
});

test("an accessibility lookup that resolves after closing cannot reopen the sheet", async () => {
  let resolve!: (value: boolean) => void;
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockReturnValue(new Promise<boolean>(done => { resolve = done; }));
  const sheet = mountSheet(); sheet.close(); resolve(false); await Promise.resolve();
  expect(sheet.onClose).not.toHaveBeenCalled(); sheet.dismissNative(); expect(sheet.onClose).toHaveBeenCalledTimes(1); expect(mockAttempts).toHaveLength(0);
});

test("a fresh accessibility event wins over an older initial lookup", async () => {
  let resolve!: (value: boolean) => void;
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockReturnValue(new Promise<boolean>(done => { resolve = done; }));
  const sheet = mountSheet(); mockReducedListener(true); resolve(false); await Promise.resolve(); sheet.close();
  expect(mockAttempts).toHaveLength(0); sheet.dismissNative(); expect(sheet.onClose).toHaveBeenCalledTimes(1);
});

test("a requested close waits for native iOS dismissal before opening another controller", async () => {
  const sheet = mountSheet(false, true); await Promise.resolve();
  expect(sheet.onClose).not.toHaveBeenCalled(); sheet.dismissNative(); expect(sheet.onClose).toHaveBeenCalledTimes(1);
});

test("Android closes after the sheet animation without waiting for the iOS-only event", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  const sheet = mountSheet(); await Promise.resolve(); sheet.close();
  mockAttempts.find(attempt => attempt.config.toValue === 0)!.complete({ finished: true }); expect(sheet.onClose).toHaveBeenCalledTimes(1);
  sheet.dismissNative(); expect(sheet.onClose).toHaveBeenCalledTimes(1);
});

test("an unmounted iOS sheet cannot run a queued image action after native dismissal", async () => {
  const sheet = mountSheet(false, true); await Promise.resolve();
  mockCleanups.splice(0).forEach(cleanup => cleanup()); sheet.dismissNative(); expect(sheet.onClose).not.toHaveBeenCalled();
});

test("filter changes are immediate and accessible even while the indicator is animating", () => {
  const onChange = jest.fn();
  const tabs = elements(SegmentedControl({ value: "ALL", options: [{ value: "ALL", label: "Tất cả" }, { value: "POST", label: "Bài viết" }], label: "Lọc bảng tin", onChange })).filter(node => node.props?.accessibilityRole === "tab");
  runEffects(); tabs[0]!.props.onPress(); expect(onChange).not.toHaveBeenCalled();
  tabs[1]!.props.onPress(); expect(onChange).toHaveBeenCalledWith("POST"); expect(tabs[0]!.props.accessibilityState.selected).toBe(true);
  mockAttempts.forEach(attempt => attempt.complete({ finished: true })); expect(onChange).toHaveBeenCalledTimes(1);
});
