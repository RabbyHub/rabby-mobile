/* eslint-disable react-native/no-inline-styles */
import type { TransactionGroup } from '@/core/services/transactionHistory';
import type {
  ApproveAction,
  ApproveNFTAction,
  ProjectItem,
  SendAction,
  TokenItem,
} from '@rabby-wallet/rabby-api/dist/types';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { TxChange } from '@/screens/Transaction/components/TokenChange';
import type {
  ApproveTokenRequireData,
  SendRequireData,
  SwapRequireData,
} from '@rabby-wallet/rabby-action';
import { getTokenSymbol } from '@/utils/token';
import { ellipsisOverflowedText } from '@/utils/text';
import { RootNames } from '@/constant/layout';
import { TxStatusItem } from '@/screens/Transaction/components/TxStatusItem';
import { pickLocalSwapReceiveToken } from '@/screens/Transaction/utils/localSwapReceive';
import { getAliasName } from '@/core/apis/contact';
import { findChain } from '@/utils/chain';
import { transactionHistoryServiceApi } from '@/core/serviceApi/transactionHistory';
import {
  CUSTOM_HISTORY_TITLE_TYPE,
  HistoryItemCateType,
} from '@/screens/Transaction/components/type';
import type { TokenChangeDataItem } from '@/screens/Transaction/components/HistoryItem';
import { HistoryItemTokenArea } from '@/screens/Transaction/components/HistoryItemTokenArea';
import ChainIconImage from '@/components/Chain/ChainIconImage';
import { L2_DEPOSIT_ADDRESS_MAP } from '@/constant/gas-account';
import { naviPush } from '@/utils/navigation';
import FastImage from 'react-native-fast-image';
import type { GetNestedScreenRouteProp } from '@/navigation-type';
import { Text } from '@/components/Typography';
import type { Account } from '@/types/account';
import { useHistoryLayerNavigation } from '@/screens/Transaction/historyLayerNavigation';
import { PendingTxActions } from './PendingTxActions';

const ellipsisAddress = (address: string) => {
  if (!address) {
    return '';
  }
  return address.slice(0, 8) + '...';
};

export type HistoryLocalDetailParams = GetNestedScreenRouteProp<
  'TransactionNavigatorParamList',
  'HistoryLocalDetail'
>['params'];

export const TransactionItem = ({
  historySuccessList,
  data,
  canCancel,
  isQueued,
  highlighted,
  isForMultipleAddress,
  isInSendHistory,
  onPressItem,
  onPressAddToWhitelistButton,
  closeHistoryPopup,
  getCexInfoByAddress,
  account,
}: {
  historySuccessList?: string[];
  isForMultipleAddress?: boolean;
  getCexInfoByAddress?: (address: string) => ProjectItem | undefined;
  data: TransactionGroup;
  /** First pending tx of its address and network: shows Cancel / Speed Up. */
  canCancel?: boolean;
  /** Pending behind an earlier tx of the same address and network. */
  isQueued?: boolean;
  highlighted?: boolean;
  onRefresh?: () => void;
  isInSendHistory?: boolean;
  onPressItem?: (ctx: HistoryLocalDetailParams) => void;
  onPressAddToWhitelistButton?: (data: SendAction) => void;
  closeHistoryPopup?: () => void;
  account?: Account | null;
}) => {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const [showSuccess, setShowSuccess] = useState(false);
  const isShowSuccess = useMemo(
    () =>
      historySuccessList?.includes(
        `${data.maxGasTx?.address}-${data.maxGasTx?.hash}` || '',
      ) || showSuccess,
    [data.maxGasTx, historySuccessList, showSuccess],
  );

  const formatType: HistoryItemCateType = useMemo(() => {
    if (data.maxGasTx?.isGasDeposit) {
      return HistoryItemCateType.GAS_DEPOSIT;
    }
    if (data.maxGasTx?.action?.actionData.send) {
      if (
        Object.values(L2_DEPOSIT_ADDRESS_MAP).includes(
          data.maxGasTx.action?.actionData.send.to.toLowerCase() || '',
        )
      ) {
        return HistoryItemCateType.GAS_DEPOSIT;
      }

      return HistoryItemCateType.Send;
    }

    if (
      data.maxGasTx?.action?.actionData.wrapToken ||
      data.maxGasTx?.action?.actionData.unWrapToken
    ) {
      return HistoryItemCateType.Swap;
    }

    if (data.maxGasTx?.action?.actionData.swap) {
      if (
        data.maxGasTx.action?.actionData.swap?.payToken?.is_core &&
        data.maxGasTx.action?.actionData.swap?.receiveToken?.is_core
      ) {
        return HistoryItemCateType.Swap;
      }
    }

    if (
      data.maxGasTx?.action?.actionData.approveToken ||
      data.maxGasTx?.action?.actionData.approveNFT ||
      data.maxGasTx?.action?.actionData.approveNFTCollection
    ) {
      return HistoryItemCateType.Approve;
    }

    if (
      data.maxGasTx?.action?.actionData.revokeToken ||
      data.maxGasTx?.action?.actionData.revokeNFT ||
      data.maxGasTx?.action?.actionData.revokeNFTCollection ||
      data.maxGasTx?.action?.actionData.revokePermit2
    ) {
      return HistoryItemCateType.Revoke;
    }

    if (data.maxGasTx?.action?.actionData.cancelTx) {
      return HistoryItemCateType.Cancel;
    }

    const balance_change = data.maxGasTx?.explain?.balance_change;
    const balance_change_version =
      data.maxGasTx?.explain?.pre_exec_version || 'v0';
    if (balance_change && balance_change_version !== 'v0') {
      const {
        receive_token_list,
        receive_nft_list,
        send_token_list,
        send_nft_list,
      } = balance_change;
      const noNft =
        receive_nft_list?.length === 0 && send_nft_list?.length === 0;
      const noSend =
        send_token_list?.length === 0 && send_nft_list?.length === 0;
      const noReceive =
        receive_token_list?.length === 0 && receive_nft_list?.length === 0;
      if (
        receive_token_list?.length === 1 &&
        send_token_list?.length === 1 &&
        noNft
      ) {
        return HistoryItemCateType.Swap;
      }
      if (
        (receive_token_list?.length === 1 || receive_nft_list?.length === 1) &&
        noSend
      ) {
        return HistoryItemCateType.Recieve;
      }
      if (
        (send_nft_list?.length === 1 || send_token_list?.length === 1) &&
        noReceive
      ) {
        return HistoryItemCateType.Send;
      }
    }

    return HistoryItemCateType.UnKnown;
  }, [data]);

  const { tokenChangeData, tokenApproveData } = useMemo(() => {
    const resToken: TokenChangeDataItem[] = [];
    const resApprove: TokenChangeDataItem[] = [];
    const actionData = data.maxGasTx?.action?.actionData;
    if (!actionData) {
      return {
        tokenChangeData: resToken,
        tokenApproveData: resApprove,
      };
    }

    if (data.maxGasTx.action?.actionData.send) {
      const acData = actionData.send;
      resToken.push({
        token: acData?.token!,
        amount: acData?.token?.amount!,
        type: 'send',
        price: acData?.token?.price,
        token_id: acData?.token?.id!,
      });
    } else if (
      data.maxGasTx.action?.actionData.wrapToken ||
      data.maxGasTx.action?.actionData.unWrapToken ||
      data.maxGasTx.action?.actionData.swap
    ) {
      const swapData = (actionData?.swap ||
        actionData?.unWrapToken ||
        actionData?.wrapToken)!;
      const send = swapData?.payToken!;
      // no synced lookup: lists drop a local row once its tx is synced
      const receive = pickLocalSwapReceiveToken(swapData?.receiveToken);
      resToken.push({
        token: send!,
        amount: send?.amount!,
        type: 'send',
        token_id: send?.id!,
      });
      resToken.push({
        token: receive!,
        amount: receive?.amount!,
        type: 'receive',
        token_id: receive?.id!,
      });
    } else if (
      data.maxGasTx.action?.actionData.approveToken ||
      data.maxGasTx.action?.actionData.approveNFT ||
      data.maxGasTx.action?.actionData.approveNFTCollection ||
      data.maxGasTx.action?.actionData.revokeToken ||
      data.maxGasTx.action?.actionData.revokeNFT ||
      data.maxGasTx.action?.actionData.revokeNFTCollection ||
      data.maxGasTx.action?.actionData.revokePermit2
    ) {
      const apData =
        actionData?.revokeToken ||
        actionData.approveToken ||
        actionData.approveNFT ||
        actionData?.revokeNFT ||
        // data.txs?.[0]?.action?.actionData.revokeNFTCollection ||
        actionData?.revokePermit2;
      const apToken: TokenItem =
        (apData as ApproveAction)?.token || (apData as ApproveNFTAction)?.nft;
      resApprove.push({
        token: apToken!,
        amount: apToken?.amount!,
        type: 'approve',
        token_id: apToken?.id!,
      });
    } else {
      // default get token change list
      const balance_change = data.maxGasTx?.explain?.balance_change;
      const balance_change_version =
        data.maxGasTx?.explain?.pre_exec_version || 'v0';
      if (balance_change && balance_change_version !== 'v0') {
        const {
          receive_token_list,
          receive_nft_list,
          send_token_list,
          send_nft_list,
        } = balance_change;
        const reciceves = [...receive_token_list, ...receive_nft_list];
        const sends = [...send_token_list, ...send_nft_list];
        reciceves?.forEach(item => {
          resToken.push({
            token: item as TokenItem,
            amount: item.amount,
            type: 'receive',
            token_id: item.id,
            price: 'price' in item ? item.price : undefined,
          });
        });
        sends?.forEach(item => {
          resToken.push({
            token: item as TokenItem,
            amount: item.amount,
            type: 'send',
            token_id: item.id,
            price: 'price' in item ? item.price : undefined,
          });
        });
      }
    }

    return {
      tokenChangeData: resToken,
      tokenApproveData: resApprove,
    };
  }, [data]);

  const formatTitle = useMemo(() => {
    if (data.customActionInfo.customActionTitleType) {
      switch (data.customActionInfo.customActionTitleType) {
        case CUSTOM_HISTORY_TITLE_TYPE.LENDING_SUPPLY:
          return t('page.transactions.itemTitle.LendingSupply');
        case CUSTOM_HISTORY_TITLE_TYPE.LENDING_WITHDRAW:
          return t('page.transactions.itemTitle.LendingWithdraw');
        case CUSTOM_HISTORY_TITLE_TYPE.LENDING_BORROW:
          return t('page.transactions.itemTitle.LendingBorrow');
        case CUSTOM_HISTORY_TITLE_TYPE.LENDING_REPAY:
          return t('page.transactions.itemTitle.LendingRepay');
        case CUSTOM_HISTORY_TITLE_TYPE.LENDING_ON_COLLATERAL:
          return t('page.transactions.itemTitle.LendingOnCollateral');
        case CUSTOM_HISTORY_TITLE_TYPE.LENDING_OFF_COLLATERAL:
          return t('page.transactions.itemTitle.LendingOffCollateral');
        case CUSTOM_HISTORY_TITLE_TYPE.LENDING_MANAGE_EMODE:
          return t('page.transactions.itemTitle.LendingManageEMode');
        case CUSTOM_HISTORY_TITLE_TYPE.LENDING_MANAGE_EMODE_DISABLE:
          return t('page.transactions.itemTitle.LendingManageEModeDisable');
        case CUSTOM_HISTORY_TITLE_TYPE.LENDING_DEBT_SWAP:
          return t('page.transactions.itemTitle.LendingDebtSwap');
        case CUSTOM_HISTORY_TITLE_TYPE.LENDING_REPAY_WITH_COLLATERAL:
          return t('page.transactions.itemTitle.LendingRepayWithCollateral');
      }
    }

    switch (formatType) {
      case HistoryItemCateType.GAS_DEPOSIT:
        return t('page.transactions.itemTitle.DepositedGas');
      case HistoryItemCateType.Swap:
        return t('page.transactions.itemTitle.Swap');

      case HistoryItemCateType.Send:
        return t('page.transactions.itemTitle.Send');
      // case HistoryItemCateType.Bridge:
      //   return t('page.transactions.itemTitle.Bridge');

      case HistoryItemCateType.Approve:
        return (
          t('page.transactions.itemTitle.Approve') +
          ' ' +
          ellipsisOverflowedText(getTokenSymbol(tokenApproveData[0]?.token), 6)
        );
      case HistoryItemCateType.Revoke:
        return t('page.transactions.itemTitle.Revoke', {
          token: ellipsisOverflowedText(
            getTokenSymbol(tokenApproveData[0]?.token),
            6,
          ),
        });
      case HistoryItemCateType.Cancel:
        return t('page.transactions.itemTitle.Cancel');
      case HistoryItemCateType.UnKnown:
        return t('page.transactions.itemTitle.Default');
      default:
        return t('page.transactions.itemTitle.Default');
    }
  }, [formatType, t, tokenApproveData, data]);

  const formatDescribe = useMemo(() => {
    const ToText = t('page.swap.to') + ' ';

    const chain = findChain({ id: data.maxGasTx?.chainId });
    let address: string | React.ReactNode = '';

    switch (formatType) {
      case HistoryItemCateType.GAS_DEPOSIT:
        address = ToText + t('page.home.services.gasDeposit');
        break;
      case HistoryItemCateType.Send:
        const acData = data.maxGasTx?.action?.actionData.send;
        const sendRequireData = data.maxGasTx?.action
          ?.requiredData as SendRequireData;
        const addr = acData?.to || sendRequireData?.protocol?.name;
        const cexInfo = getCexInfoByAddress?.(addr || '');

        if (!addr) {
          address = t('page.transactions.detail.Unknown');
        } else {
          if (cexInfo) {
            address = (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  flexShrink: 1,
                  minWidth: 0,
                }}>
                <Text
                  style={[styles.describeText, { flexShrink: 0 }]}
                  numberOfLines={1}>
                  {ToText}
                </Text>
                <FastImage
                  source={{ uri: cexInfo.logo_url }}
                  style={{
                    width: 14,
                    height: 14,
                    borderRadius: 4,
                    borderCurve: 'continuous',
                    marginHorizontal: 4,
                  }}
                />
                <Text
                  style={[
                    styles.describeText,
                    {
                      flexShrink: 1,
                      minWidth: 0,
                    },
                  ]}
                  numberOfLines={1}>
                  {getAliasName(addr, {
                    keepEmptyIfNotFound: true,
                  }) || ellipsisAddress(addr)}
                </Text>
              </View>
            );
            break;
          } else {
            address =
              ToText +
              (getAliasName(addr, {
                keepEmptyIfNotFound: true,
              }) || ellipsisAddress(addr));
          }
        }
        break;
      case HistoryItemCateType.Swap:
        const requireData = data.maxGasTx?.action
          ?.requiredData as SwapRequireData;
        address =
          requireData?.protocol?.name || t('page.transactions.detail.Unknown');
        break;
      case HistoryItemCateType.Revoke:
      case HistoryItemCateType.Approve:
      case HistoryItemCateType.Cancel:
      default:
        const appRequireData = data.maxGasTx?.action
          ?.requiredData as ApproveTokenRequireData;
        const name = appRequireData?.protocol?.name;
        address =
          name ||
          getAliasName(data.address, {
            keepEmptyIfNotFound: true,
          }) ||
          ellipsisAddress(data.address);
        break;
      // case HistoryItemCateType.Cancel:
      // default:
      //   const requiredData = data.maxGasTx.action?.requiredData;
      //   address =
      //     (requiredData as SendRequireData)?.protocol?.name ||
      //     getAliasName(data.address) ||
      //     ellipsisAddress(data.address);
      //   break;
    }

    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <ChainIconImage
          size={16}
          chainEnum={chain?.enum}
          isShowRPCStatus={true}
        />
        {typeof address === 'string' ? (
          <Text style={styles.describeText} numberOfLines={1}>
            {address}
          </Text>
        ) : (
          address
        )}
      </View>
    );
  }, [formatType, data, t, styles.describeText, getCexInfoByAddress]);

  const historyLayer = useHistoryLayerNavigation();
  const handlePressItem = useCallback(() => {
    if (onPressItem) {
      onPressItem({
        isForMultipleAddress,
        data,
        type: formatType,
        canCancel,
        title: formatTitle,
      });
      return;
    }

    if (isInSendHistory) {
      closeHistoryPopup?.();
    }
    const params = {
      isForMultipleAddress,
      data,
      type: formatType,
      canCancel,
      title: formatTitle,
      onPressAddToWhitelistButton: onPressAddToWhitelistButton,
      account,
    };
    if (historyLayer) {
      historyLayer.openDetail(RootNames.HistoryLocalDetail, params);
      return;
    }
    naviPush(RootNames.StackTransaction, {
      screen: RootNames.HistoryLocalDetail,
      params,
    });
  }, [
    onPressItem,
    historyLayer,
    isInSendHistory,
    isForMultipleAddress,
    data,
    formatType,
    canCancel,
    formatTitle,
    onPressAddToWhitelistButton,
    account,
    closeHistoryPopup,
  ]);

  useEffect(() => {
    let cancelled = false;
    if (!data.isPending && !isInSendHistory) {
      const rawId = `${data.address.toLowerCase()}-${data.maxGasTx?.hash}`;
      transactionHistoryServiceApi
        .clearSuccessAndFailSingleId(rawId)
        .then(isShowStatus => {
          if (!cancelled && isShowStatus) {
            setShowSuccess(true);
          }
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
  }, [data, isInSendHistory]);

  const isFailed = useMemo(() => {
    return data.isFailed || data.isSubmitFailed || data.isWithdrawed;
  }, [data]);

  return (
    <View style={styles.card}>
      <TouchableOpacity onPress={handlePressItem} style={styles.main}>
        <View style={styles.leftContent}>
          <HistoryItemTokenArea
            type={formatType as HistoryItemCateType}
            tokenChangeData={tokenChangeData}
            tokenApproveData={tokenApproveData}
            isFailure={isFailed}
          />
          <View style={styles.textBox}>
            <View style={styles.titleBox}>
              <Text style={styles.titleText} numberOfLines={1}>
                {formatTitle}
              </Text>
              {isShowSuccess ? (
                <TxStatusItem status={1} showSuccess={true} />
              ) : (
                <TxStatusItem
                  isPending={data.isPending}
                  isQueued={isQueued}
                  withText={false}
                  status={isFailed ? 0 : 1}
                />
              )}
            </View>
            {formatDescribe}
          </View>
        </View>
        <TxChange
          tokenChangeData={isFailed ? [] : tokenChangeData}
          style={styles.txChange}
        />
      </TouchableOpacity>
      {canCancel && data.isPending ? (
        <PendingTxActions
          data={data}
          style={styles.actions}
          speedUpColor={colors2024['brand-default-icon']}
        />
      ) : null}
      {highlighted ? (
        <View pointerEvents="none" style={styles.highlight} />
      ) : null}
    </View>
  );
};

const getStyle = createGetStyles2024(({ colors2024, isLight, colors }) => ({
  card: {
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: isLight
      ? colors2024['neutral-bg-1']
      : colors2024['neutral-bg-2'],
    marginBottom: 8,
    // borderColor: colors2024['neutral-line'],
    // borderWidth: 1,
  },
  main: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingRight: 16,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 12,
  },
  actions: {
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 12,
  },
  highlight: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors2024['brand-default'],
    backgroundColor: colors2024['brand-light-1'],
  },
  rightContent: {
    flexDirection: 'column',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    gap: 3,
    minWidth: 0,
    flexShrink: 1,
  },
  // takes whatever the token change column leaves; a fixed width (95% for
  // cancel/approve/revoke) pushed that column past the card's edge whenever
  // such a row still had token changes
  leftContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  approveText: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
  },
  textBox: {
    flexDirection: 'column',
    justifyContent: 'center',
    flex: 1,
    minWidth: 0,
  },
  titleBox: {
    flexDirection: 'row',
    gap: 6,
  },
  txChange: { flexShrink: 0, maxWidth: '50%', minWidth: 0 },
  titleText: {
    color: colors2024['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '500',
    flexShrink: 1,
    minWidth: 0,
  },
  describeText: {
    color: colors2024['neutral-secondary'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    flexShrink: 1,
  },
  textNegative: {
    color: colors['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
  },
  tokenText: {
    justifyContent: 'flex-end',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: colors2024['green-default'],
    minWidth: 0,
    flexShrink: 1,
    textAlign: 'right',
    fontFamily: 'SF Pro Rounded',
  },
  sendText: {
    color: colors2024['neutral-title-1'],
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
  },
  cardGray: {
    opacity: 0.3,
  },
  header: {
    position: 'relative',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  nonce: {
    lineHeight: 14,
    fontSize: 12,
    color: colors2024['neutral-foot'],
    marginLeft: 'auto',
    fontFamily: 'SF Pro Rounded',
  },
  body: {
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
  },
  origin: {
    lineHeight: 14,
    fontSize: 12,
    color: colors2024['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
  gas: {
    marginLeft: 'auto',
    lineHeight: 14,
    fontSize: 12,
    color: colors2024['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
}));
