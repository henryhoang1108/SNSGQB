import { useState } from "react";
import { Pressable, Text, View, type TextStyle } from "react-native";
import { useAppTheme } from "@/theme/useAppTheme";

/**
 * Long question text folds to a few lines so the answers stay in view; "Xem thêm" opens it in place.
 * Short text renders exactly as before, with no toggle.
 */
export function ExpandableText({ text, lines = 6, style }: { text: string; lines?: number; style?: TextStyle }) {
  const { colors: c } = useAppTheme();
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  return <View style={{ gap: 6 }}>
    <Text selectable numberOfLines={long && !open ? lines : undefined} style={style}
      onTextLayout={long ? undefined : event => { if (event.nativeEvent.lines.length > lines) setLong(true); }}>{text}</Text>
    {long && <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={open ? "Thu gọn đề bài" : "Xem toàn bộ đề bài"} hitSlop={8}
      onPress={() => setOpen(v => !v)} style={({ pressed }) => ({ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: c.primarySoft, opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ color: c.primaryDark, fontSize: 12, fontWeight: "700" }}>{open ? "Thu gọn ▴" : "Xem thêm ▾"}</Text>
    </Pressable>}
  </View>;
}
