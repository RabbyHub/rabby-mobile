import { Text } from '@/components/Typography';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';

/** The minimum amount shown on the left of the Perps Pro keyboard accessory. */
export const PerpsProKeyboardMinimum = ({ minimum }: { minimum: string }) => {
  const { styles } = useTheme2024({ getStyle });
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

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  minimum: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
  },
}));
