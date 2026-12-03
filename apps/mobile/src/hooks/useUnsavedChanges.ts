import { useState } from "react";
import { Alert } from "react-native";
import { usePreventRemove } from "expo-router";

export function confirmDiscardChanges(dirty: boolean, discard: () => void) {
  if (!dirty) {
    discard();
    return;
  }
  Alert.alert("Bỏ thay đổi chưa lưu?", "Nội dung bạn vừa chỉnh sửa sẽ bị bỏ.", [
    { text: "Ở lại", style: "cancel" },
    { text: "Bỏ thay đổi", style: "destructive", onPress: discard },
  ]);
}

export function useUnsavedChanges(dirty: boolean, saving: boolean) {
  const [leaving, setLeaving] = useState(false);
  usePreventRemove(!leaving && (dirty || saving), ({ repeat }) => {
    if (saving) {
      Alert.alert("Đang lưu", "Chờ thao tác hoàn tất trước khi rời màn hình.");
      return;
    }
    confirmDiscardChanges(dirty, () => {
      setLeaving(true);
      repeat();
    });
  });
}
