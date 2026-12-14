import { RcIconWarningCircleCC } from '@/assets2024/icons/common';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleProp, View, ViewStyle } from 'react-native';

export const GasAccountWarning: React.FC<{
  balance?: number | string | null;
  message?: string;
  style?: StyleProp<ViewStyle>;
}> = ({ message, style, balance }) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const DEFAULT_MESSAGE = t('page.gasAccount.lowBalance');

  if (Number(balance ?? 0) >= 1) {
    return null;
  }
  return (
    <View style={[styles.container, style]}>
      <RcIconWarningCircleCC
        width={14}
        height={14}
        color={colorsTurbo['orange-default']}
        style={styles.warn}
      />
      <Text style={styles.text}>{message || DEFAULT_MESSAGE}</Text>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['orange-light-1'],
  },
  warn: {
    position: 'relative',
    top: 2,
  },
  text: {
    flex: 1,
    color: colorsTurbo['orange-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
  },
}));
