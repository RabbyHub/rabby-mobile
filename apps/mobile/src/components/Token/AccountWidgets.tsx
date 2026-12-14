import { AddressItem } from '@/components2024/AddressItem/AddressItem';
import type { Account } from '@/core/startupServices/preference';
import { useThemeTurbo } from '@/hooks/theme';
import { ellipsisAddress } from '@/utils/address';
import { createGetStylesTurbo } from '@/utils/styles';
import type { ViewStyle } from 'react-native';
import { View } from 'react-native';
import { Text } from '@/components/Typography';

export function AccountInfoInTokenRow({
  ownerAccount,
  containerStyle,
}: {
  ownerAccount?: Account | null;
  containerStyle?: ViewStyle;
}) {
  const { styles } = useThemeTurbo({
    getStyle: getAccountInfoInTokenRowStyle,
  });

  if (!ownerAccount) {
    return null;
  }

  return (
    <AddressItem account={ownerAccount} style={styles.root}>
      {({ WalletIcon }) => {
        return (
          <View style={[styles.accountContainer, containerStyle]}>
            <WalletIcon style={styles.walletIcon} />
            <Text
              style={styles.accountAddress}
              numberOfLines={1}
              ellipsizeMode="tail">
              {ownerAccount.aliasName || ellipsisAddress(ownerAccount?.address)}
            </Text>
          </View>
        );
      }}
    </AddressItem>
  );
}

const getAccountInfoInTokenRowStyle = createGetStylesTurbo(
  ({ colorsTurbo }) => {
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
        color: colorsTurbo['neutral-secondary'],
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
  },
);
