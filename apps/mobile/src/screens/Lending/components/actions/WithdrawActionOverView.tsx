import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { PopupDetailProps } from '../../type';
import { isHFEmpty } from '../../utils';
import HealthFactorText from '../HealthFactorText';
import { formatTokenAmount } from '@/utils/number';
import { useTranslation } from 'react-i18next';
import { formatNetworth } from '@/utils/math';
import { Text } from '@/components/Typography';
import { ellipsisSymbol } from '../../utils/format';

const WithdrawActionOverView: React.FC<
  PopupDetailProps & {
    amount?: string;
    afterHF?: string;
    afterSupply?: {
      balance: string;
      balanceUSD: string;
    };
  }
> = ({ reserve, userSummary, afterHF, afterSupply, amount }) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();
  const { healthFactor = '0' } = userSummary;
  const availableText = useMemo(() => {
    return `${formatNetworth(Number(reserve.underlyingBalanceUSD || '0'))}`;
  }, [reserve.underlyingBalanceUSD]);
  const displaySymbol = useMemo(
    () => ellipsisSymbol(reserve.reserve.symbol),
    [reserve.reserve.symbol],
  );

  return (
    <View style={styles.container}>
      <Text style={styles.header}>{t('page.Lending.popup.title')}</Text>
      <View style={styles.content}>
        <View style={styles.item}>
          <Text style={styles.title}>
            {t('page.Lending.withdrawDetail.remainingSupply')}
          </Text>
          <View style={styles.availableValueContainer}>
            <Text style={styles.availableValue}>
              {amount
                ? `${formatTokenAmount(
                    reserve?.underlyingBalance || '0',
                  )} ${displaySymbol} → ${formatTokenAmount(
                    afterSupply?.balance || '0',
                  )} ${displaySymbol}`
                : `${formatTokenAmount(
                    reserve?.underlyingBalance || '0',
                  )} ${displaySymbol}`}
            </Text>
          </View>
        </View>
        <View style={[styles.item, styles.hfDescContainer]}>
          <Text style={styles.hfDesc}>
            {afterSupply
              ? `${availableText} → ${formatNetworth(
                  Number(afterSupply.balanceUSD || '0'),
                )}`
              : availableText}
          </Text>
        </View>

        <View
          style={[
            styles.item,
            styles.hfContainer,
            isHFEmpty(Number(healthFactor || '0')) && styles.hidden,
          ]}>
          <Text style={styles.title}>{t('page.Lending.hf')}</Text>
          <Text style={styles.hfValue}>
            {afterHF ? (
              <>
                <HealthFactorText healthFactor={healthFactor} />
                <Text style={styles.arrow}>→</Text>
                <HealthFactorText healthFactor={afterHF} />
              </>
            ) : (
              <HealthFactorText healthFactor={healthFactor} />
            )}
          </Text>
        </View>
        <View
          style={[
            styles.item,
            styles.hfDescContainer,
            isHFEmpty(Number(healthFactor || '0')) && styles.hidden,
          ]}>
          <Text style={styles.hfDesc}>
            {t('page.Lending.popup.liquidationAt')}
          </Text>
        </View>
      </View>
    </View>
  );
};

export default WithdrawActionOverView;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    position: 'relative',
    width: '100%',
    marginTop: 24,
  },
  header: {
    color: colorsTurbo['neutral-title-1'],
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  content: {
    marginTop: 12,
    paddingVertical: 16,
    paddingTop: 20,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-line'],
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  item: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  title: {
    color: colorsTurbo['neutral-foot'],
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
  },
  availableValueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  availableValue: {
    flex: 1,
    textAlign: 'right',
    color: colorsTurbo['neutral-title-1'],
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  hfContainer: {
    gap: 6,
    marginTop: 26,
  },
  hidden: {
    display: 'none',
  },
  hfValue: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignSelf: 'flex-start',
  },
  hfDesc: {
    color: colorsTurbo['neutral-body'],
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
  },
  hfDescContainer: {
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  arrow: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
}));
