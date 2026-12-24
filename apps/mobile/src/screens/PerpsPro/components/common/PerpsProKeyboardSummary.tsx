import { Text } from '@/components/Typography';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import type { PerpsProKeyboardSummary as Summary } from './perpsProKeyboardSession';
import { PERPS_PRO_NUMBER_STYLE } from './perpsProNumberText';

/** Figma 91087:471465: the edited value on the left of the Done bar. */
export const PerpsProKeyboardSummary = ({ summary }: { summary: Summary }) => {
  const { styles } = useTheme2024({ getStyle });
  return (
    <Text
      numberOfLines={1}
      style={styles.label}
      testID="perps-pro-keyboard-summary">
      {summary.label}: <Text style={styles.value}>{summary.value}</Text>
    </Text>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  label: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
  },
  value: {
    ...PERPS_PRO_NUMBER_STYLE,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
  },
}));
