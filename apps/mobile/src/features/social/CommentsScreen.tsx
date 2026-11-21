import { KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import { Feedback, ScreenContainer } from "@/components/ui";
import { useAppTheme } from "@/theme/useAppTheme";
import { routeId } from "@/features/questionbank/model";
import { useSocialOwner } from "./queries";
import { commentTargetType } from "./model";
import { CommentsPanel } from "./CommentsPanel";
// Keep existing deep links, while Feed/Post use the same panel without navigation.
export default function CommentsScreen() {
  const params = useLocalSearchParams<{ postId?: string | string[]; targetType?: string; targetId?: string; parentId?: string | string[] }>();
  const id = routeId(params.targetId ?? params.postId); const type = commentTargetType.safeParse(params.targetType ?? "POST"); const parent = routeId(params.parentId); const owner = useSocialOwner(); const { colors: c } = useAppTheme();
  if (!owner || !type.success || id == null || (params.parentId != null && parent == null)) return <ScreenContainer><Feedback tone="info" message="Cần đăng nhập và có ID đối tượng/bình luận hợp lệ." /></ScreenContainer>;
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={88}><CommentsPanel key={`${owner}:${type.data}:${id}:${parent}`} owner={owner} target={{ type: type.data, id }} initialParentId={parent ?? undefined} /></KeyboardAvoidingView></SafeAreaView>;
}
