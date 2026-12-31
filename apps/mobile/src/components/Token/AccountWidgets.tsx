import React from 'react';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import type { Account } from '@/core/startupServices/preference';
import { useTheme2024 } from '@/hooks/theme';
import { ellipsisAddress } from '@/utils/address';
import { createGetStyles2024 } from '@/utils/styles';
import type { ViewStyle } from 'react-native';
import { View } from 'react-native';
import { Text } from '@/components/Typography';

const AccountInfoInTokenRowInner = ({
  ownerAccount,
  containerStyle,
}: {
  ownerAccount?: Account | null;
  containerStyle?: ViewStyle;
}) => {
  const { styles } = useTheme2024({
    getStyle: getAccountInfoInTokenRowStyle,
  });

  if (!ownerAccount) return null;

  return (
    <View style={[styles.root, styles.accountContainer, containerStyle]}>
      <WalletIcon
        type={ownerAccount.brandName}
        address={ownerAccount.address}
        width={14}
        height={14}
        borderRadius={4}
        style={styles.walletIcon}
      />
      <Text
        style={styles.accountAddress}
        numberOfLines={1}
        ellipsizeMode="tail">
        {ownerAccount.aliasName || ellipsisAddress(ownerAccount.address)}
      </Text>
    </View>
  );
};

export const AccountInfoInTokenRow = React.memo(AccountInfoInTokenRowInner);

const getAccountInfoInTokenRowStyle = createGetStyles2024(({ colors2024 }) => {
  return {
    root: {
      flexShrink: 1,
      flex: 1,
      width: '100%',
      minWidth: 0,
    },
    accountContainer: {
      borderRadius: 12,
      borderCurve: 'continuous',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
      flexShrink: 1,
      minWidth: 0,
      width: '100%',
    },
    walletIcon: {
      width: 14,
      height: 14,
      borderRadius: 4,
      borderCurve: 'continuous',
      flexShrink: 0,
    },
    accountAddress: {
      color: colors2024['neutral-secondary'],
      fontSize: 13,
      lineHeight: 16,
      fontWeight: '500',
      fontFamily: 'SF Pro Rounded',
      marginHorizontal: 4,
      flexShrink: 1,
      flex: 1,
      minWidth: 0,
    },

    filterAccountClose: {
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
  };
});
