jest.mock("../src/features/social/PostVideo", () => ({ PostVideo: "PostVideo" }));
jest.mock("react", () => {
  const contexts = new Map<string, any[]>(); let cells: any[] = []; let cursor = 0; const pending: (() => void)[] = [];
  function slot(initial: any) { const index = cursor++; if (!(index in cells)) cells[index] = typeof initial === "function" ? initial() : initial; return index; }
  return { ...jest.requireActual("react"),
    begin: (name: string) => { if (!contexts.has(name)) contexts.set(name, []); cells = contexts.get(name)!; cursor = 0; },
    flush: () => pending.splice(0).forEach(effect => effect()), reset: () => { contexts.clear(); pending.length = 0; },
    unmount: (name: string) => { contexts.get(name)?.forEach(cell => cell?.cleanup?.()); contexts.delete(name); },
    useRef: (initial: any) => cells[slot({ current: initial })],
    useState: (initial: any) => { const state = cells; const index = slot(initial); return [state[index], (value: any) => { state[index] = typeof value === "function" ? value(state[index]) : value; }]; },
    useEffect: (effect: () => void | (() => void), deps: unknown[]) => {
      const index = cursor++; const previous = cells[index];
      if (!previous || deps.some((value, position) => !Object.is(value, previous.deps[position]))) {
        const next = { deps, cleanup: undefined as any }; cells[index] = next;
        pending.push(() => { previous?.cleanup?.(); next.cleanup = effect(); });
      }
    },
  };
});
jest.mock("react-native", () => ({ FlatList: "FlatList", Image: "Image", Modal: "Modal", Pressable: "Pressable", Text: "Text", View: "View",
  useWindowDimensions: jest.fn(() => ({ width: 390, height: 844 })) }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeAreaView", useSafeAreaInsets: jest.fn(() => ({ top: 24, bottom: 20, left: 0, right: 0 })) }));
jest.mock("expo-router", () => ({ useIsFocused: jest.fn(() => true), router: { push: jest.fn() } }));
jest.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
jest.mock("@/components/design", () => ({ Icon: "Icon", useReducedMotionPreference: jest.fn(() => false) }));
jest.mock("@/components/ui", () => ({ AppButton: "AppButton", AppCard: "AppCard", Avatar: "Avatar" }));
jest.mock("@/components/AnimatedPopover", () => ({ AnimatedPopover: "AnimatedPopover" }));
jest.mock("@/theme/useAppTheme", () => ({ useAppTheme: () => ({ colors: {} }) }));
jest.mock("@/store/auth.store", () => ({ useAuthStore: (selector: any) => selector({ user: { userId: 7 } }) }));
jest.mock("../src/features/questionbank/selection.store", () => ({ questionBankScope: jest.fn(() => "owner") }));
import { router, useIsFocused } from "expo-router";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReducedMotionPreference } from "@/components/design";
import { questionBankScope } from "../src/features/questionbank/selection.store";
import { PostImageGallery } from "../src/features/social/PostImageGallery";
import { PostMedia } from "../src/features/social/components";
import { galleryIndex, MAX_COLLAGE_HEIGHT, postImageLayout } from "../src/features/social/post-images";
import type { Media } from "../src/features/social/model";
const hooks = jest.requireMock<{ begin: (name: string) => void; flush: () => void; reset: () => void; unmount: (name: string) => void }>("react");
function elements(node: any): any[] { if (node == null || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap(elements); return [node, ...elements(node.props?.children)]; }
function text(node: any): string { if (node == null || typeof node === "boolean") return ""; if (typeof node !== "object") return String(node); if (Array.isArray(node)) return node.map(text).join(""); return text(node.props?.children); }
const image = (index: number): Media => ({ type: "IMAGE", url: `https://example.org/image-${index}.png`, width: 600, height: 400 });
const images = (count: number) => Array.from({ length: count }, (_, index) => image(index));
function render(items: Media[]) { hooks.begin("gallery"); const tree = PostImageGallery({ images: items }); hooks.flush(); return tree; }
function viewerNode(tree: any) { return elements(tree).find(node => node.props?.initialIndex != null && node.props?.images); }
function renderViewer(node: any) { hooks.begin("viewer"); return node.type(node.props); }
beforeEach(() => { hooks.reset(); jest.clearAllMocks(); jest.mocked(questionBankScope).mockReturnValue("owner"); jest.mocked(useIsFocused).mockReturnValue(true);
  jest.mocked(useReducedMotionPreference).mockReturnValue(false); jest.mocked(useWindowDimensions).mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
  jest.mocked(useSafeAreaInsets).mockReturnValue({ top: 24, bottom: 20, left: 0, right: 0 }); });

test.each([[600, 400], [400, 12000], [12000, 100], [0, 0], [-1, 100], [NaN, Infinity]])("single-image dimensions %s × %s always produce a bounded card", (width, height) => {
  for (const containerWidth of [240, 320, 600, NaN, 0]) {
    const layout = postImageLayout([{ ...image(0), width, height }], containerWidth);
    expect(Number.isFinite(layout.height)).toBe(true); expect(layout.height).toBeGreaterThan(0); expect(layout.height).toBeLessThanOrEqual(MAX_COLLAGE_HEIGHT);
  }
});

test.each([1, 2, 3, 4, 5, 8])("%s images retain order and count hidden photos exactly", count => {
  const source = images(count); const layout = postImageLayout(source, 320);
  expect(layout.visible).toEqual(source.slice(0, 3)); expect(layout.extra).toBe(Math.max(0, count - 3));
  expect(layout.height).toBeLessThanOrEqual(MAX_COLLAGE_HEIGHT); expect(source).toHaveLength(count);
});

test("empty albums render no grid or viewer", () => { expect(postImageLayout([], 320).height).toBe(0); expect(render([])).toBeNull(); });

test.each([4, 5])("+N in a %s-photo collage opens the selected real photo and keeps the whole album", count => {
  const source = images(count); let tree = render(source);
  const tiles = elements(tree).filter(node => node.props?.accessibilityRole === "button"); expect(tiles).toHaveLength(3);
  expect(text(tree)).toContain(`+${count - 3}`); expect(tiles[2]!.props.accessibilityLabel).toContain(`còn ${count - 3} ảnh`);
  tiles[2]!.props.onPress(); tree = render(source); const viewer = viewerNode(tree);
  expect(viewer.props.initialIndex).toBe(2); expect(viewer.props.images).toEqual(source); expect(router.push).not.toHaveBeenCalled();
});

test("the full viewer pages through hidden photos and closes back onto the same post", () => {
  const source = images(4); elements(render(source)).find(node => node.props?.accessibilityRole === "button").props.onPress();
  const node = viewerNode(render(source)); let tree = renderViewer(node); let list = elements(tree).find(element => element.type === "FlatList");
  expect(list.props.data).toHaveLength(4); expect(list.props.getItemLayout(null, 3)).toEqual({ length: 390, offset: 1170, index: 3 });
  list.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: 1170 } } }); tree = renderViewer(node);
  expect(text(tree)).toContain("4 / 4"); expect(elements(tree).find(element => element.props?.accessibilityLabel === "Ảnh tiếp theo").props.disabled).toBe(true);
  elements(tree).find(element => element.type === "Modal").props.onRequestClose(); expect(viewerNode(render(source))).toBeUndefined(); expect(router.push).not.toHaveBeenCalled();
});

test("viewer buttons clamp bounds and stay aligned after rotation and safe-area changes", () => {
  const source = images(4); elements(render(source)).filter(node => node.props?.accessibilityRole === "button")[2]!.props.onPress();
  const node = viewerNode(render(source)); let tree = renderViewer(node); const list = elements(tree).find(element => element.type === "FlatList"); const scrollToOffset = jest.fn(); list.props.ref.current = { scrollToOffset };
  elements(tree).find(element => element.props?.accessibilityLabel === "Ảnh tiếp theo").props.onPress(); expect(scrollToOffset).toHaveBeenCalledWith({ offset: 1170, animated: true });
  jest.mocked(useWindowDimensions).mockReturnValue({ width: 844, height: 390, scale: 1, fontScale: 1 });
  jest.mocked(useSafeAreaInsets).mockReturnValue({ top: 0, bottom: 20, left: 44, right: 44 }); tree = renderViewer(node);
  const rotated = elements(tree).find(element => element.type === "FlatList"); expect(rotated.props.initialScrollIndex).toBe(3); expect(rotated.props.getItemLayout(null, 3).offset).toBe(756 * 3);
  expect(galleryIndex(-5, 4)).toBe(0); expect(galleryIndex(99, 4)).toBe(3); expect(galleryIndex(NaN, 4)).toBe(0);
});

test("Reduce Motion removes viewer animation without changing selection", () => {
  jest.mocked(useReducedMotionPreference).mockReturnValue(true); const source = images(2);
  elements(render(source)).filter(node => node.props?.accessibilityRole === "button")[1]!.props.onPress(); const tree = renderViewer(viewerNode(render(source)));
  expect(tree.props.animationType).toBe("none"); expect(text(tree)).toContain("2 / 2");
});

test.each(["session", "blur", "media"])("%s changes close an old album and prevent it from resurfacing", reason => {
  const source = images(4); const tile = elements(render(source)).find(node => node.props?.accessibilityRole === "button"); tile.props.onPress(); expect(viewerNode(render(source))).toBeDefined();
  if (reason === "session") jest.mocked(questionBankScope).mockReturnValue("another-session");
  if (reason === "blur") jest.mocked(useIsFocused).mockReturnValue(false);
  expect(viewerNode(render(reason === "media" ? [image(99)] : source))).toBeUndefined();
  if (reason === "session" || reason === "media") { tile.props.onPress(); expect(viewerNode(render(reason === "media" ? [image(99)] : source))).toBeUndefined(); }
  jest.mocked(useIsFocused).mockReturnValue(true); expect(viewerNode(render(source))).toBeUndefined();
});

test("a close callback from an older album cannot dismiss a newly opened one", () => {
  const source = images(4); const tiles = elements(render(source)).filter(node => node.props?.accessibilityRole === "button");
  tiles[0]!.props.onPress(); const old = viewerNode(render(source)); old.props.onClose(); render(source);
  tiles[2]!.props.onPress(); expect(viewerNode(render(source)).props.initialIndex).toBe(2);
  old.props.onClose(); expect(viewerNode(render(source)).props.initialIndex).toBe(2);
});

test("unmounted gallery rejects an old tile callback", () => {
  const source = images(4); const tile = elements(render(source)).find(node => node.props?.accessibilityRole === "button"); hooks.unmount("gallery"); tile.props.onPress();
  expect(viewerNode(render(source))).toBeUndefined();
});

test("full images use contain and failures keep the viewer usable without unsafe URL loading", () => {
  const source = images(1); elements(render(source)).find(node => node.props?.accessibilityRole === "button").props.onPress();
  const tree = renderViewer(viewerNode(render(source))); const list = elements(tree).find(node => node.type === "FlatList"); const page = list.props.renderItem({ item: source[0] });
  const photo = elements(page).find(node => node.props?.full === true); hooks.begin("photo"); let result = photo.type(photo.props);
  const rendered = elements(result).find(node => node.type === "Image"); expect(rendered.props.resizeMode).toBe("contain"); rendered.props.onError();
  hooks.begin("photo"); result = photo.type(photo.props); expect(text(result)).toContain("Không tải được ảnh");
  hooks.begin("unsafe-photo"); result = photo.type({ ...photo.props, item: { ...source[0], url: "http://example.org/unsafe.png" } }); expect(elements(result).some(node => node.type === "Image")).toBe(false);
});

test("PostMedia groups photos without dropping video/document attachments", () => {
  const source: Media[] = [image(0), { type: "VIDEO", url: "https://example.org/video", name: "Lecture" }, image(1), { type: "DOCUMENT", url: "https://example.org/doc", name: "Notes" }];
  const tree = PostMedia({ media: source }); const gallery = elements(tree).find(node => node.type === PostImageGallery);
  expect(gallery.props.images).toEqual([source[0], source[2]]);
  expect(elements(tree).find(node => node.type === "PostVideo").props).toMatchObject({ media: source[1], active: true });
  expect(text(tree)).toContain("Notes");
});
