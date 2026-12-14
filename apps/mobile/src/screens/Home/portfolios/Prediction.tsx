import React from 'react';
import { View, ViewStyle } from 'react-native';

import { Card } from '@/components';

import { PortfolioHeader } from '../components/PortfolioDetail';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { formatAmount } from '@/utils/number';
import { formatAssetNetworth } from '@/utils/math';
import { IProtocolPortfolio } from '@/store/protocols';
import { Text } from '@/components/Typography';

export default React.memo(
  ({
    name,
    data,
    style,
  }: {
    name: string;
    data: IProtocolPortfolio;
    style?: ViewStyle;
  }) => {
    const portfolio = data._originPortfolio;
    const { styles } = useThemeTurbo({ getStyle: getStyles });

    return (
      <Card style={style}>
        <PortfolioHeader data={data} name={name} showDescription />
        <View style={styles.poolContainer}>
          <Text style={styles.nameText}>{portfolio.detail.name}</Text>
          <View style={styles.container}>
            {/* <View style={styles.header}>
              <Text style={styles.headerText}>
                {t('component.Prediction.side')}
              </Text>
              <Text style={[styles.headerText, styles.contentTextRight]}>
                {t('component.Prediction.usdValue')}
              </Text>
            </View> */}
            <View style={styles.content}>
              <Text style={styles.contentText}>{portfolio.detail.side}</Text>
              <View style={styles.amountTextContainer}>
                <Text style={[styles.contentText, styles.contentTextRight]}>
                  {formatAssetNetworth(portfolio.stats.net_usd_value ?? 0)}
                </Text>
                <Text style={[styles.amountText, styles.contentTextRight]}>
                  {formatAmount(portfolio.detail.amount ?? 0)}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </Card>
    );
  },
);

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  poolContainer: {
    paddingHorizontal: 8,
    backgroundColor: colorsTurbo['neutral-bg-2'],
    paddingTop: 8,
    paddingBottom: 6,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  container: {
    marginTop: 8,
    gap: 4,
  },
  nameText: {
    fontSize: 12,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  content: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerText: {
    fontSize: 14,
    flex: 1,
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
  },
  contentText: {
    fontSize: 14,
    flex: 1,
    fontWeight: '700',
    color: colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
  },
  amountText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    fontWeight: 500,
    lineHeight: 16,
    color: colorsTurbo['neutral-secondary'],
  },
  amountTextContainer: {
    display: 'flex',
    flexDirection: 'column',
  },
  contentTextRight: {
    textAlign: 'right',
  },
}));
