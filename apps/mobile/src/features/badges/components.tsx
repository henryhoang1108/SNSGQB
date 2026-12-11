import { useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { AppCard } from "@/components/ui";
import { Icon } from "@/components/design";
import { ApiError } from "@/api/client";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDate } from "@/utils/date-time";
import { type Badge, type EarnedBadge, recentBadges, tierLabels } from "./model";
import { useBadgeCollection } from "./queries";

export function badgeCollectionRoute(userId?: number) {
  return userId == null ? "/badges" as const : { pathname: "/badges" as const, params: { userId: String(userId) } };
}

export function badgeDetailRoute(id: number, userId?: number) {
  return { pathname: "/badges/detail" as const, params: { badgeId: String(id), ...(userId == null ? {} : { userId: String(userId) }) } };
}

export function BadgeImage({ url, size = 44 }: { url?: string | null; size?: number }) {
  const { colors } = useAppTheme();
  const [failed, setFailed] = useState<string>();
  const uri = url?.trim();
  return <View accessible={false} style={{ width: size, height: size, borderRadius: size / 4, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
    {uri && /^https?:\/\//i.test(uri) && uri !== failed
      ? <Image source={{ uri }} resizeMode="contain" onError={() => setFailed(uri)} style={{ width: "100%", height: "100%" }} />
      : <Icon name="medal" color={colors.accent} size={size * 0.54} />}
  </View>;
}

export function BadgeStatus({ active, owned }: { active: boolean; owned?: boolean }) {
  const { colors, typography } = useAppTheme();
  if (owned == null && active) return null;
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
    {owned != null && <Text style={{ ...typography.caption, color: owned ? colors.primaryDark : colors.textMuted, backgroundColor: owned ? colors.primarySoft : colors.surfaceMuted, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 }}>{owned ? "Đã đạt" : "Chưa đạt"}</Text>}
    {!active && <Text style={{ ...typography.caption, color: colors.textMuted, backgroundColor: colors.surfaceMuted, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 }}>Ngừng trao</Text>}
  </View>;
}

export function BadgeRow({ badge, userId, owned, compact = false }: { badge: Badge | EarnedBadge; userId?: number; owned?: boolean; compact?: boolean }) {
  const { colors, typography } = useAppTheme();
  const earned = "earned_at" in badge ? formatDate(badge.earned_at) : null;
  return <Pressable accessibilityRole="button" onPress={() => router.push(badgeDetailRoute(badge.badge_id, userId))}
    style={({ pressed }) => ({ minHeight: 48, paddingVertical: compact ? 5 : 9, flexDirection: "row", alignItems: "center", gap: 10, opacity: pressed ? 0.65 : 1 })}>
    <BadgeImage key={badge.icon_url} url={badge.icon_url} size={compact ? 34 : 44} />
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={{ ...typography.body, fontWeight: "600", color: colors.textPrimary }}>{badge.name}</Text>
      <Text style={{ ...typography.caption, color: colors.textMuted }}>{tierLabels[badge.badge_tier]}{earned ? ` · Đạt ngày ${earned}` : ""}</Text>
      <BadgeStatus active={badge.active} owned={owned} />
    </View>
    <Icon name="chevron" color={colors.textMuted} size={16} />
  </Pressable>;
}

export function BadgeLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors, typography } = useAppTheme();
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1, opacity: pressed ? 0.65 : 1 })}>
    <Text style={{ ...typography.body, color: colors.primaryDark, fontWeight: "600", flexShrink: 1 }}>{label}</Text>
    <Icon name="chevron" size={14} color={colors.primaryDark} />
  </Pressable>;
}

export function badgeAccessDenied(error: unknown) {
  return error instanceof ApiError && [401, 403, 404].includes(error.status);
}

export function BadgePreview({ userId }: { userId?: number }) {
  const query = useBadgeCollection(userId);
  const { colors, typography } = useAppTheme();
  const loading = query.isPending || (userId != null && query.isFetching);
  const rows = query.isSuccess && !loading ? recentBadges(query.data).slice(0, 3) : [];
  const denied = userId != null && badgeAccessDenied(query.error);
  return <AppCard style={{ paddingVertical: 8, gap: 4 }}>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", columnGap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
        <Icon name="medal" size={20} color={colors.accent} />
        <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>Huy hiệu</Text>
      </View>
      {rows.length > 0 && <BadgeLink label="Xem tất cả" onPress={() => router.push(badgeCollectionRoute(userId))} />}
    </View>
    {loading && <ActivityIndicator accessibilityLabel="Đang tải huy hiệu" color={colors.primaryDark} style={{ alignSelf: "flex-start", paddingVertical: 8 }} />}
    {!loading && query.isError && <Text accessibilityRole="alert" style={{ color: colors.textMuted }}>{denied ? "Không thể xem huy hiệu của người dùng này." : "Chưa tải được huy hiệu."}</Text>}
    {!loading && query.isError && !denied && <BadgeLink label="Thử lại" onPress={() => void query.refetch()} />}
    {!loading && query.isSuccess && rows.length === 0 && <>
      <Text style={{ color: colors.textMuted }}>{userId == null ? "Bạn chưa đạt huy hiệu nào." : "Người dùng này chưa đạt huy hiệu nào."}</Text>
      {userId == null && <BadgeLink label="Khám phá huy hiệu" onPress={() => router.push("/badges/catalog")} />}
    </>}
    {rows.map(row => <BadgeRow key={row.badge_id} badge={row} userId={userId} compact />)}
  </AppCard>;
}
