import React, { useMemo } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import RcIconArrowRightCC from '@/assets2024/icons/perps/IconArrowRightCC.svg';
import RcIconTipsLightCC from '@/assets2024/icons/perps/IconTipsLightCC.svg';
import { calculateDistanceToLiquidation } from './utils';
import { Text } from '@/components/Typography';

const formatPct = (v: number) => `${(v * 100).toFixed(2)}%`;

interface DistanceToLiquidationTagProps {
  liquidationPrice: string | number | undefined;
  markPrice: string | number | undefined;
  onPress?: () => void;
}

export const DistanceToLiquidationTag: React.FC<
  DistanceToLiquidationTagProps
> = ({ liquidationPrice, markPrice, onPress }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });

  const distanceLiquidation = calculateDistanceToLiquidation(
    liquidationPrice,
    markPrice,
  );

  return (
    <TouchableOpacity
      style={[
        styles.distanceTag,
        {
          borderColor: colorsTurbo['neutral-line'],
        },
      ]}
      onPress={onPress}
      activeOpacity={0.7}>
      <RcIconTipsLightCC
        width={16}
        height={16}
        color={colorsTurbo['neutral-info']}
      />
      <Text
        style={[styles.distanceText, { color: colorsTurbo['neutral-foot'] }]}>
        {formatPct(distanceLiquidation)}
      </Text>
      <RcIconArrowRightCC
        width={8}
        height={8}
        color={colorsTurbo['neutral-foot']}
      />
    </TouchableOpacity>
  );
};

const getStyles = createGetStylesTurbo(() => ({
  distanceTag: {
    flexDirection: 'row',
    gap: 4,
    borderRadius: 100,
    borderCurve: 'continuous',
    paddingHorizontal: 6,
    justifyContent: 'center',
    alignItems: 'center',
    height: 20,
    borderWidth: 0.8,
  },
  distanceDotContainer: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  distanceDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    borderCurve: 'continuous',
  },
  distanceText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
}));
