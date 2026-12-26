import { Pressable, Text, View } from "react-native";
import { AppCard, Feedback, ScreenContainer } from "@/components/ui";
import { Icon } from "@/components/design";
import type { IconName } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { softSurface } from "@/theme/surfaces";
import { dataSaverActive, useDataSaverStore, type DataSaverMode } from "@/store/data-saver.store";
import { useNetworkStore } from "@/store/network.store";

const choices: { value: DataSaverMode; title: string; description: string; icon: IconName }[] = [
  { value: "off", title: "Tắt", description: "Tự tải ảnh và ảnh xem trước video như bình thường", icon: "image" },
  { value: "cellular", title: "Khi dùng dữ liệu di động", description: "Chỉ tiết kiệm khi dùng 4G/5G, Wi-Fi vẫn tải bình thường", icon: "globe" },
  { value: "always", title: "Luôn bật", description: "Tiết kiệm cả khi dùng Wi-Fi", icon: "leaf" },
];
const effects = [
  "Ảnh trong bài viết và bình luận chỉ tải khi bạn chạm vào",
  "Ảnh xem trước video không tự tải; video vẫn chỉ phát khi bạn bấm Phát",
  "Bảng tin tải thêm bài muộn hơn, khi bạn cuộn gần tới cuối",
];
export default function DataSaverScreen() {
  const { colors: c, typography, isDark } = useAppTheme();
  const { mode, setMode, error } = useDataSaverStore();
  const cellular = useNetworkStore(state => state.cellular);
  const active = dataSaverActive(mode, cellular);
  return <ScreenContainer>
    <View style={{ gap: 6, paddingTop: 8 }}>
      <Text accessibilityRole="header" style={{ ...typography.title, color: c.textPrimary }}>Tiết kiệm dữ liệu</Text>
      <Text style={{ color: c.textMuted, fontSize: 14, lineHeight: 20 }}>Giảm dung lượng mạng app dùng bằng cách chỉ tải ảnh khi bạn cần xem.</Text>
    </View>
    <View style={{ gap: 12 }}>
      {choices.map(choice => {
        const selected = choice.value === mode;
        return <Pressable key={choice.value} accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={choice.title}
          onPress={() => void setMode(choice.value)} style={({ pressed }) => ({ ...softSurface(c, isDark), padding: 16, borderRadius: 22, borderWidth: selected ? 1.5 : 1,
            borderColor: selected ? c.primaryDark : c.divider, backgroundColor: c.surface, opacity: pressed ? 0.8 : 1, flexDirection: "row", alignItems: "center", gap: 14 })}>
          <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: selected ? c.primarySoft : c.surfaceMuted, alignItems: "center", justifyContent: "center" }}>
            <Icon name={choice.icon} size={19} color={selected ? c.primaryDark : c.textMuted} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: c.textPrimary }}>{choice.title}</Text>
            <Text style={{ fontSize: 12, lineHeight: 17, color: c.textMuted }}>{choice.description}</Text>
          </View>
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: selected ? c.primary : c.surface, borderWidth: selected ? 0 : 1, borderColor: c.border, alignItems: "center", justifyContent: "center" }}>
            {selected && <Icon name="check" size={12} color={c.textOnPrimary} />}
          </View>
        </Pressable>;
      })}
    </View>
    <AppCard style={{ gap: 10, padding: 16 }}>
      <Text style={{ color: c.textPrimary, fontSize: 14, fontWeight: "700" }}>Khi tiết kiệm dữ liệu</Text>
      {effects.map(text => <View key={text} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
        <Icon name="check" size={14} color={c.success} /><Text style={{ flex: 1, color: c.textSecondary, fontSize: 13, lineHeight: 19 }}>{text}</Text>
      </View>)}
    </AppCard>
    <Text accessibilityLiveRegion="polite" style={{ fontSize: 12, color: c.textMuted, textAlign: "center" }}>
      {active ? "Đang tiết kiệm dữ liệu" : mode === "cellular" ? "Đang dùng Wi-Fi · tải bình thường" : "Đang tải bình thường"} · Lưu trên thiết bị này</Text>
    <Feedback message={error} tone="error" />
  </ScreenContainer>;
}
