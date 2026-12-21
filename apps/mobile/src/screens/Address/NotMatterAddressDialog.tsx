import React, { useCallback, useEffect, useMemo } from 'react';
import { View, Pressable } from 'react-native';
import { KeyringAccountWithAlias } from '@/hooks/account';
import type { KeyringAccount } from '@rabby-wallet/keyring-utils';
import { useTheme2024 } from '@/hooks/theme';
import { getAccountIdentityKey, isSameAccount } from '@/utils/isSameAccount';
import { AddressItemEntry } from './components/AddressItem';
import { createGetStyles2024 } from '@/utils/styles';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHomeAssetAccountInfo } from './components/MultiAssets/hooks';
import { useEnsurePinnedAddressesHydrated } from '@/hooks/useEnsurePinnedAddressesHydrated';
import { useTranslation } from 'react-i18next';
import AutoLockView from '@/components/AutoLockView';
import { BottomSheetSectionList } from '@gorhom/bottom-sheet';
import { IS_IOS } from '@/core/native/utils';
import ArrowLeftSVG from '@/components/AccountSelectModalTx/icons/nav-left-cc.svg';
import { naviPush } from '@/utils/navigation';
import { navigateThenDismiss } from '@/utils/navigateThenDismiss';
import { RootNames } from '@/constant/layout';
import { Text } from '@/components/Typography';

export const NotMatterAddressDialog: React.FC<{
  onDone?: () => void;
  onBack?: () => void;
  showBackArrow?: boolean;
  variant?: 'manage';
  isShowBackupBadge?: boolean;
  onSelectAccount?: (account: KeyringAccountWithAlias) => void;
  selectedAccount?: KeyringAccount | null;
}> = ({
  onDone,
  onBack,
  showBackArrow = true,
  variant,
  isShowBackupBadge,
  onSelectAccount,
  selectedAccount,
}) => {
  const {
    myNotTop10Accounts,
    gnosisAccounts,
    watchAccounts,
    rawAllAccounts,
    fetchAccounts,
  } = useHomeAssetAccountInfo();
  const { bottom } = useSafeAreaInsets();
  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const [isScrolling, setIsScrolling] = React.useState(false);
  const scrollTimeoutRef =
    React.useRef<ReturnType<typeof setTimeout>>(undefined);

  useEnsurePinnedAddressesHydrated();
  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const handleScrollBeginDrag = React.useCallback(() => {
    if (IS_IOS) {
      return;
    }
    setIsScrolling(true);
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }
  }, []);

  const handleScrollEndDrag = React.useCallback(() => {
    if (IS_IOS) {
      return;
    }
    scrollTimeoutRef.current = setTimeout(() => {
      setIsScrolling(false);
    }, 100);
  }, []);

  React.useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  const sections = useMemo(() => {
    const result: Array<{
      title: string;
      data: KeyringAccountWithAlias[];
      type: 'myNotTop10Accounts' | 'gnosisAccounts' | 'watchAccounts';
    }> = [];

    if (myNotTop10Accounts.length > 0) {
      result.push({
        title: t('page.addressDetail.notMatterAddressDialog.notTop10Address'),
        data: myNotTop10Accounts,
        type: 'myNotTop10Accounts',
      });
    }

    if (gnosisAccounts.length > 0) {
      result.push({
        title: t('page.addressDetail.notMatterAddressDialog.safeWallet'),
        data: gnosisAccounts,
        type: 'gnosisAccounts',
      });
    }

    if (watchAccounts.length > 0) {
      result.push({
        title: t('page.addressDetail.notMatterAddressDialog.watchOnlyWallet'),
        data: watchAccounts,
        type: 'watchAccounts',
      });
    }

    return result;
  }, [myNotTop10Accounts, gnosisAccounts, watchAccounts, t]);

  const hadItemsRef = React.useRef(false);

  useEffect(() => {
    const hasItems = sections.length > 0;
    const shouldClose = hadItemsRef.current && !hasItems;
    hadItemsRef.current = hasItems;

    if (!shouldClose) {
      return;
    }

    if (rawAllAccounts.length > 0 && showBackArrow && onBack) {
      onBack();
      return;
    }
    onDone?.();
  }, [onBack, onDone, rawAllAccounts.length, sections.length, showBackArrow]);

  const renderSectionHeader = useCallback(
    ({ section }) => (
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionHeaderText}>{section.title}</Text>
      </View>
    ),
    [styles.sectionHeader, styles.sectionHeaderText],
  );

  const renderItem = useCallback(
    ({ item }) => {
      const gotoAddressDetail = () => {
        navigateThenDismiss(
          () =>
            naviPush(RootNames.StackAddress, {
              screen: RootNames.AddressDetail,
              params: {
                address: item.address,
                type: item.type,
                brandName: item.brandName,
              },
            }),
          onDone,
        );
      };

      const isPickMode = Boolean(onSelectAccount) && variant !== 'manage';
      const isSelected = Boolean(
        selectedAccount && isSameAccount(item, selectedAccount),
      );

      return (
        <View style={styles.itemGap}>
          <AddressItemEntry
            showMarkIfNewlyAdded
            handleGoDetail={
              variant === 'manage'
                ? gotoAddressDetail
                : isPickMode
                ? undefined
                : onDone
            }
            onSelect={isPickMode ? () => onSelectAccount?.(item) : undefined}
            account={item}
            isScrolling={isScrolling}
            useLongPressing={true}
            onManage={variant === 'manage' ? undefined : gotoAddressDetail}
            manageAccessibilityLabel={t('component.portfolios.manage')}
            disableNavigate={variant === 'manage' || isPickMode}
            hiddenArrow={isPickMode}
            isSelected={isSelected}
            isShowBackupBadge={isShowBackupBadge}
          />
        </View>
      );
    },
    [
      isScrolling,
      isShowBackupBadge,
      onDone,
      onSelectAccount,
      selectedAccount,
      styles.itemGap,
      t,
      variant,
    ],
  );

  return (
    <AutoLockView as="View" style={styles.container}>
      <View style={styles.listHeader}>
        {showBackArrow ? (
          <Pressable onPress={onBack} style={styles.backButton}>
            <ArrowLeftSVG
              width={24}
              height={24}
              color={colors2024['neutral-title-1']}
            />
          </Pressable>
        ) : null}
        <View style={styles.titleContainer}>
          <Text style={styles.listTitle}>
            {t('page.addressDetail.notMatterAddressDialog.title')}
          </Text>
        </View>
      </View>
      <BottomSheetSectionList
        sections={sections}
        keyExtractor={getAccountIdentityKey}
        style={styles.listContainer}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        showsVerticalScrollIndicator={false}
        ListFooterComponent={<View style={{ height: bottom + 16 }} />}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.contentContainer}
        onScrollBeginDrag={handleScrollBeginDrag}
        onScrollEndDrag={handleScrollEndDrag}
        onMomentumScrollBegin={handleScrollBeginDrag}
        onMomentumScrollEnd={handleScrollEndDrag}
      />
    </AutoLockView>
  );
};

const getStyle = createGetStyles2024(({ isLight, colors2024 }) => ({
  container: {
    flex: 1,
    backgroundColor: isLight
      ? colors2024['neutral-bg-0']
      : colors2024['neutral-bg-1'],
  },
  backButton: {
    position: 'absolute',
    left: 20,
    top: 0,
  },
  listContainer: {
    flex: 1,
    paddingHorizontal: 16,
    // paddingTop: 16,
  },
  contentContainer: {
    paddingBottom: 20,
  },
  itemGap: {
    marginBottom: 12,
  },
  listHeader: {
    position: 'relative',
    marginBottom: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleContainer: {
    flexDirection: 'row',
    maxWidth: 280,
    // gap: 12,
    // paddingHorizontal: 16,
  },
  listTitle: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 24,
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-title-1'],
    // textAlign: 'center',
  },
  sectionHeader: {
    paddingVertical: 12,
    flexDirection: 'row',
    gap: 4,
  },
  sectionHeaderText: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    color: colors2024['neutral-secondary'],
  },
}));
