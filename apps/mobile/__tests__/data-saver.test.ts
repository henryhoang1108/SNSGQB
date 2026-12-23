jest.unmock("@/store/data-saver.store");
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));
import * as SecureStore from "expo-secure-store";
import { dataSaverActive, isDataSaverMode, useDataSaverStore } from "@/store/data-saver.store";

beforeEach(() => { jest.clearAllMocks(); useDataSaverStore.setState({ mode: "off", hydrated: false, error: null }); });

test("saving only applies when the chosen mode matches the connection", () => {
  expect(dataSaverActive("off", true)).toBe(false);
  expect(dataSaverActive("always", false)).toBe(true);
  expect(dataSaverActive("cellular", true)).toBe(true);
  expect(dataSaverActive("cellular", false)).toBe(false);
  // Unknown connection type: keep loading normally rather than hiding content.
  expect(dataSaverActive("cellular", null)).toBe(false);
});

test("the saved choice is restored, and unknown stored values are ignored", async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce("cellular");
  await useDataSaverStore.getState().hydrate();
  expect(useDataSaverStore.getState()).toMatchObject({ mode: "cellular", hydrated: true });
  useDataSaverStore.setState({ mode: "off", hydrated: false });
  jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce("turbo");
  await useDataSaverStore.getState().hydrate();
  expect(useDataSaverStore.getState().mode).toBe("off");
  expect(isDataSaverMode("turbo")).toBe(false);
});

test("changing the mode applies at once and a failed save says so in plain words", async () => {
  jest.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(new Error("keystore"));
  await useDataSaverStore.getState().setMode("always");
  expect(useDataSaverStore.getState().mode).toBe("always");
  expect(useDataSaverStore.getState().error).toBe("Đã đổi chế độ, nhưng chưa lưu được trên máy. Vui lòng chọn lại.");
  await useDataSaverStore.getState().setMode("off");
  expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith("sqb.data_saver", "off");
  expect(useDataSaverStore.getState().error).toBeNull();
});
