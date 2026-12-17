import React, { memo } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { Skeleton } from '@rneui/themed';

import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

type DefaultLoadingProps = {
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Default page loading state: a lightweight, theme-aware skeleton used as the
 * component-level loading fallback and as the Entry Freeze fallback so route
 * entry never flashes a blank white frame.
 */
export const DefaultLoading = memo(function DefaultLoading({
  style,
  testID = 'default-loading',
}: DefaultLoadingProps) {
  const { styles } = useTheme2024({ getStyle });

  return (
    <View testID={testID} style={[styles.container, style]}>
      <View style={styles.header}>
        <Skeleton
          animation="pulse"
          width={112}
          height={24}
          style={styles.bar}
        />
        <Skeleton
          animation="pulse"
          width={28}
          height={28}
          style={styles.circle}
        />
      </View>
      <View style={styles.content}>
        <View style={styles.card}>
          <Skeleton
            animation="pulse"
            width={120}
            height={18}
            style={styles.bar}
          />
          <Skeleton
            animation="pulse"
            width="100%"
            height={48}
            style={styles.pill}
          />
        </View>
        <View style={styles.card}>
          <Skeleton
            animation="pulse"
            width="100%"
            height={64}
            style={styles.pill}
          />
          <Skeleton
            animation="pulse"
            width="100%"
            height={64}
            style={styles.pill}
          />
        </View>
        <Skeleton
          animation="pulse"
          width="100%"
          height={52}
          style={styles.button}
        />
      </View>
    </View>
  );
});

const getStyle = createGetStyles2024(({ colors2024, safeAreaInsets }) => ({
  container: {
    flex: 1,
    backgroundColor: colors2024['neutral-bg-1'],
    paddingTop: safeAreaInsets.top + 8,
    paddingHorizontal: 16,
    gap: 16,
  },
  header: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  content: {
    gap: 12,
  },
  card: {
    padding: 16,
    gap: 12,
    borderRadius: 20,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-2'],
  },
  bar: {
    borderRadius: 6,
    backgroundColor: colors2024['neutral-line'],
  },
  circle: {
    borderRadius: 14,
    backgroundColor: colors2024['neutral-line'],
  },
  pill: {
    borderRadius: 12,
    backgroundColor: colors2024['neutral-line'],
  },
  button: {
    borderRadius: 16,
    backgroundColor: colors2024['neutral-line'],
  },
}));
