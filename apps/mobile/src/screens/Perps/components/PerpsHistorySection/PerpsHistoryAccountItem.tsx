import {
  RcIconDepositCC,
  RcIconTransferCC,
  RcIconWithdrawCC,
} from '@/assets2024/icons/perps';
import { AccountHistoryItem } from '@/hooks/perps/usePerpsStore';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { sinceTime } from '@/utils/time';
import React, { memo, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, TouchableOpacity, View } from 'react-native';
import RcIconFailed from '@/assets2024/icons/bridge/IconFailedCC.svg';
import RcIconPending from '@/assets2024/icons/history/IconPending.svg';
import { Easing } from 'react-native-reanimated';
import { formatAssetUsdValue, formatPerpsUsdValue } from '@/utils/number';
import { Text } from '@/components/Typography';

interface HistoryAccountItemProps {
  data: AccountHistoryItem;
  onPress?: (item: AccountHistoryItem) => void;
}

const PerpsHistoryAccountItemComponent: React.FC<HistoryAccountItemProps> = ({
  data,
  onPress,
}) => {
  const { time, type, status, usdValue, destinationDex } = data;
  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const spinValue = useRef(new Animated.Value(0)).current;
  const isRealDeposit = type === 'deposit' || type === 'receive';
  const isTransfer = type === 'transfer';
  const isTransferToSpot = isTransfer && destinationDex === 'spot';
  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  useEffect(() => {
    if (status !== 'pending') {
      spinValue.setValue(0);
      return;
    }
    const animation = Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [spinValue, status]);

  const renderIcon = () => {
    if (isTransfer) {
      return (
        <RcIconTransferCC
          color={colors2024['neutral-body']}
          bgColor={colors2024['neutral-bg-5']}
          width={46}
          height={46}
        />
      );
    }
    if (isRealDeposit) {
      return (
        <RcIconDepositCC
          color={colors2024['neutral-body']}
          bgColor={colors2024['neutral-bg-5']}
          width={46}
          height={46}
        />
      );
    }
    return (
      <RcIconWithdrawCC
        color={colors2024['neutral-body']}
        bgColor={colors2024['neutral-bg-5']}
        width={46}
        height={46}
      />
    );
  };

  const titleText = isTransfer
    ? isTransferToSpot
      ? t('page.perps.history.transferToSpot')
      : t('page.perps.history.transferToPerps')
    : isRealDeposit
    ? t('page.perps.history.deposit')
    : t('page.perps.history.withdraw');

  const content = (
    <View style={styles.card}>
      <View style={styles.leftContent}>
        {renderIcon()}
        <View style={styles.textContainer}>
          <Text style={styles.title}>{titleText}</Text>
          {status === 'pending' ? (
            <View style={styles.pendingContainer}>
              <Text style={styles.pendingStatus}>
                {t('page.perps.history.status.pending')}
              </Text>
              <Animated.View
                style={{
                  transform: [{ rotate: spin }],
                }}>
                <RcIconPending width={18} height={18} />
              </Animated.View>
            </View>
          ) : status === 'failed' ? (
            <View style={styles.pendingContainer}>
              <Text style={styles.failedStatus}>
                {t('page.perps.pro.history.status.failed')}
              </Text>
              <RcIconFailed
                width={16}
                height={16}
                color={colors2024['red-default']}
              />
            </View>
          ) : (
            <Text style={styles.completedStatus}>
              {t('page.perps.history.status.completed')}
            </Text>
          )}
        </View>
      </View>

      <View style={styles.rightContent}>
        {status === 'success' ? (
          <>
            {!isTransfer && (
              <Text
                style={[
                  styles.amount,
                  isRealDeposit ? styles.greenText : styles.redText,
                ]}>
                {isRealDeposit ? '+' : '-'}
                {`${formatAssetUsdValue(usdValue)}`}
              </Text>
            )}
            <Text style={styles.timeText}>{sinceTime(time / 1000)}</Text>
          </>
        ) : status === 'failed' ? (
          <>
            {!isTransfer && (
              <Text style={[styles.amount, styles.failedAmount]}>
                {isRealDeposit ? '+' : '-'}
                {`${formatPerpsUsdValue(usdValue)}`}
              </Text>
            )}
            {time ? (
              <Text style={styles.timeText}>{sinceTime(time / 1000)}</Text>
            ) : null}
          </>
        ) : (
          <Text
            style={[
              styles.amount,
              isRealDeposit ? styles.greenText : styles.redText,
            ]}>
            {isRealDeposit ? '+' : '-'}
            {`${formatPerpsUsdValue(usdValue)}`}
          </Text>
        )}
      </View>
    </View>
  );

  if (isTransfer && onPress) {
    return (
      <TouchableOpacity activeOpacity={0.8} onPress={() => onPress(data)}>
        {content}
      </TouchableOpacity>
    );
  }
  return content;
};

export const PerpsHistoryAccountItem = memo(PerpsHistoryAccountItemComponent);

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  card: {
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingVertical: 14,
    paddingHorizontal: 12,
    backgroundColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-2'],
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  leftContent: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rightContent: {
    alignItems: 'flex-end',
    flexDirection: 'column',
    gap: 2,
  },

  textContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '500',
    color: colors2024['neutral-body'],
  },
  pendingContainer: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pendingStatus: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['orange-default'],
  },
  failedStatus: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['red-default'],
  },
  completedStatus: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['neutral-secondary'],
  },
  amount: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
  },
  failedAmount: {
    color: colors2024['neutral-secondary'],
  },
  greenText: {
    color: colors2024['green-default'],
  },
  redText: {
    color: colors2024['red-default'],
  },
  timeText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colors2024['neutral-secondary'],
  },
}));
