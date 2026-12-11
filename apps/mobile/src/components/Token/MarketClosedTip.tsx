import { RcIconWarningCircleCC } from '@/assets2024/icons/common';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

export const MarketClosedTip = ({
  style,
}: {
  style?: StyleProp<ViewStyle>;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  return (
    <View style={[styles.container, style]}>
      <RcIconWarningCircleCC
        width={18}
        height={18}
        color={colorsTurbo['orange-default']}
      />
      <Text style={styles.text}>{t('page.swap.market-closed')}</Text>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    marginTop: 16,
    borderRadius: 6,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: colorsTurbo['orange-light-1'],
    flexDirection: 'row',
    gap: 2,
  },
  text: {
    color: colorsTurbo['orange-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
  },
}));
