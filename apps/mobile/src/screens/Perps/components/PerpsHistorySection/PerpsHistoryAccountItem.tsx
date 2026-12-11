import {
  RcIconDepositCC,
  RcIconTransferCC,
  RcIconWithdrawCC,
} from '@/assets2024/icons/perps';
import { AccountHistoryItem } from '@/hooks/perps/usePerpsStore';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { sinceTime } from '@/utils/time';
import React, { memo, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, TouchableOpacity, View } from 'react-native';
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
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const spinValue = useRef(new Animated.Value(0)).current;
  const isRealDeposit = type === 'deposit' || type === 'receive';
  const isTransfer = type === 'transfer';
  const isTransferToSpot = isTransfer && destinationDex === 'spot';
  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  useEffect(() => {
    Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ).start();
  }, [spinValue]);

  const renderIcon = () => {
    if (isTransfer) {
      return (
        <RcIconTransferCC
          color={colorsTurbo['neutral-body']}
          bgColor={colorsTurbo['neutral-bg-5']}
          width={46}
          height={46}
        />
      );
    }
    if (isRealDeposit) {
      return (
        <RcIconDepositCC
          color={colorsTurbo['neutral-body']}
          bgColor={colorsTurbo['neutral-bg-5']}
          width={46}
          height={46}
        />
      );
    }
    return (
      <RcIconWithdrawCC
        color={colorsTurbo['neutral-body']}
        bgColor={colorsTurbo['neutral-bg-5']}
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

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  card: {
    borderRadius: 16,
    borderCurve: 'continuous',
    paddingVertical: 14,
    paddingHorizontal: 12,
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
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
    color: colorsTurbo['neutral-body'],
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
    color: colorsTurbo['orange-default'],
  },
  completedStatus: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
  },
  amount: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
  },
  greenText: {
    color: colorsTurbo['green-default'],
  },
  redText: {
    color: colorsTurbo['red-default'],
  },
  timeText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-secondary'],
  },
}));
