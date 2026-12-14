/* eslint-disable react-native/no-inline-styles */
import { View, TouchableOpacity } from 'react-native';
import { useCallback, useMemo, useState } from 'react';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';

import { AddressEntry } from './RenderRow/AddressEntry';
import { Card } from '@/components2024/Card';
import { useThemeTurbo } from '@/hooks/theme';
import RightArrowSVG from '@/assets2024/icons/common/right-cc.svg';
import { useTranslation } from 'react-i18next';
import { useHomeAssetAccountInfo } from './hooks';
import { createGetStylesTurbo } from '@/utils/styles';
import WalletSVG from '@/assets2024/icons/common/wallet-cc.svg';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { NotMatterAddressDialog } from '../../NotMatterAddressDialog';
import AutoLockView from '@/components/AutoLockView';
import { RootNames } from '@/constant/layout';
import { naviPush } from '@/utils/navigation';
import { navigateThenDismiss } from '@/utils/navigateThenDismiss';
import { balance24hStore } from '@/store/balance24h';
import addressBalanceStore from '@/store/balance';
import {
  buildPortfolioAddressChange,
  resolvePortfolioAddressBalance,
} from '@/store/homePortfolio/consistency';
import { Text } from '@/components/Typography';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';

const SPACING_HEIGHT = 8;
interface AddressListProps {
  showMarkIfNewlyAdded?: boolean;
  onAddAddressPress?: () => void;
  onDone?: () => void;
  onMoreAddressListPress?: () => void;
  variant?: 'manage';
}
const AddressList = ({
  showMarkIfNewlyAdded = true,
  onAddAddressPress,
  onDone,
  onMoreAddressListPress,
  variant,
}: AddressListProps) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();

  const { myTop10Accounts, myTop10Records, notMatteredAccounts } =
    useHomeAssetAccountInfo();
  const top10Addresses = useMemo(() => {
    return myTop10Accounts.map(item => item.address.toLowerCase());
  }, [myTop10Accounts]);
  const balanceSnapshots =
    addressBalanceStore.useAddressesSnapshot(top10Addresses);
  const balance24hSnapshots =
    balance24hStore.useAddresses24hBalanceSnapshots(top10Addresses);

  const addressListData = useMemo(() => {
    const balanceMap = balanceSnapshots.reduce(
      (acc, snapshot) => {
        if (snapshot.value) {
          acc[snapshot.address] = snapshot.value;
        }

        return acc;
      },
      {} as Record<
        string,
        {
          totalBalance: number;
          evmBalance: number;
        }
      >,
    );
    const multi24hBalance = balance24hSnapshots.reduce(
      (acc, snapshot) => {
        if (snapshot.value) {
          acc[snapshot.address] = snapshot.value;
        }

        return acc;
      },
      {} as Record<
        string,
        {
          total_usd_value?: number;
        }
      >,
    );

    return myTop10Accounts
      .map(item => {
        const address = item.address.toLowerCase();
        const account = balanceMap[address];
        const resolvedBalance = resolvePortfolioAddressBalance({
          resource: account,
          fallback: {
            totalBalance: item.balance,
            evmBalance: item.evmBalance,
          },
        });
        const change = buildPortfolioAddressChange({
          currentEvmBalance: account?.evmBalance,
          previousEvmBalance: multi24hBalance[address]?.total_usd_value,
        });
        return {
          ...item,
          balance: resolvedBalance.totalBalance,
          evmBalance: resolvedBalance.evmBalance,
          changPercent: change?.changePercent,
          isLoss: change?.isLoss,
        };
      })
      .sort((a, b) => b.balance - a.balance);
  }, [balance24hSnapshots, balanceSnapshots, myTop10Accounts]);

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

      return (
        <View style={styles.itemGap}>
          <AddressEntry
            showMarkIfNewlyAdded={showMarkIfNewlyAdded}
            data={item}
            onSelect={variant === 'manage' ? gotoAddressDetail : onDone}
            onManage={variant === 'manage' ? undefined : gotoAddressDetail}
            manageAccessibilityLabel={t('component.portfolios.manage')}
            disableNavigate={variant === 'manage'}
            isShowBackupBadge
          />
        </View>
      );
    },
    [styles.itemGap, showMarkIfNewlyAdded, variant, onDone, t],
  );

  const handleMoreWalletsPress = useCallback(() => {
    onMoreAddressListPress?.();
  }, [onMoreAddressListPress]);

  const notMatterAvatarList = useMemo(() => {
    return notMatteredAccounts
      .filter(
        account =>
          account.type === KEYRING_CLASS.WATCH ||
          account.type === KEYRING_CLASS.GNOSIS ||
          !myTop10Records.has(account.address.toLowerCase()),
      )
      .slice(0, 3);
  }, [notMatteredAccounts, myTop10Records]);

  const renderFooter = useCallback(
    () => (
      <View>
        {notMatteredAccounts.length > 0 && (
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
              style={styles.moreWalletsButton}
              onPress={handleMoreWalletsPress}>
              <View style={styles.moreWalletsButtonContent}>
                <View
                  style={[
                    styles.moreWalletsButtonIcon,
                    {
                      marginLeft:
                        notMatterAvatarList.length === 2
                          ? -20
                          : notMatterAvatarList.length === 1
                          ? -38
                          : 0,
                    },
                  ]}>
                  {notMatterAvatarList.map((account, index) => {
                    const iconCount = notMatterAvatarList.length;
                    // calculate the total width of the icon group
                    const totalIconsWidth =
                      iconCount === 1 ? 22 : 22 + (iconCount - 1) * 16;
                    // container width
                    const containerWidth = 62;
                    // calculate the start offset, make the icon group centered, but slightly right
                    const startOffset = Math.max(
                      0,
                      containerWidth - totalIconsWidth - 4,
                    );

                    return (
                      <View
                        key={account.address}
                        style={[
                          styles.stackedIcon,
                          {
                            zIndex: index + 1,
                            left: startOffset + index * 16,
                            top: -2,
                          },
                        ]}>
                        <WalletIcon
                          address={account.address}
                          type={account.type}
                          width={22}
                          height={22}
                          borderRadius={8}
                        />
                      </View>
                    );
                  })}
                </View>
                <Text style={styles.moreWalletsButtonText}>
                  {t('page.addressDetail.addressListScreen.moreWallets')}
                </Text>
                <RightArrowSVG
                  width={12}
                  height={12}
                  color={colorsTurbo['neutral-secondary']}
                  style={styles.arrowIcon}
                />
              </View>
            </TouchableOpacity>
          </View>
        )}
        <Card style={styles.footerCard} onPress={onAddAddressPress}>
          <View style={styles.footerMain}>
            <WalletSVG
              width={20}
              height={20}
              color={colorsTurbo['neutral-secondary']}
            />
            <Text style={styles.footerCardText}>
              {t('page.addressDetail.addressListScreen.addAddress')}
            </Text>
          </View>
        </Card>
        <View style={styles.footerGap} />
      </View>
    ),
    [
      notMatteredAccounts,
      notMatterAvatarList,
      colorsTurbo,
      onAddAddressPress,
      styles,
      t,
      handleMoreWalletsPress,
    ],
  );

  // return null;
  return (
    <BottomSheetFlatList
      keyExtractor={item => `${item.address}-${item.brandName}`}
      data={addressListData}
      renderItem={renderItem}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.list}
      ListFooterComponent={renderFooter}
      style={styles.listContainer}
      ListHeaderComponent={<View style={{ height: SPACING_HEIGHT }} />}
    />
  );
};

export const AddressListModal = ({
  onAddAddressPress,
  onDone,
  variant,
  subTitle,
}: AddressListProps & {
  subTitle?: string;
}) => {
  const { styles } = useThemeTurbo({ getStyle: getStyles });
  const { t } = useTranslation();
  const [moreAddressList, setMoreAddressList] = useState(false);

  if (moreAddressList) {
    return (
      <NotMatterAddressDialog
        onDone={onDone}
        onBack={() => setMoreAddressList(false)}
        variant={variant}
        isShowBackupBadge
      />
    );
  }
  return (
    <AutoLockView as="View" style={styles.container}>
      <Text style={styles.title}>{t('component.multiAddressModal.title')}</Text>
      {subTitle ? <Text style={styles.subTitle}>{subTitle}</Text> : null}

      <AddressList
        onAddAddressPress={onAddAddressPress}
        onDone={onDone}
        variant={variant}
        onMoreAddressListPress={() => setMoreAddressList(true)}
      />
    </AutoLockView>
  );
};

const getStyles = createGetStylesTurbo(ctx => ({
  container: {
    flex: 1,
    backgroundColor: ctx.isLight
      ? ctx.colorsTurbo['neutral-bg-0']
      : ctx.colorsTurbo['neutral-bg-1'],
  },
  title: {
    marginTop: 20,
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    color: ctx.colorsTurbo['neutral-title-1'],
  },
  subTitle: {
    marginTop: 7,
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    color: ctx.colorsTurbo['neutral-secondary'],
  },
  footerGap: {
    height: 70,
  },
  footerCard: {
    backgroundColor: ctx.colorsTurbo['neutral-bg-2'],
    marginTop: 24,
    marginBottom: 22,
    padding: 16,
    borderRadius: 20,
    borderCurve: 'continuous',
  },
  footerMain: {
    height: 46,
    justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  footerCardText: {
    color: ctx.colorsTurbo['neutral-secondary'],
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
  },
  itemGap: {
    marginTop: SPACING_HEIGHT,
  },
  listContainer: {
    flex: 1,
    marginTop: 8,
  },
  list: {
    backgroundColor: ctx.isLight
      ? ctx.colorsTurbo['neutral-bg-0']
      : ctx.colorsTurbo['neutral-bg-1'],
    paddingHorizontal: 16,
  },
  moreWalletsContainer: {
    marginTop: 24,
    // paddingHorizontal: 16,
    gap: 24,
    // paddingVertical: 10,
  },
  moreWalletsHint: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
    color: ctx.colorsTurbo['neutral-info'],
    // textAlign: 'center',
  },
  moreWalletsButton: {
    // paddingVertical: 8,
  },
  moreWalletsButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  moreWalletsButtonText: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    color: ctx.colorsTurbo['neutral-secondary'],
  },
  arrowIcon: {
    transform: [{ rotate: '0deg' }],
  },
  moreWalletsHintContainer: {
    // marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  moreWalletsButtonIcon: {
    position: 'relative',
    // alignItems: 'flex-end',
    width: 62, // 22 + 10 + 10 + 20 (icon width + 2 overlaps + extra space)
    height: 22,
    marginRight: 4,
  },
  stackedIcon: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: ctx.colorsTurbo['neutral-bg-1'],
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  horizontalLine: {
    // width: 100,
    flex: 1,
    height: 1,
    backgroundColor: ctx.colorsTurbo['neutral-line'],
  },
}));
