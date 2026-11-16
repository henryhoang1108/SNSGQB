import { Text, View } from "react-native";
import { Icon } from "@/components/design";
import type { IconName } from "@/components/design";
import { LeafSprig } from "@/components/ReferenceArtwork";
import { useAppTheme } from "@/theme/useAppTheme";

export function ProposalHeading({ title, description, icon = "edit" }: { title: string; description: string; icon?: IconName }) {
  const { colors: c } = useAppTheme();
  return <View style={{ gap: 14, paddingVertical: 8 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name="book" color={c.primaryDark} size={16} /><Text style={{ color: c.primaryDark, fontSize: 10, letterSpacing: 1.7, fontWeight: "700" }}>NGÂN HÀNG CÂU HỎI</Text></View>
    <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
      <View style={{ flex: 1, gap: 7 }}><Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 27, lineHeight: 34, fontWeight: "700", letterSpacing: -0.7 }}>{title}</Text><Text style={{ color: c.textMuted, fontSize: 13, lineHeight: 20 }}>{description}</Text></View>
      <View accessible={false} style={{ width: 66, height: 72, justifyContent: "center", alignItems: "center", borderRadius: 22, backgroundColor: c.primarySoft }}>
        <View pointerEvents="none" style={{ position: "absolute", top: -27, right: -20 }}><LeafSprig /></View><Icon name={icon} size={29} color={c.primaryDark} />
      </View>
    </View>
  </View>;
}

export function ProposalSection({ title, detail, icon }: { title: string; detail?: string; icon: IconName }) {
  const { colors: c } = useAppTheme();
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
    <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={18} color={c.primaryDark} /></View>
    <View style={{ flex: 1, gap: 2 }}><Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 16, fontWeight: "600" }}>{title}</Text>{detail && <Text style={{ color: c.textMuted, fontSize: 12, lineHeight: 18 }}>{detail}</Text>}</View>
  </View>;
}
