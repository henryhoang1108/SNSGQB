// Tab screens are rendered outside a tab navigator in unit tests: no floating bar to make room for.
jest.mock("@/components/TabBarInset", () => ({
  TAB_BAR_HEIGHT: 56,
  tabBarBottomMargin: () => 8,
  useTabBarInset: () => ({ inTabs: false, space: 0, edges: (top: boolean) => (top ? ["top", "bottom"] : ["bottom"]) }),
}));
jest.mock("@/utils/haptics", () => ({ haptics: { tap: jest.fn(), select: jest.fn(), success: jest.fn(), warning: jest.fn(), error: jest.fn(), pop: jest.fn() } }));
jest.mock("@/components/Toast", () => ({ showToast: jest.fn(), ToastHost: () => null }));
jest.mock("@/components/ZoomImage", () => ({ ZoomImage: "ZoomImage" }));
jest.mock("@/features/review/AiWaiting", () => ({ AiWaiting: "AiWaiting" }));
jest.mock("@/components/ExpandableText", () => ({ ExpandableText: "ExpandableText" }));
jest.mock("@react-native-async-storage/async-storage", () => require("@react-native-async-storage/async-storage/jest/async-storage-mock"));
// Screens are rendered as plain functions in tests; the outbox has its own tests with the real module.
jest.mock("@/features/chat/outbox", () => ({ useQueuedMessages: () => [], useOutboxSender: () => {}, queueMessage: jest.fn(), removeQueued: jest.fn(), retryQueued: jest.fn() }));
