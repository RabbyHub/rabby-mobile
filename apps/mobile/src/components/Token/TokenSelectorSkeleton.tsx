import React, { useEffect, useMemo } from 'react';
import { Animated, StyleSheet, useAnimatedValue, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import { color } from '@rneui/base';
import { useTheme } from '@rneui/themed';

type RowStyles = Record<
  'tokenItem' | 'tokenLeft' | 'tokenInfoCol' | 'tokenInfoColRight',
  ViewStyle
>;

const placeholderProps = {
  accessibilityRole: 'none',
  accessibilityLabel: 'loading...',
  accessible: false,
  testID: 'RNE__Skeleton',
} as const;

// The fixed-size RNEUI pulse doesn't need per-placeholder width measurements.
// Keep the two paint layers (including translucent dark mode backgrounds), but
// animate the foreground once for the entire list instead of 50 times.
export const TokenSelectorSkeleton = React.memo(function TokenSelectorSkeleton({
  styles,
  active = true,
}: {
  styles: RowStyles;
  active?: boolean;
}) {
  const { theme } = useTheme();
  const background = theme.colors.grey4;
  const pulse = useAnimatedValue(0);
  const opacity = useMemo(
    () =>
      pulse.interpolate({
        inputRange: [0, 1, 2],
        outputRange: [1, 0, 1],
      }),
    [pulse],
  );
  useEffect(() => {
    if (!active) {
      return;
    }
    const animation = Animated.loop(
      Animated.timing(pulse, {
        toValue: 2,
        delay: 400,
        duration: 1500,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => {
      animation.stop();
      pulse.setValue(0);
    };
  }, [active, pulse]);

  const rows = useMemo(() => {
    function renderRows(backgroundColor: string, foreground: boolean) {
      const props = foreground ? undefined : placeholderProps;
      const shape = (width: number, height: number, borderRadius = 2) => (
        <View
          {...props}
          style={{ width, height, borderRadius, backgroundColor }}
        />
      );
      const left = (
        <View style={styles.tokenLeft}>
          {shape(36, 36, 50)}
          <View style={[styles.tokenInfoCol, layout.name]}>
            {shape(34, 20)}
            {shape(70, 20)}
          </View>
        </View>
      );
      const right = (
        <View
          style={[styles.tokenInfoCol, styles.tokenInfoColRight, layout.value]}>
          {shape(70, 18)}
          {shape(34, 18)}
        </View>
      );
      return Array.from({ length: 10 }, (_, index) => (
        <View key={index} style={[styles.tokenItem, layout.row]}>
          {left}
          {right}
        </View>
      ));
    }

    return (
      <View>
        {renderRows(background, false)}
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { opacity }]}>
          {renderRows(color(background).darken(0.1).rgb().string(), true)}
        </Animated.View>
      </View>
    );
  }, [background, opacity, styles]);

  return (
    <View
      collapsable={false}
      pointerEvents="none"
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={active ? undefined : layout.hidden}>
      {rows}
    </View>
  );
});

const layout = StyleSheet.create({
  hidden: { height: 0, overflow: 'hidden' },
  row: { marginTop: 8, marginHorizontal: 12 },
  name: { marginLeft: 12, gap: 8 },
  value: { gap: 8 },
});
