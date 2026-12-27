import { useQuery } from "@tanstack/react-query";
import { Pressable, Text, View } from "react-native";
import { router, useIsFocused } from "expo-router";
import { canDisplayCachedRead } from "@/api/cache-access";
import { Icon, type IconName } from "@/components/design";
import { useNetworkStore } from "@/store/network.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { getCheckInStatus } from "@/features/game/check-in";
import { useLeaderboard } from "@/features/game/results";

type Tile = { key: string; icon: IconName; value: string; label: string; hint: string; tone: "flame" | "gold" | "primary" | "info"; route: Parameters<typeof router.push>[0] };

const compact = (value: number) => new Intl.NumberFormat("vi-VN", { notation: value >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value);

/** "Learning journey" grid: streak, semester rank, points and contributions; each tile opens the matching screen. */
export function ProfileHighlights({ owner, lecturer, points, proposed, badges }: {
  owner: string; lecturer: boolean; points?: number | null; proposed?: number | null; badges?: number | null;
}) {
  const { colors: c } = useAppTheme();
  const focused = useIsFocused();
  const offline = useNetworkStore(state => state.online) === false;
  // Same cache key as the home card and check-in screen.
  const status = useQuery({ queryKey: ["daily-check-in", owner] as const, queryFn: ({ signal }) => getCheckInStatus(owner, signal), enabled: focused && !offline && !lecturer, retry: false });
  const board = useLeaderboard(owner, "SEMESTER", null, null, !lecturer);
  const streak = canDisplayCachedRead(status.error) ? status.data?.current_streak : undefined;
  const rank = canDisplayCachedRead(board.error) ? board.data?.pages.find(page => page.my_rank != null)?.my_rank : undefined;

  // Lecturers have no check-in streak, rank or coins: they see their badges and the students' leaderboard.
  const tiles: Tile[] = lecturer ? [
    { key: "badges", icon: "medal", value: badges != null ? String(badges) : "–", label: "Huy hiệu", hint: "Bộ sưu tập", tone: "info", route: "/badges" },
    { key: "leaderboard", icon: "trophy", value: "Xem", label: "Bảng xếp hạng", hint: "Vinh danh sinh viên", tone: "gold", route: "/game/leaderboard" },
  ] : [
    { key: "streak", icon: "flame", value: streak != null ? String(streak) : "–", label: "Chuỗi ngày", hint: status.data?.has_checked_in_today ? "Đã điểm danh hôm nay" : "Điểm danh để giữ chuỗi", tone: "flame", route: "/game" },
    { key: "rank", icon: "trophy", value: rank?.rank != null ? "#" + rank.rank : "–", label: "Hạng học kỳ",
      hint: rank?.top_percent != null ? `Top ${Number(rank.top_percent.toFixed(1))}%` : "Xem bảng xếp hạng", tone: "gold", route: "/game/leaderboard" },
    { key: "points", icon: "sparkle", value: points != null ? compact(points) : "–", label: "Điểm tích lũy", hint: "Dùng ở Cửa hàng", tone: "primary", route: "/cosmetics/shop" },
    { key: "proposed", icon: "edit", value: proposed != null ? String(proposed) : "–", label: "Câu đã đề xuất", hint: "Xem đề xuất", tone: "info", route: "/question/submissions" },
  ];
  const tones = {
    flame: { bg: c.accentSoft, fg: c.warning }, gold: { bg: c.accentSoft, fg: c.accent },
    primary: { bg: c.primarySoft, fg: c.primaryDark }, info: { bg: c.surfaceMuted, fg: c.info },
  };

  return <View style={{ gap: 10 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Text accessibilityRole="header" style={{ flex: 1, color: c.textPrimary, fontSize: 17, fontWeight: "800", letterSpacing: -0.2 }}>{lecturer ? "Hành trình giảng dạy" : "Hành trình học tập"}</Text>
      {streak != null && streak > 0 && <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 26, borderRadius: 13, backgroundColor: c.accentSoft }}>
        <Icon name="flame" size={12} color={c.warning} /><Text style={{ color: c.warning, fontSize: 12, fontWeight: "800" }}>{streak} ngày liên tiếp</Text>
      </View>}
    </View>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
      {tiles.map(tile => {
        const tone = tones[tile.tone];
        return <Pressable key={tile.key} accessibilityRole="button" accessibilityLabel={`${tile.label}: ${tile.value}. ${tile.hint}`} onPress={() => router.push(tile.route)}
          style={({ pressed }) => ({ flexBasis: "47%", flexGrow: 1, padding: 14, gap: 10, borderRadius: 20, backgroundColor: c.surface,
            borderWidth: 1, borderColor: c.divider, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: tone.bg }}>
              <Icon name={tile.icon} size={19} color={tone.fg} />
            </View>
            <Icon name="chevron" size={14} color={c.textMuted} />
          </View>
          <View style={{ gap: 1 }}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: c.textPrimary, fontSize: 26, fontWeight: "800", letterSpacing: -0.6, fontVariant: ["tabular-nums"] }}>{tile.value}</Text>
            <Text numberOfLines={1} style={{ color: c.textPrimary, fontSize: 13, fontWeight: "700" }}>{tile.label}</Text>
            <Text numberOfLines={1} style={{ color: c.textMuted, fontSize: 11 }}>{tile.hint}</Text>
          </View>
        </Pressable>;
      })}
    </View>
  </View>;
}
