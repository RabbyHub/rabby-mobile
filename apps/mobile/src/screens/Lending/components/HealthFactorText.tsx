import React from 'react';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { formatNum } from '@/utils/math';
import { getHealthStatusColor } from '../utils';
import { Text } from '@/components/Typography';

const HealthFactorText = ({
  healthFactor,
  limitless,
}: {
  healthFactor: string;
  limitless?: boolean;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });

  return (
    <Text
      style={[
        styles.hfValue,
        {
          color: limitless
            ? colorsTurbo['green-default']
            : getHealthStatusColor(Number(healthFactor || '0')).color,
        },
      ]}>
      {limitless ? ' ∞' : getHealthFactorText(healthFactor)}
    </Text>
  );
};

export const getHealthFactorText = (healthFactor: string) => {
  if (Number(healthFactor) > 100) {
    return '100+';
  }
  return formatNum(healthFactor);
};

export default HealthFactorText;

const getStyles = createGetStylesTurbo(() => ({
  hfValue: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignSelf: 'flex-start',
  },
}));
