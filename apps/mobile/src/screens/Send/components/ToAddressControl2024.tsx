import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  StyleSheet,
  View,
  StyleProp,
  ViewStyle,
  Pressable,
  Image,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { SheetModalSelectAccountSend } from '@/components/AccountSelectModalTx/SelectAccountSheetModal';

import { AddressItem as InnerAddressItem } from '@/components2024/AddressItem/AddressItem';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Card } from '@/components2024/Card';
import { KeyringAccountWithAlias } from '@/hooks/account';
import { ellipsisAddress } from '@/utils/address';
import { makeAccountObject } from '@/utils/account';
import { RcIconLockCC, RcIconSwitchCC } from '@/assets/icons/send';
import { useWhitelist } from '@/hooks/whitelist';
import type { Cex } from '@rabby-wallet/rabby-api/dist/types';
import { AddressItemShadowView } from '@/screens/Address/components/AddressItemShadowView';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { getCexWithLocalCache } from '@/databases/hooks/cex';
import { useAlias2 } from '@/hooks/alias';
import { default as RcIconUnknownAddressAvatarCC } from '../icons/unknown-address-avatar-cc.svg';
import { CaretArrowIconCC } from '@/components/Icons/CaretArrowIconCC';
import {
  useSendTokenFormValuesSelector,
  useSendTokenInternalShallowSelector,
  useSendTokenScreenStateSelector,
} from '../hooks/useSendToken';
import { RcIconTipRightCC } from '../icons';
import { E2E_ID } from '@/constant/e2e';
import { makeTestIDProps } from '@/utils/makeTestIDProps';
import { Text } from '@/components/Typography';
import { useCexSupportList } from '@/hooks/useCexSupportList';
import { normalizeCex } from '@/utils/cex';

type CachedCex = {
  address: string;
  cex?: Cex;
};

export const ToAccountEntry = React.memo(function ToAccountEntry({
  account,
  isSelectingAccount = false,
  onPress,
  style,
  displayCex,
  inWhiteList,
}: {
  account: KeyringAccountWithAlias;
  isSelectingAccount: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  /** undefined allows the filtered local-cache fallback; null forces the default avatar. */
  displayCex?: Cex | null;
  inWhiteList?: boolean;
  disableMenu?: boolean;
  isMyImported?: boolean;
  hideBalance?: boolean;
}) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle: getToItemStyles });
  const { t } = useTranslation();
  const [cachedCex, setCachedCex] = useState<CachedCex>();
  const cachedCexForAddress = useMemo(
    () =>
      cachedCex?.address.toLowerCase() === account.address.toLowerCase()
        ? cachedCex.cex
        : undefined,
    [account.address, cachedCex],
  );
  const cexDes =
    displayCex === undefined ? cachedCexForAddress : displayCex || undefined;
  const { adderssAlias } = useAlias2(account.address, { autoFetch: true });
  const { formatName } = useMemo(() => {
    const ellipisName = ellipsisAddress(account.address);
    const name = adderssAlias || account.aliasName || ellipisName;
    return {
      formatName: name,
    };
  }, [account.address, account.aliasName, adderssAlias]);

  useEffect(() => {
    const address = account.address;
    if (!address || displayCex !== undefined) {
      return;
    }

    let disposed = false;
    getCexWithLocalCache(address, false, true)
      .then(cex => {
        if (!disposed) {
          setCachedCex({ address, cex });
        }
      })
      .catch(() => {
        if (!disposed) {
          setCachedCex({ address, cex: undefined });
        }
      });

    return () => {
      disposed = true;
    };
  }, [account.address, displayCex]);

  const isEmptyAddress = !account.address;
  const handleCardPress = useCallback(
    (evt: any) => {
      evt.stopPropagation();
      onPress();
    },
    [onPress],
  );
  const handleAddressDescPress = useCallback(() => {
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.ADDRESS_HIGHT_DESC,
      address: account.address,
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        enableDismissOnClose: true,
      },
      nextButtonProps: {
        title: <Text style={styles.modalNextButtonText}>{t('global.ok')}</Text>,
        titleStyle: StyleSheet.flatten([styles.modalNextButtonText]),
        onPress: () => {
          removeGlobalBottomSheetModalTurbo(modalId);
        },
      },
    });
  }, [account.address, styles.modalNextButtonText, t]);

  return (
    <AddressItemShadowView
      style={[
        styles.shadowView,
        isEmptyAddress && styles.emptyAddrShadowView,
        isEmptyAddress && styles.emptyBg,
      ]}
      disableShadow={isEmptyAddress}>
      <View style={styles.root}>
        <Card
          style={StyleSheet.flatten([
            styles.card,
            isEmptyAddress && styles.emptyAddrCard,
            isEmptyAddress && styles.emptyBg,
            style,
          ])}
          onPress={handleCardPress}>
          <InnerAddressItem style={styles.rootItem} account={account}>
            {({ WalletIcon }) => (
              <View style={styles.item}>
                {isEmptyAddress ? (
                  <View
                    style={[styles.iconWrapper, styles.iconWrapperNoAddress]}>
                    <RcIconUnknownAddressAvatarCC
                      style={[styles.walletIcon, { width: 13, height: 13 }]}
                      color={colorsTurbo['neutral-info']}
                      width={13}
                      height={13}
                    />
                  </View>
                ) : (
                  <View style={styles.iconWrapper}>
                    {cexDes?.is_deposit && cexDes?.logo_url ? (
                      <Image
                        source={{ uri: cexDes?.logo_url }}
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
                        color={colorsTurbo['green-default']}
                        surroundColor={colorsTurbo['neutral-bg-1']}
                        width={22}
                        height={22}
                      />
                    )}
                  </View>
                )}
                <View style={styles.itemInfo}>
                  {isEmptyAddress ? (
                    <View>
                      <Text style={styles.selectPlaceholder}>
                        {t('page.sendToken.sectionTo.selectPlaceholder')}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.itemNameNoBalance}>
                      <Text
                        style={[
                          styles.itemNameText,
                          styles.hideBalanceNameText,
                        ]}
                        ellipsizeMode="tail"
                        numberOfLines={1}>
                        {formatName}
                      </Text>
                      <Pressable onPress={handleAddressDescPress} hitSlop={10}>
                        <View style={styles.underlineContainer}>
                          <Text style={styles.hideBalanceAddress}>
                            {ellipsisAddress(account.address)}
                          </Text>
                          <View style={styles.customDashedLine}>
                            {Array.from({ length: 40 }, (_, index) => (
                              <View
                                key={index}
                                style={[
                                  styles.dashSegment,
                                  { marginRight: index % 2 === 0 ? 3 : 0 },
                                ]}
                              />
                            ))}
                          </View>
                        </View>
                      </Pressable>
                    </View>
                  )}
                </View>
              </View>
            )}
          </InnerAddressItem>
          <View style={styles.arrow} hitSlop={10}>
            {isEmptyAddress ? (
              <CaretArrowIconCC
                dir={!isSelectingAccount ? 'right' : 'down'}
                style={[{ marginLeft: 'auto' }]}
                width={26}
                height={26}
                bgColor={colorsTurbo['neutral-line']}
                lineColor={colorsTurbo['neutral-title-1']}
              />
            ) : (
              <RcIconSwitchCC
                fillColor={colorsTurbo['neutral-bg-2']}
                strokeColor={colorsTurbo['neutral-body']}
                width={24}
                height={24}
              />
            )}
          </View>
        </Card>
      </View>
    </AddressItemShadowView>
  );
});

const getToItemStyles = createGetStylesTurbo(({ colorsTurbo }) => ({
  shadowView: {
    borderRadius: 20,
    borderCurve: 'continuous',
    // backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  emptyAddrShadowView: {
    borderWidth: 0,
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  emptyAddrCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  root: {
    // borderRadius: 20,
    overflow: 'hidden',
    // backgroundColor: colorsTurbo['neutral-bg-2'],
  },
  rootPressing: {
    borderColor: colorsTurbo['brand-light-2'],
  },
  card: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 0,
    // borderColor: colorsTurbo['neutral-line'],
    borderRadius: 20,
    borderCurve: 'continuous',
    flex: 1,
    flexGrow: 1,
    backgroundColor: colorsTurbo['neutral-bg-1'],
    padding: 16,
    paddingRight: 16,
  },
  emptyBg: {
    backgroundColor: colorsTurbo['neutral-bg-2'],
  },
  rootItem: {
    flexDirection: 'row',
    flex: 1,
    flexGrow: 1,
    marginRight: 12,
  },
  item: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  iconWrapper: {
    width: 46,
    height: 46,
    position: 'relative',
  },
  iconWrapperNoAddress: {
    width: 24,
    height: 24,
    backgroundColor: colorsTurbo['neutral-line'],
    borderRadius: 6,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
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
  itemNameTextHasPinned: {
    paddingRight: 52,
  },
  itemNamePinned: {
    marginLeft: -52,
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
  selectPlaceholder: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colorsTurbo['neutral-info'],
    fontFamily: 'SF Pro Rounded',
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
  underlineContainer: {
    position: 'relative',
    width: '100%',
    paddingBottom: 0,
    overflow: 'hidden',
  },
  customDashedLine: {
    position: 'absolute',
    bottom: 1,
    left: 0,
    right: 0,
    height: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dashSegment: {
    width: 3,
    height: 1,
    backgroundColor: colorsTurbo['neutral-secondary'],
    marginRight: 3,
  },
  arrow: {
    width: 26,
    height: 26,
    backgroundColor: colorsTurbo['neutral-bg-2'],
    borderRadius: 26,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardPressing: {
    backgroundColor: colorsTurbo['brand-light-1'],
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  arrowPressing: {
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

function ToAddressControl2024({ style }: React.PropsWithChildren<RNViewProps>) {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { isAddrOnWhitelist } = useWhitelist();
  const { list: supportedCexList } = useCexSupportList();
  const addrDesc = useSendTokenScreenStateSelector(state => state.toAddrDesc);
  const toAddress = useSendTokenFormValuesSelector(values => values.to);
  const { handleFieldChange, derivedToAccount, toAddressPositiveTips } =
    useSendTokenInternalShallowSelector(ctx => ({
      handleFieldChange: ctx.callbacks.handleFieldChange,
      derivedToAccount: ctx.computed.toAccount,
      toAddressPositiveTips: ctx.computed.toAddressPositiveTips,
    }));
  // The recipient controller publishes enriched state after the first render.
  // Keep the section in place using the form's actual (possibly empty) address.
  const toAccount = useMemo(
    () =>
      derivedToAccount ||
      makeAccountObject<KeyringAccountWithAlias>({ address: toAddress }),
    [derivedToAccount, toAddress],
  );

  const { t } = useTranslation();

  const [isSelectingAccount, setIsSelectingAccount] = useState(false);
  const toAccountAddress = toAccount?.address || '';
  const displayCex = useMemo<Cex | null | undefined>(() => {
    if (
      !addrDesc?.id ||
      !toAccountAddress ||
      addrDesc.id.toLowerCase() !== toAccountAddress.toLowerCase()
    ) {
      return undefined;
    }

    return normalizeCex(addrDesc.cex, supportedCexList) || null;
  }, [addrDesc?.cex, addrDesc?.id, supportedCexList, toAccountAddress]);
  const toAccountInWhitelist = useMemo(
    () => !!toAccountAddress && isAddrOnWhitelist(toAccountAddress),
    [isAddrOnWhitelist, toAccountAddress],
  );
  const handleOpenAccountSelector = useCallback(() => {
    setIsSelectingAccount(true);
  }, []);
  const handleAccountSelectorVisibleChange = useCallback((visible: boolean) => {
    setIsSelectingAccount(!!visible);
  }, []);
  const handleSelectAccount = useCallback(
    (account: any) => {
      handleFieldChange('to', account?.address || '');
      setIsSelectingAccount(false);
    },
    [handleFieldChange],
  );

  return (
    <View
      style={[styles.control, style]}
      {...makeTestIDProps(E2E_ID.send.toSection)}>
      <View style={styles.titleContainer}>
        <Text style={styles.sectionTitle}>{t('page.sendToken.To')}</Text>
        {!!toAddressPositiveTips?.hasPositiveTips && (
          <View style={styles.positiveTipsInfo}>
            <RcIconTipRightCC
              width={18}
              height={18}
              color={colorsTurbo['green-default']}
            />
            <Text style={styles.positiveTipsText}>
              {toAddressPositiveTips?.inWhitelist ? (
                <Text>
                  {t(
                    'page.sendToken.sectionTo.positiveTips.whitelistedAddress',
                  )}
                </Text>
              ) : toAddressPositiveTips?.isMyImported ? (
                <Text>
                  {t('page.sendToken.sectionTo.positiveTips.yourOwnAddress')}
                </Text>
              ) : toAddressPositiveTips?.isRecentlySend ? (
                t('page.sendToken.sectionTo.positiveTips.sentRecently')
              ) : null}
            </Text>
          </View>
        )}
      </View>
      <ToAccountEntry
        isSelectingAccount={isSelectingAccount}
        onPress={handleOpenAccountSelector}
        account={toAccount}
        displayCex={displayCex}
        inWhiteList={toAccountInWhitelist}
      />
      <SheetModalSelectAccountSend
        visible={isSelectingAccount}
        onVisibleChange={handleAccountSelectorVisibleChange}
        onSelectAccount={handleSelectAccount}
        type="SendTo"
      />
    </View>
  );
}

export default React.memo(ToAddressControl2024);

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => {
  return {
    control: {
      width: '100%',
      marginBottom: 24,
      gap: 12,
      marginTop: 24,
    },

    titleContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 8,
    },

    sectionTitle: {
      color: colorsTurbo['neutral-title-1'],
      fontSize: 15,
      lineHeight: 18,
      fontWeight: '700',
      fontFamily: 'SF Pro Rounded',
    },

    positiveTipsInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    positiveTipsText: {
      marginLeft: 4,
      color: colorsTurbo['green-default'],
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      fontWeight: 500,
      lineHeight: 18,
    },
  };
});
