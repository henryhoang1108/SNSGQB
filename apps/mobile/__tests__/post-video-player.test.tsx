jest.mock("react", () => {
  const cells: any[] = []; let cursor = 0;
  return { ...jest.requireActual("react"), begin: () => { cursor = 0; }, reset: () => { cursor = 0; cells.length = 0; }, useEffect: jest.fn(),
    useState: (initial: any) => { const index = cursor++; if (!(index in cells)) cells[index] = initial; return [cells[index], (value: any) => { cells[index] = value; }]; } };
});
jest.mock("react-native", () => ({ View: "View", Text: "Text", Pressable: "Pressable", ActivityIndicator: "ActivityIndicator" }));
jest.mock("@/components/design", () => ({ Icon: "Icon" }));
jest.mock("expo-video", () => ({ useVideoPlayer: jest.fn(), VideoView: "VideoView" }));
import { useEffect } from "react";
import { useVideoPlayer } from "expo-video";
import { PostVideoPlayer } from "../src/features/social/PostVideoPlayer";
const hooks = jest.requireMock<{ begin: () => void; reset: () => void }>("react");
function nodes(node: any): any[] { if (!node || typeof node !== "object") return []; if (Array.isArray(node)) return node.flatMap(nodes); if (typeof node.type === "function") return nodes(node.type(node.props)); return [node, ...nodes(node.props?.children)]; }
const remove = jest.fn(); const player = { status: "loading", loop: true, play: jest.fn(), addListener: jest.fn(() => ({ remove })) };
beforeEach(() => { hooks.reset(); jest.clearAllMocks(); jest.mocked(useVideoPlayer).mockImplementation(((_source: any, setup: any) => { setup(player); return player; }) as any); });
test("native player gets only the verified media URL, explicit play, controls and full screen", () => {
  const close = jest.fn(); hooks.begin(); const view = nodes(PostVideoPlayer({ uri: "https://example.invalid/lecture.mp4", aspect: 16 / 9, onClose: close }));
  expect(useVideoPlayer).toHaveBeenCalledWith({ uri: "https://example.invalid/lecture.mp4" }, expect.any(Function)); expect(player.play).toHaveBeenCalled(); expect(player.loop).toBe(false);
  expect(view.find(node => node.type === "VideoView").props).toMatchObject({ nativeControls: true, fullscreenOptions: { enable: true }, allowsPictureInPicture: false });
  view.find(node => node.props?.accessibilityLabel === "Đóng video").props.onPress(); expect(close).toHaveBeenCalled();
});
test("status errors expose retry and the native event subscription cleans up", () => {
  const close = jest.fn(); hooks.begin(); nodes(PostVideoPlayer({ uri: "https://example.invalid/lecture.mp4", aspect: 1, onClose: close }));
  const cleanup = jest.mocked(useEffect).mock.calls[0]![0]();
  const listener = jest.mocked(player.addListener).mock.calls[0] as unknown as [string, (value: { status: string }) => void]; listener[1]({ status: "error" });
  hooks.begin(); const view = nodes(PostVideoPlayer({ uri: "https://example.invalid/lecture.mp4", aspect: 1, onClose: close }));
  expect(view.some(node => node.type === "VideoView")).toBe(false); expect(view.some(node => node.props?.children === "Không phát được video")).toBe(true);
  view.find(node => node.props?.accessibilityLabel === "Thử lại video").props.onPress(); expect(close).not.toHaveBeenCalled();
  view.find(node => node.props?.accessibilityLabel === "Đóng video").props.onPress(); expect(close).toHaveBeenCalled(); if (typeof cleanup === "function") cleanup(); expect(remove).toHaveBeenCalled();
});
