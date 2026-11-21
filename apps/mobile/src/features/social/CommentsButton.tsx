import { router } from "expo-router";
import { AppButton } from "@/components/ui";
import type { CommentTarget } from "./model";

export function CommentsButton({ type, id, title }: { type: CommentTarget["type"]; id?: number | null; title: string }) {
  if (id == null || !Number.isSafeInteger(id) || id <= 0) return null;
  return <AppButton compact icon="comment" title={title} variant="secondary" onPress={() => router.push({
    pathname: "/social/comments", params: { targetType: type, targetId: String(id) },
  })} />;
}
