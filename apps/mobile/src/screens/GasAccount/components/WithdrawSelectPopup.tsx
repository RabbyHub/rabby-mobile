import { AppBottomSheetModal, AssetAvatar } from '@/components';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import { ListItem } from '@/components2024/ListItem/ListItem';
import { useThemeTurbo } from '@/hooks/theme';
import { findChainByServerID } from '@/utils/chain';
import { createGetStylesTurbo } from '@/utils/styles';
import {
  BottomSheetModalProps,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import React, { useEffect, useMemo } from 'react';
import { PropsWithChildren, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RcHelpCC from '@/assets2024/icons/common/help.svg';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import { useAccounts } from '@/hooks/account';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import {
  RechargeChainItem,
  WithdrawListAddressItem,
} from '@rabby-wallet/rabby-api/dist/types';
import { AddressItem } from '@/components2024/AddressItem/AddressItem';
import { Skeleton } from '@rneui/themed';
import LinearGradient from 'react-native-linear-gradient';
import { Button } from '@/components2024/Button';
import RcIconCheck from '@/assets/icons/select-chain/icon-checked.svg';
import { AddressItemShadowView } from '@/screens/Address/components/AddressItemShadowView';
import { Text } from '@/components/Typography';
import { formatUsdValue } from '@/utils/number';

const BottomSheetWrapper = (
  props: PropsWithChildren<
    {
      visible: boolean;
      onClose: () => void;
    } & BottomSheetModalProps
  >,
) => {
  const { visible, onClose, children, ...others } = props;

  const modalRef = useRef<AppBottomSheetModal>(null);

  useLayoutEffect(() => {
    if (!visible) {
      modalRef.current?.close();
    } else {
      modalRef.current?.present();
    }
  }, [visible]);
  return (
    <AppBottomSheetModal
      snapPoints={['90%']}
      onDismiss={onClose}
      ref={modalRef}
      {...others}>
      {children}
    </AppBottomSheetModal>
  );
};

const DestinationChainInner = ({
  // chain,
  list,
  onSelect,
}: {
  // chain?: CHAINS_ENUM;
  onSelect: (chain: RechargeChainItem) => void;
  list: RechargeChainItem[];
}) => {
  const { t } = useTranslation();
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const ChainItem = React.useCallback(
    ({ item }: { item: RechargeChainItem }) => {
      const disabled = !item.withdraw_limit;
      const chainInfo = findChainByServerID(item.chain_id);
      if (!chainInfo) {
        return null;
      }
      return (
        <TouchableOpacity
          disabled={disabled}
          style={[styles.selectRow, disabled && styles.disabled]}
          onPress={e => {
            e.stopPropagation();
            onSelect(item);
          }}>
          <View style={styles.chainBox}>
            <AssetAvatar logo={chainInfo.logo} size={24} />
            <Text style={styles.text}>{chainInfo.name}</Text>
          </View>

          <Text style={styles.text}>{`$${item.withdraw_limit}`}</Text>
        </TouchableOpacity>
      );
    },
    [onSelect, styles.selectRow, styles.disabled, styles.chainBox, styles.text],
  );

  const { bottom } = useSafeAreaInsets();

  const tips = () => {
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.DESCRIPTION,
      title: t('page.gasAccount.withdrawPopup.riskMessageFromChain'),
      sections: [],
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        enableDismissOnClose: true,
        snapPoints: ['30%'],
      },
      titleStyle: styles.tips,
      nextButtonProps: {
        title: (
          <Text style={styles.closeModalBtnText}>
            {t('page.gasAccount.withdrawPopup.tipsBtn')}
          </Text>
        ),
        onPress: () => {
          removeGlobalBottomSheetModalTurbo(modalId);
        },
      },
    });
  };

  return (
    <BottomSheetScrollView
      style={[
        styles.container,
        {
          paddingBottom: bottom,
        },
      ]}>
      <Text style={styles.title}>
        {t('page.gasAccount.withdrawPopup.selectDestinationChain')}
      </Text>
      <View style={styles.headerRow}>
        <Text style={[styles.text, styles.label]}>
          {t('page.gasAccount.withdrawPopup.destinationChain')}
        </Text>
        <View style={styles.help}>
          <Text style={[styles.text, styles.label]}>
            {t('page.gasAccount.withdrawPopup.withdrawalLimit')}
          </Text>
          <Pressable onPress={tips}>
            <RcHelpCC
              width={20}
              height={20}
              color={colorsTurbo['neutral-info']}
            />
          </Pressable>
        </View>
      </View>
      <View style={styles.list}>
        {list.map((item: RechargeChainItem) => (
          <ChainItem item={item} key={item.chain_id} />
        ))}
      </View>
    </BottomSheetScrollView>
  );
};

export const DestinationChain = ({
  chain,
  onSelect: onChainSelect,
  list,
}: {
  chain?: RechargeChainItem;
  onSelect: (chain: RechargeChainItem) => void;
  list?: RechargeChainItem[];
}) => {
  const { t } = useTranslation();

  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const [visible, setVisible] = React.useState(false);

  // Server may still return chains that are offline locally; drop them.
  const supportedList = useMemo(
    () => list?.filter(item => findChainByServerID(item.chain_id)),
    [list],
  );
  const chainInfo = chain ? findChainByServerID(chain.chain_id) : null;

  const handleSelect = React.useCallback(
    (selectedChain: RechargeChainItem) => {
      onChainSelect(selectedChain);
      setVisible(false);
    },
    [onChainSelect],
  );

  return (
    <>
      <ListItem
        style={styles.fullWidth}
        title=""
        content={
          chainInfo ? (
            <View style={styles.chainBox}>
              <AssetAvatar logo={chainInfo.logo} size={24} />
              <Text style={styles.text}>{chainInfo.name}</Text>
            </View>
          ) : (
            <Text style={styles.text}>
              {t('page.gasAccount.withdrawPopup.selectChain')}
            </Text>
          )
        }
        onPress={() => {
          if (supportedList?.length) {
            setVisible(true);
          }
        }}
      />
      {supportedList && (
        <BottomSheetWrapper
          visible={visible}
          onClose={() => {
            setVisible(false);
          }}
          {...makeBottomSheetProps({
            linearGradientType: 'linear',
            colors: colorsTurbo,
          })}>
          <DestinationChainInner onSelect={handleSelect} list={supportedList} />
        </BottomSheetWrapper>
      )}
    </>
  );
};

const RecipientAddressInnerPopup = ({
  address,
  onChange,
  list,
  visible,
  onClose,
}: {
  address: string;
  onChange: (address: WithdrawListAddressItem) => void;
  list: WithdrawListAddressItem[];
  visible?: boolean;
  onClose?(): void;
}) => {
  const { t } = useTranslation();
  const { styles, colorsTurbo, isLight } = useThemeTurbo({ getStyle });

  const tips = React.useCallback(() => {
    const modalId = createGlobalBottomSheetModalTurbo({
      name: MODAL_NAMES.DESCRIPTION,
      title: t('page.gasAccount.withdrawPopup.riskMessageFromAddress'),
      sections: [],
      bottomSheetModalProps: {
        enableContentPanningGesture: true,
        enablePanDownToClose: true,
        enableDismissOnClose: true,
        snapPoints: ['30%'],
      },
      titleStyle: styles.tips,
      nextButtonProps: {
        title: (
          <Text style={styles.closeModalBtnText}>
            {t('page.gasAccount.withdrawPopup.tipsBtn')}
          </Text>
        ),
        onPress: () => {
          removeGlobalBottomSheetModalTurbo(modalId);
        },
      },
    });
  }, [t, styles.tips, styles.closeModalBtnText]);

  const { accounts } = useAccounts({ disableAutoFetch: true });

  const AddrItem = React.useCallback(
    ({ item }: { item: WithdrawListAddressItem }) => {
      const account = accounts.find(acct =>
        isSameAddress(item.recharge_addr, acct.address),
      );
      const isSelected =
        !!address && isSameAddress(address, item.recharge_addr);

      if (!account) {
        return null;
      }
      return (
        <AddressItemShadowView style={styles.shadowSelected}>
          <TouchableOpacity
            style={styles.innerRow}
            onPress={() => {
              onChange?.(item);
            }}>
            <AddressItem style={styles.accountContainer} account={account}>
              {({ WalletIcon, WalletName, WalletBalance }) => (
                <View style={styles.innerWalletRow}>
                  <WalletIcon
                    style={styles.innerWallet}
                    width={46}
                    height={46}
                    borderRadius={12}
                  />
                  <View style={styles.innerWalletInfo}>
                    <View style={styles.walletNameContainer}>
                      <WalletName style={styles.innerName} />
                      {isSelected ? <RcIconCheck height={20} /> : null}
                    </View>
                    {/* <WalletAddress style={styles.innerAddr} /> */}
                    <WalletBalance style={styles.innerBalance} />
                  </View>
                </View>
              )}
            </AddressItem>
            <Text style={styles.limit}>
              {formatUsdValue(item.total_withdraw_limit)}
            </Text>
          </TouchableOpacity>
        </AddressItemShadowView>
      );
    },
    [accounts, address, styles, onChange],
  );

  const modalRef = useRef<AppBottomSheetModal>(null);

  useEffect(() => {
    if (!visible) {
      modalRef.current?.close();
    } else {
      modalRef.current?.present();
    }
  }, [visible]);

  const { height } = useWindowDimensions();
  const maxHeight = useMemo(() => {
    return height - 200;
  }, [height]);

  return (
    <AppBottomSheetModal
      onDismiss={onClose}
      ref={modalRef}
      {...makeBottomSheetProps({
        linearGradientType: 'bg1',
        colors: colorsTurbo,
      })}
      enableDynamicSizing
      maxDynamicContentSize={maxHeight}>
      <BottomSheetScrollView
        style={styles.scrollMinHeight}
        contentContainerStyle={styles.scrollContent}>
        <LinearGradient
          colors={[colorsTurbo['neutral-bg-1'], colorsTurbo['neutral-bg-3']]}
          locations={[0.0745, 0.2242]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.contentGradient}>
          <Text style={[styles.title, styles.contentTitle]}>
            {t('page.gasAccount.withdrawPopup.selectRecipientAddress')}
          </Text>
          <View style={[styles.headerRow, styles.recipientHeaderRow]}>
            <Text style={[styles.helpText, styles.recipientHeaderText]}>
              {t('page.gasAccount.withdrawPopup.recipientAddress')}
            </Text>
            <View style={[styles.help, styles.recipientLimitHeader]}>
              <Text
                style={[styles.helpText, styles.recipientLimitHeaderText]}
                numberOfLines={1}>
                {t('page.gasAccount.withdrawPopup.withdrawalLimit')}
              </Text>
              <Pressable onPress={tips}>
                <RcHelpCC
                  width={20}
                  height={20}
                  color={colorsTurbo['neutral-info']}
                />
              </Pressable>
            </View>
          </View>
          <View style={styles.flex1}>
            {list?.map(item => (
              <AddrItem item={item} key={item.recharge_addr} />
            ))}
            <View style={styles.floatBottomSpacer} />
          </View>
        </LinearGradient>
      </BottomSheetScrollView>
    </AppBottomSheetModal>
  );
};

export const RecipientAddress = ({
  address,
  onChange,
  list,
  loading,
}: {
  address?: string;
  onChange?: (address: WithdrawListAddressItem) => void;
  list?: WithdrawListAddressItem[];
  loading?: boolean;
}) => {
  const { t } = useTranslation();
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const { accounts } = useAccounts({ disableAutoFetch: true });

  const account = React.useMemo(
    () => accounts.find(item => isSameAddress(item.address, address || '')),
    [accounts, address],
  );

  const [visible, setVisible] = React.useState(false);
  const handleSelect = React.useCallback(
    (item: WithdrawListAddressItem) => {
      onChange?.(item);
      setVisible(false);
    },
    [onChange],
  );

  return (
    <>
      <ListItem
        style={styles.fullWidth}
        title=""
        content={
          account ? (
            <AddressItem
              style={styles.outerAccountContainer}
              account={account}
              fetchAccount={true}>
              {({ WalletIcon, WalletName, WalletBalance }) => (
                <View style={styles.outerWalletRow}>
                  <WalletIcon style={styles.outerWallet} />
                  <View style={styles.gap4}>
                    <WalletName style={styles.outerName} />
                    <WalletBalance style={styles.outerBalance} />
                  </View>
                </View>
              )}
            </AddressItem>
          ) : loading ? (
            <View style={styles.outerWalletRow}>
              <Skeleton width={30} height={30} style={styles.roundSkeleton} />
              <View style={styles.gap4}>
                <Skeleton height={22} width={80} />

                <Skeleton height={16} width={100} />
              </View>
            </View>
          ) : (
            <View style={styles.fullWidth}>
              <Text style={styles.noRecipientAddress}>
                {t('page.gasAccount.withdrawPopup.noRecipient')}
              </Text>
            </View>
          )
        }
        onPress={
          !account && !loading
            ? undefined
            : () => {
                // onChange(address);
                if (list && address) {
                  setVisible(true);
                }
              }
        }
      />
      {list && address && (
        <RecipientAddressInnerPopup
          visible={visible}
          onClose={() => {
            setVisible(false);
          }}
          {...makeBottomSheetProps({
            linearGradientType: 'linear',
            colors: colorsTurbo,
          })}
          address={address}
          onChange={handleSelect}
          list={list}
        />
      )}
    </>
  );
};

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flex: 1,
    alignContent: 'stretch',
    paddingHorizontal: 16,
    position: 'relative',
  },
  handleStyle: {
    paddingTop: 10,
    height: 36,
  },
  title: {
    marginVertical: 20,
    textAlign: 'center',
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontStyle: 'normal',
    fontWeight: '700',
    lineHeight: 24,
    color: colorsTurbo['neutral-title-1'],
  },

  list: {
    maxHeight: '100%',
    backgroundColor: colorsTurbo['neutral-bg-1'],
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-line'],
  },

  disabled: {
    opacity: 0.3,
  },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    paddingHorizontal: 6,
  },
  recipientHeaderRow: {
    gap: 12,
    paddingHorizontal: 16,
  },
  recipientHeaderText: {
    flex: 1,
    minWidth: 0,
  },
  recipientLimitHeader: {
    flexShrink: 0,
    justifyContent: 'flex-end',
    maxWidth: '50%',
    minWidth: 112,
  },
  recipientLimitHeaderText: {
    flexShrink: 1,
    minWidth: 0,
  },

  help: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  helpText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    fontStyle: 'normal',
    fontWeight: '400',
    lineHeight: 22,
    color: colorsTurbo['neutral-secondary'],
  },

  label: {
    color: colorsTurbo['neutral-secondary'],
    fontWeight: '400',
  },

  selectRow: {
    height: 64,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  chainBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  text: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    fontStyle: 'normal',
    fontWeight: '700',
    lineHeight: 22,
  },

  tips: {
    color: colorsTurbo['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontStyle: 'normal',
    fontWeight: '400',
    lineHeight: 24,
    textAlign: 'left',
  },

  closeModalBtnText: {
    fontSize: 20,
    color: colorsTurbo['neutral-InvertHighlight'],
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },

  outerWalletRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  outerWallet: {
    width: 30,
    height: 30,
    borderRadius: 10,
    borderCurve: 'continuous',
  },
  outerName: {
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 22,
    fontFamily: 'SF Pro Rounded',
  },
  outerBalance: {
    color: colorsTurbo['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    fontStyle: 'normal',
    fontWeight: '500',
    lineHeight: 16,
  },

  shadowSelected: {
    alignSelf: 'stretch',
    borderColor: colorsTurbo['neutral-line'],
    borderRadius: 12,
    borderCurve: 'continuous',
    marginBottom: 12,
    backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  innerRow: {
    alignSelf: 'stretch',
    minWidth: 0,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
    alignItems: 'center',
    borderColor: colorsTurbo['neutral-line'],
  },

  selected: {
    backgroundColor: colorsTurbo['brand-light-2'],
  },

  innerWalletRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  innerWallet: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  walletNameContainer: {
    minWidth: 0,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  innerName: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-foot'],
  },
  innerAddr: {
    fontSize: 16,
    fontWeight: '500',
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
  },
  innerBalance: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-title-1'],
  },
  limit: {
    minWidth: 92,
    flexShrink: 0,
    textAlign: 'right',
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 22,
    fontFamily: 'SF Pro Rounded',
    color: colorsTurbo['neutral-body'],
  },
  floatBottom: {
    height: 130,
    paddingBottom: 35,
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noRecipientAddress: {
    textAlign: 'center',
    color: colorsTurbo['neutral-info'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontStyle: 'normal',
    fontWeight: '400',
    lineHeight: 20,
  },
  accountContainer: {
    flex: 1,
    minWidth: 0,
  },
  fullWidth: {
    width: '100%',
  },
  innerWalletInfo: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  scrollMinHeight: {
    minHeight: 364,
  },
  scrollContent: {
    minHeight: 364,
    flexGrow: 1,
  },
  contentGradient: {
    flexGrow: 1,
    alignSelf: 'stretch',
    position: 'relative',
  },
  contentTitle: {
    marginTop: 0,
    marginBottom: 28,
  },
  flex1: {
    flex: 1,
    alignSelf: 'stretch',
    paddingHorizontal: 16,
  },
  floatBottomSpacer: {
    height: 130,
  },
  gap4: {
    gap: 4,
  },
  roundSkeleton: {
    borderRadius: 30,
    borderCurve: 'continuous',
  },
  outerAccountContainer: {
    width: '90%',
  },
}));
