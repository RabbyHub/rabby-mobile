import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import ErrorIcon from '@/assets2024/icons/common/warning-circle-cc.svg';
import { Text } from '@/components/Typography';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { confirmLabels, type QuoteConfirmReason } from './quoteConfirmation';

export function QuoteConfirmHint({ reason }: { reason: QuoteConfirmReason }) {
  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({ getStyle });
  return (
    <View style={styles.hint}>
      <ErrorIcon width={16} height={16} color={colors2024['red-default']} />
      <Text accessibilityLiveRegion="polite" style={styles.label}>
        {t(confirmLabels[reason])}
      </Text>
    </View>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  hint: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    paddingTop: 8,
    paddingHorizontal: 20,
  },
  label: {
    flexShrink: 1,
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    fontWeight: '600',
    fontSize: 14,
    lineHeight: 18,
    color: colors2024['red-default'],
  },
}));
