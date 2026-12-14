import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

export const ChainInitialBadge = memo(
  ({ name, size = 18 }: { name: string; size?: number }) => {
    const { styles } = useThemeTurbo({ getStyle });
    const label = name.substring(0, 3).replace(/\s/g, '').toUpperCase();

    return (
      <View
        style={[
          styles.chainInitialBadge,
          {
            width: size,
            height: size,
            borderRadius: size / 3,
            borderCurve: 'continuous',
          },
        ]}>
        <Text style={styles.chainInitialText}>{label}</Text>
      </View>
    );
  },
);

const getStyle = createGetStylesTurbo(({ colorsTurbo }) =>
  StyleSheet.create({
    chainInitialBadge: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colorsTurbo['neutral-foot'],
      overflow: 'hidden',
    },
    chainInitialText: {
      color: colorsTurbo['neutral-contrast'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 6.8,
      lineHeight: 9,
      fontWeight: '700',
    },
  }),
);
