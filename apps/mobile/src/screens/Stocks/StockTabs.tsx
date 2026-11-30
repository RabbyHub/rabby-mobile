import React, { useMemo, useState } from 'react';
import { PixelRatio, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  runOnUI,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { Text, AnimatedText } from '@/components/Typography';
import { RoundedFontStyles } from '@/core/utils/fonts';
import { ThemeColors2024 } from '@/constant/theme';
import { useTheme2024 } from '@/hooks/theme';
import { getPerpsProTabIndicatorFrame } from '@/screens/PerpsPro/components/common/PerpsProTabIndicator';

type Tab = { key: string; name: string; count: number };
type Frame = { x: number; width: number };

function Label({
  tab,
  index,
  position,
}: {
  tab: Tab;
  index: number;
  position: SharedValue<number>;
}) {
  const { colors2024: c, isLight } = useTheme2024();
  const selectedCount =
    ThemeColors2024[isLight ? 'dark' : 'light']['neutral-foot'];
  const selectedIndex = useDerivedValue(() => Math.round(position.value));
  const labelStyle = useAnimatedStyle(() => {
    const active = selectedIndex.value === index;
    return {
      color: active ? c['neutral-contrast'] : c['neutral-secondary'],
      ...(active ? RoundedFontStyles.bold : RoundedFontStyles.medium),
    };
  });
  const countStyle = useAnimatedStyle(() => ({
    color: selectedIndex.value === index ? selectedCount : c['neutral-info'],
  }));
  return (
    <View style={styles.label}>
      <View>
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.text, RoundedFontStyles.bold, styles.measure]}>
          {tab.name}
        </Text>
        <AnimatedText
          numberOfLines={1}
          style={[styles.text, styles.visibleText, labelStyle]}>
          {tab.name}
        </AnimatedText>
      </View>
      <AnimatedText
        style={[styles.text, RoundedFontStyles.regular, countStyle]}>
        {tab.count}
      </AnimatedText>
    </View>
  );
}

// The pill and strip follow the same native pager progress on the UI runtime.
// Manual browsing lasts until the pager moves or the measured geometry changes.
export function StockTabs({
  tabs,
  selected,
  position,
  onSelect,
}: {
  tabs: readonly Tab[];
  selected: number;
  position: SharedValue<number>;
  onSelect: (index: number) => void;
}) {
  const { colors2024: c } = useTheme2024();
  const strip = useAnimatedRef<Animated.ScrollView>();
  const [frames, setFrames] = useState<Record<string, Frame>>({});
  const [viewport, setViewport] = useState(0);
  const [content, setContent] = useState(0);
  const offset = useSharedValue(0);
  const following = useSharedValue(true);
  const layouts = useMemo(
    () =>
      tabs.every(tab => frames[tab.key]?.width > 0)
        ? tabs.map(tab => frames[tab.key]!)
        : [],
    [tabs, frames],
  );
  const maximum = Math.max(0, content - viewport);
  const pixelRatio = PixelRatio.get();
  const ready = layouts.length > 0 && viewport > 0 && content > 0;
  const version = JSON.stringify([viewport, content, layouts]);
  const indicatorFrame = useDerivedValue(() =>
    getPerpsProTabIndicatorFrame(position.value, layouts),
  );
  useAnimatedReaction(
    () => ({ position: position.value, version }),
    (next, previous) => {
      if (
        previous &&
        (next.position !== previous.position ||
          next.version !== previous.version)
      ) {
        following.value = true;
      }
    },
    [position, version],
  );
  useAnimatedReaction(
    () => {
      if (!following.value || !ready) return null;
      const frame = indicatorFrame.value;
      return {
        target: Math.max(
          0,
          Math.min(maximum, frame.x + frame.width / 2 - viewport / 2),
        ),
        actual: offset.value,
      };
    },
    value => {
      if (value && Math.abs(value.target - value.actual) > 0.5) {
        scrollTo(
          strip,
          Math.round(value.target * pixelRatio) / pixelRatio,
          0,
          false,
        );
      }
    },
    [ready, maximum, viewport, pixelRatio],
  );
  const scroll = useAnimatedScrollHandler({
    onBeginDrag: () => {
      following.value = false;
    },
    onScroll: e => {
      offset.value = e.contentOffset.x;
    },
  });
  const resumeSelectedTab = (index: number) => {
    'worklet';
    // A different tab resumes on native progress, so its press cannot pull
    // the strip back to the old page while the destination is being prepared.
    if (Math.abs(position.value - index) < 0.001) following.value = true;
  };
  // Styles must capture this shared value directly. Hiding it behind a
  // helper function leaves Reanimated without an input to subscribe to.
  const pillFrame = useDerivedValue(() => {
    const frame = indicatorFrame.value;
    const left = Math.round(frame.x * pixelRatio) / pixelRatio;
    const right = Math.round((frame.x + frame.width) * pixelRatio) / pixelRatio;
    return { left, right, opacity: ready ? 1 : 0 };
  });
  const leftCap = useAnimatedStyle(() => {
    const frame = pillFrame.value;
    return { opacity: frame.opacity, transform: [{ translateX: frame.left }] };
  });
  const rightCap = useAnimatedStyle(() => {
    const frame = pillFrame.value;
    return {
      opacity: frame.opacity,
      transform: [{ translateX: frame.right - 16 }],
    };
  });
  const middle = useAnimatedStyle(() => {
    const frame = pillFrame.value;
    return {
      opacity: frame.opacity,
      transform: [
        { translateX: (frame.left + frame.right - 1) / 2 },
        { scaleX: Math.max(0, frame.right - frame.left - 16) },
      ],
    };
  });
  return (
    <Animated.ScrollView
      ref={strip}
      horizontal
      bounces={false}
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={scroll}
      onLayout={e => setViewport(e.nativeEvent.layout.width)}
      onContentSizeChange={width => setContent(width)}
      style={styles.strip}
      contentContainerStyle={styles.content}
      testID="stock-tabs">
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={StyleSheet.absoluteFill}>
        <Animated.View
          style={[
            styles.pillCap,
            { backgroundColor: c['market-tab-selected'] },
            leftCap,
          ]}
        />
        <Animated.View
          style={[
            styles.pillCap,
            { backgroundColor: c['market-tab-selected'] },
            rightCap,
          ]}
        />
        <Animated.View
          style={[
            styles.pillMiddle,
            { backgroundColor: c['market-tab-selected'] },
            middle,
          ]}
        />
      </View>
      {tabs.map((tab, i) => (
        <Pressable
          key={tab.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: i === selected }}
          onPress={() => {
            runOnUI(resumeSelectedTab)(i);
            onSelect(i);
          }}
          onLayout={e => {
            const { x, width } = e.nativeEvent.layout;
            setFrames(prev =>
              prev[tab.key]?.x === x && prev[tab.key]?.width === width
                ? prev
                : { ...prev, [tab.key]: { x, width } },
            );
          }}
          style={[
            styles.tab,
            !ready &&
              i === selected && { backgroundColor: c['market-tab-selected'] },
          ]}>
          <Label tab={tab} index={i} position={position} />
        </Pressable>
      ))}
    </Animated.ScrollView>
  );
}
const styles = StyleSheet.create({
  strip: { flexGrow: 0, height: 42 },
  content: { paddingHorizontal: 16, alignItems: 'center' },
  tab: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  pillCap: {
    position: 'absolute',
    top: 6,
    left: 0,
    width: 16,
    height: 30,
    borderRadius: 8,
  },
  pillMiddle: { position: 'absolute', top: 6, left: 0, width: 1, height: 30 },
  label: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  text: { fontSize: 14, lineHeight: 18 },
  measure: { opacity: 0 },
  visibleText: { ...StyleSheet.absoluteFillObject, textAlign: 'center' },
});
