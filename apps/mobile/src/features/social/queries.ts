import { useInfiniteQuery, useMutation, useQuery, type InfiniteData } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import { queryClient } from "@/api/query-client";
import { useAuthStore } from "@/store/auth.store";
import { DEMO_MODE } from "@/demo";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { retryCatalog } from "@/features/questionbank/queries";
import { getComments, getPost, getPostCollection, getSocialFeed, writeSocial, type PostCollection, type SocialAction } from "./service";
import { nextCursor, type PostPage } from "./model";
import { useNetworkStore } from "@/store/network.store";
import { useIsFocused } from "expo-router";
export const socialKeys = { collections: (owner: string | null) => ["social", owner, "collections"] as const,
  collection: (owner: string | null, collection: PostCollection) => ["social", owner, "collections", collection] as const,
  feed: (owner: string | null) => ["social", owner, "feed"] as const,
  post: (owner: string | null, id: number | null) => ["social", owner, "post", id] as const,
  comments: (owner: string | null, id: number | null, parent?: number) => ["social", owner, "comments", id, parent ?? null] as const };
export function useSocialOwner() { useAuthStore(s => s.user); useAuthStore(s => s.hydrated); return questionBankScope(); }
export function useSocialFeed() {
  const owner = useSocialOwner();
  return useInfiniteQuery({ queryKey: socialKeys.feed(owner), enabled: !!owner && !DEMO_MODE, initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam, signal }) => getSocialFeed(owner!, pageParam, signal), getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors),
    retry: retryCatalog, staleTime: 30_000, networkMode: "always" });
}
export function usePost(id: number | null) {
  const owner = useSocialOwner();
  return useQuery({ queryKey: socialKeys.post(owner, id), enabled: !!owner && id != null && !DEMO_MODE,
    queryFn: ({ signal }) => getPost(owner!, id!, signal), retry: retryCatalog, staleTime: 30_000, networkMode: "always" });
}
export function usePostCollection(collection: PostCollection, enabled = true) {
  const owner = useSocialOwner(); const focused = useIsFocused(); const online = useNetworkStore(state => state.online);
  return useInfiniteQuery({ queryKey: socialKeys.collection(owner, collection), enabled: !!owner && enabled && focused && online !== false && !DEMO_MODE,
    initialPageParam: undefined as number | undefined, queryFn: ({ pageParam, signal }) => getPostCollection(owner!, collection, pageParam, signal),
    getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors), retry: retryCatalog, staleTime: 0, networkMode: "always" });
}
export function useComments(postId: number | null, parent?: number) {
  const owner = useSocialOwner();
  return useInfiniteQuery({ queryKey: socialKeys.comments(owner, postId, parent), enabled: !!owner && postId != null && !DEMO_MODE,
    initialPageParam: undefined as number | undefined, queryFn: ({ pageParam, signal }) => getComments(owner!, postId!, parent, pageParam, signal),
    getNextPageParam: (last, _pages, previous, cursors) => nextCursor(last, previous, cursors), retry: retryCatalog, staleTime: 20_000, networkMode: "always" });
}
export async function invalidateSocial(owner: string, postId?: number, deleted = false) {
  if (owner !== questionBankScope()) return;
  if (postId != null && deleted) queryClient.removeQueries({ queryKey: socialKeys.post(owner, postId), exact: true });
  if (deleted && postId != null) queryClient.setQueriesData<InfiniteData<PostPage>>(
    { queryKey: socialKeys.collections(owner) }, data => data ? { ...data, pages: data.pages.map(page => ({ ...page, items: page.items?.filter(post => post.post_id !== postId) })) } : data);
  await Promise.all([queryClient.invalidateQueries({ queryKey: socialKeys.feed(owner) }), queryClient.invalidateQueries({ queryKey: socialKeys.collections(owner) }),
    ...(postId == null ? [] : [queryClient.invalidateQueries({ queryKey: ["social", owner, "comments", postId] }),
      ...(!deleted ? [queryClient.invalidateQueries({ queryKey: socialKeys.post(owner, postId), exact: true })] : [])])]);
}
export function recordSocialSuccess(result: Awaited<ReturnType<typeof writeSocial>>, v: { owner: string; action: SocialAction }) {
      if (v.owner !== questionBankScope()) return;
      const id = v.action.kind === "createPost" ? result.kind === "createPost" ? result.data.post_id ?? undefined : undefined : v.action.postId;
      if (v.action.kind === "reaction" && result.kind === "reaction") queryClient.setQueryData(socialKeys.post(v.owner, v.action.postId), (previous: import("./model").Post | undefined) => previous ? {
        ...previous, ...(result.data.my_reaction !== undefined ? { my_reaction: result.data.my_reaction, reacted_by_me: result.data.my_reaction != null } : {}), ...(result.data.total_count != null ? { react_count: result.data.total_count } : {}),
      } : previous);
      void invalidateSocial(v.owner, id, v.action.kind === "deletePost");
}
export function useSocialWrite() {
  return useMutation({ retry: false, networkMode: "always", mutationFn: (v: { owner: string; action: SocialAction }) => writeSocial(v.owner, v.action),
    onSuccess: recordSocialSuccess,
    onError: (error, v) => { if (error instanceof ApiError && [403, 404, 409].includes(error.status)) void invalidateSocial(v.owner, v.action.kind === "createPost" ? undefined : v.action.postId); },
  });
}
