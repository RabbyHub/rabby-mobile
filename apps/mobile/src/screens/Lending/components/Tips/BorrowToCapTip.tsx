import React from 'react';
import { View } from 'react-native';

import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import WarningFillCC from '@/assets2024/icons/common/warning-circle-cc.svg';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';

const BorrowToCapTip = () => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      <WarningFillCC
        width={18}
        height={18}
        color={colorsTurbo['red-default']}
      />
      <Text style={styles.text}>
        {t('page.Lending.borrowOverview.reachCapTip')}
      </Text>
    </View>
  );
};

export default BorrowToCapTip;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colorsTurbo['red-light-1'],
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  text: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['red-default'],
    fontFamily: 'SF Pro Rounded',
  },
}));
