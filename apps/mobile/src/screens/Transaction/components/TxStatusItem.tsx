import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import RcIconSuccess from '@/assets2024/icons/history/IconSuccess.svg';
import RcIconPending from '@/assets2024/icons/history/IconPending.svg';
import RcIconFail from '@/assets2024/icons/history/IconFail.svg';
import { Text } from '@/components/Typography';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';

export const TxStatusItem = ({
  status,
  withText,
  isPending,
  showSuccess,
}: {
  showSuccess?: boolean;
  isPending?: boolean;
  status: number;
  withText?: boolean;
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const spinValue = useRef(new Animated.Value(0)).current;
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

  if (isPending) {
    return (
      <View style={styles.container}>
        <Animated.View
          style={{
            transform: [{ rotate: spin }],
          }}>
          <RcIconPending width={18} height={18} />
        </Animated.View>
        {withText && (
          <Text
            style={[
              styles.statusItemText,
              { color: colorsTurbo['orange-default'] },
            ]}>
            {t('page.transactions.detail.Pending')}
          </Text>
        )}
      </View>
    );
  }

  return status === 1 ? (
    !withText && !showSuccess ? null : (
      <View style={styles.container}>
        <RcIconSuccess width={18} height={18} />
        {withText && (
          <Text style={styles.statusItemText}>
            {t('page.transactions.detail.Succeeded')}
          </Text>
        )}
      </View>
    )
  ) : (
    <View style={styles.container}>
      <RcIconFail width={18} height={18} />
      {withText && (
        <Text
          style={[
            styles.statusItemText,
            { color: colorsTurbo['red-default'] },
          ]}>
          {t('page.transactions.detail.Failed')}
        </Text>
      )}
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  statusItemText: {
    color: colorsTurbo['green-default'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    marginLeft: 4,
  },
}));
