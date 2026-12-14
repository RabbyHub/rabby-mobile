import { useThemeTurbo } from '@/hooks/theme';
import { Text } from '@/components/Typography';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

export const SearchTokenHeader = () => {
  const { styles } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      <Text style={[styles.label, styles.tokenLabel]}>
        {t('page.search.tokenHeader.token')}/FDV
      </Text>
      <Text style={styles.label}>
        {t('page.meme.tokenHeader.priceAndChange')}
      </Text>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ isLight, colorsTurbo }) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingTop: 14,
    paddingBottom: 8,
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-0']
      : colorsTurbo['neutral-bg-1'],
  },
  tokenLabel: {
    flex: 1,
  },
  label: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
}));
