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
jest.mock("@/offline/sync-queue", () => {
  const state = { items: [], running: false };
  const useSyncQueue = Object.assign((selector: (s: typeof state) => unknown) => selector(state), { getState: () => state, setState: jest.fn() });
  return { useSyncQueue, useMySyncItems: () => [], useSyncQueueRunner: () => {}, enqueue: jest.fn(), removeSyncItem: jest.fn(), retrySyncItem: jest.fn(),
    applyQueuedProfile: jest.fn(), flushSyncQueue: jest.fn(), pendingReaction: () => undefined };
});
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: () => () => {}, fetch: () => Promise.resolve({ isConnected: true }) } }));

// Data saver is off in UI tests; data-saver.test.ts tests the real store.
jest.mock("@/store/data-saver.store", () => {
  const state = { mode: "off", hydrated: true, error: null, hydrate: jest.fn(async () => {}), setMode: jest.fn(async () => {}) };
  const useDataSaverStore = Object.assign((selector?: (s: typeof state) => unknown) => selector ? selector(state) : state, { getState: () => state, setState: jest.fn() });
  return { useDataSaverStore, useDataSaver: jest.fn(() => false), isDataSaverMode: (v: unknown) => v === "off" || v === "cellular" || v === "always",
    dataSaverActive: (mode: string, cellular?: boolean | null) => mode === "always" || (mode === "cellular" && cellular === true) };
});
// Native modules without a Jest build: the shake detector and the date wheel are tested through their pure parts.
jest.mock("expo-sensors", () => ({ Accelerometer: { isAvailableAsync: jest.fn(async () => false), setUpdateInterval: jest.fn(), addListener: jest.fn(() => ({ remove: jest.fn() })) } }));
jest.mock("@react-native-community/datetimepicker", () => ({ __esModule: true, default: "DateTimePicker", DateTimePickerAndroid: { open: jest.fn() } }));
// Screens are plain functions in tests: the undo bar's store is a static snapshot here; undo-store.test.ts tests the real one.
jest.mock("@/store/undo.store", () => {
  const state = { pending: null, undone: null, hidden: {} };
  const useUndoStore = Object.assign((selector?: (s: typeof state) => unknown) => selector ? selector(state) : state, { getState: () => state, setState: jest.fn() });
  return { UNDO_WINDOW_MS: 5000, useUndoStore, useUndoHidden: () => false, scheduleUndoable: jest.fn(), scheduleLocalUndo: jest.fn(), flushUndo: jest.fn(), dismissUndo: jest.fn(), undoPending: jest.fn(() => false), redoUndone: jest.fn(() => false), discardUndo: jest.fn() };
});
jest.mock("@/store/prefs.store", () => {
  const state = { shakeEnabled: true, tourSeen: true, tourOpen: false, hydrated: true, hydrate: jest.fn(async () => {}), setShakeEnabled: jest.fn(async () => {}), finishTour: jest.fn(async () => {}), openTour: jest.fn() };
  const usePrefsStore = Object.assign((selector?: (s: typeof state) => unknown) => selector ? selector(state) : state, { getState: () => state, setState: jest.fn() });
  return { usePrefsStore };
});
jest.mock("expo-glass-effect", () => ({
  GlassView: "GlassView",
  GlassContainer: "GlassContainer",
  isLiquidGlassAvailable: () => false,
  isGlassEffectAPIAvailable: () => false,
}));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("@shopify/flash-list", () => ({ FlashList: "FlatList" }));
jest.mock("expo-image", () => ({ Image: "ExpoImage" }));
