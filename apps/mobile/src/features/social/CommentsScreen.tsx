import { KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { Feedback, ScreenContainer } from "@/components/ui";
import { DEMO_MODE } from "@/demo";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { useSocialOwner } from "./queries";
import { CommentsPanel } from "./CommentsPanel";
// Keep existing deep links, while Feed/Post use the same panel without navigation.
export default function CommentsScreen() {
  const params = useLocalSearchParams<{ postId?: string | string[]; parentId?: string | string[] }>();
  const id = routeId(params.postId); const parent = routeId(params.parentId); const owner = useSocialOwner(); const { colors: c } = useAppTheme();
  if (DEMO_MODE || !owner || id == null || (params.parentId != null && parent == null)) return <ScreenContainer><Feedback tone="info" message="Cần Live Mode và ID bài viết/bình luận hợp lệ." /></ScreenContainer>;
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={88}><CommentsPanel key={`${owner}:${id}:${parent}`} owner={owner} postId={id} initialParentId={parent ?? undefined} /></KeyboardAvoidingView></SafeAreaView>;
}
