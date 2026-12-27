import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Brand, Icon } from "@/components/design";
import { AppButton, Avatar } from "@/components/ui";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { NotificationEntry } from "@/features/discovery/NotificationsScreen";
import { HomeHero } from "./HomeHero";

/**
 * Everything the user may want to reach from anywhere in the feed: search, notifications,
 * settings, the composer and the filter. The feed slides it away while scrolling down and
 * brings it back on the first scroll up.
 */
export function FeedTopBar() {
  const { colors: c } = useAppTheme();
  return <View style={{ paddingHorizontal: 14, paddingTop: 2, paddingBottom: 8, gap: 4, backgroundColor: c.background, borderBottomWidth: 0.5, borderBottomColor: c.divider }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Brand /><View style={{ flexDirection: "row", gap: 2 }}>
      <AppButton compact iconOnly icon="search" title="Tìm trong SQB" variant="ghost" onPress={() => router.push("/search")} /><NotificationEntry compact />
      <AppButton compact iconOnly icon="settings" title="Cài đặt" variant="ghost" onPress={() => router.push("/settings")} /></View>
    </View>
  </View>;
}


/** Scrolls with the feed (like Facebook): greeting card, shortcuts and the composer prompt. */
export function FeedHeader() {
  return <View style={{ gap: 14 }}>
    <HomeHero />
    <ComposerPrompt />
  </View>;
}

function ComposerPrompt() {
  const { colors: c } = useAppTheme();
  const user = useAuthStore(state => state.user);
  const firstName = user?.fullName?.trim().split(/\s+/).pop();
  return <Pressable accessibilityRole="button" accessibilityLabel="Soạn bài viết" onPress={() => router.push("/social/compose")}
    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 20, backgroundColor: c.surface, borderWidth: 0.5, borderColor: c.divider, opacity: pressed ? 0.8 : 1 })}>
    <Avatar uri={user?.avatarUrl} name={user?.fullName} size={38} />
    <View style={{ flex: 1, height: 38, justifyContent: "center", paddingHorizontal: 14, borderRadius: 19, backgroundColor: c.surfaceMuted }}>
      <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 14 }}>{firstName ? `Bạn đang nghĩ gì, ${firstName}?` : "Bạn đang nghĩ gì?"}</Text>
    </View>
    <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft }}>
      <Icon name="image" color={c.primaryDark} size={19} />
    </View>
  </Pressable>;
}
