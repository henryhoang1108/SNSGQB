import { useQuery } from "@tanstack/react-query";
import { Pressable, Text, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { canDisplayCachedRead } from "@/api/cache-access";
import { Icon, type IconName } from "@/components/design";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { getCheckInStatus } from "@/features/game/check-in";
import { useErrorReportCounts } from "@/features/game/error-reports";
import { useLeaderboard } from "@/features/game/results";

type Row = { key: string; icon: IconName; label: string; value: string; flame?: boolean; tone: "flame" | "gold" | "primary" | "info"; route: Parameters<typeof router.push>[0] };

const compact = (value: number) => new Intl.NumberFormat("vi-VN", { notation: value >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value);

/** "Learning journey" list: icon on the left, title next, value/streak on the far right; tapping opens that section. */
export function ProfileHighlights({ owner, lecturer, points, proposed, badges }: {
  owner: string; lecturer: boolean; points?: number | null; proposed?: number | null; badges?: number | null;
}) {
  const { colors: c } = useAppTheme();
  const focused = useIsFocused();
  const offline = useNetworkStore(state => state.online) === false;
  // Same cache key as the home card and check-in screen.
  const status = useQuery({ queryKey: ["daily-check-in", owner] as const, queryFn: ({ signal }) => getCheckInStatus(owner, signal), enabled: focused && !offline && !lecturer, retry: false });
  const board = useLeaderboard(owner, "SEMESTER", null, null, !lecturer);
  const errorCounts = useErrorReportCounts(lecturer && focused && !offline);
  const streak = canDisplayCachedRead(status.error) ? status.data?.current_streak : undefined;
  const rank = canDisplayCachedRead(board.error) ? board.data?.pages.find(page => page.my_rank != null)?.my_rank : undefined;
  const pendingReports = canDisplayCachedRead(errorCounts.error) ? errorCounts.data?.pending : undefined;

  // Lecturers have no check-in streak, rank or coins: they see error-report reviews, the students' leaderboard, and their badges.
  const rows: Row[] = lecturer ? [
    { key: "error-reports", icon: "warning", label: "Xét duyệt báo lỗi", value: pendingReports != null ? (pendingReports > 0 ? `${pendingReports} chờ` : "0") : "Xem", tone: pendingReports ? "flame" : "info", route: "/game/error-reports" },
    { key: "leaderboard", icon: "trophy", label: "Bảng xếp hạng", value: "Xem", tone: "gold", route: "/game/leaderboard" },
    { key: "badges", icon: "medal", label: "Huy hiệu", value: badges != null ? String(badges) : "–", tone: "info", route: "/badges" },
  ] : [
    { key: "streak", icon: "flame", label: "Chuỗi", value: streak != null ? String(streak) : "–", flame: streak != null, tone: "flame", route: "/game" },
    { key: "rank", icon: "trophy", label: "Bảng xếp hạng", value: rank?.rank != null ? `#${rank.rank}` : "–", tone: "gold", route: "/game/leaderboard" },
    { key: "badges", icon: "medal", label: "Huy hiệu", value: badges != null ? String(badges) : "–", tone: "gold", route: "/badges" },
    { key: "points", icon: "sparkle", label: "Điểm tích lũy", value: points != null ? compact(points) : "–", tone: "primary", route: "/cosmetics/shop" },
    { key: "proposed", icon: "edit", label: "Đề xuất", value: proposed != null ? String(proposed) : "–", tone: "info", route: "/question/submissions" },
  ];
  const tones = {
    flame: { bg: c.accentSoft, fg: c.warning }, gold: { bg: c.accentSoft, fg: c.accent },
    primary: { bg: c.primarySoft, fg: c.primaryDark }, info: { bg: c.surfaceMuted, fg: c.info },
  };

  return <View style={{ gap: 10 }}>
    <Text accessibilityRole="header" style={{ color: c.textPrimary, fontSize: 17, fontWeight: "800", letterSpacing: -0.2 }}>{lecturer ? "Hành trình giảng dạy" : "Hành trình học tập"}</Text>
    <View style={{ borderRadius: 20, backgroundColor: c.surface, borderWidth: 1, borderColor: c.divider, overflow: "hidden" }}>
      {rows.map((row, index) => {
        const tone = tones[row.tone];
        return <Pressable key={row.key} accessibilityRole="button" accessibilityLabel={`${row.label}: ${row.value}`} onPress={() => router.push(row.route)}
          style={({ pressed }) => ({
            flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12,
            backgroundColor: pressed ? c.surfaceMuted : "transparent",
            ...(index > 0 ? { borderTopWidth: 0.5, borderTopColor: c.divider } : {}),
          })}>
          <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: tone.bg }}>
            <Icon name={row.icon} size={18} color={tone.fg} />
          </View>
          <Text numberOfLines={1} style={{ flex: 1, color: c.textPrimary, fontSize: 15, fontWeight: "600" }}>{row.label}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Text numberOfLines={1} style={{ color: row.flame ? c.warning : c.textPrimary, fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{row.value}</Text>
            {row.flame && <Icon name="flame" size={16} color={c.warning} />}
            <Icon name="chevron" size={14} color={c.textMuted} />
          </View>
        </Pressable>;
      })}
    </View>
  </View>;
}
