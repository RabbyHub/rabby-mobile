import React, { useMemo } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import type { KeyringAccount } from '@rabby-wallet/keyring-utils';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

import { getAccountIdentityKey } from './accountSelectHelpers';

export type StackedWalletAvatarAccount = Pick<
  KeyringAccount,
  'address' | 'type' | 'brandName'
>;

export type StackedWalletAvatarsProps = {
  accounts: readonly StackedWalletAvatarAccount[];
  size?: number;
  maxCount?: number;
  overlap?: number;
  borderColor?: string;
  style?: StyleProp<ViewStyle>;
};

export const StackedWalletAvatars: React.FC<StackedWalletAvatarsProps> = ({
  accounts,
  size = 18,
  maxCount = 3,
  overlap,
  borderColor,
  style,
}) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });

  const visibleAccounts = useMemo(
    () => accounts.slice(0, Math.max(1, maxCount)),
    [accounts, maxCount],
  );

  if (!visibleAccounts.length) {
    return null;
  }

  const effectiveOverlap = overlap ?? Math.round(size * 0.35);
  const step = Math.max(4, size - effectiveOverlap);
  const borderWidth = size >= 28 ? 2 : 1.5;
  const radius = Math.max(4, Math.round(size * 0.3));
  const totalWidth = size + (visibleAccounts.length - 1) * step;
  const resolvedBorderColor = borderColor ?? colors2024['neutral-bg-1'];

  return (
    <View
      style={[
        styles.container,
        {
          width: totalWidth,
          height: size,
        },
        style,
      ]}>
      {visibleAccounts.map((account, index) => (
        <View
          key={`${getAccountIdentityKey(account)}-${index}`}
          style={[
            styles.avatarSlot,
            {
              left: index * step,
              width: size,
              height: size,
              borderRadius: radius,
              borderWidth,
              borderColor: resolvedBorderColor,
              zIndex: index + 1,
            },
          ]}>
          <WalletIcon
            type={account.brandName || account.type}
            address={account.address}
            width={size - borderWidth * 2}
            height={size - borderWidth * 2}
            borderRadius={Math.max(2, radius - borderWidth)}
          />
        </View>
      ))}
    </View>
  );
};

const getStyle = createGetStyles2024(() => ({
  container: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarSlot: {
    position: 'absolute',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
}));
