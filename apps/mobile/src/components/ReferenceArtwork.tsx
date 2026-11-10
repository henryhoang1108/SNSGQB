import { View } from "react-native";
import { Icon } from "./design";
import { useAppTheme } from "@/theme/useAppTheme";

/** Decorative shapes only; never represent backend data or unread state. */
export function LeafSprig() {
  const { colors: c } = useAppTheme();
  return <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ width: 100, height: 100, opacity: 0.35 }}>
    <View style={{ position: "absolute", left: 49, top: 8, height: 90, width: 1, backgroundColor: c.primaryDark, transform: [{ rotate: "35deg" }] }} />
    {[0, 1, 2, 3, 4].map(i => <View key={i} style={{ position: "absolute", top: 12 + i * 15, left: i % 2 ? 22 : 48, width: 33, height: 16, borderTopLeftRadius: 22, borderBottomRightRadius: 22, backgroundColor: c.primary, transform: [{ rotate: i % 2 ? "25deg" : "-30deg" }] }} />)}
  </View>;
}

export function ChatArtwork() {
  const { colors: c } = useAppTheme();
  return <View accessible={false} accessibilityElementsHidden pointerEvents="none" style={{ height: 160, width: 190, alignSelf: "center", justifyContent: "center", alignItems: "center" }}>
    <View style={{ position: "absolute", right: 12, bottom: 24, width: 90, height: 65, borderRadius: 30, backgroundColor: c.primarySoft }} />
    <View style={{ width: 112, height: 82, borderRadius: 36, backgroundColor: c.primary, flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", marginRight: 30 }}>
      {[0, 1, 2].map(i => <View key={i} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.surface }} />)}
    </View>
    <View style={{ position: "absolute", left: 39, bottom: 28, width: 20, height: 30, backgroundColor: c.primary, borderBottomRightRadius: 30 }} />
    <View style={{ position: "absolute", right: 10, top: 20 }}><Icon name="sparkle" size={30} color={c.primaryDark} /></View>
  </View>;
}
