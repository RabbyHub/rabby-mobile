import React, { useMemo, useState } from 'react';
import { PixelRatio, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { Text } from '@/components/Typography';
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
  const activeStyle = useAnimatedStyle(() => ({
    opacity: Math.round(position.value) === index ? 1 : 0,
  }));
  const inactiveStyle = useAnimatedStyle(() => ({
    opacity: Math.round(position.value) === index ? 0 : 1,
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
        <Animated.View style={[styles.visible, inactiveStyle]}>
          <Text
            numberOfLines={1}
            style={[
              styles.text,
              RoundedFontStyles.medium,
              { color: c['neutral-secondary'] },
            ]}>
            {tab.name}
          </Text>
        </Animated.View>
        <Animated.View style={[styles.visible, activeStyle]}>
          <Text
            numberOfLines={1}
            style={[
              styles.text,
              RoundedFontStyles.bold,
              { color: c['neutral-contrast'] },
            ]}>
            {tab.name}
          </Text>
        </Animated.View>
      </View>
      <View>
        <Animated.View style={inactiveStyle}>
          <Text
            style={[
              styles.text,
              RoundedFontStyles.regular,
              { color: c['neutral-info'] },
            ]}>
            {tab.count}
          </Text>
        </Animated.View>
        <Animated.View style={[styles.visible, activeStyle]}>
          <Text
            style={[
              styles.text,
              RoundedFontStyles.regular,
              { color: selectedCount },
            ]}>
            {tab.count}
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

// Like History, both the pill and strip consume UI-thread pager progress.
// Manual strip scrolling owns its offset until momentum ends, then preserves
// its bias; later React commits must not pull the user's strip back.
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
  const offset = useSharedValue(0),
    manual = useSharedValue(false),
    bias = useSharedValue(0),
    biasVersion = useSharedValue('');
  const layouts = useMemo(
    () =>
      tabs.every(tab => frames[tab.key]?.width > 0)
        ? tabs.map(tab => frames[tab.key]!)
        : [],
    [tabs, frames],
  );
  const maximum = Math.max(0, content - viewport);
  const pixelRatio = PixelRatio.get();
  const anchors = useMemo(() => {
    const values: number[] = [];
    layouts.forEach((frame, i) => {
      const centered = Math.max(
        0,
        Math.min(maximum, frame.x + frame.width / 2 - viewport / 2),
      );
      const previous = layouts[i - 1];
      // Bound travel by both pill edges, as in the History strip. Otherwise a
      // wide-to-narrow tab can momentarily appear to move backwards.
      const budget = previous
        ? Math.max(
            0,
            Math.min(
              frame.x - previous.x,
              frame.x + frame.width - previous.x - previous.width,
            ),
          )
        : 0;
      values.push(
        i
          ? Math.max(values[i - 1], Math.min(centered, values[i - 1] + budget))
          : centered,
      );
    });
    return values.map(x => ({ x, width: 0 }));
  }, [layouts, maximum, viewport]);
  const version = JSON.stringify([viewport, content, layouts]);
  const naturalOffset = () => {
    'worklet';
    return getPerpsProTabIndicatorFrame(position.value, anchors).x;
  };
  const updateBias = (x: number) => {
    'worklet';
    offset.value = x;
    bias.value = x - naturalOffset();
    biasVersion.value = version;
  };
  useAnimatedReaction(
    () =>
      manual.value || !layouts.length
        ? null
        : Math.max(
            0,
            Math.min(
              maximum,
              naturalOffset() +
                (biasVersion.value === version ? bias.value : 0),
            ),
          ),
    target => {
      if (target !== null && Math.abs(target - offset.value) > 0.5)
        scrollTo(strip, Math.round(target * pixelRatio) / pixelRatio, 0, false);
    },
    [layouts, anchors, maximum, version, pixelRatio],
  );
  const scroll = useAnimatedScrollHandler({
    onBeginDrag: e => {
      manual.value = true;
      updateBias(e.contentOffset.x);
    },
    onEndDrag: e => {
      updateBias(e.contentOffset.x);
      manual.value =
        Math.abs(e.velocity?.x ?? 0) > 0.01 ||
        Math.abs(
          (e.targetContentOffset?.x ?? e.contentOffset.x) - e.contentOffset.x,
        ) > 0.5;
    },
    onMomentumBegin: () => {
      manual.value = true;
    },
    onMomentumEnd: e => {
      updateBias(e.contentOffset.x);
      manual.value = false;
    },
    onScroll: e => {
      offset.value = e.contentOffset.x;
      if (manual.value) updateBias(e.contentOffset.x);
    },
  });
  const pillFrame = () => {
    'worklet';
    const frame = getPerpsProTabIndicatorFrame(position.value, layouts);
    const left = Math.round(frame.x * pixelRatio) / pixelRatio;
    const right = Math.round((frame.x + frame.width) * pixelRatio) / pixelRatio;
    return { left, right, opacity: layouts.length ? 1 : 0 };
  };
  const leftCap = useAnimatedStyle(() => {
    const frame = pillFrame();
    return { opacity: frame.opacity, transform: [{ translateX: frame.left }] };
  });
  const rightCap = useAnimatedStyle(() => {
    const frame = pillFrame();
    return {
      opacity: frame.opacity,
      transform: [{ translateX: frame.right - 16 }],
    };
  });
  const middle = useAnimatedStyle(() => {
    const frame = pillFrame();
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
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={scroll}
      onLayout={e => setViewport(e.nativeEvent.layout.width)}
      onContentSizeChange={setContent}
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
          onPress={() => onSelect(i)}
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
            !layouts.length &&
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
  visible: { ...StyleSheet.absoluteFillObject, alignItems: 'center' },
});
