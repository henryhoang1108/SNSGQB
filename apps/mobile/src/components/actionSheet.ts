import { ActionSheetIOS, Alert, Platform } from "react-native";

export type SheetOption = { label: string; destructive?: boolean; onPress: () => void };

/** Native action sheet (iOS) or a simple dialog (Android): the familiar menu for long-press actions. */
export function showActionSheet(title: string | undefined, options: SheetOption[]) {
  if (!options.length) return;
  if (Platform.OS === "ios") {
    const labels = [...options.map(o => o.label), "Hủy"];
    const destructive = options.map((o, i) => o.destructive ? i : -1).filter(i => i >= 0);
    ActionSheetIOS.showActionSheetWithOptions({ title, options: labels, cancelButtonIndex: labels.length - 1, destructiveButtonIndex: destructive.length ? destructive : undefined },
      index => { if (index < options.length) options[index]!.onPress(); });
    return;
  }
  Alert.alert(title ?? "Tùy chọn", undefined, [
    ...options.slice(0, 2).map(o => ({ text: o.label, style: o.destructive ? "destructive" as const : "default" as const, onPress: o.onPress })),
    { text: "Hủy", style: "cancel" as const },
  ], { cancelable: true });
}
