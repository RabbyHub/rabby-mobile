import React from 'react';
import { View } from 'react-native';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { formatAmountValueKMB } from '../util';
import { Text } from '@/components/Typography';
import { Skeleton } from '@rneui/themed';
import { LoadingLinear } from './TokenPriceChart/LoadingLinear';

interface Props {
  usdValue: string;
  amount: number;
  status?: 'ready' | 'loading' | 'unavailable';
}
const BalanceOverview: React.FC<Props> = ({
  usdValue,
  amount,
  status = 'ready',
}) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });

  return (
    <View style={styles.container}>
      {status === 'loading' ? (
        <Skeleton
          testID="token-detail-amount-loading"
          width={181}
          height={42}
          style={styles.skeleton}
          LinearGradientComponent={LoadingLinear}
        />
      ) : (
        <Text style={styles.amount}>
          {status === 'unavailable'
            ? '--'
            : formatAmountValueKMB(amount, 4, true)}
        </Text>
      )}
      <View style={styles.usdValueContainer}>
        {status === 'loading' ? (
          <Skeleton
            testID="token-detail-usd-loading"
            width={100}
            height={20}
            style={styles.skeleton}
            LinearGradientComponent={LoadingLinear}
          />
        ) : (
          <Text style={styles.usdValue}>
            {status === 'unavailable' ? '--' : `≈$${usdValue}`}
          </Text>
        )}
      </View>
    </View>
  );
};

export default BalanceOverview;

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  skeleton: {
    borderRadius: 4,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-5'],
  },
  amount: {
    fontSize: 38,
    lineHeight: 42,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  usdValue: {
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-secondary'],
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
  },
  usdValueContainer: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
}));
