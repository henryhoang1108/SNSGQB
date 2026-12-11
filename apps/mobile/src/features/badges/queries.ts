import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { retryCatalog } from "@/features/questionbank/queries";
import { useBlockState } from "@/features/relationships/block-state";
import { useRelationOwner } from "@/features/relationships/queries";
import { getBadge, getBadges, getMyBadges, getUserBadges } from "./service";

export const badgeKeys = {
  catalog: (owner: string | null) => ["badges", owner, "catalog"] as const,
  detail: (owner: string | null, id: number | null) => ["badges", owner, "detail", id] as const,
  mine: (owner: string | null) => ["badges", owner, "mine"] as const,
  user: (owner: string | null, id: number, revision: number) => ["badges", owner, "user", id, revision] as const,
};
const options = {
  retry: (count: number, error: Error) => !(error instanceof ApiError && error.status === 404) && retryCatalog(count, error),
  networkMode: "always",
} as const;

export function useBadgeCatalog() {
  const owner = useRelationOwner();
  return useQuery({ ...options, queryKey: badgeKeys.catalog(owner), enabled: !!owner,
    queryFn: ({ signal }) => getBadges(owner!, signal) });
}

export function useBadgeDetail(id: number | null) {
  const owner = useRelationOwner();
  return useQuery({ ...options, queryKey: badgeKeys.detail(owner, id), enabled: !!owner && id != null,
    queryFn: ({ signal }) => getBadge(owner!, id!, signal) });
}

export function useBadgeCollection(userId?: number) {
  const owner = useRelationOwner();
  const revision = useBlockState(state => userId == null ? 0 : state.revision);
  const blocked = useBlockState(state => userId != null && state.owner === owner && state.blocked[userId] === true);
  return useQuery({ ...options,
    queryKey: userId == null ? badgeKeys.mine(owner) : badgeKeys.user(owner, userId, revision),
    enabled: !!owner && !blocked,
    refetchOnMount: userId == null ? true : "always",
    queryFn: ({ signal }) => userId == null ? getMyBadges(owner!, signal) : getUserBadges(owner!, userId, signal),
  });
}
