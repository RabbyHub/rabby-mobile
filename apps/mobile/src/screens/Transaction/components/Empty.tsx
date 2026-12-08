import IconEmpty from '@/assets2024/images/lending/empty.png';
import IconEmptyDark from '@/assets2024/images/lending/empty-dark.png';
import { useThemeTurbo, useThemeColorsOld } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Image, View, ViewProps } from 'react-native';
import { Text } from '@/components/Typography';

export const Empty = ({
  style,
  isShowDesc = true,
  title,
}: {
  style?: ViewProps['style'];
  title?: string;
  isShowDesc?: boolean;
}) => {
  const { t } = useTranslation();
  const colors = useThemeColorsOld();
  const { styles, isLight } = useThemeTurbo({ getStyle });

  return (
    <View style={[styles.container, style]}>
      <View style={styles.empty}>
        <Image
          source={isLight ? IconEmpty : IconEmptyDark}
          style={styles.image}
        />
        <Text style={styles.title}>
          {title || t('page.activities.signedTx.empty.title')}
        </Text>
      </View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colors, colorsTurbo, isLight }) => ({
  container: {
    height: '80%',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    color: colorsTurbo['neutral-info'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '400',
    // longer locales wrap; keep every line centered
    textAlign: 'center',
  },
  desc: {
    color: colors['neutral-body'],
    fontSize: 14,
    lineHeight: 17,
  },
  image: {
    marginTop: 200,
    marginBottom: 16,
    width: 163,
    height: 126,
  },
}));
