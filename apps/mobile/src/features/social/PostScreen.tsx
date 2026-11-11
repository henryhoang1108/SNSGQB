import { router, useLocalSearchParams } from "expo-router";
import { AppButton, EmptyState, ErrorState, Feedback, LoadingState, ScreenContainer } from "@/components/ui";
import { DEMO_MODE } from "@/demo";
import { routeId } from "@/features/questionbank/model";
import { usePost } from "./queries";
import { socialError } from "./service";
import { PostCard } from "./PostCard";
export default function PostScreen() {
  const id = routeId(useLocalSearchParams<{ postId?: string | string[] }>().postId); const query = usePost(id);
  if (DEMO_MODE) return <ScreenContainer><Feedback tone="info" message="Bài viết cần Live Mode. Không có dữ liệu mẫu thay thế." /></ScreenContainer>;
  return <ScreenContainer>
    {id == null ? <EmptyState title="ID bài viết không hợp lệ" /> : query.isPending ? <LoadingState /> : query.error ? <ErrorState message={socialError(query.error)} onRetry={() => void query.refetch()} /> : query.data ? <PostCard key={id} post={query.data} postId={id} detail onDeleted={() => router.replace("/(tabs)")} /> : null}
    <AppButton icon="refresh" title="Tải lại bài viết" variant="ghost" disabled={id == null || query.isFetching || DEMO_MODE} onPress={() => void query.refetch()} />
  </ScreenContainer>;
}
