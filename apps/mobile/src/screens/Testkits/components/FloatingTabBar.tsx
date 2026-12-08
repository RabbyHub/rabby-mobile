import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  BackHandler,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useFocusEffect } from '@react-navigation/native';
import { BlurView } from '@react-native-community/blur';
import { colord } from 'colord';

import { Text } from '@/components/Typography';
import { IS_IOS } from '@/core/native/utils';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

/**
 * A floating tab bar drawn in JS, after Rainbow's: a capsule over a fade that
 * hides the content under it. On iOS the capsule is blurred (see
 * `FloatingTabMaterial`); on Android it is solid, since a live blur there
 * costs work on every scrolled frame. It does not use the system tab bar, so
 * it looks the same whether or not the app opts out of Liquid Glass.
 * Minimize-on-scroll and the bottom accessory follow the iOS 26 system bar.
 */

export type FloatingTabIcon = 'home' | 'markets' | 'perps' | 'search';

export type FloatingTab<K extends string> = {
  key: K;
  label: string;
  icon: FloatingTabIcon;
};

/**
 * The iOS capsule. `system`: the system chrome material, the frosted blur of
 * the classic `UITabBar`. `tinted`: Rainbow's lighter blur under a white or
 * grey tint, with a white rim.
 */
export type FloatingTabMaterial = 'system' | 'tinted';

export type FloatingTabAccessory = {
  /** Shown above the bar while it is expanded. */
  regular: ReactNode;
  /** Shown between the minimized tab and the search button. */
  inline: ReactNode;
};

const SIDE_MARGIN = 16;
const BAR_HEIGHT = 60;
const BAR_GAP = 10;
const BAR_PADDING = 4;
const ACCESSORY_HEIGHT = 48;
const BOTTOM_GAP = 8;
const CONTENT_GAP = 16;
const FADE_OVERHANG = 12;
/** Scroll distance in one event that counts as a change of direction. */
const SCROLL_DIRECTION_SLOP = 4;
const MINIMIZE_TIMING = { duration: 260 };
const INDICATOR_SPRING = { damping: 20, stiffness: 220, mass: 0.8 };
/** Rainbow's tints over the blur, top to bottom. */
const GLASS_TINT_LIGHT = [
  'rgba(255, 255, 255, 0.72)',
  'rgba(255, 255, 255, 0.52)',
];
const GLASS_TINT_DARK = ['rgba(57, 58, 64, 0.36)', 'rgba(57, 58, 64, 0.32)'];

const ICON_PATHS: Record<FloatingTabIcon, string> = {
  home: 'M4 10.5 12 4l8 6.5V20h-5v-6H9v6H4z',
  markets: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  perps:
    'M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4zM12 12c2 2.67 4 4 6 4a4 4 0 1 0 0-8c-2 0-4 1.33-6 4z',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13zM15.3 15.3 20 20',
};

type FloatingTabBarState = {
  /** 0 = expanded, 1 = minimized; animated. */
  progress: SharedValue<number>;
  /** Where `progress` is heading, so scroll events do not restart it. */
  target: SharedValue<number>;
  minimizeEnabled: SharedValue<boolean>;
  /** Bottom padding that lets the last row scroll clear of the bar. */
  clearance: number;
  material: FloatingTabMaterial;
};

const FloatingTabBarContext = createContext<FloatingTabBarState | null>(null);

function useFloatingTabBarState() {
  const state = useContext(FloatingTabBarContext);
  if (!state) {
    throw new Error('Floating tab bar parts must be inside FloatingTabsHost');
  }
  return state;
}

function setMinimized(
  progress: SharedValue<number>,
  target: SharedValue<number>,
  next: number,
) {
  'worklet';
  if (target.value === next) {
    return;
  }
  target.value = next;
  progress.value = withTiming(next, MINIMIZE_TIMING);
}

export function FloatingTabsHost<K extends string>({
  tabs,
  searchTab,
  selectedKey,
  onSelect,
  showLabels,
  minimizeOnScroll,
  material = 'system',
  accessory,
  renderScene,
}: {
  tabs: readonly FloatingTab<K>[];
  searchTab?: FloatingTab<K>;
  selectedKey: K;
  onSelect: (key: K) => void;
  showLabels: boolean;
  minimizeOnScroll: boolean;
  /** iOS only. */
  material?: FloatingTabMaterial;
  accessory?: FloatingTabAccessory;
  renderScene: (key: K) => ReactNode;
}) {
  const { styles, colors2024 } = useTheme2024({ getStyle: getStyles });
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);

  // Mount a tab on its first visit and keep it, so it keeps its scroll offset.
  const [visited, setVisited] = useState<ReadonlySet<K>>(
    () => new Set([selectedKey]),
  );
  if (!visited.has(selectedKey)) {
    setVisited(new Set(visited).add(selectedKey));
  }

  const progress = useSharedValue(0);
  const target = useSharedValue(0);
  const minimizeEnabled = useSharedValue(minimizeOnScroll);

  // Like the system bar: switching tabs or the setting expands the bar.
  useEffect(() => {
    minimizeEnabled.value = minimizeOnScroll;
    setMinimized(progress, target, 0);
  }, [minimizeOnScroll, selectedKey, minimizeEnabled, progress, target]);

  // Back leaves a secondary tab for the first one before leaving the screen.
  const firstKey = tabs[0]?.key;
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          if (firstKey === undefined || selectedKey === firstKey) {
            return false;
          }
          onSelect(firstKey);
          return true;
        },
      );
      return () => subscription.remove();
    }, [firstKey, onSelect, selectedKey]),
  );

  const barBottom = insets.bottom + BOTTOM_GAP;
  const accessoryBlock = accessory ? ACCESSORY_HEIGHT + BAR_GAP : 0;
  const barBlock = barBottom + BAR_HEIGHT + accessoryBlock;
  const clearance = barBlock + CONTENT_GAP;

  const contextValue = useMemo<FloatingTabBarState>(
    () => ({ progress, target, minimizeEnabled, clearance, material }),
    [progress, target, minimizeEnabled, clearance, material],
  );

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width);
  }, []);

  const background = colors2024['neutral-bg-1'];
  const fadeColors = useMemo(
    () => [
      colord(background).alpha(0).toRgbString(),
      colord(background).alpha(0.92).toRgbString(),
    ],
    [background],
  );

  const scenes = searchTab ? [...tabs, searchTab] : tabs;

  return (
    <FloatingTabBarContext.Provider value={contextValue}>
      <View style={styles.root} onLayout={onLayout}>
        {scenes.map(tab =>
          visited.has(tab.key) ? (
            <View
              key={tab.key}
              style={[
                StyleSheet.absoluteFill,
                tab.key !== selectedKey && styles.hiddenScene,
              ]}>
              {renderScene(tab.key)}
            </View>
          ) : null,
        )}
        {/* Full-bleed: backgrounds span the whole window. */}
        <LinearGradient
          pointerEvents="none"
          colors={fadeColors}
          style={[styles.fade, { height: barBlock + FADE_OVERHANG }]}
        />
        {width > 0 ? (
          <FloatingTabBar
            tabs={tabs}
            searchTab={searchTab}
            selectedKey={selectedKey}
            onSelect={onSelect}
            showLabels={showLabels}
            accessory={accessory}
            width={width - SIDE_MARGIN * 2}
            bottom={barBottom}
            progress={progress}
            target={target}
          />
        ) : null}
      </View>
    </FloatingTabBarContext.Provider>
  );
}

function FloatingTabBar<K extends string>({
  tabs,
  searchTab,
  selectedKey,
  onSelect,
  showLabels,
  accessory,
  width,
  bottom,
  progress,
  target,
}: {
  tabs: readonly FloatingTab<K>[];
  searchTab?: FloatingTab<K>;
  selectedKey: K;
  onSelect: (key: K) => void;
  showLabels: boolean;
  accessory?: FloatingTabAccessory;
  width: number;
  bottom: number;
  progress: SharedValue<number>;
  target: SharedValue<number>;
}) {
  const { styles, colors2024 } = useTheme2024({ getStyle: getStyles });

  const selectedIndex = tabs.findIndex(tab => tab.key === selectedKey);
  // The tab the minimized bar keeps showing: the last selected one of `tabs`.
  const [anchorIndex, setAnchorIndex] = useState(Math.max(selectedIndex, 0));
  if (selectedIndex >= 0 && selectedIndex !== anchorIndex) {
    setAnchorIndex(selectedIndex);
  }

  const hasSearch = !!searchTab;
  const searchInset = hasSearch ? BAR_HEIGHT + BAR_GAP : 0;
  const capsuleWidth = width - searchInset;
  const itemWidth = (capsuleWidth - BAR_PADDING * 2) / tabs.length;

  const anchor = useSharedValue(anchorIndex);
  const indicatorShown = useSharedValue(selectedIndex >= 0 ? 1 : 0);
  useEffect(() => {
    anchor.value = withSpring(anchorIndex, INDICATOR_SPRING);
  }, [anchor, anchorIndex]);
  useEffect(() => {
    indicatorShown.value = withTiming(selectedIndex >= 0 ? 1 : 0, {
      duration: 160,
    });
  }, [indicatorShown, selectedIndex]);

  const capsuleStyle = useAnimatedStyle(() => ({
    width: interpolate(progress.value, [0, 1], [capsuleWidth, BAR_HEIGHT]),
  }));
  // Slides the anchor tab to the centre of the minimized circle.
  const rowStyle = useAnimatedStyle(() => {
    const anchorCenter = BAR_PADDING + anchor.value * itemWidth + itemWidth / 2;
    return {
      transform: [
        { translateX: progress.value * (BAR_HEIGHT / 2 - anchorCenter) },
      ],
    };
  });
  const indicatorStyle = useAnimatedStyle(() => ({
    opacity: indicatorShown.value * (1 - progress.value),
    transform: [{ translateX: anchor.value * itemWidth }],
  }));

  const onPressTab = useCallback(
    (key: K) => {
      // A tap on the minimized circle only expands the bar.
      if (target.value === 1) {
        setMinimized(progress, target, 0);
        return;
      }
      onSelect(key);
    },
    [onSelect, progress, target],
  );

  const searchSelected = searchTab?.key === selectedKey;
  const searchColor = searchSelected
    ? colors2024['neutral-title-1']
    : colors2024['neutral-foot'];

  return (
    <View
      pointerEvents="box-none"
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          width,
          bottom,
          height: BAR_HEIGHT + (accessory ? ACCESSORY_HEIGHT + BAR_GAP : 0),
        },
      ]}>
      <FloatingSurface
        radius={BAR_HEIGHT / 2}
        style={[styles.capsule, capsuleStyle]}>
        <Animated.View
          style={[styles.row, { width: itemWidth * tabs.length }, rowStyle]}>
          <Animated.View
            style={[
              styles.indicator,
              styles.highlight,
              { width: itemWidth },
              indicatorStyle,
            ]}
          />
          {tabs.map((tab, index) => (
            <FloatingTabItem
              key={tab.key}
              tab={tab}
              width={itemWidth}
              selected={tab.key === selectedKey}
              isAnchor={index === anchorIndex}
              showLabels={showLabels}
              progress={progress}
              onPress={onPressTab}
            />
          ))}
        </Animated.View>
      </FloatingSurface>

      {searchTab ? (
        <FloatingSurface radius={BAR_HEIGHT / 2} style={styles.searchButton}>
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel={searchTab.label}
            accessibilityState={{ selected: searchSelected }}
            onPress={() => onSelect(searchTab.key)}
            style={({ pressed }) => [
              styles.searchPressable,
              (searchSelected || pressed) && styles.highlight,
            ]}>
            <TabGlyph name={searchTab.icon} color={searchColor} />
            {showLabels ? (
              <Text style={[styles.itemLabel, { color: searchColor }]}>
                {searchTab.label}
              </Text>
            ) : null}
          </Pressable>
        </FloatingSurface>
      ) : null}

      {accessory ? (
        <FloatingAccessory
          accessory={accessory}
          width={width}
          searchInset={searchInset}
          progress={progress}
        />
      ) : null}
    </View>
  );
}

function FloatingTabItem<K extends string>({
  tab,
  width,
  selected,
  isAnchor,
  showLabels,
  progress,
  onPress,
}: {
  tab: FloatingTab<K>;
  width: number;
  selected: boolean;
  isAnchor: boolean;
  showLabels: boolean;
  progress: SharedValue<number>;
  onPress: (key: K) => void;
}) {
  const { styles, colors2024 } = useTheme2024({ getStyle: getStyles });
  const fadeStyle = useAnimatedStyle(() => ({
    opacity: isAnchor ? 1 : 1 - progress.value,
  }));
  const color = selected
    ? colors2024['neutral-title-1']
    : colors2024['neutral-foot'];

  return (
    <Animated.View style={[{ width }, fadeStyle]}>
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel={tab.label}
        accessibilityState={{ selected }}
        onPress={() => onPress(tab.key)}
        style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}>
        <TabGlyph
          name={tab.icon}
          color={color}
          filled={selected && tab.icon === 'home'}
        />
        {showLabels ? (
          <Text style={[styles.itemLabel, { color }]}>{tab.label}</Text>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

function FloatingAccessory({
  accessory,
  width,
  searchInset,
  progress,
}: {
  accessory: FloatingTabAccessory;
  width: number;
  searchInset: number;
  progress: SharedValue<number>;
}) {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const circleInset = BAR_HEIGHT + BAR_GAP;

  // Above the bar when expanded; between the circles when minimized.
  const accessoryStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      width: interpolate(p, [0, 1], [width, width - circleInset - searchInset]),
      transform: [
        { translateX: p * circleInset },
        {
          translateY: interpolate(
            p,
            [0, 1],
            [-(BAR_HEIGHT + BAR_GAP), -(BAR_HEIGHT - ACCESSORY_HEIGHT) / 2],
          ),
        },
      ],
    };
  });
  const regularStyle = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
  }));
  const inlineStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    <FloatingSurface
      radius={ACCESSORY_HEIGHT / 2}
      style={[styles.accessory, accessoryStyle]}>
      <Animated.View style={[styles.accessoryLayer, regularStyle]}>
        {accessory.regular}
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.accessoryLayer, inlineStyle]}>
        {accessory.inline}
      </Animated.View>
    </FloatingSurface>
  );
}

/**
 * The capsule material. The shadow sits on the outer view and the fill on a
 * clipped inner one: an outer `overflow: hidden` would clip an iOS shadow, and
 * a blur ignores its own corner radius on iOS 27.
 */
function FloatingSurface({
  radius,
  style,
  children,
}: {
  radius: number;
  style?: React.ComponentProps<typeof Animated.View>['style'];
  children: ReactNode;
}) {
  const { styles, isLight } = useTheme2024({ getStyle: getStyles });
  const { material } = useFloatingTabBarState();
  const tinted = IS_IOS && material === 'tinted';

  return (
    <Animated.View style={[styles.surface, { borderRadius: radius }, style]}>
      <View
        style={[
          styles.surfaceFill,
          tinted && styles.tintedRim,
          { borderRadius: radius },
        ]}>
        {IS_IOS && material === 'system' ? (
          // A system material keeps its own blur radius: `blurAmount` only
          // changes the legacy `light` / `dark` styles.
          <BlurView
            style={StyleSheet.absoluteFill}
            blurType={isLight ? 'chromeMaterialLight' : 'chromeMaterialDark'}
          />
        ) : null}
        {tinted ? (
          <>
            <BlurView
              style={StyleSheet.absoluteFill}
              blurType={isLight ? 'light' : 'dark'}
              blurAmount={16}
            />
            <LinearGradient
              pointerEvents="none"
              colors={isLight ? GLASS_TINT_LIGHT : GLASS_TINT_DARK}
              style={StyleSheet.absoluteFill}
            />
          </>
        ) : null}
        {children}
      </View>
    </Animated.View>
  );
}

/**
 * The scroll container for a tab inside `FloatingTabsHost`: pads the content
 * clear of the bar and drives minimize-on-scroll.
 */
export function FloatingTabScrollView({
  style,
  contentContainerStyle,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { progress, target, minimizeEnabled, clearance } =
    useFloatingTabBarState();
  const lastOffset = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler({
    onScroll: event => {
      'worklet';
      const offset = event.contentOffset.y;
      const delta = offset - lastOffset.value;
      lastOffset.value = offset;
      if (!minimizeEnabled.value) {
        return;
      }
      if (offset <= 0 || delta < -SCROLL_DIRECTION_SLOP) {
        setMinimized(progress, target, 0);
      } else if (delta > SCROLL_DIRECTION_SLOP) {
        setMinimized(progress, target, 1);
      }
    },
  });

  return (
    <Animated.ScrollView
      style={style}
      contentContainerStyle={[
        contentContainerStyle,
        { paddingBottom: clearance },
      ]}
      onScroll={onScroll}
      scrollEventThrottle={16}>
      {children}
    </Animated.ScrollView>
  );
}

function TabGlyph({
  name,
  color,
  filled,
}: {
  name: FloatingTabIcon;
  color: string;
  filled?: boolean;
}) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Path
        d={ICON_PATHS[name]}
        fill={filled ? color : 'none'}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const getStyles = createGetStyles2024(({ colors2024, isLight }) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors2024['neutral-bg-1'],
    },
    hiddenScene: {
      display: 'none',
    },
    fade: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
    },
    bar: {
      position: 'absolute',
      left: SIDE_MARGIN,
    },
    surface: {
      borderCurve: 'continuous',
      // Drawn outside the shape only, so it does not darken the glass.
      boxShadow: IS_IOS
        ? `0px 12px 36px rgba(0, 0, 0, ${isLight ? 0.16 : 0.6})`
        : undefined,
    },
    surfaceFill: {
      ...StyleSheet.absoluteFillObject,
      borderCurve: 'continuous',
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors2024['neutral-line'],
      ...(IS_IOS
        ? null
        : {
            backgroundColor: isLight
              ? colors2024['neutral-bg-1']
              : colors2024['neutral-bg-2'],
            shadowColor: '#000000',
            // A dark surface shows no shadow; its border and lighter fill carry it.
            elevation: isLight ? 6 : 0,
          }),
    },
    tintedRim: {
      borderWidth: 1,
      borderColor: isLight
        ? 'rgba(255, 255, 255, 0.64)'
        : colors2024['neutral-line'],
    },
    // Translucent, so it reads on the glass and on the solid fill alike.
    highlight: {
      backgroundColor: colord(colors2024['neutral-title-1'])
        .alpha(isLight ? 0.06 : 0.12)
        .toRgbString(),
    },
    capsule: {
      position: 'absolute',
      left: 0,
      bottom: 0,
      height: BAR_HEIGHT,
    },
    row: {
      position: 'absolute',
      left: BAR_PADDING,
      top: 0,
      bottom: 0,
      flexDirection: 'row',
    },
    indicator: {
      position: 'absolute',
      left: 0,
      top: BAR_PADDING,
      bottom: BAR_PADDING,
      borderRadius: (BAR_HEIGHT - BAR_PADDING * 2) / 2,
      borderCurve: 'continuous',
    },
    item: {
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    itemPressed: {
      opacity: 0.6,
    },
    itemLabel: {
      fontSize: 11,
      fontWeight: '600',
    },
    searchButton: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: BAR_HEIGHT,
      height: BAR_HEIGHT,
    },
    searchPressable: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    accessory: {
      position: 'absolute',
      left: 0,
      bottom: 0,
      height: ACCESSORY_HEIGHT,
    },
    accessoryLayer: {
      ...StyleSheet.absoluteFillObject,
      flexDirection: 'row',
    },
  }),
);
