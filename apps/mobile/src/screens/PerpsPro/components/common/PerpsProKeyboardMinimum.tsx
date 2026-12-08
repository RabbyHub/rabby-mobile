import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';

/** The minimum amount shown on the left of the Perps Pro keyboard accessory. */
export const PerpsProKeyboardMinimum = ({ minimum }: { minimum: string }) => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  return (
    <Text
      numberOfLines={1}
      style={styles.minimum}
      testID="perps-pro-keyboard-minimum">
      {t('page.perps.pro.trade.keyboardMinimum', { amount: minimum })}
    </Text>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  minimum: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
  },
}));
