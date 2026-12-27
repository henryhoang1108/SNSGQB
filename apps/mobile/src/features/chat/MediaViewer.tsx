import { useState, type ReactNode } from "react";
import { FlatList, Modal, Pressable, Text, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/design";

/** Full-screen viewers shared by the chat and its media page. Private chats pass keep={false} so nothing is cached. */
function ViewerFrame({ title, onClose, children, ownClose = false }: { title?: string; onClose: () => void; children: ReactNode; ownClose?: boolean }) {
  const insets = useSafeAreaInsets();
  return <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      {children}
      {!ownClose && <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 6, left: 0, right: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: 12 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={onClose} hitSlop={10}
          style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.14)" }}>
          <Icon name="close" size={20} color="#fff" />
        </Pressable>
        {title && <Text style={{ flex: 1, textAlign: "center", marginRight: 40, color: "#fff", fontSize: 14, fontWeight: "600" }}>{title}</Text>}
      </View>}
    </View>
  </Modal>;
}
/** Full-screen photos: swipe left and right through everything in the grid, like a phone's photo viewer. */
export function PhotoViewer({ uris, start, onClose, keep = true }: { uris: string[]; start: number; onClose: () => void; keep?: boolean }) {
  const { width, height } = useWindowDimensions(); const [index, setIndex] = useState(start);
  return <ViewerFrame title={uris.length > 1 ? `${index + 1}/${uris.length}` : undefined} onClose={onClose}>
    <FlatList data={uris} horizontal pagingEnabled initialScrollIndex={start} showsHorizontalScrollIndicator={false} keyExtractor={(uri, i) => `${uri}:${i}`}
      getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
      onMomentumScrollEnd={event => setIndex(Math.round(event.nativeEvent.contentOffset.x / width))}
      renderItem={({ item }) => <View style={{ width, height, alignItems: "center", justifyContent: "center" }}>
        <Image source={{ uri: item }} contentFit="contain" cachePolicy={keep ? "memory-disk" : "none"} accessibilityLabel="Ảnh đã chia sẻ" style={{ width, height: height * 0.82 }} />
      </View>} />
  </ViewerFrame>;
}
export function VideoViewer({ uri, onClose }: { uri: string; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  // The native player loads only when a video is opened. It brings its own ✕, so the frame does not add a second one.
  const PostVideoPlayer = (require("@/features/social/PostVideoPlayer") as typeof import("@/features/social/PostVideoPlayer")).PostVideoPlayer;
  return <ViewerFrame onClose={onClose} ownClose>
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <PostVideoPlayer uri={uri} aspect={width / (height * 0.75)} size={{ width, height: height * 0.75 }} label="Video đã chia sẻ" onClose={onClose} />
    </View>
  </ViewerFrame>;
}
