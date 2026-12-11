import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Skeleton } from '@rneui/themed';
import React from 'react';
import { View } from 'react-native';
import {
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
} from 'react-native-reanimated';
import { LineChart } from 'react-native-wagmi-charts';
import { LoadingLinear } from './LoadingLinear';
import { CurvePoint } from '@/hooks/useCurve';
import { TabKey } from './TimeTab';
import { AnimateableText } from '@/components/Typography';

export const DataHeaderInfo = ({
  activeKey,
  currentPercentChange,
  currentIsLoss,
  currentBalance,
  data,
}: {
  activeKey: TabKey;
  currentPercentChange: string;
  currentIsLoss: boolean;
  currentBalance: string;
  data?: CurvePoint[];
}) => {
  const { styles, colors, colorsTurbo } = useThemeTurbo({ getStyle });

  const { currentIndex } = LineChart.useChart();

  const usdValue = useDerivedValue(() => {
    return data?.[currentIndex?.value]
      ? data?.[currentIndex.value].netWorth
      : currentBalance;
  }, [data, currentBalance, currentIndex.value, currentPercentChange]);

  const usdValueAnimatedProps = useAnimatedProps(() => {
    return {
      text: usdValue.value,
    };
  });

  const percentChange = useDerivedValue(() => {
    return data?.[currentIndex?.value]?.changePercent !== undefined
      ? `${data?.[currentIndex?.value]?.isLoss ? '-' : '+'}${
          data?.[currentIndex.value].changePercent
        }(${data?.[currentIndex.value].change})`
      : currentPercentChange
      ? `${currentIsLoss ? '-' : '+'}${currentPercentChange}`
      : '';
  }, [data, currentIsLoss, currentPercentChange, currentIndex]);

  const percentChangeAnimatedProps = useAnimatedProps(() => {
    return {
      text: percentChange.value,
    };
  });

  const lossStyleProps = useAnimatedStyle(() => {
    if (data?.[currentIndex?.value]) {
      return {
        ...styles.percent,
        color: data?.[currentIndex?.value]?.isLoss
          ? colorsTurbo['red-default']
          : colorsTurbo['green-default'],
      };
    }
    return {
      ...styles.percent,
      color: currentIsLoss
        ? colorsTurbo['red-default']
        : colorsTurbo['green-default'],
    };
  }, [currentIsLoss, data, currentIndex, colors, styles]);

  const dateTime = useDerivedValue(() => {
    return (
      (data?.[currentIndex?.value]
        ? activeKey === '24h'
          ? data?.[currentIndex?.value]?.clockTimeString
          : data?.[currentIndex?.value]?.dateTimeString
        : '') || ''
    );
  }, [data, currentIndex, activeKey]);

  const dateTimeAnimatedProps = useAnimatedProps(() => {
    return {
      text: dateTime.value,
    };
  });

  return (
    <>
      <View style={styles.wrapper}>
        <View style={styles.balanceChangeWrapper}>
          <View
            // eslint-disable-next-line react-native/no-inline-styles
            style={{
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}>
            <AnimateableText
              style={styles.usdValue}
              animatedProps={usdValueAnimatedProps}
            />
            <View style={styles.changeSection}>
              <AnimateableText
                style={lossStyleProps}
                animatedProps={percentChangeAnimatedProps}
              />
              <AnimateableText
                style={styles.changeTime}
                animatedProps={dateTimeAnimatedProps}
              />
            </View>
          </View>
        </View>
      </View>
    </>
  );
};

export const DataHeaderInfoSkeleton = () => {
  const { styles } = useThemeTurbo({ getStyle });
  return (
    <>
      <View style={styles.wrapper}>
        <View style={styles.balanceChangeWrapper}>
          <Skeleton
            width={181}
            height={42}
            style={styles.skeleton}
            LinearGradientComponent={LoadingLinear}
          />
          <Skeleton
            width={100}
            height={20}
            style={[
              styles.skeleton,
              { borderRadius: 4, borderCurve: 'continuous' },
            ]}
            LinearGradientComponent={LoadingLinear}
          />
        </View>
      </View>
    </>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  wrapper: {
    gap: 8,
    height: 74,
  },

  balanceChangeWrapper: {
    flexDirection: 'column',
    gap: 7,
  },
  changeTime: {
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 20,
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    marginLeft: 4,
  },
  changeSection: {
    flexDirection: 'row',
    gap: 2,
    marginTop: 4,
    alignItems: 'center',
    // justifyContent: 'center',
  },
  usdValue: {
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
    fontSize: 42,
    lineHeight: 46,
    fontWeight: '800',
  },
  percent: {
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    position: 'relative',
  },
  skeleton: {
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
  },
}));
