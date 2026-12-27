import { showToast } from "@/components/Toast";
import { skipToken, useInfiniteQuery, useMutation, useQuery, type InfiniteData } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { retryCatalog } from "@/features/questionbank/queries";
import { findCommentParent, getComments, getNewFeedCount, getPost, getPostCollection, getSocialFeed, writeSocial, type PostCollection, type SocialAction } from "./service";
import { nextCursor, type Comment, type PostPage, type CommentTarget, type CommentSort, type ReactionTarget, type ReactionResponse } from "./model";
import { useNetworkStore } from "@/store/network.store";
import { useIsFocused } from "expo-router";
import { useForeground } from "@/hooks/useForeground";
const commentKeys = (owner: string | null, target: CommentTarget) => ["social", owner, "comments", target.type, target.id] as const;
export const socialKeys = { reactions: (owner: string | null, target: ReactionTarget) => ["social", owner, "reactions", target.type, target.id] as const, collections: (owner: string | null) => ["social", owner, "collections"] as const,
  collection: (owner: string | null, collection: PostCollection) => ["social", owner, "collections", collection] as const,
  feed: (owner: string | null) => ["social", owner, "feed"] as const,
  post: (owner: string | null, id: number | null) => ["social", owner, "post", id] as const,
  comments: (owner: string | null, target: CommentTarget, parent?: number, sort: CommentSort = "newest") => [...commentKeys(owner, target), parent ?? null, sort] as const };
export function useSocialOwner() { useAuthStore(s => s.user); useAuthStore(s => s.hydrated); return questionBankScope(); }
export function useSocialFeed() {
  const owner = useSocialOwner();
  return useInfiniteQuery({ queryKey: socialKeys.feed(owner), enabled: !!owner, initialPageParam: undefined as number | undefined,
    queryFn: async ({ pageParam, signal }) => {
      const checkedAt = Date.now();
      return { ...await getSocialFeed(owner!, pageParam, signal), checkedAt };
    }, getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors),
    retry: retryCatalog, staleTime: 30_000, networkMode: "always" });
}
export function useNewFeedCount(since: number) {
  const owner = useSocialOwner();
  const focused = useIsFocused();
  const foreground = useForeground();
  const online = useNetworkStore(s => s.online);
  const enabled = !!owner && focused && foreground && online === true;
  return useQuery({ queryKey: ["social", owner, "new-feed-count", since], enabled,
    queryFn: ({ signal }) => getNewFeedCount(owner!, since, signal), retry: retryCatalog,
    refetchInterval: enabled ? 30_000 : false, refetchIntervalInBackground: false });
}
export function usePost(id: number | null, enabled = true) {
  const owner = useSocialOwner();
  return useQuery({ queryKey: socialKeys.post(owner, id), enabled: enabled && !!owner && id != null,
    queryFn: ({ signal }) => getPost(owner!, id!, signal), retry: retryCatalog, staleTime: 30_000, networkMode: "always" });
}
/** Warms the cache for posts the feed is about to show; posts already cached and fresh are skipped. */
export function prefetchPosts(ids: number[]) {
  const owner = questionBankScope();
  if (!owner) return;
  for (const id of new Set(ids)) void queryClient.prefetchQuery({ queryKey: socialKeys.post(owner, id), queryFn: ({ signal }) => getPost(owner, id, signal), staleTime: 30_000 });
}
export function usePostCollection(collection: PostCollection, enabled = true) {
  const owner = useSocialOwner(); const focused = useIsFocused(); const online = useNetworkStore(state => state.online);
  return useInfiniteQuery({ queryKey: socialKeys.collection(owner, collection), enabled: !!owner && enabled && focused && online !== false,
    initialPageParam: undefined as number | undefined, queryFn: ({ pageParam, signal }) => getPostCollection(owner!, collection, pageParam, signal),
    getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors), retry: retryCatalog, staleTime: 0, networkMode: "always" });
}
export function useComments(target: CommentTarget, parent?: number, sort: CommentSort = "newest", verifiedParent?: Comment, enabled = true) {
  const owner = useSocialOwner();
  return useInfiniteQuery({ queryKey: socialKeys.comments(owner, target, parent, sort), enabled: enabled && !!owner,
    initialPageParam: undefined as number | undefined, queryFn: ({ pageParam, signal }) => getComments(owner!, target, parent, pageParam, signal, sort, verifiedParent),
    getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors), retry: retryCatalog, staleTime: 20_000, networkMode: "always" });
}
export function useLinkedCommentParent(owner: string, target: CommentTarget, parentId?: number) {
  return useQuery({
    queryKey: [...commentKeys(owner, target), "linked-parent", parentId],
    enabled: parentId != null,
    queryFn: ({ signal }) => findCommentParent(owner, target, parentId!, signal),
    retry: retryCatalog,
  });
}
export function resetCommentSort(owner: string, target: CommentTarget, parent: number | undefined, sort: CommentSort) {
  return queryClient.resetQueries({ queryKey: socialKeys.comments(owner, target, parent, sort), exact: true });
}
function invalidateCommentTarget(owner: string, target: CommentTarget) {
  if (owner !== questionBankScope()) return;
  if (target.type === "POST") return invalidateSocial(owner, target.id);
  return queryClient.invalidateQueries({ queryKey: commentKeys(owner, target) });
}
export async function invalidateSocial(owner: string, postId?: number, deleted = false) {
  if (owner !== questionBankScope()) return;
  if (postId != null && deleted) queryClient.removeQueries({ queryKey: socialKeys.post(owner, postId), exact: true });
  if (deleted && postId != null) queryClient.setQueriesData<InfiniteData<PostPage>>(
    { queryKey: socialKeys.collections(owner) }, data => data ? { ...data, pages: data.pages.map(page => ({ ...page, items: page.items?.filter(post => post.post_id !== postId) })) } : data);
  await Promise.all([queryClient.invalidateQueries({ queryKey: socialKeys.feed(owner) }), queryClient.invalidateQueries({ queryKey: socialKeys.collections(owner) }),
    ...(postId == null ? [] : [queryClient.invalidateQueries({ queryKey: commentKeys(owner, { type: "POST", id: postId }) }),
      ...(!deleted ? [queryClient.invalidateQueries({ queryKey: socialKeys.post(owner, postId), exact: true })] : [])])]);
}
export function useReactionState(owner: string | null, target: ReactionTarget) {
  return useQuery<ReactionResponse>({ queryKey: socialKeys.reactions(owner, target), queryFn: skipToken }).data;
}
export function recordReaction(owner: string, target: ReactionTarget, data: ReactionResponse) {
  queryClient.setQueryData<ReactionResponse>(socialKeys.reactions(owner, target), previous => ({
    ...previous,
    ...(data.my_reaction !== undefined ? { my_reaction: data.my_reaction } : {}),
    ...(data.total_count != null ? { total_count: data.total_count } : {}),
    ...(data.reaction_counts != null ? { reaction_counts: data.reaction_counts } : {}),
  }));
  if (target.type !== "POST") return;
  queryClient.setQueryData(socialKeys.post(owner, target.id), (previous: import("./model").Post | undefined) => previous ? {
    ...previous,
    ...(data.my_reaction !== undefined ? { my_reaction: data.my_reaction, reacted_by_me: data.my_reaction !== null } : {}),
    ...(data.total_count != null ? { react_count: data.total_count } : {}),
    ...(data.reaction_counts != null ? { reaction_counts: data.reaction_counts } : {}),
  } : previous);
  void invalidateSocial(owner, target.id);
}
const socialToasts: Partial<Record<SocialAction["kind"], string>> = {
  createPost: "Đã đăng bài viết", updatePost: "Đã lưu bài viết", deletePost: "Đã xóa bài viết", lecturerNote: "Đã lưu ghi chú",
  updateComment: "Đã sửa bình luận", deleteComment: "Đã xóa bình luận",
};
export function recordSocialSuccess(result: Awaited<ReturnType<typeof writeSocial>>, v: { owner: string; action: SocialAction }) {
      if (v.owner !== questionBankScope()) return;
      const toast = socialToasts[v.action.kind]; if (toast) showToast(toast);
      if (v.action.kind === "reaction") {
        if (result.kind === "reaction") recordReaction(v.owner, v.action.target, result.data);
        return;
      }
      if ("target" in v.action) { void invalidateCommentTarget(v.owner, v.action.target); return; }
      const id = v.action.kind === "createPost" ? result.kind === "createPost" ? result.data.post_id ?? undefined : undefined : v.action.postId;
      void invalidateSocial(v.owner, id, v.action.kind === "deletePost");
}
export function useSocialWrite() {
  return useMutation({ retry: false, networkMode: "always", mutationFn: (v: { owner: string; action: SocialAction }) => writeSocial(v.owner, v.action),
    onSuccess: recordSocialSuccess,
    onError: (error, v) => { if (error instanceof ApiError && [403, 404, 409].includes(error.status)) {
      if (v.action.kind === "reaction") {
        if (v.action.target.type === "POST") void invalidateSocial(v.owner, v.action.target.id);
      } else if ("target" in v.action) void invalidateCommentTarget(v.owner, v.action.target);
      else void invalidateSocial(v.owner, "postId" in v.action ? v.action.postId : undefined);
    } },
  });
}
