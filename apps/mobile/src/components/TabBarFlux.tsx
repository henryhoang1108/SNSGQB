import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import { useAppTheme } from "@/theme/useAppTheme";
import { haptics } from "@/utils/haptics";
import { showTabBar, tabBarOffset } from "./TabBarAutoHide";
import { TAB_BAR_HEIGHT, tabBarBottomMargin } from "./TabBarInset";
import { Icon, type IconName } from "./design";

/** Matches the social feed post cards' 14px side padding, so the bar is exactly as wide as a post. */
export const TAB_BAR_SIDE_MARGIN = 14;
const TAB_BAR_PADDING = 8;
const TAB_ITEM_MIN_WIDTH = 44;
const ACTIVE_HEIGHT = TAB_BAR_HEIGHT - 12;

export type FluxTab = {
  key: string;
  label: string;
  icon: IconName;
  badge?: string | number | null;
  accessibilityLabel?: string;
};

/** Mirrors the post card column: same 14px gutter on each side as the feed list. */
export function tabBarMaxWidth(screenWidth: number) {
  return Math.max(screenWidth - TAB_BAR_SIDE_MARGIN * 2, 0);
}

function liquidGlassAvailable() {
  if (Platform.OS !== "ios") return false;
  try {
    return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
}

/** Apple's guidance: when "Reduce Transparency" is on, the glass becomes an opaque surface. */
function useReduceTransparency() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "ios" || !AccessibilityInfo.isReduceTransparencyEnabled) return;
    let active = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then(value => { if (active) setReduced(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener?.("reduceTransparencyChanged", value => {
      if (active) setReduced(value);
    });
    return () => { active = false; subscription?.remove(); };
  }, []);
  return reduced;
}

/** Native iOS 26 Liquid Glass when available; a softly translucent layered pill elsewhere. */
function GlassSurface({ solid, width, children }: { solid: boolean; width: number; children: ReactNode }) {
  const { colors, isDark } = useAppTheme();
  const [nativeGlass] = useState(() => liquidGlassAvailable());
  const radius = TAB_BAR_HEIGHT / 2;
  if (nativeGlass && !solid) {
    const glassProps = {
      glassEffectStyle: "regular" as const,
      colorScheme: isDark ? "dark" as const : "light" as const,
      isInteractive: true,
      borderRadius: radius,
      style: { width, height: TAB_BAR_HEIGHT, borderRadius: radius, overflow: "hidden" as const },
    };
    return <GlassView {...glassProps}>{children}</GlassView>;
  }
  return <View style={[styles.glass, styles.fallback, {
    width, borderRadius: radius,
    backgroundColor: solid ? colors.surface : isDark ? "rgba(36,42,48,0.82)" : "rgba(255,255,255,0.80)",
    borderColor: solid ? colors.border : isDark ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.86)",
    ...(!solid ? { boxShadow: isDark
      ? "0 10px 28px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.14)"
      : "0 10px 28px rgba(23,57,44,0.16), inset 0 1px 0 rgba(255,255,255,0.72)" } : {}),
    ...(!solid && !isDark ? { backgroundImage: "linear-gradient(180deg, rgba(255,255,255,0.42), rgba(255,255,255,0.06))" } : {}),
  }]}>{children}</View>;
}

export function TabBarFlux({ tabs, activeKey, onPress, onLongPress, bottomInset }: {
  tabs: FluxTab[];
  activeKey: string;
  onPress: (key: string) => void;
  onLongPress?: (key: string) => void;
  bottomInset: number;
}) {
  const { colors: c, isDark } = useAppTheme();
  const { width: screenWidth } = useWindowDimensions();
  const reducedTransparency = useReduceTransparency();
  const barWidth = tabBarMaxWidth(screenWidth);
  const slide = tabBarOffset();
  const hiddenY = TAB_BAR_HEIGHT + tabBarBottomMargin({ bottom: bottomInset }) + 24;
  const [indicator, setIndicator] = useState({ x: TAB_BAR_PADDING, width: TAB_ITEM_MIN_WIDTH, ready: false });

  const activeIndex = Math.max(tabs.findIndex(tab => tab.key === activeKey), 0);
  const innerWidth = Math.max(barWidth - TAB_BAR_PADDING * 2, 0);
  const slotWidth = tabs.length > 0 ? innerWidth / tabs.length : innerWidth;

  useEffect(() => {
    setIndicator(previous => ({ ...previous, ready: false }));
    showTabBar();
  }, [activeKey, barWidth, tabs.length]);

  useEffect(() => {
    const width = Math.min(Math.max(slotWidth - 8, 36), 56);
    setIndicator({ x: TAB_BAR_PADDING + activeIndex * slotWidth + (slotWidth - width) / 2, width, ready: slotWidth > 0 });
  }, [activeIndex, slotWidth]);

  const activeBackground = isDark ? "rgba(169,205,193,0.24)" : "rgba(61,103,94,0.14)";
  const activeBorder = isDark ? "rgba(206,231,223,0.24)" : "rgba(255,255,255,0.86)";

  return <View pointerEvents="box-none" style={[styles.overlay, { bottom: tabBarBottomMargin({ bottom: bottomInset }) }]}>
    <Animated.View pointerEvents="box-none" style={{ width: barWidth,
      ...(slide ? { transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [0, hiddenY] }) }] } : {}) }}>
      <GlassSurface solid={reducedTransparency} width={barWidth}>
        <View pointerEvents="none" style={[styles.indicator, { backgroundColor: activeBackground, left: indicator.x, width: indicator.width, opacity: indicator.ready ? 1 : 0,
          borderColor: activeBorder }]} />
        <View style={styles.row} accessibilityRole="tablist">
          {tabs.map((tab, index) => {
            const focused = index === activeIndex;
            const hasBadge = tab.badge != null && tab.badge !== "";
            const accessibilityLabel = tab.accessibilityLabel ?? (hasBadge ? `${tab.label}, ${String(tab.badge)} tin chưa đọc` : tab.label);
            return <Pressable key={tab.key} accessibilityRole="tab" accessibilityLabel={accessibilityLabel} accessibilityState={{ selected: focused }}
              onPress={() => onPress(tab.key)} onLongPress={() => { haptics.pop(); onLongPress?.(tab.key); }}
              style={({ pressed }) => [styles.item, { width: slotWidth, opacity: pressed ? 0.72 : 1 }]}>
              <View style={styles.iconWrap}>
                <Icon name={tab.icon} color={focused ? c.primaryDark : c.textMuted} size={22} />
                {hasBadge && <View style={[styles.badge, { backgroundColor: c.danger }]}><Text style={[styles.badgeText, { color: c.textOnDanger }]}>{tab.badge}</Text></View>}
              </View>
            </Pressable>;
          })}
        </View>
      </GlassSurface>
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  overlay: { position: "absolute", left: 0, right: 0, alignItems: "center", zIndex: 100, elevation: 12 },
  glass: { height: TAB_BAR_HEIGHT, borderRadius: TAB_BAR_HEIGHT / 2, overflow: "hidden" },
  fallback: { borderWidth: StyleSheet.hairlineWidth },
  indicator: { position: "absolute", top: 6, height: ACTIVE_HEIGHT, borderRadius: ACTIVE_HEIGHT / 2, borderWidth: StyleSheet.hairlineWidth },
  row: { flex: 1, flexDirection: "row", alignItems: "center", paddingHorizontal: TAB_BAR_PADDING, paddingVertical: 6 },
  item: { height: "100%", alignItems: "center", justifyContent: "center" },
  iconWrap: { width: 34, height: 30, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -3, right: -7, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  badgeText: { fontSize: 9.5, fontWeight: "800", lineHeight: 11 },
});
