import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import { useLocalTokenHistory } from '@/hooks/useLocalTokenHistory';
import { isSupportDBAccount } from '@/utils/account';
import { useTranslation } from 'react-i18next';
import {
  HistoryList,
  type HistoryListHeaderComponent,
} from '@/screens/Transaction/components/HistoryGroupList';
import {
  getTransactionHistorySucceedListSnapshot,
  transactionHistoryServiceApi,
} from '@/core/serviceApi/transactionHistory';
import { toast } from '@/components2024/Toast';
import { Empty } from '@/screens/Transaction/components/Empty';
import type { ITokenItem } from '@/store/tokens';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import {
  useTransactionHistoryServiceReady,
  withTransactionHistoryService,
} from '@/core/serviceApi/transactionHistoryHooks';

const PAGE_COUNT = 20;

const TokenDetailHistoryListContent = ({
  finalAccount,
  token,
  onRefresh,
  onReachTopStatusChange,
  ListHeaderComponent,
  baseTokenRefreshing,
  disableHistoryRequest,
  overWritePlaceholder,
}: {
  finalAccount: KeyringAccountWithAlias | null;
  token: ITokenItem;
  onRefresh?: () => void;
  onReachTopStatusChange?: (status: boolean) => void;
  ListHeaderComponent?: HistoryListHeaderComponent;
  baseTokenRefreshing?: boolean;
  disableHistoryRequest?: boolean;
  overWritePlaceholder?: string;
}) => {
  const { styles } = useTheme2024({ getStyle });
  const { t } = useTranslation();
  const isFocused = useIsFocused();

  const currentAddress = finalAccount?.address;
  const { list, loading, loadingMore, loadMore, noMore, refresh, refreshing } =
    useLocalTokenHistory({
      account: finalAccount,
      chain: token.chain,
      tokenId: token.id,
      enabled: !disableHistoryRequest,
      active: isFocused,
      pageSize: PAGE_COUNT,
      onError: error => toast.error(`${currentAddress} fetch failed, ${error}`),
    });

  const [historySuccessList, setHistorySuccessList] = useState<string[]>(
    getTransactionHistorySucceedListSnapshot(),
  );
  const transactionHistoryReady = useTransactionHistoryServiceReady();
  const hasConsumedLocalStatusRef = useRef(false);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      onReachTopStatusChange?.(event.nativeEvent.contentOffset.y <= 0);
    },
    [onReachTopStatusChange],
  );

  useEffect(() => {
    if (!transactionHistoryReady || hasConsumedLocalStatusRef.current) {
      return;
    }
    hasConsumedLocalStatusRef.current = true;
    setHistorySuccessList(getTransactionHistorySucceedListSnapshot());
    void transactionHistoryServiceApi
      .clearSuccessAndFailList(currentAddress)
      .catch(error => {
        console.error('[TokenHistory] clear local status failed', error);
      });
  }, [currentAddress, transactionHistoryReady]);

  return (
    <HistoryList
      historySuccessList={historySuccessList}
      list={list ?? []}
      loading={false}
      isNeedFetchFromApi={false}
      firstFetchDone={false}
      loadingMore={loadingMore}
      refreshLoading={refreshing || !!baseTokenRefreshing}
      isForMultipleAddress={false}
      account={finalAccount}
      appendBottom={300}
      style={styles.overwriteListContainer}
      moreLoadingLength={5}
      ListHeaderComponent={ListHeaderComponent}
      emptyComponent={
        !loading &&
        !list?.length &&
        noMore &&
        (overWritePlaceholder || isSupportDBAccount(finalAccount)) ? (
          <Empty
            style={styles.emptyStyle}
            title={
              overWritePlaceholder ||
              t('page.activities.signedTx.empty.titleLastThreeMonths')
            }
          />
        ) : null
      }
      onScroll={handleScroll}
      scrollEventThrottle={16}
      loadMore={loadMore}
      onRefresh={() => {
        refresh();
        onRefresh?.();
      }}
    />
  );
};

const TokenDetailHistoryListForScope = (
  props: React.ComponentProps<typeof TokenDetailHistoryListContent>,
) => {
  // Pagination and in-flight completions belong to exactly one account/token
  // scope. Remount that local state instead of publishing an old scope's page
  // into the next one when its DB request resolves late.
  const requestKey = JSON.stringify([
    props.finalAccount?.address.toLowerCase(),
    props.finalAccount?.type,
    props.token.chain,
    props.token.id,
    !!props.disableHistoryRequest,
  ]);
  return <TokenDetailHistoryListContent key={requestKey} {...props} />;
};

export const TokenDetailHistoryList = withTransactionHistoryService(
  TokenDetailHistoryListForScope,
);

const getStyle = createGetStyles2024(() => ({
  overwriteListContainer: {
    paddingHorizontal: 12,
  },
  emptyStyle: {
    height: 150,
  },
}));
