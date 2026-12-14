import React, { memo } from 'react';
import { View, StyleProp, ViewStyle } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { Skeleton } from '@rneui/themed';
import { createGetStylesTurbo } from '@/utils/styles';

export const ItemLoader = memo(
  ({ style }: { style?: StyleProp<ViewStyle> }) => {
    const { styles } = useThemeTurbo({ getStyle });
    return (
      <View style={[styles.positionLoader, style]}>
        <Skeleton width={40} height={40} circle />
        <View style={styles.loaderList}>
          <Skeleton height={20} circle />
          <Skeleton width={144} height={18} circle />
        </View>
      </View>
    );
  },
);

const getStyle = createGetStylesTurbo(ctx => ({
  positionLoader: {
    height: 60,
    alignItems: 'center',
    borderRadius: 16,
    borderCurve: 'continuous',
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 15,
    gap: 12,
    backgroundColor: ctx.isLight
      ? ctx.colorsTurbo['neutral-bg-1']
      : ctx.colorsTurbo['neutral-bg-2'],
    borderTopColor: ctx.colorsTurbo['neutral-line'],
  },
  loaderList: {
    gap: 4,
    flex: 1,
  },
}));
