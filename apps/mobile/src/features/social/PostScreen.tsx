import { canDisplayCachedRead } from "@/api/cache-access";
import { router, useLocalSearchParams } from "expo-router";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { routeId } from "@/features/questionbank/model";
import { usePost } from "./queries";
import { socialError } from "./service";
import { PostCard } from "./PostCard";
export default function PostScreen() {
  const id = routeId(useLocalSearchParams<{ postId?: string | string[] }>().postId); const query = usePost(id);
  return <ScreenContainer>
    {query.error && query.data && canDisplayCachedRead(query.error) && <Feedback tone="error" message={socialError(query.error)} />}
    {id == null ? <EmptyState title="Đường dẫn không hợp lệ. Hãy mở lại từ danh sách." /> : query.isPending ? <LoadingState /> : query.error && (!query.data || !canDisplayCachedRead(query.error)) ? <ErrorState message={socialError(query.error)} onRetry={() => void query.refetch()} /> : query.data ? <PostCard key={id} post={query.data} postId={id} detail onDeleted={() => router.replace("/(tabs)")} /> : null}
    <AppButton icon="refresh" title="Tải lại bài viết" variant="ghost" disabled={id == null || query.isFetching} onPress={() => void query.refetch()} />
  </ScreenContainer>;
}
