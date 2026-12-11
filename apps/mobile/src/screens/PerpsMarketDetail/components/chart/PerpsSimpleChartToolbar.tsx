import React from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';
import {
  SIMPLE_CHART_RANGES,
  SIMPLE_RANGE_INTERVAL,
  type SimpleChartPreference,
} from '@/constant/perpsSimpleChart';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { touchedFeedback } from '@/utils/touch';
import Interval from '@/assets2024/icons/perps/PerpsSimpleChart/interval.svg';
import Chevron from '@/assets2024/icons/perps/PerpsSimpleChart/chevron.svg';
import Area from '@/assets2024/icons/perps/PerpsSimpleChart/area.svg';
import Candle from '@/assets2024/icons/perps/PerpsSimpleChart/candle.svg';

export const PerpsSimpleChartToolbar = React.memo(
  function PerpsSimpleChartToolbar({
    preference,
    requestedPreference = preference,
    onChange,
    onInterval,
    onPrefetch,
  }: {
    preference: SimpleChartPreference;
    requestedPreference?: SimpleChartPreference;
    onChange: (value: SimpleChartPreference) => void;
    onInterval: () => void;
    onPrefetch: (interval: SimpleChartPreference['interval']) => void;
  }) {
    const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
    const { t } = useTranslation();
    const pending =
      preference.range !== requestedPreference.range ||
      preference.interval !== requestedPreference.interval;
    return (
      <View style={styles.toolbar}>
        {preference.style === 'candle' && (
          <Pressable
            style={styles.intervalTarget}
            accessibilityState={{
              selected: preference.range === null,
              busy: pending && requestedPreference.range === null,
            }}
            accessibilityRole="button"
            accessibilityLabel={t('page.perpsDetail.simpleChart.intervalTitle')}
            onPress={() => {
              touchedFeedback();
              onInterval();
            }}>
            {({ pressed }) => (
              <View
                // Keep the radius on the native host before its first background.
                collapsable={false}
                style={[
                  styles.interval,
                  preference.range === null && styles.selected,
                  (pressed ||
                    (pending && requestedPreference.range === null)) &&
                    styles.pressed,
                ]}>
                <Interval
                  color={colorsTurbo['green-default']}
                  fill={colorsTurbo['red-default']}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.label,
                    styles.intervalLabel,
                    preference.range === null && styles.manualLabel,
                  ]}>
                  {preference.interval.endsWith('d') ||
                  preference.interval.endsWith('w')
                    ? preference.interval.toUpperCase()
                    : preference.interval}
                </Text>
                <Chevron color={colorsTurbo['neutral-secondary']} />
              </View>
            )}
          </Pressable>
        )}
        <View style={styles.ranges}>
          {SIMPLE_CHART_RANGES.map(range => (
            <Pressable
              key={range}
              style={styles.rangeTarget}
              accessibilityRole="button"
              accessibilityState={{
                selected: preference.range === range,
                busy: pending && requestedPreference.range === range,
              }}
              onPressIn={() => onPrefetch(SIMPLE_RANGE_INTERVAL[range])}
              onPress={() => {
                touchedFeedback();
                onChange({
                  ...requestedPreference,
                  range,
                  interval: SIMPLE_RANGE_INTERVAL[range],
                });
              }}>
              {({ pressed }) => (
                <View
                  collapsable={false}
                  style={[
                    styles.range,
                    preference.range === range && styles.selected,
                    (pressed ||
                      (pending && requestedPreference.range === range)) &&
                      styles.pressed,
                  ]}>
                  <Text
                    style={[
                      styles.label,
                      preference.range === range && styles.selectedLabel,
                    ]}>
                    {range}
                  </Text>
                </View>
              )}
            </Pressable>
          ))}
        </View>
        <Pressable
          style={styles.iconTarget}
          accessibilityRole="button"
          accessibilityLabel={t(
            `page.perpsDetail.simpleChart.${
              preference.style === 'candle' ? 'switchToArea' : 'switchToCandle'
            }`,
          )}
          onPress={() => {
            touchedFeedback();
            onChange({
              ...requestedPreference,
              style: preference.style === 'candle' ? 'area' : 'candle',
            });
          }}>
          {({ pressed }) => (
            <View style={[styles.icon, pressed && styles.pressed]}>
              {preference.style === 'candle' ? (
                <Area color={colorsTurbo['green-default']} />
              ) : (
                <Candle
                  color={colorsTurbo['green-default']}
                  fill={colorsTurbo['red-default']}
                />
              )}
            </View>
          )}
        </Pressable>
      </View>
    );
  },
);
const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  toolbar: {
    height: 40,
    // Consume the existing 8px gaps around the 24px visible controls.
    marginTop: -8,
    paddingHorizontal: 12,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  ranges: {
    flex: 1,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  range: {
    width: '100%',
    alignItems: 'center',
    minHeight: 24,
    paddingHorizontal: 3,
    paddingVertical: 4,
    borderRadius: 6,
    borderCurve: 'continuous',
  },
  rangeTarget: { flex: 1, height: 40, justifyContent: 'center' },
  intervalTarget: { width: 84, height: 40, justifyContent: 'center' },
  iconTarget: { width: 24, height: 40, justifyContent: 'center' },
  // Figma 88081:166784: bg-5 chip on the Light bg-1 chart; Dark keeps bg-2.
  selected: {
    backgroundColor: colorsTurbo[isLight ? 'neutral-bg-5' : 'neutral-bg-2'],
    borderRadius: 5,
    borderCurve: 'continuous',
  },
  label: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    textAlign: 'center',
    color: colorsTurbo['neutral-body'],
  },
  selectedLabel: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  manualLabel: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
  },
  // At 12pt, "30m" is wider than 24pt in both Medium and Bold.
  intervalLabel: { width: 32, flexShrink: 0 },
  pressed: { opacity: 0.6 },
  interval: {
    width: 84,
    flexShrink: 0,
    borderRadius: 6,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    height: 24,
    gap: 2,
    paddingHorizontal: 8,
  },
  icon: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
