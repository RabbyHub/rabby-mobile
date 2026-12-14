import { RcIconTagYou } from '@/assets/icons/address';
import { NameAndAddress } from '@/components/NameAndAddress';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import React, { useMemo } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';

export const GnosisAdminItem = ({
  accounts,
  address,
  style,
}: {
  accounts: string[];
  address: string;
  style?: ViewStyle;
}) => {
  const addressInWallet = useMemo(
    () => accounts.find(addr => isSameAddress(addr, address)),
    [accounts, address],
  );
  const { styles } = useThemeTurbo({ getStyle });

  return (
    <View style={[styles.listItem, style]}>
      <View style={styles.listItemContent}>
        <NameAndAddress
          style={styles.addressContainer}
          address={address}
          nameStyle={styles.aliasName}
          addressStyle={styles.address}
        />
        {addressInWallet ? <RcIconTagYou /> : null}
      </View>
    </View>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  listItem: {
    width: '100%',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colorsTurbo['neutral-line'],
    paddingVertical: 13,
  },
  listItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  addressContainer: {
    flexShrink: 1,
    minWidth: 0,
  },
  tag: {
    borderColor: colorsTurbo['brand-default'],
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 90,
    borderCurve: 'continuous',
    paddingHorizontal: 6,
    paddingVertical: 1,
    fontSize: 12,
    lineHeight: 14,
    color: colorsTurbo['brand-default'],
    fontFamily: 'SF Pro Rounded',
  },
  aliasName: {
    fontSize: 15,
    fontWeight: '500',
    color: colorsTurbo['neutral-title-1'],
    marginRight: 4,
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
  },
  address: {
    fontSize: 15,
    lineHeight: 18,
  },
}));
