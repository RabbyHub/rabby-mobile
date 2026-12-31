import { AssetAvatar } from '@/components';
import { RootNames } from '@/constant/layout';
import type {
  SwapTxHistoryItem,
  SendTxHistoryItem,
  ApproveTokenTxHistoryItem,
} from '@/core/services/transactionHistory';
import {
  getTransactionHistoryListSnapshot,
  transactionHistoryServiceApi,
} from '@/core/serviceApi/transactionHistory';
import { swapServiceApi } from '@/core/serviceApi/swap';
import { HistoryItemEntity } from '@/databases/entities/historyItem';
import { ensureHistoryListItemFromDb } from '@/utils/historyDisplay';
import { useSceneAccountInfo } from '@/hooks/accountsSwitcher';
import { useTheme2024 } from '@/hooks/theme';
import { TxStatusItem } from '@/screens/Transaction/components/TxStatusItem';
import { findChain } from '@/utils/chain';
import { naviPush } from '@/utils/navigation';
import { formatTokenAmount } from '@/utils/number';
import { createGetStyles2024 } from '@/utils/styles';
import { getTokenSymbol } from '@/utils/token';
import React, { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { TouchableOpacity, View } from 'react-native';
import { useMemoizedFn } from 'ahooks';
import { HistoryItemCateType } from '@/screens/Transaction/components/type';
import useAsyncFn from 'react-use/lib/useAsyncFn';
import { noop } from 'lodash';
import useMount from 'react-use/lib/useMount';
import { Text } from '@/components/Typography';
import type { Account } from '@/types/account';

export const PendingTxDivider = ({
  placement = 'top',
}: {
  placement?: 'top' | 'bottom';
}) => {
  const { styles } = useTheme2024({ getStyle: getStyles });

  return (
    <View
      style={[
        styles.divider,
        placement === 'top' ? styles.dividerTop : styles.dividerBottom,
      ]}>
      <View style={styles.dottedLine} />
      <View style={styles.dot} />
      <View style={styles.dottedLine} />
    </View>
  );
};

export const PendingTxItem = ({
  data,
  clearLocalPendingTxData,
  isForMultipleAddress,
  type,
  account,
  showHeaderDivider = true,
  showFooterDivider = false,
}: {
  data: SwapTxHistoryItem | SendTxHistoryItem | ApproveTokenTxHistoryItem;
  clearLocalPendingTxData: () => void;
  isForMultipleAddress: boolean;
  type: 'send' | 'swap' | 'approveSwap';
  account?: Account | null;
  showHeaderDivider?: boolean;
  showFooterDivider?: boolean;
}) => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();

  const chainItem = React.useMemo(
    () =>
      findChain({
        id: data?.chainId,
      }),
    [data?.chainId],
  );
  const isPending = data.status === 'pending';
  const { finalSceneCurrentAccount: currentAccount } = useSceneAccountInfo({
    forScene: 'MakeTransactionAbout',
  });

  const handlePress = useMemoizedFn(async () => {
    if (!isPending) {
      clearLocalPendingTxData();
      type === 'send' &&
        swapServiceApi
          .setOpenSwapHistoryTs(currentAccount?.address ?? '')
          .catch(error => {
            console.error(
              '[PendingTxItem] persist history open time failed',
              error,
            );
          });
    }

    const { pendings, completeds, unknowns } =
      getTransactionHistoryListSnapshot(data.address);
    const naviData = isPending ? [...pendings, ...unknowns] : completeds;
    const groupData = naviData.find(
      item =>
        item.chainId === data.chainId &&
        item.txs.find(tx => tx.hash === data.hash),
    );

    // the synced row has the amount that arrived; the local record only knows the quote
    if (!isPending && type === 'swap' && chainItem?.serverId) {
      const syncedItem = await HistoryItemEntity.findOwnerTx(
        data.address,
        chainItem.serverId,
        groupData?.maxGasTx.hash || data.hash,
      ).catch(error => {
        console.error('[PendingTxItem] synced history lookup failed', error);
        return null;
      });
      if (syncedItem) {
        naviPush(RootNames.StackTransaction, {
          screen: RootNames.HistoryDetail,
          params: {
            isForMultipleAddress,
            data: ensureHistoryListItemFromDb(syncedItem),
            title: t('page.transactions.itemTitle.Swap'),
            treatSmallAssetsAsScam: true,
            account,
          },
        });
        return;
      }
    }

    if (!groupData) {
      return;
    }

    let historyType = HistoryItemCateType.Swap;
    let title = t('page.transactions.itemTitle.Swap');
    if (type === 'send') {
      historyType = HistoryItemCateType.Send;
      title = t('page.transactions.itemTitle.Send');
    } else if (type === 'approveSwap') {
      historyType = HistoryItemCateType.Approve;
      title = t('page.transactions.itemTitle.Approve');
    }

    naviPush(RootNames.StackTransaction, {
      screen: RootNames.HistoryLocalDetail,
      params: {
        isForMultipleAddress,
        data: groupData,
        type: historyType,
        title,
        account,
      },
    });
  });

  // const sendActionData = data.maxGasTx.action?.actionData?.send;
  // const payToken = data?.fromToken;
  // const receiveToken = data?.toToken;
  // const sendTokenList = data.maxGasTx.explain?.balance_change?.send_token_list;
  // const receiveTokenList =
  //   data.maxGasTx.explain?.balance_change?.receive_token_list;

  const sendTitleTextStr = useMemo(() => {
    if (type === 'send') {
      const sendData = data as SendTxHistoryItem;
      const sendAmount = formatTokenAmount(sendData?.amount);
      return `-${sendAmount} ${getTokenSymbol(sendData?.token)}`;
    }
    if (type.startsWith('approve')) {
      const approveData = data as ApproveTokenTxHistoryItem;
      const amount = approveData.amount;
      return `Approval ${amount} ${getTokenSymbol(approveData.token)}`;
    }
    return '';
  }, [type, data]);

  const isFailed = useMemo(() => {
    return data.status === 'failed';
  }, [data]);

  return (
    <>
      {showHeaderDivider ? <PendingTxDivider placement="top" /> : null}
      <TouchableOpacity style={styles.container} onPress={handlePress}>
        <View style={styles.leftContainer}>
          <View style={styles.mainContainer}>
            <View style={styles.titleContainer}>
              {type === 'approveSwap' ? (
                <>
                  <AssetAvatar
                    logo={(data as ApproveTokenTxHistoryItem)?.token?.logo_url}
                    chain={chainItem?.serverId}
                    chainSize={14}
                    size={25}
                    innerChainStyle={styles.innerChainStyle}
                  />
                  <Text
                    style={styles.titleText}
                    numberOfLines={1}
                    ellipsizeMode="tail">
                    {sendTitleTextStr}
                  </Text>
                </>
              ) : type === 'send' ? (
                <>
                  <AssetAvatar
                    logo={(data as SendTxHistoryItem)?.token?.logo_url}
                    chain={chainItem?.serverId}
                    chainSize={14}
                    size={25}
                    innerChainStyle={styles.innerChainStyle}
                  />
                  <Text
                    style={styles.titleText}
                    numberOfLines={1}
                    ellipsizeMode="tail">
                    {sendTitleTextStr}
                  </Text>
                </>
              ) : (
                <>
                  <AssetAvatar
                    logo={(data as SwapTxHistoryItem)?.fromToken?.logo_url}
                    chain={(data as SwapTxHistoryItem)?.fromToken?.chain}
                    chainSize={14}
                    size={25}
                    innerChainStyle={styles.innerChainStyle}
                  />
                  <Text
                    style={styles.titleText}
                    numberOfLines={1}
                    ellipsizeMode="tail">
                    {getTokenSymbol((data as SwapTxHistoryItem)?.fromToken)}
                  </Text>
                  <Text style={styles.arrowText}>{'→'}</Text>
                  <AssetAvatar
                    logo={(data as SwapTxHistoryItem)?.toToken?.logo_url}
                    chain={(data as SwapTxHistoryItem)?.toToken?.chain}
                    chainSize={14}
                    size={25}
                    innerChainStyle={styles.innerChainStyle}
                  />
                  <Text
                    style={styles.titleText}
                    numberOfLines={1}
                    ellipsizeMode="tail">
                    {getTokenSymbol((data as SwapTxHistoryItem)?.toToken)}
                  </Text>
                </>
              )}
            </View>
            {/* {SubTitleContainer} */}
          </View>
        </View>

        <View style={styles.rightContainer}>
          {isPending ? (
            <View style={styles.statusContainer}>
              <TxStatusItem status={1} isPending={true} />
              <Text style={styles.statusText}>
                {t('page.transactions.detail.Pending')}
              </Text>
            </View>
          ) : (
            <View style={styles.statusContainer}>
              <TxStatusItem status={isFailed ? 0 : 1} showSuccess={true} />
              <Text style={styles.statusText}>
                {isFailed
                  ? t('page.transactions.detail.Failed')
                  : t('page.transactions.detail.Succeeded')}
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
      {showFooterDivider ? <PendingTxDivider placement="bottom" /> : null}
    </>
  );
};

export const ApprovePendingTxItem = ({
  type,
  address,
  isForMultipleAddress,
  hash,
  chainId,
  showHeaderDivider = true,
  showFooterDivider = false,
}: {
  type: 'approveSwap';
  isForMultipleAddress: boolean;
  address: string;
  chainId: number;
  hash: string;
  showHeaderDivider?: boolean;
  showFooterDivider?: boolean;
}) => {
  const [{ value: data }, getApproveItem] = useAsyncFn(async () => {
    const v = await transactionHistoryServiceApi.getRecentTxHistory(
      address,
      hash,
      chainId,
      type,
    );
    return v as ApproveTokenTxHistoryItem;
  }, [type, address]);

  useMount(() => {
    getApproveItem();
  });

  useEffect(() => {
    if (!data || (data.hash === hash && data.status === 'pending')) {
      let timer = setTimeout(() => getApproveItem(), 1000);
      return () => {
        clearTimeout(timer);
      };
    }
  }, [getApproveItem, data?.status, data, hash]);

  if (!data || data.hash !== hash) {
    return null;
  }
  if (!data || data.hash !== hash) {
    return null;
  }

  return (
    <PendingTxItem
      type={type}
      data={data}
      clearLocalPendingTxData={noop}
      isForMultipleAddress={isForMultipleAddress}
      showHeaderDivider={showHeaderDivider}
      showFooterDivider={showFooterDivider}
    />
  );
};

const getStyles = createGetStyles2024(({ colors2024 }) => ({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    width: '100%',
  },
  IconContainer: {
    position: 'relative',
    width: 26,
    height: 26,
  },
  innerChainStyle: {
    width: 14,
    height: 14,
    borderWidth: 1,
    borderColor: colors2024['neutral-bg-1'],
  },
  leftIcon: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: 30,
    borderCurve: 'continuous',
  },
  rightIcon: {
    borderWidth: 2,
    borderColor: colors2024['neutral-bg-1'],
    position: 'absolute',
    right: -2,
    bottom: -3,
    borderRadius: 40,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-1'],
  },
  arrow: {
    position: 'absolute',
    top: 2,
    right: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    marginTop: 18,
    justifyContent: 'center',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dividerTop: {
    marginTop: 18,
    marginBottom: 12,
  },
  dividerBottom: {
    marginTop: 12,
    marginBottom: 12,
  },
  dottedLine: {
    flex: 1,
    borderBottomWidth: 1,
    borderColor: colors2024['neutral-line'],
    opacity: 0.5,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    borderCurve: 'continuous',
    marginHorizontal: 16,
    backgroundColor: colors2024['neutral-info'],
  },
  mainContainer: {
    gap: 2,
    minWidth: 0,
    width: '100%',
  },
  arrowIcon: {
    width: 16,
    height: 16,
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: '100%',
    minWidth: 0,
  },
  subTitleText: {
    color: colors2024['neutral-secondary'],
    lineHeight: 16,
    fontFamily: 'SF Pro Rounded',
    fontSize: 12,
    fontWeight: '500',
    alignItems: 'center',
  },
  subTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  arrowText: {
    color: colors2024['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
  },
  titleText: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '700',
    flexShrink: 1,
    minWidth: 0,
  },
  leftContainer: {
    gap: 12,
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  rightContainer: {
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: 2,
    flexShrink: 0,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusText: {
    color: colors2024['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
  },
}));
