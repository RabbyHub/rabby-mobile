import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { FlatList, TouchableOpacity, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import RightArrowSVG from '@/assets2024/icons/common/right-cc.svg';
import { getAccountIdentityKey } from '@/components/AccountSwitcher/accountSelectHelpers';
import RcIconCorrectCC from '@/components/AccountSwitcher/icons/correct-cc.svg';
import { StackedWalletAvatars } from '@/components/AccountSwitcher/StackedWalletAvatars';
import { Text } from '@/components/Typography';
import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { globalSheetModalEvents } from '@/components2024/GlobalBottomSheetModal/event';
import {
  EVENT_NAMES,
  MODAL_NAMES,
  type MODAL_ID,
} from '@/components2024/GlobalBottomSheetModal/types';
import NormalScreenContainer2024 from '@/components2024/ScreenContainer/NormalScreenContainer';
import { RootNames } from '@/constant/layout';
import { perfEvents } from '@/core/utils/perf';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import { useRabbyAppNavigation } from '@/hooks/navigation';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { useTheme2024 } from '@/hooks/theme';
import accountStore from '@/store/account';
import {
  setHomeActiveAll,
  setHomeActiveSingle,
  useHomeEffectiveAddress,
} from '@/store/homeActiveAddress';
import { isSameAccount } from '@/utils/isSameAccount';
import { naviPush, redirectToAddAddressEntry } from '@/utils/navigation';
import { createGetStyles2024 } from '@/utils/styles';

import { useHomeAssetAccountInfo } from './components/MultiAssets/hooks';
import {
  pickNotMatterAvatarAccounts,
  useSortedAddressesWith24h,
  type AddressWith24hChange,
} from './components/MultiAssets/hooks/useAddressListWith24h';
import { AddressEntry } from './components/MultiAssets/RenderRow/AddressEntry';

/**
 * Wallets 独立页：用于切换首页「全部地址 / 单地址（含观察、Safe 地址）」。
 */
export function AddressListScreen(): JSX.Element {
  const { styles, colors2024, isLight } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const navigation = useRabbyAppNavigation();
  const isFocused = useIsFocused();
  const { bottom } = useSafeAreaInsets();
  const effectiveHome = useHomeEffectiveAddress();
  const hasFetchedAccounts = useActivityStore(
    accountStore.useStore,
    state => state.hasFetchedAccounts,
    Object.is,
    { storeLabel: 'wallets-has-fetched-accounts' },
  );
  const moreWalletsModalIdRef = useRef<MODAL_ID | undefined>(undefined);

  const {
    myTop10Accounts,
    myTop10Records,
    notMatteredAccounts,
    rawAllAccounts,
  } = useHomeAssetAccountInfo();
  const addressListData = useSortedAddressesWith24h(myTop10Accounts);

  // 仅在本页聚焦且账户已水合为空时回退引导页，避免后台挂载时与删除源页重复跳转
  useEffect(() => {
    if (isFocused && hasFetchedAccounts && rawAllAccounts.length === 0) {
      redirectToAddAddressEntry({ action: 'resetTo' });
    }
  }, [hasFetchedAccounts, isFocused, rawAllAccounts.length]);

  useEffect(() => {
    const clearAllSub = perfEvents.subscribe(
      'GLOBAL_CLEAR_ALL_COVERED_COMPONENTS',
      () => {
        moreWalletsModalIdRef.current = undefined;
      },
    );
    const handleModalDismiss = (dismissedId: MODAL_ID) => {
      if (moreWalletsModalIdRef.current === dismissedId) {
        moreWalletsModalIdRef.current = undefined;
      }
    };
    globalSheetModalEvents.on(EVENT_NAMES.DISMISS, handleModalDismiss);

    return () => {
      clearAllSub.remove();
      globalSheetModalEvents.off(EVENT_NAMES.DISMISS, handleModalDismiss);
      if (moreWalletsModalIdRef.current) {
        removeGlobalBottomSheetModal2024(moreWalletsModalIdRef.current);
        moreWalletsModalIdRef.current = undefined;
      }
    };
  }, []);

  const returnToHome = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigateDeprecated(RootNames.StackRoot, {
      screen: RootNames.Home,
    });
  }, [navigation]);

  const handleSelectAllWallets = useCallback(() => {
    setHomeActiveAll();
    returnToHome();
  }, [returnToHome]);

  const handleSelectSingleAccount = useCallback(
    (account: KeyringAccountWithAlias) => {
      setHomeActiveSingle(account);
      returnToHome();
    },
    [returnToHome],
  );

  const allWalletsAvatarAccounts = useMemo(
    () => (addressListData.length ? addressListData : rawAllAccounts),
    [addressListData, rawAllAccounts],
  );

  const notMatterAvatarList = useMemo(
    () => pickNotMatterAvatarAccounts(notMatteredAccounts, myTop10Records),
    [myTop10Records, notMatteredAccounts],
  );

  const cardSurfaceColor =
    colors2024[isLight ? 'neutral-bg-1' : 'neutral-bg-2'];
  const screenBgColor = colors2024[isLight ? 'neutral-bg-0' : 'neutral-bg-1'];

  const handleOpenMoreWallets = useCallback(() => {
    if (moreWalletsModalIdRef.current) {
      return;
    }
    const modalId = createGlobalBottomSheetModal2024({
      name: MODAL_NAMES.NOT_MATTER_ADDRESS_DIALOG,
      showBackArrow: false,
      isShowBackupBadge: true,
      selectedAccount: effectiveHome.isUsingAllMode
        ? null
        : effectiveHome.singleAccount,
      onSelectAccount: account => {
        if (moreWalletsModalIdRef.current === modalId) {
          moreWalletsModalIdRef.current = undefined;
        }
        removeGlobalBottomSheetModal2024(modalId, { duration: 0 });
        handleSelectSingleAccount(account);
      },
      onDone: () => {
        if (moreWalletsModalIdRef.current === modalId) {
          moreWalletsModalIdRef.current = undefined;
        }
        removeGlobalBottomSheetModal2024(modalId, { duration: 0 });
      },
      bottomSheetModalProps: {
        onDismiss: () => {
          if (moreWalletsModalIdRef.current === modalId) {
            moreWalletsModalIdRef.current = undefined;
          }
        },
        handleStyle: {
          backgroundColor: screenBgColor,
        },
      },
    });
    moreWalletsModalIdRef.current = modalId;
  }, [
    effectiveHome.isUsingAllMode,
    effectiveHome.singleAccount,
    handleSelectSingleAccount,
    screenBgColor,
  ]);

  const listHeaderNode = useMemo(() => {
    // 仅 1 个地址时不展示「All Wallets」选项
    if (!effectiveHome.canUseAllMode) {
      return null;
    }
    const isAllSelected = effectiveHome.isUsingAllMode;
    return (
      <TouchableOpacity
        testID="wallets-all-wallets-row"
        activeOpacity={0.75}
        style={[
          styles.allWalletsCard,
          isAllSelected && styles.allWalletsCardSelected,
        ]}
        onPress={handleSelectAllWallets}>
        <View style={styles.allWalletsLeft}>
          <StackedWalletAvatars
            accounts={allWalletsAvatarAccounts}
            size={24}
            maxCount={3}
            overlap={8}
            borderColor={
              isAllSelected ? colors2024['brand-light-1'] : cardSurfaceColor
            }
          />
          <Text style={styles.allWalletsLabel} numberOfLines={1}>
            {t('component.AccountSelector.allWallets')}
          </Text>
        </View>
        {isAllSelected ? (
          <RcIconCorrectCC
            testID="wallets-all-wallets-check"
            color={colors2024['green-default']}
            width={20}
            height={20}
          />
        ) : null}
      </TouchableOpacity>
    );
  }, [
    allWalletsAvatarAccounts,
    cardSurfaceColor,
    colors2024,
    effectiveHome.canUseAllMode,
    effectiveHome.isUsingAllMode,
    handleSelectAllWallets,
    styles,
    t,
  ]);

  const renderItem = useCallback(
    ({ item }: { item: AddressWith24hChange }) => {
      const isSelected =
        !effectiveHome.isUsingAllMode &&
        Boolean(
          effectiveHome.singleAccount &&
            isSameAccount(item, effectiveHome.singleAccount),
        );

      return (
        <AddressEntry
          showMarkIfNewlyAdded
          data={item}
          isSelected={isSelected}
          hiddenArrow
          disableNavigate
          isShowBackupBadge
          onSelect={() => handleSelectSingleAccount(item)}
          onManage={() => {
            naviPush(RootNames.StackAddress, {
              screen: RootNames.AddressDetail,
              params: {
                address: item.address,
                type: item.type,
                brandName: item.brandName,
              },
            });
          }}
          manageAccessibilityLabel={t('component.portfolios.manage')}
        />
      );
    },
    [
      effectiveHome.isUsingAllMode,
      effectiveHome.singleAccount,
      handleSelectSingleAccount,
      t,
    ],
  );

  const renderItemSeparator = useCallback(
    () => <View style={styles.rowSeparator} />,
    [styles.rowSeparator],
  );

  const listFooterNode = useMemo(() => {
    return (
      <View style={{ paddingBottom: Math.max(bottom, 16) + 16 }}>
        {notMatteredAccounts.length > 0 ? (
          <View style={styles.moreWalletsContainer}>
            <View style={styles.moreWalletsHintContainer}>
              <View style={styles.horizontalLine} />
              <Text style={styles.moreWalletsHint}>
                {t(
                  'page.addressDetail.addressListScreen.notIncludedInTotalBalance',
                )}
              </Text>
              <View style={styles.horizontalLine} />
            </View>
            <TouchableOpacity
              testID="wallets-more-wallets-button"
              activeOpacity={0.7}
              style={styles.moreWalletsButton}
              onPress={handleOpenMoreWallets}>
              <View style={styles.moreWalletsButtonContent}>
                <StackedWalletAvatars
                  accounts={notMatterAvatarList}
                  size={24}
                  maxCount={3}
                  overlap={8}
                  borderColor={screenBgColor}
                />
                <Text style={styles.moreWalletsButtonText}>
                  {t('page.addressDetail.addressListScreen.moreWallets')}
                </Text>
                <RightArrowSVG
                  width={14}
                  height={14}
                  color={colors2024['neutral-secondary']}
                />
              </View>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    );
  }, [
    bottom,
    colors2024,
    handleOpenMoreWallets,
    notMatterAvatarList,
    notMatteredAccounts.length,
    screenBgColor,
    styles,
    t,
  ]);

  return (
    <NormalScreenContainer2024 type={isLight ? 'bg0' : 'bg1'}>
      <FlatList
        testID="wallets-flat-list"
        data={addressListData}
        keyExtractor={getAccountIdentityKey}
        renderItem={renderItem}
        ItemSeparatorComponent={renderItemSeparator}
        ListHeaderComponent={listHeaderNode}
        ListHeaderComponentStyle={
          effectiveHome.canUseAllMode ? styles.headerSpacing : null
        }
        ListFooterComponent={listFooterNode}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      />
    </NormalScreenContainer2024>
  );
}

const getStyle = createGetStyles2024(({ colors2024, isLight }) => ({
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  allWalletsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 74,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-2'],
    borderWidth: 1,
    borderColor: colors2024['neutral-line'],
  },
  allWalletsCardSelected: {
    backgroundColor: colors2024['brand-light-1'],
    borderColor: colors2024['brand-light-2'],
  },
  allWalletsLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  allWalletsLabel: {
    flexShrink: 1,
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  headerSpacing: {
    marginBottom: 12,
  },
  rowSeparator: {
    height: 12,
  },
  moreWalletsContainer: {
    marginTop: 24,
    gap: 16,
    alignItems: 'center',
  },
  moreWalletsHintContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: '100%',
  },
  horizontalLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors2024['neutral-line'],
  },
  moreWalletsHint: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-info'],
  },
  moreWalletsButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  moreWalletsButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  moreWalletsButtonText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '500',
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-secondary'],
  },
}));
