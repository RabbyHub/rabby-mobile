import React, { memo } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/components/Typography';
import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';

type CustomTestnetAssetDividerProps = {
  style?: StyleProp<ViewStyle>;
};

export const CustomTestnetAssetDivider = memo(
  ({ style }: CustomTestnetAssetDividerProps) => {
    const { styles } = useThemeTurbo({ getStyle });
    const { t } = useTranslation();

    return (
      <View style={[styles.container, style]}>
        <View style={styles.line} />
        <Text style={styles.text}>
          {t('page.multiAddressAssets.customNetworkTokenHeader')}
        </Text>
        <View style={styles.line} />
      </View>
    );
  },
);

const getStyle = createGetStylesTurbo(({ colorsTurbo }) =>
  StyleSheet.create({
    container: {
      height: 16,
      marginTop: 12,
      marginBottom: 17,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16.5,
      gap: 12,
    },
    line: {
      flex: 1,
      height: 1,
      backgroundColor: colorsTurbo['neutral-line'],
    },
    text: {
      color: '#9A9CA9',
      fontFamily: 'SF Pro Rounded',
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '400',
    },
  }),
);
