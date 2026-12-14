import { RcIconCorrectCC } from '@/assets/icons/common';
import { WalletIcon } from '@/components2024/WalletIcon/WalletIcon';
import { KeyringAccountWithAlias } from '@/hooks/account';
import { isSameAccount } from '@/hooks/accountsSwitcher';
import { useThemeTurbo } from '@/hooks/theme';
import { AddressItemShadowView } from '@/screens/Address/components/AddressItemShadowView';
import { ellipsisAddress } from '@/utils/address';
import { splitNumberByStep } from '@/utils/number';
import { createGetStylesTurbo } from '@/utils/styles';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, TouchableOpacity, View } from 'react-native';
import { ClearinghouseState } from '@rabby-wallet/hyperliquid-sdk';
import { Text } from '@/components/Typography';
import { getBottomButtonBottomOffset } from '@/constant/layout';
import { getLatestPortfolioValue } from '@/hooks/perps/perpsPortfolio';
import { usePerpsPortfolio } from '@/hooks/perps/usePerpsPortfolioStore';
import { usePerpsPortfolioLiveValue } from '@/hooks/perps/usePerpsPortfolioLiveValue';

export const PerpsAccountSelectorItem: React.FC<{
  account: KeyringAccountWithAlias;
  onPress?: (account: KeyringAccountWithAlias) => void;
  info: ClearinghouseState | null;
  loading?: boolean;
  tmpSelectAccount?: KeyringAccountWithAlias | null;
  lastUsedAccount?: KeyringAccountWithAlias | null;
  currentAccount?: KeyringAccountWithAlias | null;
  /** perpsStore's current account — the only row the WS live value describes */
  currentPerpsAddress?: string | null;
  checkIconPosition?: 'name' | 'right';
}> = ({
  account,
  info,
  onPress,
  loading,
  tmpSelectAccount,
  lastUsedAccount,
  currentAccount,
  currentPerpsAddress,
  checkIconPosition = 'name',
}) => {
  const { t } = useTranslation();

  const { styles, colorsTurbo } = useThemeTurbo({
    getStyle: getStyle,
  });
  const usdValue = useMemo(() => {
    const b = account.balance || 0;
    return `$${splitNumberByStep(b > 10 ? Math.floor(b) : b.toFixed(2))}`;
  }, [account.balance]);

  const positionCount = useMemo(() => {
    return info?.assetPositions?.length || 0;
  }, [info]);

  // Portfolio Value, same basis as the account card: the row's portfolio
  // entry (REST last point) upgraded to the WS live value on the one row that
  // is the current perps account.
  const portfolioEntry = usePerpsPortfolio(account.address);
  const isCurrentPerpsAddress = isSameAddress(
    account.address,
    currentPerpsAddress || '',
  );
  const liveValue = usePerpsPortfolioLiveValue(isCurrentPerpsAddress);
  const portfolioValue = useMemo(() => {
    if (isCurrentPerpsAddress && liveValue != null) {
      return liveValue;
    }
    const cachedValue = portfolioEntry?.data
      ? getLatestPortfolioValue(portfolioEntry.data)
      : null;
    if (cachedValue != null) {
      return cachedValue;
    }
    return Number(info?.withdrawable || 0) || 0;
  }, [info?.withdrawable, isCurrentPerpsAddress, liveValue, portfolioEntry]);

  const shouldShowPerpsInfo = useMemo(() => {
    return positionCount > 0 || (portfolioValue ?? 0) > 0;
  }, [positionCount, portfolioValue]);

  const isCurrent = useMemo(() => {
    return isSameAccount(account, currentAccount);
  }, [account, currentAccount]);

  const isLastUsed = useMemo(() => {
    return (
      !tmpSelectAccount &&
      isSameAddress(account.address, lastUsedAccount?.address || '') &&
      account.type === lastUsedAccount?.type
    );
  }, [
    account.address,
    account.type,
    lastUsedAccount?.address,
    lastUsedAccount?.type,
    tmpSelectAccount,
  ]);

  const statusNode = useMemo(() => {
    if (isCurrent) {
      return (
        <RcIconCorrectCC
          color={colorsTurbo['green-default']}
          width={16}
          height={16}
        />
      );
    }
    if (isLastUsed) {
      return (
        <View style={styles.tag}>
          <Text style={styles.tagText}>
            {t('page.perps.PerpsAccountSelectorPopup.lastUsed')}
          </Text>
        </View>
      );
    }
    return null;
  }, [colorsTurbo, isCurrent, isLastUsed, styles.tag, styles.tagText, t]);

  return (
    <TouchableOpacity
      key={`${account.address}-${account.type}-${account.brandName}`}
      onPress={() => {
        onPress?.(account);
      }}>
      <AddressItemShadowView
        // disableShadow
        style={[
          styles.addressItemView,
          // style,
          // isCurrent || isPressing ? styles.active : null,
        ]}>
        <View style={styles.addressItemInner}>
          <WalletIcon
            borderRadius={12}
            width={46}
            height={46}
            style={styles.walletIcon}
            address={account.address}
            type={account.brandName}
          />
          <View style={styles.centerInfo}>
            <View style={styles.nameAndAddress}>
              <Text
                style={styles.addressText}
                numberOfLines={1}
                ellipsizeMode="tail">
                {account.aliasName || ellipsisAddress(account.address)}
              </Text>
              {checkIconPosition === 'name' ? statusNode : null}
            </View>
            <View style={styles.bottomArea}>
              <Text style={styles.balanceText}>{usdValue}</Text>
            </View>
          </View>
          <View style={styles.rightArea}>
            {loading && isSameAccount(account, tmpSelectAccount) ? (
              <ActivityIndicator />
            ) : (
              <View style={styles.rightContent}>
                {checkIconPosition === 'right' ? statusNode : null}
                {shouldShowPerpsInfo ? (
                  <View style={styles.perpsInfo}>
                    {portfolioValue != null ? (
                      <Text style={styles.perpsUsdValue}>
                        {'$'}
                        {splitNumberByStep(portfolioValue.toFixed(2))}
                      </Text>
                    ) : null}
                    {positionCount > 0 ? (
                      <Text style={styles.positionCountText}>
                        {t(
                          'page.perps.PerpsAccountSelectorPopup.positionCount',
                          { count: positionCount },
                        )}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            )}
          </View>
        </View>
      </AddressItemShadowView>
    </TouchableOpacity>
  );
};

const getStyle = createGetStylesTurbo(ctx => {
  const { colorsTurbo } = ctx;
  return {
    handleStyle: {
      backgroundColor: ctx.isLight
        ? ctx.colorsTurbo['neutral-bg-0']
        : ctx.colorsTurbo['neutral-bg-1'],
      paddingTop: 10,
      height: 36,
    },
    container: {
      // height: '100%',
      minHeight: 364,
      backgroundColor: ctx.isLight
        ? ctx.colorsTurbo['neutral-bg-0']
        : ctx.colorsTurbo['neutral-bg-1'],
      paddingHorizontal: 20,
      // display: 'flex',
      // flexDirection: 'column',
      paddingBottom: 36,
    },
    title: {
      fontSize: 20,
      lineHeight: 24,
      fontWeight: '800',
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      marginBottom: 20,
      textAlign: 'center',
    },
    list: {
      // flex: 1,
      // height: '100%',
      paddingBottom: getBottomButtonBottomOffset(ctx.safeAreaInsets.bottom),
    },
    listContent: {
      // paddingBottom: 36,
    },
    panelContainer: {
      position: 'relative',
      width: '100%',
    },
    addressItemView: {
      backgroundColor: ctx.isLight
        ? ctx.colorsTurbo['neutral-bg-1']
        : ctx.colorsTurbo['neutral-bg-2'],
      padding: 16,
      marginBottom: 12,
      borderRadius: 20,
      borderCurve: 'continuous',
    },
    addressItemInner: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    addressText: {
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '500',
      color: colorsTurbo['neutral-foot'],
      fontFamily: 'SF Pro Rounded',
      flexShrink: 1,
      flex: 1,
      minWidth: 0,
    },
    walletIcon: {},
    centerInfo: {
      // flexDirection: 'column',
      flex: 1,
      // overflow: 'hidden',
      minWidth: 0,
    },
    nameAndAddress: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
      gap: 4,
      flex: 1,
      // overflow: 'hidden',
    },
    addressAliasName: {
      flexShrink: 1,
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      lineHeight: 20,
      fontStyle: 'normal',
      fontWeight: '500',
      color: ctx.colorsTurbo['neutral-foot'],
    },
    balanceText: {
      fontSize: 16,
      lineHeight: 20,
      fontWeight: '700',
      color: colorsTurbo['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
    },
    bottomArea: {
      flexDirection: 'row',
      justifyContent: 'flex-start',
      alignItems: 'center',
      width: '100%',
      marginTop: 6,
    },
    divider: {
      height: 12,
      maxHeight: '100%',
      width: 1,
      backgroundColor: ctx.colorsTurbo['brand-light-1'],
      marginHorizontal: 8,
    },
    addressUsdValue: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 16,
      fontStyle: 'normal',
      fontWeight: '700',
      lineHeight: 20,
      color: ctx.colorsTurbo['neutral-title-1'],
    },
    addressUsdValueCurrent: {
      // color: ctx.colorsTurbo['brand-default'],
      color: ctx.colorsTurbo['neutral-title-1'],
      fontWeight: '700',
    },
    rightArea: {
      justifyContent: 'center',
      alignItems: 'flex-end',
      flexShrink: 0,
      // height: '100%',
    },
    rightContent: {
      alignItems: 'flex-end',
      gap: 4,
    },
    tag: {
      paddingVertical: 1,
      paddingHorizontal: 4,
      borderRadius: 4,
      borderCurve: 'continuous',
      backgroundColor: colorsTurbo['brand-light-1'],
    },
    tagText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 12,
      fontStyle: 'normal',
      fontWeight: '700',
      lineHeight: 16,
      color: ctx.colorsTurbo['brand-default'],
    },
    perpsInfo: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-end',
      marginLeft: 'auto',
    },
    positionCountText: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '400',
      color: colorsTurbo['neutral-secondary'],
    },
    perpsUsdValue: {
      fontFamily: 'SF Pro Rounded',
      fontSize: 17,
      fontStyle: 'normal',
      fontWeight: '700',
      lineHeight: 22,
      color: ctx.colorsTurbo['neutral-title-1'],
    },
  };
});
