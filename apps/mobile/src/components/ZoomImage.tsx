import { useState } from "react";
import { Image, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";

/**
 * A compact preview that never pushes the answers off screen; tap opens it full screen,
 * where it can be pinched to zoom (iOS) and read properly.
 */
export function ZoomImage({ uri, height = 160, label = "Ảnh đính kèm" }: { uri?: string | null; height?: number; label?: string }) {
  const { colors: c } = useAppTheme();
  const [open, setOpen] = useState(false);
  const { width: w, height: h } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  if (!uri || !/^https:\/\//i.test(uri)) return null;
  return <>
    <Pressable accessibilityRole="imagebutton" accessibilityLabel={`${label}. Chạm để phóng to`} onPress={() => setOpen(true)}
      style={({ pressed }) => ({ height, borderRadius: 14, overflow: "hidden", backgroundColor: c.surfaceMuted, opacity: pressed ? 0.85 : 1 })}>
      <Image source={{ uri }} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
      <View style={{ position: "absolute", right: 8, bottom: 8, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: 24, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.55)" }}>
        <Icon name="search" size={11} color="#fff" />
        <Text style={{ color: "#fff", fontSize: 11, fontWeight: "600" }}>Phóng to</Text>
      </View>
    </Pressable>
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.94)" }}>
        <ScrollView maximumZoomScale={4} minimumZoomScale={1} centerContent bouncesZoom showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}
          contentContainerStyle={{ width: w, height: h, alignItems: "center", justifyContent: "center" }}>
          <Image source={{ uri }} resizeMode="contain" accessibilityLabel={label} style={{ width: w, height: h - insets.top - insets.bottom - 80 }} />
        </ScrollView>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng ảnh" onPress={() => setOpen(false)} hitSlop={10}
          style={{ position: "absolute", top: insets.top + 10, right: 16, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.16)" }}>
          <Icon name="close" size={20} color="#fff" />
        </Pressable>
        <Text style={{ position: "absolute", bottom: insets.bottom + 18, alignSelf: "center", color: "rgba(255,255,255,0.7)", fontSize: 12 }}>Chụm hai ngón để phóng to · chạm ✕ để đóng</Text>
      </View>
    </Modal>
  </>;
}
