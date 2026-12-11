import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { useAppTheme } from "@/theme/useAppTheme";

/** detail: one-line status/summary · content: the full question, readable from the bar while looking at the answers. */
export type StickyQuestion = { number: number; detail?: string; content?: string | null };
type Layout = { y: number; height: number };

// The sticky bar appears once the card's own heading has scrolled away, and leaves
// before the next card arrives so the next question's heading takes over.
const HEADING_HEIGHT = 64;
const BAR_HEIGHT = 52;

/** Pure lookup, kept separate so it can be tested without rendering. */
export function activeStickyIndex(layouts: ReadonlyMap<number, Layout>, scrollY: number, visible: ReadonlySet<number>): number | null {
  for (const [index, layout] of layouts) {
    if (!visible.has(index)) continue;
    if (scrollY > layout.y + HEADING_HEIGHT && scrollY < layout.y + layout.height - BAR_HEIGHT) return index;
  }
  return null;
}

/**
 * Pins the heading of the question being read to the top of a ScreenContainer.
 * Spread `track(index, item)` onto each question card that is a direct child of the
 * screen content, pass `onScroll` and `overlay` to ScreenContainer.
 */
export function useStickyQuestions(count: number) {
  const layouts = useRef(new Map<number, Layout>());
  const items = useRef(new Map<number, StickyQuestion>());
  const scrollY = useRef(0);
  // Rebuilt on every render from track() calls, so filtered-out cards never stick.
  const visible = useRef(new Set<number>());
  visible.current = new Set();
  const [active, setActive] = useState<number | null>(null);
  const update = useCallback(() => {
    const next = activeStickyIndex(layouts.current, scrollY.current, visible.current);
    setActive(previous => previous === next ? previous : next);
  }, []);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = event.nativeEvent.contentOffset.y;
    update();
  }, [update]);
  // After each render the visible set is final; drop a sticky card that was just filtered out.
  useEffect(() => { update(); });
  const track = (index: number, item: StickyQuestion) => {
    items.current.set(index, item);
    visible.current.add(index);
    return { onLayout: (event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;
      layouts.current.set(index, { y, height });
      update();
    } };
  };
  const item = active != null && active < count ? items.current.get(active) : undefined;
  return { onScroll, track, overlay: item ? <StickyQuestionBar key={item.number} item={item} /> : null };
}

export function StickyQuestionBar({ item }: { item: StickyQuestion }) {
  const { colors: c } = useAppTheme();
  const [open, setOpen] = useState(false);
  const content = item.content?.trim();
  return <View pointerEvents="box-none" accessibilityLiveRegion="polite" style={{ position: "absolute", top: 0, left: 0, right: 0, alignItems: "center", zIndex: 10 }}>
    <Pressable disabled={!content} accessibilityRole={content ? "button" : undefined} accessibilityState={content ? { expanded: open } : undefined}
      accessibilityLabel={content ? `Câu ${item.number}: ${content}. ${open ? "Chạm để thu gọn" : "Chạm để đọc toàn bộ đề"}` : `Câu ${item.number}`} onPress={() => setOpen(v => !v)}
      style={{ width: "100%", maxWidth: 640, minHeight: BAR_HEIGHT, gap: 6, paddingHorizontal: 20, paddingVertical: 10,
        backgroundColor: c.surface, borderBottomLeftRadius: 18, borderBottomRightRadius: 18, shadowColor: "#000", shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 5 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ minWidth: 30, height: 26, paddingHorizontal: 6, borderRadius: 9, backgroundColor: c.primaryDark, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: c.onHero, fontSize: 12, fontWeight: "800" }}>{String(item.number).padStart(2, "0")}</Text>
        </View>
        <Text numberOfLines={1} style={{ flex: 1, color: c.textMuted, fontSize: 12, fontWeight: "600" }}>{content ? `ĐỀ CÂU ${item.number}` : `Câu ${item.number}`}{!content && item.detail ? ` · ${item.detail}` : ""}</Text>
        {!!content && <Text style={{ color: c.primaryDark, fontSize: 11, fontWeight: "700" }}>{open ? "Thu gọn ▴" : "Xem đủ ▾"}</Text>}
      </View>
      {!!content && (open
        ? <ScrollView style={{ maxHeight: 280 }} nestedScrollEnabled><Text selectable style={{ color: c.textPrimary, fontSize: 15, lineHeight: 23, fontWeight: "500" }}>{content}</Text></ScrollView>
        : <Text numberOfLines={2} style={{ color: c.textPrimary, fontSize: 14, lineHeight: 20, fontWeight: "500" }}>{content}</Text>)}
    </Pressable>
  </View>;
}
