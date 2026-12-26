import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

import RcIconFavoriteChipCC from '@/assets2024/icons/home/favorite-chip-cc.svg';
import { Text } from '@/components/Typography';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

type HomeDrawerTabLabelProps = {
  index: number;
  /** Position of the second floor's pager, in pages. */
  indexDecimal: SharedValue<number>;
  label: string;
  /** The favorites tab leads with a star, orange while it is selected. */
  favorite?: boolean;
};

/**
 * The label of one tab of the second floor's strip: bold and dark while its
 * page is on screen, lighter otherwise.
 *
 * Both looks are mounted and cross-faded on the UI thread from the pager's
 * position, so a swipe hands the highlight over without a render. The bold
 * label is the one in the flow: the tab keeps the same width whether it is
 * selected or not, and so does the underline that follows it.
 */
export const HomeDrawerTabLabel = React.memo(function HomeDrawerTabLabel({
  index,
  indexDecimal,
  label,
  favorite,
}: HomeDrawerTabLabelProps) {
  const { styles, colors2024 } = useTheme2024({ getStyle });

  // Only the two labels bracketing the swipe have changing opacities.
  const distance = useDerivedValue(
    () => Math.min(1, Math.abs(index - indexDecimal.value)),
    [index],
  );
  const selectedStyle = useAnimatedStyle(() => ({
    opacity: 1 - distance.value,
  }));
  const unselectedStyle = useAnimatedStyle(() => ({
    opacity: distance.value,
  }));

  return (
    <View>
      <Animated.View style={[styles.row, selectedStyle]}>
        {favorite ? (
          <RcIconFavoriteChipCC
            width={16}
            height={18}
            color={colors2024['orange-default']}
          />
        ) : null}
        <Text style={styles.selectedLabel} numberOfLines={1}>
          {label}
        </Text>
      </Animated.View>
      <Animated.View style={[styles.overlay, unselectedStyle]}>
        {favorite ? (
          <RcIconFavoriteChipCC
            width={16}
            height={18}
            color={colors2024['neutral-info']}
          />
        ) : null}
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
      </Animated.View>
    </View>
  );
});

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  selectedLabel: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 20,
    color: colors2024['neutral-title-1'],
  },
  label: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
    fontSize: 16,
    lineHeight: 20,
    color: colors2024['neutral-secondary'],
  },
}));
