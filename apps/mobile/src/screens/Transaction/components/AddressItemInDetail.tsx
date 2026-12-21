/* eslint-disable react-native/no-inline-styles */
import { CopyAddressIcon } from '@/components/AddressViewer/CopyAddress';
import { Text } from '@/components/Typography';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { getAliasName } from '@/core/apis/contact';
import { KeyringAccountWithAlias } from '@/hooks/account';
import { useTheme2024 } from '@/hooks/theme';
import { findAccountByPriority } from '@/utils/account';
import { ellipsisAddress } from '@/utils/address';
import { createGetStyles2024 } from '@/utils/styles';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import FastImage from 'react-native-fast-image';
import { useGetCexList } from '../hook';
import { DetailAddressText } from './DetailAddressText';

export type AddressItemInDetailProps = {
  address: string;
  accounts: KeyringAccountWithAlias[];
  /** @deprecated 交易详情页内地址已统一改为不可点击，仅保留属性兼容 */
  disableNavigate?: boolean;
  addressTextStyle?: React.ComponentProps<typeof Text>['style'];
};

/** 交易详情页内的地址展示项（纯展示不可点击跳转，外部地址仍保留复制按钮） */
export const AddressItemInDetail = ({
  address,
  accounts,
  addressTextStyle,
}: AddressItemInDetailProps) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });

  // 同一地址同时存在观察地址与本地已导入钱包时，按统一优先级选中高优账户
  const account = useMemo(() => {
    const matched = accounts.filter(item =>
      isSameAddress(item.address, address),
    );
    return matched.length ? findAccountByPriority(matched) : undefined;
  }, [accounts, address]);

  const { getCexInfoByAddress } = useGetCexList();
  const cexInfo = useMemo(() => {
    return getCexInfoByAddress(address);
  }, [address, getCexInfoByAddress]);

  return (
    <View>
      <View style={styles.itemAliaName}>
        <View style={{ alignItems: 'flex-end', flexDirection: 'column' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {cexInfo?.logo_url ? (
              <FastImage
                source={{ uri: cexInfo.logo_url }}
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 4,
                  borderCurve: 'continuous',
                  marginRight: 4,
                }}
              />
            ) : account ? (
              <WalletIcon
                type={account.brandName || account.type}
                address={account.address}
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: 4,
                  borderCurve: 'continuous',
                  marginRight: 4,
                }}
              />
            ) : null}
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[
                styles.itemContentText,
                styles.itemContentTextAliasName,
                !account ? { marginRight: 4 } : null,
              ]}>
              {getAliasName(address) || ellipsisAddress(address)}
            </Text>
            {!account ? (
              <CopyAddressIcon
                address={address}
                color={colors2024['neutral-foot']}
              />
            ) : null}
          </View>
          <DetailAddressText address={address} style={addressTextStyle} />
        </View>
      </View>
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  itemAliaName: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  itemContentText: {
    color: colors2024['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
  },
  itemContentTextAliasName: {
    maxWidth: 180,
  },
}));
