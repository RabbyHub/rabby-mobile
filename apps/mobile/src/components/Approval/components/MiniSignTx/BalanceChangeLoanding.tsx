import { RoundedFontStyles } from '@/core/utils/fonts';
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useThemeTurbo } from '@/hooks/theme';
import { CustomSkeleton } from '@/components2024/CustomSkeleton';
import { Text } from '@/components/Typography';

export const BalanceChangeLoading = () => {
  const { t } = useTranslation();
  const { colorsTurbo } = useThemeTurbo();

  const styles = React.useMemo(
    () =>
      StyleSheet.create({
        container: {
          paddingVertical: 16,
          paddingHorizontal: 12,
          backgroundColor: colorsTurbo['neutral-bg-2'],
          borderRadius: 8,
          borderCurve: 'continuous',
          marginBottom: 16,
        },
        title: {
          color: colorsTurbo['neutral-title-1'],
          ...RoundedFontStyles.bold,
          fontSize: 14,
          fontStyle: 'normal',
          lineHeight: 18,
        },
        row: {
          paddingTop: 15,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        },
      }),
    [colorsTurbo],
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        {t('page.signTx.balanceChange.successTitle')}
      </Text>
      <View style={styles.row}>
        <CustomSkeleton circle width={24} height={24} />
        <CustomSkeleton
          width={158}
          height={20}
          style={{ borderRadius: 8, borderCurve: 'continuous' }}
        />
      </View>
      <View style={styles.row}>
        <CustomSkeleton circle width={24} height={24} />
        <CustomSkeleton
          width={158}
          height={20}
          style={{ borderRadius: 8, borderCurve: 'continuous' }}
        />
      </View>
    </View>
  );
};
