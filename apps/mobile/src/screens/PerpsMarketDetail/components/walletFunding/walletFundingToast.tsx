import IconFailedCC from '@/assets2024/icons/bridge/IconFailedCC.svg';
import IconPendingCC from '@/assets2024/icons/bridge/IconPendingCC.svg';
import IconSelectCC from '@/assets2024/icons/bridge/IconSelectCC.svg';
import { Text } from '@/components/Typography';
import { toast } from '@/components2024/Toast';
import { ThemeColors2024 } from '@/constant/theme';
import { IS_IOS } from '@/core/native/utils';
import { RoundedFontStyles } from '@/core/utils/fonts';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

const TOAST_ICON_SIZE = 18;

const styles = StyleSheet.create({
  // Toast's built-in containerInner already applies paddingHorizontal: 12 and
  // paddingVertical: IS_IOS ? 10 : 8 (minHeight: 44). Adding the remainder
  // inside keeps total padding at 12px x 16px and single-line height at 44px.
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: IS_IOS ? 2 : 4,
  },
  iconBox: {
    width: TOAST_ICON_SIZE,
    height: TOAST_ICON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
    flexShrink: 0,
  },
  text: {
    ...RoundedFontStyles.medium,
    flexShrink: 1,
    color: ThemeColors2024.light['neutral-InvertHighlight'],
    fontSize: 16,
    lineHeight: 20,
  },
  toastContainer: {
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: ThemeColors2024.light['neutral-black'],
  },
});

const SpinningBridgePendingIcon: React.FC = () => {
  const rotation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 1500,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [rotation]);

  return (
    <Animated.View
      style={{
        transform: [
          {
            rotate: rotation.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', '360deg'],
            }),
          },
        ],
      }}>
      <IconPendingCC
        width={TOAST_ICON_SIZE}
        height={TOAST_ICON_SIZE}
        color={ThemeColors2024.light['brand-default']}
      />
    </Animated.View>
  );
};

const showWalletOrderToast = ({
  icon,
  message,
  duration,
  hideOnPress,
}: {
  icon: React.ReactNode;
  message: string;
  duration: number;
  hideOnPress?: boolean;
}) =>
  toast.show(
    () => (
      <View style={styles.content}>
        <View style={styles.iconBox}>{icon}</View>
        <Text style={styles.text}>{message}</Text>
      </View>
    ),
    {
      duration,
      position: toast.positions.TOP + 80,
      hideOnPress,
      containerStyle: styles.toastContainer,
    },
  );

export const showWalletOrderLoadingToast = (
  message: string,
  duration: number,
) =>
  showWalletOrderToast({
    icon: <SpinningBridgePendingIcon />,
    message,
    duration,
    hideOnPress: false,
  });

export const showWalletOrderSuccessToast = (message: string, duration = 3000) =>
  showWalletOrderToast({
    icon: (
      <IconSelectCC
        width={TOAST_ICON_SIZE}
        height={TOAST_ICON_SIZE}
        color={ThemeColors2024.light['green-default']}
      />
    ),
    message,
    duration,
  });

export const showWalletOrderErrorToast = (message: string, duration = 4000) =>
  showWalletOrderToast({
    icon: (
      <IconFailedCC
        width={TOAST_ICON_SIZE}
        height={TOAST_ICON_SIZE}
        color={ThemeColors2024.light['red-default']}
      />
    ),
    message,
    duration,
  });
