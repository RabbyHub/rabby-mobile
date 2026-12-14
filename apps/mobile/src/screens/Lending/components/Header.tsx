import React, { useCallback, useState, useEffect, useRef } from 'react';
import { TouchableOpacity, View } from 'react-native';
// import { RcIconSwapHistory } from '@/assets/icons/swap';
import RcIconSwapHistory from '@/assets2024/icons/common/IconHistoryCC.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import PendingTx from '@/screens/Bridge/components/PendingTx';
import { RootNames } from '@/constant/layout';
import { useFocusEffect } from '@react-navigation/native';
import { naviPush } from '@/utils/navigation';
import { eventBus, EVENTS } from '@/utils/events';
import { useInterval } from 'ahooks';
import {
  getTransactionHistoryLendingSuccessListSnapshot,
  getTransactionHistoryListSnapshot,
} from '@/core/serviceApi/transactionHistory';
import { findChain } from '@/utils/chain';
import { useSceneAccountInfo } from '@/hooks/accountsSwitcher';
import { CUSTOM_HISTORY_ACTION } from '@/screens/Transaction/components/type';
import { apisLending, useRefreshHistoryId, useSelectedMarket } from '../hooks';
import useProtocols from '@/store/protocols';
import { marketKeyToProtocolId } from '../config/protocol';
import {
  useTransactionHistoryServiceReady,
  withTransactionHistoryService,
} from '@/core/serviceApi/transactionHistoryHooks';

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    flexDirection: 'row',
    gap: 20,
    alignItems: 'center',
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['green-default'],
    position: 'absolute',
    top: 0,
    right: 0,
  },
  iconContainer: {
    position: 'relative',
    padding: 4,
  },
}));

const LendingHistoryHeaderContent = () => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });

  const [pendingCount, setPendingCount] = useState(0);
  const transactionHistoryReady = useTransactionHistoryServiceReady();
  const { refreshHistoryId } = useRefreshHistoryId();
  const [showGreenDot, setShowGreenDot] = useState(false);
  const { finalSceneCurrentAccount } = useSceneAccountInfo({
    forScene: 'Lending',
  });
  const { chainInfo, marketKey } = useSelectedMarket();
  const previousPending = useRef<{ address: string; count: number } | null>(
    null,
  );
  const handlePendingClear = useCallback(() => {
    const accountAddress = finalSceneCurrentAccount?.address;
    setTimeout(() => {
      apisLending.fetchLendingData({
        accountAddress,
        marketKey,
        ignoreLoading: true,
      });

      // Refresh both sources for the account and market that completed.
      const protocolId = marketKeyToProtocolId(marketKey);
      if (protocolId && accountAddress && chainInfo?.serverId) {
        useProtocols
          .getState()
          .updateSpecificProtocol(
            accountAddress,
            protocolId,
            chainInfo.serverId,
          );
      }
    }, 200);
  }, [chainInfo?.serverId, finalSceneCurrentAccount?.address, marketKey]);

  const fetchLocalTx = useCallback(async () => {
    if (!transactionHistoryReady) {
      return [];
    }
    const address = finalSceneCurrentAccount?.address.toLowerCase()!;
    if (!address) {
      return [];
    }
    const { pendings: _pendings } = getTransactionHistoryListSnapshot(address);

    const pending = _pendings.filter(item => {
      const chain = findChain({ id: item.chainId });
      const isLendingTx =
        item.customActionInfo?.customAction === CUSTOM_HISTORY_ACTION.LENDING;
      return !chain?.isTestnet && isLendingTx;
    });

    const lendingSuccessHistoryList =
      getTransactionHistoryLendingSuccessListSnapshot(address);
    const lendingSuccessHistoryListCount = lendingSuccessHistoryList.length;
    setShowGreenDot(lendingSuccessHistoryListCount > 0);
    setPendingCount(pending.length);

    // Compare real snapshots, not a previous account's rendered count. Each
    // mounted header owns its history; another route must not consume it.
    const previous = previousPending.current;
    previousPending.current = { address, count: pending.length };
    if (
      previous?.address === address &&
      previous.count > 0 &&
      pending.length === 0
    ) {
      handlePendingClear();
    }
  }, [
    finalSceneCurrentAccount?.address,
    handlePendingClear,
    transactionHistoryReady,
  ]);

  useInterval(() => fetchLocalTx(), pendingCount > 0 ? 5000 : 60 * 1000);

  useFocusEffect(
    useCallback(() => {
      fetchLocalTx();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fetchLocalTx, refreshHistoryId]),
  );

  useEffect(() => {
    eventBus.addListener(EVENTS.RELOAD_TX, fetchLocalTx);
    return () => {
      eventBus.removeListener(EVENTS.RELOAD_TX, fetchLocalTx);
    };
  }, [fetchLocalTx]);

  const openHistory = useCallback(() => {
    // const currentTs = clearBridgeHistoryRedDot();
    // if (currentTs) {
    //   setRecentShowTime(currentTs);
    // }
    naviPush(RootNames.StackTransaction, {
      screen: RootNames.LendingHistory,
      params: {},
    });
  }, []);

  return (
    <>
      <View style={styles.container}>
        {pendingCount > 0 ? (
          <PendingTx number={pendingCount} onClick={openHistory} />
        ) : (
          <TouchableOpacity onPress={openHistory} style={styles.iconContainer}>
            <RcIconSwapHistory color={colorsTurbo['neutral-body']} />
            {/* not very accurate */}
            {Boolean(showGreenDot) && <View style={styles.greenDot} />}
          </TouchableOpacity>
        )}
      </View>
    </>
  );
};

export const LendingHistoryHeader = withTransactionHistoryService(
  LendingHistoryHeaderContent,
);
