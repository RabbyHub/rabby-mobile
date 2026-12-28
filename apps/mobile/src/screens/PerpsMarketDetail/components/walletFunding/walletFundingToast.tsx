import IconFailedCC from '@/assets2024/icons/bridge/IconFailedCC.svg';
import IconPendingCC from '@/assets2024/icons/bridge/IconPendingCC.svg';
import IconSelectCC from '@/assets2024/icons/bridge/IconSelectCC.svg';
import { toast, toastWithIcon } from '@/components2024/Toast';
import { ThemeColors2024 } from '@/constant/theme';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import type { SvgProps } from 'react-native-svg';

const styles = StyleSheet.create({
  iconSpacing: {
    marginRight: 6,
  },
});

const SpinningBridgePendingIcon: React.FC<SvgProps> = ({
  width = 16,
  height = 16,
  style,
}) => {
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
      style={[
        styles.iconSpacing,
        style,
        {
          transform: [
            {
              rotate: rotation.interpolate({
                inputRange: [0, 1],
                outputRange: ['0deg', '360deg'],
              }),
            },
          ],
        },
      ]}>
      <IconPendingCC
        width={width}
        height={height}
        color={ThemeColors2024.light['brand-default']}
      />
    </Animated.View>
  );
};

const BridgeSuccessIcon: React.FC<SvgProps> = ({
  width = 16,
  height = 16,
  style,
}) => (
  <IconSelectCC
    width={width}
    height={height}
    color={ThemeColors2024.light['green-default']}
    style={style}
  />
);

const BridgeErrorIcon: React.FC<SvgProps> = ({
  width = 16,
  height = 16,
  style,
}) => (
  <IconFailedCC
    width={width}
    height={height}
    color={ThemeColors2024.light['red-default']}
    style={style}
  />
);

const loadingToast = toastWithIcon(SpinningBridgePendingIcon);
const successToast = toastWithIcon(BridgeSuccessIcon);
const errorToast = toastWithIcon(BridgeErrorIcon);

export const showWalletOrderLoadingToast = (
  message: string,
  duration: number,
) =>
  loadingToast(message, {
    duration,
    position: toast.positions.TOP + 80,
    hideOnPress: false,
  });

export const showWalletOrderSuccessToast = (message: string, duration = 3000) =>
  successToast(message, {
    duration,
    position: toast.positions.TOP + 80,
  });

export const showWalletOrderErrorToast = (message: string, duration = 4000) =>
  errorToast(message, {
    duration,
    position: toast.positions.TOP + 80,
  });
