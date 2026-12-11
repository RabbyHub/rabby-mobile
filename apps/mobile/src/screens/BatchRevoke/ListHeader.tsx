import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { getCellWidths } from './Cell';
import { Text } from '@/components/Typography';

export const ListHeader = () => {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({
    getStyle,
  });

  return (
    <View style={styles.root}>
      <View style={styles.asset}>
        <Text style={styles.headerText}>{t('page.approvals.asset')}</Text>
      </View>
      <View style={styles.revokeFrom}>
        <Text style={styles.headerText}>{t('page.approvals.revokeFrom')}</Text>
      </View>
      <View style={styles.gasFee}>
        <Text style={styles.headerText}>{t('page.approvals.gasFee')}</Text>
      </View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  const CELL_WIDTH = getCellWidths();

  return {
    root: {
      marginHorizontal: 12,
      backgroundColor: colorsTurbo['neutral-bg-2'],
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 6,
      borderCurve: 'continuous',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    asset: {
      width: CELL_WIDTH.ASSET,
    },
    revokeFrom: {
      width: CELL_WIDTH.REVOKE_FROM,
    },
    gasFee: {
      width: CELL_WIDTH.GAS_FEE,
    },
    headerText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      fontWeight: '400',
      lineHeight: 18,
      color: colorsTurbo['neutral-secondary'],
    },
  };
});
