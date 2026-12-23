import { useEffect, useRef, useState } from "react";
import { FlatList, Image, Modal, Pressable, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Icon, useReducedMotionPreference } from "@/components/design";
import { useAppTheme } from "@/theme/useAppTheme";
import { useAuthStore } from "@/store/auth.store";
import { useDataSaver } from "@/store/data-saver.store";
import { questionBankScope } from "@/features/questionbank/selection.store";
import { galleryIndex, postImageLayout } from "./post-images";
import type { Media } from "./model";

function Photo({ item, full = false, waiting = false }: { item: Media; full?: boolean; waiting?: boolean }) {
  const { colors: c } = useAppTheme(); const [failed, setFailed] = useState(false);
  const valid = !!item.url && /^https:\/\//i.test(item.url);
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: full ? c.hero : c.surfaceMuted }}>
    {waiting ? <Icon name="image" size={26} color={c.textMuted} /> : valid && !failed ? <Image accessibilityLabel={item.name ?? "Ảnh bài viết"} source={{ uri: item.url! }} resizeMode={full ? "contain" : "cover"}
      onError={() => setFailed(true)} style={{ width: "100%", height: "100%" }} />
      : <View style={{ alignItems: "center", gap: 8, padding: 8 }}><Icon name="image" size={26} color={full ? c.onHero : c.textMuted} />
        {full && <Text style={{ color: c.onHero, fontSize: 14 }}>Không tải được ảnh</Text>}
      </View>}
  </View>;
}

export function PostImageGallery({ images }: { images: Media[] }) {
  const { colors: c } = useAppTheme(); const { width } = useWindowDimensions();
  useAuthStore(state => state.user);
  const owner = questionBankScope(); const focused = useIsFocused(); const active = useRef(focused); active.current = focused;
  const reduced = useReducedMotionPreference();
  const signature = JSON.stringify(images.map(item => [item.url, item.width, item.height]));
  const latestSignature = useRef(signature); latestSignature.current = signature;
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const saver = useDataSaver(); const [revealed, setRevealed] = useState<string | null>(null);
  const waiting = saver && revealed !== signature;
  const [viewer, setViewer] = useState<{ owner: string | null; signature: string; index: number } | null>(null);
  useEffect(() => {
    active.current = focused; setViewer(null);
    return () => { active.current = false; };
  }, [owner, signature, focused]);
  const layout = postImageLayout(images, measuredWidth || Math.min(568, Math.max(1, width - 72)));
  const open = (index: number) => {
    if (active.current && owner === questionBankScope() && signature === latestSignature.current && images.length) setViewer({ owner, signature, index });
  };
  const showing = viewer && focused && viewer.owner === owner && viewer.signature === signature;
  const tile = (index: number) => {
    const item = layout.visible[index]!;
    const extra = index === layout.visible.length - 1 ? layout.extra : 0;
    return <Pressable key={`${item.url}:${index}`} accessibilityRole="button"
      accessibilityLabel={`Ảnh ${index + 1} trên ${images.length}${extra ? `, còn ${extra} ảnh` : ""}. Xem ảnh đầy đủ`}
      onPress={() => { if (waiting) setRevealed(signature); else open(index); }} style={({ pressed }) => ({ flex: 1, overflow: "hidden", opacity: pressed ? 0.8 : 1 })}>
      <Photo key={item.url} item={item} waiting={waiting} />
      {extra > 0 && !waiting && <View pointerEvents="none" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.overlay, alignItems: "center", justifyContent: "center" }}>
        <Text accessible={false} style={{ color: c.onHero, fontSize: 30, fontWeight: "600" }}>+{extra}</Text>
      </View>}
    </Pressable>;
  };
  if (!images.length) return null;
  return <View>
    <View accessibilityLabel={`${images.length} ảnh đính kèm`} onLayout={event => setMeasuredWidth(event.nativeEvent.layout.width)}
      style={{ height: layout.height, flexDirection: "row", gap: 4, borderRadius: 12, overflow: "hidden", backgroundColor: c.surfaceMuted }}>
      {layout.visible.length < 3 ? layout.visible.map((_, index) => tile(index)) : <>
        <View style={{ flex: 2 }}>{tile(0)}</View>
        <View style={{ flex: 1, gap: 4 }}>{tile(1)}{tile(2)}</View>
      </>}
      {waiting && <Pressable accessibilityRole="button" accessibilityLabel={`Tải ${images.length} ảnh`} onPress={() => setRevealed(signature)}
        style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: c.overlay }}>
          <Icon name="image" size={16} color="#FFFFFF" />
          <Text style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "700" }}>Chạm để tải {images.length} ảnh</Text>
        </View>
      </Pressable>}
    </View>
    {showing && <PhotoViewer key={`${owner}:${signature}`} images={images} initialIndex={viewer.index} reducedMotion={reduced} onClose={() => setViewer(current => current === viewer ? null : current)} />}
  </View>;
}

function PhotoViewer({ images, initialIndex, onClose, reducedMotion }: { images: Media[]; initialIndex: number; onClose: () => void; reducedMotion: boolean }) {
  const { colors: c } = useAppTheme(); const { width, height } = useWindowDimensions(); const insets = useSafeAreaInsets();
  const pageWidth = Math.max(1, width - insets.left - insets.right);
  const [pageHeight, setPageHeight] = useState(Math.max(1, height - insets.top - insets.bottom - 112));
  const [index, setIndex] = useState(galleryIndex(initialIndex, images.length));
  const list = useRef<FlatList<Media>>(null);
  const go = (next: number) => {
    const target = galleryIndex(next, images.length);
    list.current?.scrollToOffset({ offset: target * pageWidth, animated: !reducedMotion }); setIndex(target);
  };
  return <Modal visible transparent={false} animationType={reducedMotion ? "none" : "fade"} presentationStyle="overFullScreen" statusBarTranslucent onRequestClose={onClose}>
    <SafeAreaView edges={["top", "bottom", "left", "right"]} accessibilityViewIsModal onAccessibilityEscape={onClose} style={{ flex: 1, backgroundColor: c.hero }}>
      <StatusBar style="light" />
      <View style={{ minHeight: 56, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Text accessibilityLiveRegion="polite" style={{ flex: 1, color: c.onHero, fontSize: 14 }}>{index + 1} / {images.length}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng trình xem ảnh" onPress={onClose} style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={22} color={c.onHero} /></Pressable>
      </View>
      <View style={{ flex: 1 }} onLayout={event => setPageHeight(Math.max(1, event.nativeEvent.layout.height))}>
        <FlatList key={pageWidth} ref={list} data={images} horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ flex: 1 }}
          initialNumToRender={1} maxToRenderPerBatch={2} windowSize={3}
          keyExtractor={(item, position) => `${item.url}:${position}`} initialScrollIndex={index}
          getItemLayout={(_data, position) => ({ length: pageWidth, offset: pageWidth * position, index: position })}
          onMomentumScrollEnd={event => setIndex(galleryIndex(event.nativeEvent.contentOffset.x / pageWidth, images.length))}
          renderItem={({ item }) => <View style={{ width: pageWidth, height: pageHeight }}><Photo key={item.url} item={item} full /></View>} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 24, paddingVertical: 4 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Ảnh trước" accessibilityState={{ disabled: index === 0 }} disabled={index === 0} onPress={() => go(index - 1)}
          style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center", opacity: index === 0 ? 0.3 : 1 }}><View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={22} color={c.onHero} /></View></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Ảnh tiếp theo" accessibilityState={{ disabled: index === images.length - 1 }} disabled={index === images.length - 1} onPress={() => go(index + 1)}
          style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center", opacity: index === images.length - 1 ? 0.3 : 1 }}><Icon name="chevron" size={22} color={c.onHero} /></Pressable>
      </View>
    </SafeAreaView>
  </Modal>;
}
