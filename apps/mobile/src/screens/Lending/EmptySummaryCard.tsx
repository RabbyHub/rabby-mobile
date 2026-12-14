import React from 'react';
import { useTranslation } from 'react-i18next';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Image, View } from 'react-native';
import EmptySummaryCardImage from '@/assets2024/images/lending/empty-aave.png';
import { Text } from '@/components/Typography';

const EmptySummaryCard = () => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      <Text style={styles.topDescription}>
        {t('page.Lending.summary.empty.description')}
      </Text>
      <Image style={styles.image} source={EmptySummaryCardImage} />
      <View style={styles.titleContainer}>
        <Text style={styles.title}>
          {t('page.Lending.summary.empty.title')}
        </Text>
        <Text style={styles.endDescription}>
          {t('page.Lending.summary.empty.endDesc')}
        </Text>
      </View>
    </View>
  );
};

export default EmptySummaryCard;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    position: 'relative',
    color: colorsTurbo['red-default'],
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: colorsTurbo['neutral-bg-1'],
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  image: {
    width: 123,
    height: 99,
  },
  titleContainer: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  title: {
    color: colorsTurbo['neutral-title-1'],
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    fontFamily: 'SF Pro Rounded',
  },
  topDescription: {
    color: colorsTurbo['neutral-secondary'],
    fontSize: 14,
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '400',
  },
  endDescription: {
    color: colorsTurbo['neutral-secondary'],
    fontSize: 14,
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '400',
    textAlign: 'center',
  },
}));
