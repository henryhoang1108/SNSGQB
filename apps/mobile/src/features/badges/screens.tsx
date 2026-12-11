import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { AppButton, AppCard, EmptyState, ErrorState, LoadingState, ScreenContainer } from "@/components/ui";
import { routeId } from "@/features/questionbank/model";
import { useBlockState } from "@/features/relationships/block-state";
import { useRelationOwner } from "@/features/relationships/queries";
import { assertNotBlocked, getPublicUser } from "@/features/relationships/service";
import { useAuthStore } from "@/store/auth.store";
import { useAppTheme } from "@/theme/useAppTheme";
import { formatDate } from "@/utils/date-time";
import { BadgeImage, BadgeRow, BadgeStatus, badgeAccessDenied } from "./components";
import { badgeCriteria, badgeOwnership, recentBadges, tierLabels } from "./model";
import { badgeKeys, useBadgeCatalog, useBadgeCollection, useBadgeDetail } from "./queries";

function PublicBadgeAccess({ userId, children }: { userId: number; children: ReactNode }) {
  const owner = useRelationOwner();
  const revision = useBlockState(state => state.revision);
  const blocked = useBlockState(state => state.owner === owner && state.blocked[userId] === true);
  const access = useQuery({
    queryKey: [...badgeKeys.user(owner, userId, revision), "access"],
    enabled: !!owner && !blocked, networkMode: "always", retry: false, refetchOnMount: "always",
    queryFn: async ({ signal }) => {
      await assertNotBlocked(owner!, userId, signal);
      await getPublicUser(owner!, userId, signal);
      return true;
    },
  });
  if (blocked || badgeAccessDenied(access.error)) {
    return <ScreenContainer><EmptyState title="Không thể xem huy hiệu của người dùng này" /></ScreenContainer>;
  }
  if (access.isPending || access.isFetching) return <ScreenContainer><LoadingState message="Đang xác minh quyền xem…" /></ScreenContainer>;
  if (access.isError) return <ScreenContainer><ErrorState message="Chưa xác minh được quyền xem huy hiệu." onRetry={() => void access.refetch()} /></ScreenContainer>;
  return children;
}

function useBadgeViewer() {
  const { userId } = useLocalSearchParams<{ userId?: string | string[] }>();
  const viewer = useAuthStore(state => state.user?.userId);
  const id = routeId(userId);
  return { invalid: userId != null && id == null, userId: id === viewer ? undefined : id ?? undefined };
}

function Collection({ userId }: { userId?: number }) {
  const query = useBadgeCollection(userId);
  const loading = query.isPending || (userId != null && query.isFetching);
  return <ScreenContainer>
    {loading && <LoadingState message="Đang tải bộ sưu tập…" />}
    {!loading && query.isError && (userId != null && badgeAccessDenied(query.error)
      ? <EmptyState title="Không thể xem huy hiệu của người dùng này" />
      : <ErrorState message="Chưa tải được bộ sưu tập huy hiệu." onRetry={() => void query.refetch()} />)}
    {!loading && query.isSuccess && (query.data.length > 0
      ? <AppCard>{recentBadges(query.data).map(badge => <BadgeRow key={badge.badge_id} badge={badge} userId={userId} />)}</AppCard>
      : <EmptyState title={userId == null ? "Bạn chưa đạt huy hiệu nào" : "Người dùng này chưa đạt huy hiệu nào"} />)}
    {userId == null && <AppButton title="Khám phá huy hiệu" icon="medal" variant="secondary" onPress={() => router.push("/badges/catalog")} />}
  </ScreenContainer>;
}

export function BadgeCollectionScreen() {
  const { invalid, userId } = useBadgeViewer();
  if (invalid) return <ScreenContainer><EmptyState title="Không tìm thấy người dùng" /></ScreenContainer>;
  if (userId == null) return <Collection />;
  return <><Stack.Screen options={{ title: "Bộ sưu tập huy hiệu" }} />
    <PublicBadgeAccess userId={userId}><Collection userId={userId} /></PublicBadgeAccess></>;
}

export function BadgeCatalogScreen() {
  const catalog = useBadgeCatalog();
  const mine = useBadgeCollection();
  const { colors, typography } = useAppTheme();
  const owned = mine.isSuccess ? mine.data : undefined;
  return <ScreenContainer>
    {catalog.isPending && <LoadingState message="Đang tải danh mục huy hiệu…" />}
    {catalog.isError && <ErrorState message="Chưa tải được danh mục huy hiệu." onRetry={() => void catalog.refetch()} />}
    {catalog.isSuccess && (catalog.data.length === 0 ? <EmptyState title="Danh mục chưa có huy hiệu" /> : <>
      {mine.isError && <ErrorState message="Chưa xác định được huy hiệu bạn đã đạt." onRetry={() => void mine.refetch()} />}
      {[true, false].map(active => {
        const group = catalog.data.filter(row => row.active === active);
        if (!group.length) return null;
        return <View key={String(active)} style={{ gap: 8 }}>
          <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>{active ? "Đang trao" : "Ngừng trao"}</Text>
          <AppCard>{group.map(badge => <BadgeRow key={badge.badge_id} badge={badge} owned={badgeOwnership(owned, badge.badge_id)} />)}</AppCard>
        </View>;
      })}
    </>)}
  </ScreenContainer>;
}

function Detail({ id, userId }: { id: number; userId?: number }) {
  const detail = useBadgeDetail(id);
  const collection = useBadgeCollection(userId);
  const { colors, typography } = useAppTheme();
  const rows = collection.isSuccess && (userId == null || !collection.isFetching) ? collection.data : undefined;
  const earned = rows?.find(row => row.badge_id === id);
  const earnedDate = formatDate(earned?.earned_at);
  if (detail.isPending) return <ScreenContainer><LoadingState message="Đang tải huy hiệu…" /></ScreenContainer>;
  if (detail.isError) {
    const missing = detail.error instanceof ApiError && (detail.error.status === 404 || detail.error.code === "3016" || detail.error.code === "BADGE_NOT_FOUND");
    return <ScreenContainer>{missing ? <EmptyState title="Không tìm thấy huy hiệu" />
      : <ErrorState message="Chưa tải được chi tiết huy hiệu." onRetry={() => void detail.refetch()} />}</ScreenContainer>;
  }
  const badge = detail.data;
  const conditions = badgeCriteria(badge);
  return <ScreenContainer>
    <AppCard style={{ alignItems: "center", paddingVertical: 20 }}>
      <BadgeImage key={badge.icon_url} url={badge.icon_url} size={86} />
      <Text accessibilityRole="header" style={{ ...typography.heading, color: colors.textPrimary, textAlign: "center" }}>{badge.name}</Text>
      <Text style={{ ...typography.body, color: colors.textMuted }}>Cấp {tierLabels[badge.badge_tier]}</Text>
      <BadgeStatus active={badge.active} owned={userId == null ? badgeOwnership(rows, id) : earned ? true : undefined} />
      {badge.active && <Text style={{ ...typography.caption, color: colors.textMuted }}>Đang trao</Text>}
      {earnedDate && <Text style={{ ...typography.body, color: colors.textPrimary }}>Đạt ngày {earnedDate}</Text>}
    </AppCard>
    {collection.isError && (userId == null || !badgeAccessDenied(collection.error)) && <ErrorState message="Chưa xác định được trạng thái sở hữu." onRetry={() => void collection.refetch()} />}
    {(!!badge.description || conditions.length > 0 || badge.total_earned_users != null) && <AppCard>
      {badge.description ? <Text style={{ ...typography.body, color: colors.textPrimary }}>{badge.description}</Text> : null}
      {conditions.length > 0 && <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={{ ...typography.subheading, color: colors.textPrimary }}>Điều kiện nhận huy hiệu</Text>
        {conditions.map((line, index) => <Text key={index} style={{ ...typography.body, color: colors.textPrimary }}>{line}</Text>)}
      </View>}
      {badge.total_earned_users != null && <Text style={{ ...typography.body, color: colors.textMuted }}>{badge.total_earned_users.toLocaleString("vi-VN")} người đã đạt</Text>}
    </AppCard>}
  </ScreenContainer>;
}

export function BadgeDetailScreen() {
  const { badgeId } = useLocalSearchParams<{ badgeId?: string | string[] }>();
  const id = routeId(badgeId);
  const { invalid, userId } = useBadgeViewer();
  if (id == null || invalid) return <ScreenContainer><EmptyState title="Không tìm thấy huy hiệu" /></ScreenContainer>;
  return userId == null ? <Detail id={id} /> : <PublicBadgeAccess userId={userId}><Detail id={id} userId={userId} /></PublicBadgeAccess>;
}
