import { useThemeColors } from '@/hooks/theme';
import { useCustomRPCStatus } from '@/hooks/useCustomRPC';
import { createGetStyles } from '@/utils/styles';
import { CHAINS_ENUM } from '@/types/chain';
import React, { useMemo } from 'react';
import { View, ViewStyle } from 'react-native';

export interface RPCStatusBadgeProps {
  size?: number;
  children?: React.ReactNode;
  style?: ViewStyle;
  chainEnum?: CHAINS_ENUM;
  badgeStyle?: ViewStyle;
  badgeSize?: number;
  /**
   * Pre-resolved status for list-level callers, so rows do not each subscribe
   * to the custom RPC store or mount an independent request hook.
   * Use `null` for "no badge"; omit to let the component resolve it.
   */
  rpcStatus?: 'success' | 'error' | null;
}

const RPCStatusBadgeView = ({
  size,
  children,
  style,
  badgeStyle,
  badgeSize,
  rpcStatus,
}: RPCStatusBadgeProps) => {
  const colors = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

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

const RPCStatusBadgeWithStatus = (props: RPCStatusBadgeProps) => {
  const rpcStatus = useCustomRPCStatus(props.chainEnum);
  return <RPCStatusBadgeView {...props} rpcStatus={rpcStatus} />;
};

export const RPCStatusBadge = (props: RPCStatusBadgeProps) => {
  if (props.rpcStatus !== undefined) {
    return <RPCStatusBadgeView {...props} />;
  }
  return <RPCStatusBadgeWithStatus {...props} />;
};

const getStyles = createGetStyles(colors => {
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
      borderColor: colors['neutral-title-2'],
    },
    badgeError: {
      backgroundColor: colors['red-default'],
    },
  };
});
