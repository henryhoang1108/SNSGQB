import { router } from "expo-router";
import { Pressable, Text } from "react-native";
import { AppButton } from "@/components/ui";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import type { CommentTarget } from "./model";

/** `iconOnly`: a small comment icon (with the count when known) for a card's action corner, like a social post footer. */
export function CommentsButton({ type, id, title, iconOnly = false, count }: { type: CommentTarget["type"]; id?: number | null; title: string; iconOnly?: boolean; count?: number | null }) {
  if (id == null || !Number.isSafeInteger(id) || id <= 0) return null;
  const open = () => router.push({ pathname: "/social/comments", params: { targetType: type, targetId: String(id) } });
  if (iconOnly) return <CommentIcon title={title} count={count} onPress={open} />;
  return <AppButton compact icon="comment" title={title} variant="secondary" onPress={open} />;
}

function CommentIcon({ title, count, onPress }: { title: string; count?: number | null; onPress: () => void }) {
  const { colors: c } = useAppTheme();
  const shown = count != null && count > 0 ? count : null;
  return <Pressable accessibilityRole="button" accessibilityLabel={shown ? `${title}, ${shown} bình luận` : title} hitSlop={6} onPress={onPress}
    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, minHeight: 40, paddingHorizontal: 8, borderRadius: 20, backgroundColor: pressed ? c.surfaceMuted : "transparent" })}>
    <Icon name="comment" size={20} color={c.textSecondary} />
    {shown != null && <Text style={{ color: c.textSecondary, fontSize: 14, fontWeight: "600" }}>{shown}</Text>}
  </Pressable>;
}
