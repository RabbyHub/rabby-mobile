import { apiCustomRPC } from '@/core/apis';
import { useTheme2024 } from '@/hooks/theme';
import { useCustomRPC, useCustomRPCStatus } from '@/hooks/useCustomRPC';
import { createGetStyles2024 } from '@/utils/styles';
import { CHAINS_ENUM } from '@/types/chain';
import { useRequest } from 'ahooks';
import React, { useMemo } from 'react';
import { View, ViewStyle } from 'react-native';

export interface RPCStatusBadgeProps {
  size?: number;
  children?: React.ReactNode;
  style?: ViewStyle;
  chainEnum?: CHAINS_ENUM;
  badgeStyle?: ViewStyle;
  badgeSize?: number;
}
export const RPCStatusBadge = ({
  size,
  children,
  style,
  chainEnum,
  badgeStyle,
  badgeSize,
}: RPCStatusBadgeProps) => {
  const {
    styles,
    colors2024,
    classicalColors: colors,
  } = useTheme2024({ getStyle: getStyles });
  const rpcStatus = useCustomRPCStatus(chainEnum);

  return (
    <View
      style={[
        styles.container,
        size
          ? {
              width: size,
              height: size,
            }
          : {},
        style,
      ]}>
      {children}
      {rpcStatus ? (
        <View
          style={[
            styles.badge,
            rpcStatus === 'error' ? styles.badgeError : null,
            badgeStyle,
            badgeSize ? { width: badgeSize, height: badgeSize } : null,
          ]}
        />
      ) : null}
    </View>
  );
};

const getStyles = createGetStyles2024(
  ({ colors2024, classicalColors: colors }) => {
    return {
      container: {
        position: 'relative',
      },
      badge: {
        position: 'absolute',
        top: -4,
        right: -4,
        borderRadius: 1000,
        borderCurve: 'continuous',
        width: 12,
        height: 12,
        backgroundColor: colors['green-default'],
        borderWidth: 1,
        borderColor: colors2024['neutral-title-2'],
      },
      badgeError: {
        backgroundColor: colors['red-default'],
      },
    };
  },
);
