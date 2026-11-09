import { Pressable, Text, View } from "react-native";
import { AppCard, Feedback, ScreenContainer } from "@/components/ui";
import { Eyebrow, Icon } from "@/components/design";
import type { IconName } from "@/components/design";
import { darkColors, lightColors } from "@/theme/colors";
import { useAppTheme } from "@/theme/useAppTheme";
import { useThemeStore } from "@/theme/theme.store";
import type { ThemePreference } from "@/theme/theme.store";

const choices: { value: ThemePreference; title: string; description: string; icon: IconName }[] = [
  { value: "light", title: "Ban ngày", description: "Sáng dịu như một trang giấy mới", icon: "sun" },
  { value: "dark", title: "Đêm yên tĩnh", description: "Trầm ấm, nhẹ nhàng với đôi mắt", icon: "moon" },
  { value: "system", title: "Theo thiết bị", description: "Tự chuyển cùng nhịp ngày và đêm", icon: "system" },
];
function ThemePreview({ mode }: { mode: ThemePreference }) {
  const c = mode === "dark" ? darkColors : lightColors;
  return <View accessible={false} style={{ width: 67, height: 84, backgroundColor: c.background, borderRadius: 13, borderWidth: 1,
    borderColor: c.border, padding: 7, gap: 5, overflow: "hidden" }}>
    <View style={{ width: 19, height: 3, borderRadius: 2, backgroundColor: c.textMuted }} />
    <View style={{ height: 25, backgroundColor: c.hero, borderRadius: 6, padding: 5, gap: 3 }}>
      <View style={{ height: 3, width: 23, borderRadius: 2, backgroundColor: c.onHero }} /><View style={{ height: 3, width: 15, borderRadius: 2, backgroundColor: c.primary }} />
    </View>
    <View style={{ height: 12, borderRadius: 4, backgroundColor: c.surface }} /><View style={{ height: 12, borderRadius: 4, backgroundColor: c.surface }} />
    {mode === "system" && <View style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 25, backgroundColor: darkColors.surface, opacity: 0.82 }} />}
  </View>;
}
export default function AppearanceScreen() {
  const { colors: c, typography, mode } = useAppTheme();
  const { preference, setPreference, persistenceError } = useThemeStore();
  return <ScreenContainer>
    <View style={{ gap: 12, paddingTop: 8 }}><Eyebrow>MAKE IT YOURS</Eyebrow>
      <Text accessibilityRole="header" style={{ ...typography.title, color: c.textPrimary }}>Đúng không gian.{"\n"}Đúng cảm hứng.</Text>
      <Text style={{ ...typography.body, color: c.textMuted }}>Một chút thay đổi, để mỗi lần mở SQB đều thấy thật dễ chịu.</Text>
    </View>
    <View style={{ gap: 12 }}>
      {choices.map(choice => {
        const selected = choice.value === preference;
        return <Pressable key={choice.value} accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={choice.title}
          onPress={() => void setPreference(choice.value)} style={({ pressed }) => ({ padding: 17, borderRadius: 22, borderWidth: selected ? 1.5 : 1,
            borderColor: selected ? c.primaryDark : c.divider, backgroundColor: c.surface, opacity: pressed ? 0.8 : 1,
            flexDirection: "row", alignItems: "center", gap: 17 })}>
          <ThemePreview mode={choice.value} />
          <View style={{ flex: 1, gap: 8 }}>
            <Icon name={choice.icon} size={18} color={selected ? c.primaryDark : c.textMuted} />
            <Text style={{ fontSize: 16, letterSpacing: -0.3, fontWeight: "700", color: c.textPrimary }}>{choice.title}</Text>
            <Text style={{ fontSize: 12, lineHeight: 18, color: c.textMuted }}>{choice.description}</Text>
          </View>
          <View style={{ width: 23, height: 23, borderRadius: 12, backgroundColor: selected ? c.primary : c.surface,
            borderWidth: selected ? 0 : 1, borderColor: c.border, alignItems: "center", justifyContent: "center" }}>
            {selected && <Icon name="check" size={13} color={c.textOnPrimary} />}
          </View>
        </Pressable>;
      })}
    </View>
    <Text accessibilityLiveRegion="polite" style={{ fontSize: 11, color: c.textMuted, textAlign: "center" }}>Đang dùng giao diện {mode === "dark" ? "tối" : "sáng"} · Tự động lưu trên thiết bị</Text>
    <Feedback message={persistenceError} tone="error" />
    <AppCard style={{ backgroundColor: c.primarySoft, borderWidth: 0, flexDirection: "row", gap: 14 }}>
      <Icon name="leaf" color={c.primaryDark} size={24} /><View style={{ flex: 1, gap: 5 }}>
        <Text style={{ fontWeight: "600", fontSize: 13, color: c.textPrimary }}>Ít xao nhãng. Nhiều tập trung.</Text>
        <Text style={{ fontSize: 12, lineHeight: 19, color: c.textMuted }}>Màu dịu, chuyển động nhẹ và khoảng thở vừa đủ cho hành trình học tập của bạn.</Text>
      </View>
    </AppCard>
  </ScreenContainer>;
}
