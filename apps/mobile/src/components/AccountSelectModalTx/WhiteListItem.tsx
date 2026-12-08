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
import {
  ContextMenuView,
  type MenuAction,
  type MenuConfig,
} from '@/components2024/ContextMenuView/ContextMenuView';
import { trigger } from 'react-native-haptic-feedback';
import { ellipsisAddress } from '@/utils/address';
import { RcIconLockCC } from '@/assets/icons/send';
import { removeWhitelist } from '@/hooks/whitelist';
import { AddrDescResponse, Cex } from '@rabby-wallet/rabby-api/dist/types';
import { aliasNameEditModal } from '@/components2024/AliasNameEditModal/useAliasNameEditModal';
import { AddressItemShadowView } from '@/screens/Address/components/AddressItemShadowView';
import Clipboard from '@react-native-clipboard/clipboard';
import { toastCopyAddressSuccess } from '@/components/AddressViewer/CopyAddress';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { getCexWithLocalCache } from '@/databases/hooks/cex';
import { IS_ANDROID, IS_IOS } from '@/core/native/utils';
import { Text } from '@/components/Typography';
import DragHandleSVG from '@/assets2024/icons/whitelist/drag-handle.svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Sortable, { useItemContext } from 'react-native-sortables';
import { SELECT_ACCOUNT_ADDRESS_ITEM_RADIUS } from './layout';
import i18n from '@/utils/i18n';

const SIZES = {
  dragHandleW: 60,
  dragIcon: 20,
  itemBorderRadius: SELECT_ACCOUNT_ADDRESS_ITEM_RADIUS,
  itemH: 78,
};

interface IProps {
  account: KeyringAccountWithAlias;
  style?: StyleProp<ViewStyle>;
  addrDesc?: AddrDescResponse['desc'];
  inWhiteList?: boolean;
  enableMenu?: boolean;
  isMyImported?: boolean;
  hideBalance?: boolean;
  interactionDisabled?: boolean;
  isActiveDragging?: boolean;
  onPress?: () => void;
  sortable?: boolean;
}

type DragHandleTouchableProps = React.PropsWithChildren<{
  onTouchesDown: () => void;
  onTouchesEnd: () => void;
  style?: StyleProp<ViewStyle>;
}>;

const DragHandleTouchable = ({
  children,
  onTouchesDown,
  onTouchesEnd,
  style,
}: DragHandleTouchableProps) => {
  const { gesture: dragGesture } = useItemContext();
  const touchGesture = useMemo(
    () =>
      Gesture.Manual()
        .simultaneousWithExternalGesture(dragGesture)
        .runOnJS(true)
        .onTouchesDown(onTouchesDown)
        .onTouchesUp(onTouchesEnd)
        .onTouchesCancelled(onTouchesEnd),
    [dragGesture, onTouchesDown, onTouchesEnd],
  );

  return (
    <GestureDetector gesture={touchGesture} userSelect="none">
      <View collapsable={false} style={style}>
        {children}
      </View>
    </GestureDetector>
  );
};

export const WhiteListItemInSheetModal = ({
  account,
  style,
  inWhiteList,
  enableMenu,
  isMyImported,
  hideBalance,
  interactionDisabled = false,
  isActiveDragging = false,
  onPress,
  sortable = false,
}: IProps) => {
  const [cexInfo, setCexInfo] = useState<Cex | undefined>();
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const [isPressing, setIsPressing] = React.useState(false);
  const handleDragHandleTouchesDown = React.useCallback(() => {
    setIsPressing(true);
  }, []);
  const handleDragHandleTouchesEnd = React.useCallback(() => {
    setIsPressing(false);
  }, []);
  const showCexInfo = useMemo(() => {
    return cexInfo?.id && cexInfo.is_deposit;
  }, [cexInfo?.id, cexInfo?.is_deposit]);

  React.useEffect(() => {
    if (interactionDisabled) {
      handleDragHandleTouchesEnd();
    }
  }, [handleDragHandleTouchesEnd, interactionDisabled]);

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
      ...(inWhiteList
        ? [
            {
              title: i18n.t('page.whitelist.removeWhitelist'),
              icon: isDarkTheme
                ? require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_remove_whitelist_dark.png')
                : require('@/assets/icons/ios_ic_rabby_icons/ic_rabby_menu_remove_whitelist.png'),
              androidIconName: 'ic_rabby_menu_remove_whitelist',
              key: 'remove',
              destructive: true,
              action() {
                trigger('impactLight', {
                  enableVibrateFallback: true,
                  ignoreAndroidSystemSettings: false,
                });
                removeWhitelist(account.address).catch(error => {
                  console.error('Remove whitelist address failed:', error);
                });
              },
            },
          ]
        : []),
    ];

    return {
      menuActions: interactionDisabled
        ? menuActions.map(action => ({ ...action, disabled: true }))
        : menuActions,
    };
  };

  const { formatName, hideTail } = useMemo(() => {
    const ellipisName = ellipsisAddress(account.address);
    const name = account.aliasName || ellipisName;
    return {
      formatName: name,
      hideTail: name.toLowerCase() === ellipisName.toLowerCase(),
    };
  }, [account.address, account.aliasName]);

  const handlePress = React.useCallback(() => {
    if (interactionDisabled) {
      return;
    }

    if (inWhiteList || isMyImported) {
      onPress?.();
    } else {
      const id = createGlobalBottomSheetModalTurbo({
        name: MODAL_NAMES.CONFIRM_ADDRESS,
        account,
        bottomSheetModalProps: {
          enableDynamicSizing: true,
        },
        onCancel: () => {
          removeGlobalBottomSheetModalTurbo(id);
        },
        onConfirm: () => {
          removeGlobalBottomSheetModalTurbo(id);
          onPress?.();
        },
      });
    }
  }, [account, inWhiteList, interactionDisabled, isMyImported, onPress]);

  const addressContent = (
    <InnerAddressItem style={styles.rootItem} account={account}>
      {({ WalletIcon, WalletBalance }) => (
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
              <WalletIcon style={styles.walletIcon} width={46} height={46} />
            )}
            {inWhiteList && (
              <RcIconLockCC
                style={styles.lockIcon}
                color={colorsTurbo['green-default']}
                surroundColor={colorsTurbo['neutral-bg-1']}
                width={22}
                height={22}
              />
            )}
          </View>
          <View style={styles.itemInfo}>
            <View
              style={[
                styles.itemName,
                hideBalance && styles.itemNameNoBalance,
              ]}>
              <Text
                style={[
                  styles.itemNameText,
                  {
                    maxWidth: hideTail ? '100%' : '30%',
                  },
                  hideBalance && styles.hideBalanceNameText,
                ]}
                numberOfLines={1}
                ellipsizeMode="tail">
                {formatName}
              </Text>
              {hideBalance ? (
                <Text style={styles.hideBalanceAddress}>
                  {ellipsisAddress(account.address)}
                </Text>
              ) : (
                !hideTail && (
                  <Text style={styles.address}>
                    {`(${ellipsisAddress(account.address)})`}
                  </Text>
                )
              )}
            </View>
            {!hideBalance && <WalletBalance style={styles.itemBalanceText} />}
          </View>
        </View>
      )}
    </InnerAddressItem>
  );

  const cardStyle = StyleSheet.flatten([
    styles.card,
    style,
    !IS_IOS &&
      enableMenu &&
      (isPressing || isActiveDragging) &&
      styles.menuPressing,
  ]);

  const pressableItem = (
    <AddressItemShadowView
      disableShadow={isActiveDragging}
      style={[
        styles.shadowView,
        !IS_IOS && !enableMenu && isPressing && styles.rootPressing,
      ]}>
      <TouchableOpacity
        activeOpacity={1}
        onPressIn={() => setIsPressing(true)}
        onPressOut={() => setIsPressing(false)}
        style={StyleSheet.flatten([
          styles.root,
          IS_IOS && !enableMenu && isPressing && styles.rootPressing,
          IS_IOS &&
            enableMenu &&
            (isPressing || isActiveDragging) &&
            styles.menuPressing,
        ])}
        delayLongPress={IS_ANDROID ? 350 : 200} // long press delay
        disabled={interactionDisabled}
        onPress={handlePress}
        onLongPress={() => {
          if (enableMenu) {
            return;
          }
          trigger('impactLight', {
            enableVibrateFallback: true,
            ignoreAndroidSystemSettings: false,
          });
        }}>
        <Card style={cardStyle}>{addressContent}</Card>
      </TouchableOpacity>
    </AddressItemShadowView>
  );

  const itemWithMenu = enableMenu ? (
    <ContextMenuView
      menuTitle={account.address}
      getMenuConfig={getMenuConfig}
      preViewBorderRadius={SIZES.itemBorderRadius}
      triggerProps={{ action: 'longPress' }}>
      {pressableItem}
    </ContextMenuView>
  ) : (
    pressableItem
  );

  if (!sortable) {
    return itemWithMenu;
  }

  return (
    <View style={styles.sortableRoot}>
      {itemWithMenu}
      <Sortable.Handle style={styles.dragHandle}>
        <DragHandleTouchable
          style={styles.dragHandleTouchable}
          onTouchesDown={handleDragHandleTouchesDown}
          onTouchesEnd={handleDragHandleTouchesEnd}>
          <DragHandleSVG height={SIZES.dragIcon} width={SIZES.dragIcon} />
        </DragHandleTouchable>
      </Sortable.Handle>
    </View>
  );
};

const getStyles = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  root: {
    borderRadius: SIZES.itemBorderRadius,
    borderCurve: 'continuous',
    overflow: 'hidden',
    ...(IS_IOS
      ? {
          borderWidth: 1,
          borderColor: colorsTurbo['neutral-line'],
        }
      : {}),
  },
  sortableRoot: {
    position: 'relative',
    width: '100%',
  },
  dragHandle: {
    alignItems: 'center',
    height: SIZES.itemH,
    justifyContent: 'center',
    position: 'absolute',
    right: 0,
    top: 0,
    width: SIZES.dragHandleW,
    zIndex: 1,
  },
  dragHandleTouchable: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    width: '100%',
  },
  rootPressing: {
    borderColor: colorsTurbo['brand-light-2'],
  },
  shadowView: {
    borderRadius: SIZES.itemBorderRadius,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    position: 'relative',
    width: '100%',
    ...(IS_IOS ? { borderWidth: 0 } : {}),
  },
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 0,
    // borderColor: colorsTurbo['neutral-line'],
    borderRadius: SIZES.itemBorderRadius,
    borderCurve: 'continuous',
    flex: 1,
    flexGrow: 1,
    backgroundColor: IS_IOS
      ? 'transparent'
      : isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    padding: 16,
    paddingRight: 24,
    height: SIZES.itemH,
  },
  rootItem: {
    flexDirection: 'row',
    flex: 1,
    flexGrow: 1,
    marginRight: 12,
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
    flex: 1,
  },
  itemNameText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
  hideBalanceNameText: {
    maxWidth: '100%',
    color: colorsTurbo['neutral-title-1'],
    fontWeight: '700',
  },
  itemBalanceText: {
    fontSize: 16,
    lineHeight: 20,
    color: colorsTurbo['neutral-title-1'],
    fontWeight: '700',
  },
  itemName: {
    gap: 2,
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemNameNoBalance: {
    flexDirection: 'column',
    gap: 4,
    alignItems: 'flex-start',
  },
  address: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colorsTurbo['neutral-info'],
    fontFamily: 'SF Pro Rounded',
  },
  hideBalanceAddress: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
  menuPressing: {
    backgroundColor: colorsTurbo['brand-light-1'],
  },
  walletIcon: {
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  modalNextButtonText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 24,
    textAlign: 'center',
    color: colorsTurbo['neutral-InvertHighlight'],
    backgroundColor: colorsTurbo['brand-default'],
  },
}));
