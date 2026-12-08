import React, { useLayoutEffect, useMemo, useState } from 'react';
import { AddressItem as InnerAddressItem } from '@/components2024/AddressItem/AddressItem';
import { apisTheme, useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Card } from '@/components2024/Card';
import {
  StyleSheet,
  View,
  StyleProp,
  ViewStyle,
  TouchableOpacity,
  Image,
} from 'react-native';
import { KeyringAccountWithAlias } from '@/hooks/account';
import { ellipsisAddress } from '@/utils/address';
import { RcIconLockCC } from '@/assets/icons/send';
import { Cex } from '@rabby-wallet/rabby-api/dist/types';
import { AddressItemShadowView } from '@/screens/Address/components/AddressItemShadowView';
import { getCexWithLocalCache } from '@/databases/hooks/cex';
import { fromNow } from '@/utils/time';
import {
  ContextMenuView,
  type MenuAction,
  type MenuConfig,
} from '@/components2024/ContextMenuView/ContextMenuView';
import { toastCopyAddressSuccess } from '@/components/AddressViewer/CopyAddress';
import Clipboard from '@react-native-clipboard/clipboard';
import { aliasNameEditModal } from '@/components2024/AliasNameEditModal/useAliasNameEditModal';
import { touchedFeedback } from '@/utils/touch';
import { Text } from '@/components/Typography';
import { SELECT_ACCOUNT_ADDRESS_ITEM_RADIUS } from './layout';
import i18n from '@/utils/i18n';

interface IProps {
  account: KeyringAccountWithAlias;
  style?: StyleProp<ViewStyle>;
  timeStamp?: number;
  inWhiteList?: boolean;
  enableMenu?: boolean;
  onPress?: () => void;
}
export const RecentUsedItem = ({
  account,
  style,
  timeStamp,
  inWhiteList,
  enableMenu = true,
  onPress,
}: IProps) => {
  const [cexInfo, setCexInfo] = useState<Cex | undefined>();
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });

  const showCexInfo = useMemo(() => {
    return cexInfo?.id && cexInfo.is_deposit;
  }, [cexInfo?.id, cexInfo?.is_deposit]);
  useLayoutEffect(() => {
    if (cexInfo) {
      return;
    }
    getCexWithLocalCache(account.address).then(res => {
      if (res) {
        setCexInfo(res);
      }
    });
  }, [account.address, cexInfo]);

  const { formatName } = useMemo(() => {
    const ellipisName = ellipsisAddress(account.address);
    const name = account.aliasName || ellipisName;
    return {
      formatName: name,
    };
  }, [account.address, account.aliasName]);

  const timStr = useMemo(() => {
    // if less one hour then xx mins ago, else xx hours ago
    return timeStamp ? `${fromNow(timeStamp, undefined, true)} ago` : '';
  }, [timeStamp]);

  const getMenuConfig = (): MenuConfig => {
    const isDarkTheme = apisTheme.getBinaryMode() === 'dark';
    const menuActions: MenuAction[] = [
      {
        title: i18n.t('page.whitelist.copyAddress'),
        icon: isDarkTheme
          ? require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_copy_dark.png')
          : require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_copy.png'),
        androidIconName: 'ic_rabby_menu_copy',
        key: 'copy',
        action() {
          Clipboard.setString(account.address);
          toastCopyAddressSuccess(account.address);
        },
      },
      {
        title: i18n.t('page.addressDetail.addressListScreen.edit'),
        icon: isDarkTheme
          ? require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_edit_dark.png')
          : require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_edit.png'),
        androidIconName: 'ic_rabby_menu_edit',
        key: 'edit',
        action() {
          aliasNameEditModal.show(account);
        },
      },
    ];

    return {
      menuActions,
    };
  };

  const children = (
    <AddressItemShadowView style={[styles.shadow, style]}>
      <TouchableOpacity
        style={StyleSheet.flatten([styles.root])}
        delayLongPress={200} // long press delay
        onPress={onPress}
        onLongPress={() => {
          if (!enableMenu) {
            return;
          }
          touchedFeedback();
        }}>
        <Card style={StyleSheet.flatten([styles.card])}>
          <InnerAddressItem style={styles.rootItem} account={account}>
            {({ WalletIcon }) => (
              <View style={styles.item}>
                <View style={styles.iconWrapper}>
                  {showCexInfo && cexInfo?.logo_url ? (
                    <Image
                      source={{ uri: cexInfo?.logo_url }}
                      style={styles.walletIcon}
                      width={46}
                      height={46}
                    />
                  ) : (
                    <WalletIcon
                      style={styles.walletIcon}
                      width={46}
                      height={46}
                    />
                  )}
                  {inWhiteList && (
                    <RcIconLockCC
                      style={styles.lockIcon}
                      color={colorsTurbo['brand-default']}
                      surroundColor={colorsTurbo['neutral-bg-1']}
                      width={22}
                      height={22}
                    />
                  )}
                </View>
                <View style={styles.itemInfo}>
                  <View style={styles.itemName}>
                    <Text
                      style={[styles.itemNameText]}
                      numberOfLines={1}
                      ellipsizeMode="tail">
                      {formatName}
                    </Text>
                    <Text style={styles.address}>
                      {ellipsisAddress(account.address)}
                    </Text>
                  </View>
                  <Text style={styles.itemBalanceText}>{timStr}</Text>
                </View>
              </View>
            )}
          </InnerAddressItem>
        </Card>
      </TouchableOpacity>
    </AddressItemShadowView>
  );

  if (!enableMenu) {
    return children;
  }

  return (
    <ContextMenuView
      menuTitle={account.address}
      getMenuConfig={getMenuConfig}
      preViewBorderRadius={SELECT_ACCOUNT_ADDRESS_ITEM_RADIUS}
      triggerProps={{ action: 'longPress' }}>
      {children}
    </ContextMenuView>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  shadow: {
    borderRadius: SELECT_ACCOUNT_ADDRESS_ITEM_RADIUS,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  root: {
    overflow: 'hidden',
    borderRadius: SELECT_ACCOUNT_ADDRESS_ITEM_RADIUS,
    borderCurve: 'continuous',
    height: 78,
    // backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 0,
    borderRadius: SELECT_ACCOUNT_ADDRESS_ITEM_RADIUS,
    borderCurve: 'continuous',
    flex: 1,
    flexGrow: 1,
    backgroundColor: colorsTurbo['neutral-bg-1'],
    padding: 16,
  },
  rootItem: {
    flexDirection: 'row',
    flex: 1,
    flexGrow: 1,
  },
  item: {
    flexDirection: 'row',
    gap: 11,
    alignItems: 'center',
  },
  iconWrapper: {
    width: 46,
    height: 46,
    position: 'relative',
  },
  lockIcon: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    transform: [{ translateX: 5 }, { translateY: 2 }],
  },
  itemInfo: {
    gap: 4,
    flexGrow: 1,
    flexDirection: 'row',
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemNameText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
  },
  itemBalanceText: {
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '500',
  },
  itemName: {
    gap: 4,
    flex: 1,
    flexDirection: 'column',
  },
  address: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
  walletIcon: {
    borderRadius: 12,
    borderCurve: 'continuous',
  },
}));
