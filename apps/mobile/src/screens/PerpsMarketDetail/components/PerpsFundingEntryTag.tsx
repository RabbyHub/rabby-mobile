import { Text } from '@/components/Typography';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity } from 'react-native';

/** Beside the available balance when it is short: deposit USDC, or swap. */
export const PerpsFundingEntryTag: React.FC<{
  quoteAsset: string;
  onDepositPress?: () => void;
  onSwapPress?: () => void;
}> = ({ quoteAsset, onDepositPress, onSwapPress }) => {
  const { styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const isDeposit = quoteAsset === 'USDC';
  return (
    <TouchableOpacity
      accessibilityRole="button"
      hitSlop={8}
      onPress={isDeposit ? onDepositPress : onSwapPress}
      style={styles.tag}>
      <Text style={styles.text}>
        {isDeposit
          ? t('page.perps.PerpsDepositCard.deposit')
          : t('page.perps.PerpsDepositCard.swap')}
      </Text>
    </TouchableOpacity>
  );
};

// Same look as the Min / MAX buttons of the edit margin sheet.
const getStyle = createGetStyles2024(() => ({
  tag: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    // The row stays as high as its text, so nothing moves when this appears.
    marginVertical: -4,
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(80, 210, 193, 0.16)',
  },
  text: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: '#50D2C1',
  },
}));
