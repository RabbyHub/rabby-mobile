import { useTheme2024 } from '@/hooks/theme';
import { useCustomRPCStatus } from '@/hooks/useCustomRPC';
import { createGetStyles2024 } from '@/utils/styles';
import { CHAINS_ENUM } from '@/types/chain';
import React from 'react';
import { View, ViewStyle } from 'react-native';

export interface RPCStatusBadgeProps {
  size?: number;
  children?: React.ReactNode;
  style?: ViewStyle;
  chainEnum?: CHAINS_ENUM;
  badgeStyle?: ViewStyle;
  badgeSize?: number;
}

const RPCStatusBadgeFrame = ({
  size,
  children,
  style,
}: Pick<RPCStatusBadgeProps, 'size' | 'children' | 'style'>) => {
  return (
    <View
      style={[
        STATIC_CONTAINER_STYLE,
        size
          ? {
              width: size,
              height: size,
            }
          : {},
        style,
      ]}>
      {children}
    </View>
  );
};

const RPCStatusBadgeView = ({
  size,
  children,
  style,
  badgeStyle,
  badgeSize,
  rpcStatus,
}: RPCStatusBadgeProps & {
  rpcStatus: 'success' | 'error';
}) => {
  const { styles } = useTheme2024({ getStyle: getStyles });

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

export const RPCStatusBadge = (props: RPCStatusBadgeProps) => {
  const rpcStatus = useCustomRPCStatus(props.chainEnum);

  if (!rpcStatus) {
    return (
      <RPCStatusBadgeFrame size={props.size} style={props.style}>
        {props.children}
      </RPCStatusBadgeFrame>
    );
  }

  return <RPCStatusBadgeView {...props} rpcStatus={rpcStatus} />;
};

const STATIC_CONTAINER_STYLE: ViewStyle = {
  position: 'relative',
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
