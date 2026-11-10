jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));
import * as SecureStore from "expo-secure-store";
import { resolveTheme, useThemeStore } from "../src/theme/theme.store";
import { lightColors, darkColors } from "../src/theme/colors";

test("preserves the approved sage brand in both themes", () => {
  expect(lightColors.primary).toBe("#89AFA5");
  expect(darkColors.primary).toBe("#89AFA5");
  expect(darkColors.background).toBe("#17191D");
});

beforeEach(() => {
  jest.clearAllMocks();
  useThemeStore.setState({ preference: "light", hydrated: false, persistenceError: null });
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
  jest.mocked(SecureStore.setItemAsync).mockResolvedValue(undefined);
});
test("defaults to light; explicit preferences override system, system follows the device", async () => {
  await useThemeStore.getState().hydrate();
  expect(useThemeStore.getState().preference).toBe("light");
  expect(resolveTheme("light", "dark")).toBe("light");
  expect(resolveTheme("dark", "light")).toBe("dark");
  expect(resolveTheme("system", "dark")).toBe("dark");
  expect(resolveTheme("system", null)).toBe("light");
});
test("restores the stored theme and ignores corrupt stored preferences", async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue("dark");
  await useThemeStore.getState().hydrate();
  expect(useThemeStore.getState().preference).toBe("dark");
  useThemeStore.setState({ preference: "light", hydrated: false });
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue("invalid");
  await useThemeStore.getState().hydrate();
  expect(useThemeStore.getState().preference).toBe("light");
});
test("late hydration cannot overwrite a selection made while storage was loading", async () => {
  let resolve!: (value: string | null) => void;
  jest.mocked(SecureStore.getItemAsync).mockReturnValue(new Promise(r => { resolve = r; }));
  const pending = useThemeStore.getState().hydrate();
  await useThemeStore.getState().setPreference("dark");
  resolve("light"); await pending;
  expect(useThemeStore.getState().preference).toBe("dark");
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith("sqb.theme_preference", "dark");
});
test("persists rapid changes in order; a storage failure keeps the active theme and reports it", async () => {
  await Promise.all([useThemeStore.getState().setPreference("dark"), useThemeStore.getState().setPreference("light")]);
  expect(jest.mocked(SecureStore.setItemAsync).mock.calls.map(call => call[1])).toEqual(["dark", "light"]);
  jest.mocked(SecureStore.setItemAsync).mockRejectedValue(new Error("storage unavailable"));
  await useThemeStore.getState().setPreference("dark");
  expect(useThemeStore.getState().preference).toBe("dark");
  expect(useThemeStore.getState().persistenceError).not.toBeNull();
});
function luminance(hex: string) {
  const rgb = hex.slice(1).match(/../g)!.map(v => parseInt(v, 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return rgb[0]! * 0.2126 + rgb[1]! * 0.7152 + rgb[2]! * 0.0722;
}
function contrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
test.each([lightColors, darkColors])("body text and text on sage buttons meet 4.5:1 contrast", palette => {
  expect(contrast(palette.textOnPrimary, palette.primary)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(palette.textPrimary, palette.surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(palette.textMuted, palette.surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(palette.textMuted, palette.background)).toBeGreaterThanOrEqual(4.5);
});
