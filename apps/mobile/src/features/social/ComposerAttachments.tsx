import { useState } from "react";
import { Image, Pressable, View } from "react-native";
import { Icon } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { PostMedia } from "./components";
import type { Media } from "./model";

function Thumbnail({ item }: { item: Media }) {
  const { colors: c } = useAppTheme(); const [failed, setFailed] = useState(false);
  return <View style={{ aspectRatio: 1, backgroundColor: c.surfaceMuted, borderRadius: 12, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
    {!failed && item.url?.startsWith("https://") ? <Image source={{ uri: item.url }} accessibilityLabel={item.name ?? "Ảnh đính kèm"} resizeMode="cover" style={{ width: "100%", height: "100%" }} onError={() => setFailed(true)} /> : <Icon name="image" color={c.textMuted} size={28} />}
  </View>;
}
export function ComposerAttachments({ media, disabled, onRemove }: { media: Media[]; disabled: boolean; onRemove: (index: number) => void }) {
  const { colors: c } = useAppTheme();
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
    {media.map((item, index) => <View key={`${item.url}:${index}`} style={{ width: item.type === "IMAGE" ? "48%" : "100%" }}>
      {item.type === "IMAGE" ? <Thumbnail item={item} /> : <PostMedia media={[item]} />}
      <Pressable accessibilityRole="button" accessibilityLabel={`Gỡ ${item.type === "IMAGE" ? "ảnh" : "tệp"} ${index + 1}`} accessibilityState={{ disabled }} disabled={disabled} onPress={() => onRemove(index)}
        hitSlop={10}
        style={({ pressed }) => ({ position: "absolute", top: 8, right: 8, width: 30, height: 30, borderRadius: 15, backgroundColor: c.overlay, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.4 : pressed ? 0.7 : 1 })}>
        <Icon name="close" size={15} color="#FFFFFF" />
      </Pressable>
    </View>)}
  </View>;
}
