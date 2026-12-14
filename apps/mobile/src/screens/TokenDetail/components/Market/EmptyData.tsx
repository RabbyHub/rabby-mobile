import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, View, ViewProps } from 'react-native';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import EmptyDataPNG from '@/assets2024/images/detail/empty-mark-info.png';
import RcIconEmptyTokenDark from '@/assets2024/singleHome/empty-token-dark.svg';
import { Text } from '@/components/Typography';
interface Props {
  style?: ViewProps['style'];
}
const EmptyData = ({ style }: Props) => {
  const { styles, isLight } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();

  return (
    <View style={[styles.container, style]}>
      {isLight ? (
        <Image source={EmptyDataPNG} style={styles.image} />
      ) : (
        <RcIconEmptyTokenDark style={styles.image} />
      )}
      <Text style={styles.text}>{t('page.tokenDetail.marketInfo.empty')}</Text>
    </View>
  );
};

export default EmptyData;

const getStyles = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    position: 'relative',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 4,
  },
  image: {
    width: 163,
    height: 126,
  },
  text: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '400',
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-secondary'],
  },
}));
