import React from 'react';
import { useThemeTurbo } from '@/hooks/theme';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { createGetStylesTurbo } from '@/utils/styles';
import { StyleProp, TextStyle, View } from 'react-native';
import { KeyringAccountWithAlias } from '@/hooks/account';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { Text } from '@/components/Typography';
import { ellipsisAddress } from '@/utils/address';

export const AccountOverview = ({
  account,
  logoSize = 14,
  textStyle,
}: {
  account: KeyringAccountWithAlias;
  logoSize?: number;
  textStyle?: StyleProp<TextStyle>;
}) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  return (
    <View style={styles.accountBox}>
      <View style={styles.relative}>
        <WalletIcon
          type={account.type as KEYRING_TYPE}
          address={account.address}
          style={[
            styles.walletIcon,
            {
              width: logoSize,
              height: logoSize,
            },
          ]}
          width={logoSize}
          height={logoSize}
        />
      </View>
      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        style={[styles.titleText, textStyle]}>
        {account.aliasName || ellipsisAddress(account.address)}
      </Text>
    </View>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  accountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  walletIcon: {
    width: 14,
    height: 14,
    borderRadius: 4,
    borderCurve: 'continuous',
  },
  relative: {
    position: 'relative',
  },
  titleText: {
    flexShrink: 1,
    flex: 1,
    minWidth: 0,
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    flexWrap: 'nowrap',
  },
}));
