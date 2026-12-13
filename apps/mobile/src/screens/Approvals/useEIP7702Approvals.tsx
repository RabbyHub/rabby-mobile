import { findChain, findChainByEnum } from '@/utils/chain';
import { CHAINS_ENUM } from '@/types/chain';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';

import PQueue from 'p-queue';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { getAccountIdentityKey } from '@/components/AccountSwitcher/accountSelectHelpers';
import { apiProvider } from '@/core/apis';
import type { Account } from '@/core/startupServices/preference';
import { getRecommendNonce } from '@/core/apis/provider';
import { fromHex, zeroAddress } from 'viem';
import { INTERNAL_REQUEST_SESSION } from '@/constant';
import { appIsProd } from '@/constant/env';
import { getEIP7702RevokeSupportedChains } from '@/constant/eip7702';
import { useDebouncedValue } from '@/hooks/common/delayLikeValue';
import { useMainnetChainList } from '@/hooks/useChainList';
import {
  useAccountScopedRequestGuard,
  type AccountScopedRequestGuard,
} from './accountRequestGuard';
import { invalidateApprovalCount } from './approvalCountStore';

const EIP7702SupportedAccountType = [
  KEYRING_TYPE.SimpleKeyring,
  KEYRING_TYPE.HdKeyring,
];

export type EIP7702Delegated = {
  chain: CHAINS_ENUM;
  delegatedAddress: string;
  address: string;
  alias: string;
  list: EIP7702Delegated[];
};

type RawDelegationItem = {
  delegatedAddress: string;
  chain: CHAINS_ENUM;
};

async function checkEIP7702Delegation(
  address: string,
  chains: CHAINS_ENUM[],
  concurrency: number = 10,
  signal?: AbortSignal,
): Promise<(RawDelegationItem | undefined)[]> {
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    throw new Error('Invalid Ethereum address');
  }

  const requestETHRpc = apiProvider.requestETHRpc;

  const queue = new PQueue({ concurrency });
  let handleAbort: (() => void) | undefined;
  // p-queue.clear() 不会 settle 排队中的 Promise，用 Promise.race 确保 abort 时立刻结束并走 finally 清理
  const abortPromise = new Promise<(RawDelegationItem | undefined)[]>(
    resolve => {
      if (signal?.aborted) {
        queue.clear();
        resolve([]);
        return;
      }
      handleAbort = () => {
        queue.clear();
        resolve([]);
      };
      signal?.addEventListener('abort', handleAbort, { once: true });
    },
  );

  const tasks = chains
    .filter(chain => {
      const chainInfo = findChainByEnum(chain);
      return !!chainInfo;
    })
    .map(chain => async () => {
      if (signal?.aborted) {
        return;
      }
      const chainInfo = findChainByEnum(chain)!;

      try {
        const code = await requestETHRpc<string>(
          {
            method: 'eth_getCode',
            params: [address, 'latest'],
          },
          chainInfo!.serverId,
        );

        if (signal?.aborted) {
          return;
        }

        if (!code || code === '0x') {
          return;
        }

        if (code.startsWith('0xef0100')) {
          const delegatedAddress = '0x' + code.slice(8);
          return {
            delegatedAddress,
            chain: chainInfo.enum,
          };
        }
        return;
      } catch (error) {
        if (!signal?.aborted) {
          console.error(
            `[${chainInfo.name}] Error querying address:`,
            (error as Error).message,
          );
        }
        return;
      }
    });

  try {
    const addAllPromise = queue.addAll(tasks);
    addAllPromise.catch(() => undefined);
    return await Promise.race([addAllPromise, abortPromise]);
  } finally {
    if (handleAbort) {
      signal?.removeEventListener('abort', handleAbort);
    }
    queue.clear();
  }
}

export const useEIP7702ApprovalsQuery = ({
  isActive,
  chain,
  account,
  refreshKey = 0,
  searchKeyword,
  supportedChains,
  requestGuard: externalGuard,
}: {
  isActive: boolean;
  chain?: CHAINS_ENUM;
  account?: Account | null;
  refreshKey?: number;
  searchKeyword?: string;
  supportedChains: CHAINS_ENUM[];
  requestGuard?: AccountScopedRequestGuard;
}) => {
  const { t } = useTranslation();
  const currentAccount = account;
  const { address: accountAddress } = currentAccount || {};
  const accountKey = getAccountIdentityKey(currentAccount);
  const requestGuard = useAccountScopedRequestGuard(
    currentAccount,
    externalGuard,
  );

  const [searchEIP7702Kw, setSearchEIP7702Kw] = useState('');
  const [selectedRows, setSelectedRows] = useState<EIP7702Delegated[]>([]);
  const [queryState, setQueryState] = useState<{
    accountAddress: string | null;
    value: (RawDelegationItem | undefined)[];
    loading: boolean;
    error?: Error;
  }>({
    accountAddress: null,
    value: [],
    loading: Boolean(isActive && accountAddress),
    error: undefined,
  });

  const supportedChainsKey = useMemo(
    () => supportedChains.join(','),
    [supportedChains],
  );
  const stableSupportedChains = useMemo(
    () =>
      supportedChainsKey
        ? (supportedChainsKey.split(',') as CHAINS_ENUM[])
        : [],
    [supportedChainsKey],
  );

  // 切地址立即清空选中态与本地搜索词，防止跨账户残留勾选
  useEffect(() => {
    setSelectedRows([]);
    setSearchEIP7702Kw('');
  }, [accountKey]);

  useEffect(() => {
    if (!isActive || !accountAddress || !apiProvider.requestETHRpc) {
      if (!accountAddress) {
        setQueryState({
          accountAddress: null,
          value: [],
          loading: false,
          error: undefined,
        });
      }
      return;
    }

    const token = requestGuard.begin(accountAddress, 'eip7702');
    if (!token.isCurrent()) {
      return;
    }

    setQueryState(prev => ({
      accountAddress:
        prev.accountAddress &&
        isSameAddress(prev.accountAddress, accountAddress)
          ? prev.accountAddress
          : null,
      value:
        prev.accountAddress &&
        isSameAddress(prev.accountAddress, accountAddress)
          ? prev.value
          : [],
      loading: true,
      error: undefined,
    }));

    checkEIP7702Delegation(
      accountAddress,
      stableSupportedChains,
      10,
      token.signal,
    )
      .then(result => {
        if (!token.isCurrent()) {
          return;
        }
        setQueryState({
          accountAddress: accountAddress.toLowerCase(),
          value: result,
          loading: false,
          error: undefined,
        });
      })
      .catch(err => {
        if (!token.isCurrent()) {
          return;
        }
        setQueryState({
          accountAddress: accountAddress.toLowerCase(),
          value: [],
          loading: false,
          error: err as Error,
        });
      });

    return () => {
      if (token.isCurrent()) {
        requestGuard.cancelScope('eip7702');
      }
    };
  }, [
    accountAddress,
    accountKey,
    isActive,
    refreshKey,
    requestGuard,
    stableSupportedChains,
  ]);

  const isDataForCurrentAccount =
    !!accountAddress &&
    !!queryState.accountAddress &&
    isSameAddress(queryState.accountAddress, accountAddress);

  const effectiveError = isDataForCurrentAccount ? queryState.error : undefined;
  const loading =
    Boolean(isActive && accountAddress) &&
    (queryState.loading || !isDataForCurrentAccount);

  const debouncedInternalSearchKw = useDebouncedValue(searchEIP7702Kw, 250);
  // 外部已传入防抖后的 searchKeyword 时直接使用，避免叠加第二次 250ms 防抖
  const effectiveSearchKeyword =
    searchKeyword !== undefined ? searchKeyword : debouncedInternalSearchKw;
  const rawDelegationAddresses = useMemo(() => {
    if (!currentAccount || !isDataForCurrentAccount || effectiveError) {
      return [];
    }

    return queryState.value
      .filter(item => !!item && (chain ? item.chain === chain : true))
      .map(
        (e, _, arr) =>
          ({
            ...e!,
            address: currentAccount.address,
            alias: currentAccount.aliasName,
            list: arr,
          } as any as EIP7702Delegated),
      );
  }, [
    isDataForCurrentAccount,
    effectiveError,
    queryState.value,
    chain,
    currentAccount,
  ]);

  const delegationAddresses = useMemo(() => {
    const keyword = effectiveSearchKeyword?.trim().toLowerCase();
    if (!keyword) {
      return rawDelegationAddresses;
    }

    return rawDelegationAddresses.filter(item =>
      item.delegatedAddress?.toLowerCase().includes(keyword),
    );
  }, [rawDelegationAddresses, effectiveSearchKeyword]);

  const totalCount = rawDelegationAddresses.length;

  const clearState = useCallback(() => {
    setSelectedRows([]);
  }, []);

  const handleEIP7702Revoke = async () => {
    if (!accountAddress || !currentAccount) {
      return false;
    }

    if (!selectedRows.length) {
      return false;
    }

    const targetAddress = currentAccount.address;
    await revokeEIP7702({
      chainList: selectedRows.map(e => e.chain),
      account: currentAccount,
    });

    invalidateApprovalCount(targetAddress);
    const activeAddress = requestGuard.getCurrentAddress();
    if (activeAddress && !isSameAddress(activeAddress, targetAddress)) {
      return false;
    }

    clearState();
    return true;
  };

  const revokeEIP7702 = async ({
    chainList,
    account,
  }: {
    chainList: CHAINS_ENUM[];
    account: Account;
  }) => {
    const queue = new PQueue({
      autoStart: true,
      concurrency: 1,
      timeout: undefined,
    });

    const abortRevoke = new AbortController();

    const revokeList: (() => Promise<void>)[] = chainList.map(
      chain => async () => {
        try {
          const chainId = findChain({
            enum: chain,
          })?.id;
          if (!chainId) {
            throw new Error(t('background.error.invalidChainId'));
          }

          const _nonce = await getRecommendNonce({
            from: account.address,
            chainId,
            account,
          });

          const nonce = fromHex(_nonce as `0x${string}`, 'number') + 1;

          const tx: any = {
            from: account.address,
            to: account.address,
            chainId: chainId,
            type: 4,
            nonce: _nonce,
          };
          await apiProvider.sendRequest({
            data: {
              $ctx: {
                eip7702Revoke: true,
                eip7702RevokeAuthorization: [[chainId, zeroAddress, nonce]],
              },
              method: 'eth_sendTransaction',
              params: [tx],
            },
            session: INTERNAL_REQUEST_SESSION,
            account,
          });
        } catch (error) {
          abortRevoke.abort();
          if (!appIsProd) {
            console.error(error);
          }
          console.error(`batch revoke ${chain} 7702 error`);
        }
      },
    );

    const waitAbort = new Promise<void>(resolve => {
      const onAbort = () => {
        queue.clear();
        resolve();

        abortRevoke.signal.removeEventListener('abort', onAbort);
      };
      abortRevoke.signal.addEventListener('abort', onAbort);
    });

    try {
      await Promise.race([queue.addAll(revokeList), waitAbort]);
    } catch (error) {
      console.log('revoke error', error);
    }
  };

  return {
    accountAddress,
    isLoading: loading,
    error: effectiveError,
    data: delegationAddresses,
    totalCount,
    searchEIP7702Kw: effectiveSearchKeyword,
    setSearchEIP7702Kw,
    selectedRows,
    setSelectedRows,
    handleEIP7702Revoke,
  };
};

const buildDelegationKey = (item: EIP7702Delegated) =>
  `${item.address?.toLowerCase() || ''}:${item.chain}:${
    item.delegatedAddress?.toLowerCase() || ''
  }`;

type EIP7702ApprovalsContextValue = {
  accountAddress?: string;
  isLoading: boolean;
  error?: Error;
  data: EIP7702Delegated[];
  totalCount: number;
  supportedChains: CHAINS_ENUM[];
  isSupportedAccount: boolean;
  selectedRows: EIP7702Delegated[];
  toggleSelectedRow: (row: EIP7702Delegated) => void;
  clearSelectedRows: () => void;
  refresh: () => void;
  handleEIP7702Revoke: () => Promise<boolean>;
};

const EIP7702ApprovalsContext =
  React.createContext<EIP7702ApprovalsContextValue>({
    accountAddress: undefined,
    isLoading: false,
    error: undefined,
    data: [],
    totalCount: 0,
    supportedChains: [],
    isSupportedAccount: false,
    selectedRows: [],
    toggleSelectedRow: () => {},
    clearSelectedRows: () => {},
    refresh: () => {},
    handleEIP7702Revoke: async () => false,
  });

export function useEIP7702Approvals() {
  return React.useContext(EIP7702ApprovalsContext);
}

export function EIP7702ApprovalsProvider({
  account,
  isActive,
  prefetch = false,
  searchKeyword,
  requestGuard,
  children,
}: React.PropsWithChildren<{
  account: Account | null;
  isActive: boolean;
  prefetch?: boolean;
  searchKeyword?: string;
  requestGuard?: AccountScopedRequestGuard;
}>) {
  const [refreshKey, setRefreshKey] = useState(0);
  const shouldQuery = isActive || prefetch;
  const mainnetList = useMainnetChainList();
  const supportedChains = useMemo(
    () => getEIP7702RevokeSupportedChains(mainnetList),
    [mainnetList],
  );

  const {
    accountAddress,
    isLoading,
    error,
    data,
    totalCount,
    selectedRows,
    setSelectedRows,
    handleEIP7702Revoke,
  } = useEIP7702ApprovalsQuery({
    isActive: shouldQuery,
    account,
    refreshKey,
    searchKeyword,
    supportedChains,
    requestGuard,
  });
  const isSupportedAccount = useMemo(() => {
    if (!account?.type) {
      return false;
    }
    return EIP7702SupportedAccountType.includes(account.type as any);
  }, [account?.type]);

  const clearSelectedRows = useCallback(() => {
    setSelectedRows([]);
  }, [setSelectedRows]);

  const toggleSelectedRow = useCallback(
    (row: EIP7702Delegated) => {
      const rowKey = buildDelegationKey(row);
      setSelectedRows(prev => {
        const hasRow = prev.some(item => buildDelegationKey(item) === rowKey);
        if (hasRow) {
          return prev.filter(item => buildDelegationKey(item) !== rowKey);
        }
        return prev.concat(row);
      });
    },
    [setSelectedRows],
  );

  const refresh = useCallback(() => {
    clearSelectedRows();
    setRefreshKey(prev => prev + 1);
  }, [clearSelectedRows]);

  useEffect(() => {
    if (!isActive) {
      clearSelectedRows();
    }
  }, [isActive, clearSelectedRows]);

  useEffect(() => {
    if (!selectedRows.length || !data.length) {
      if (selectedRows.length && !data.length) {
        clearSelectedRows();
      }
      return;
    }

    const dataKeySet = new Set(data.map(buildDelegationKey));
    const nextSelected = selectedRows.filter(item =>
      dataKeySet.has(buildDelegationKey(item)),
    );
    if (nextSelected.length !== selectedRows.length) {
      setSelectedRows(nextSelected);
    }
  }, [data, selectedRows, setSelectedRows, clearSelectedRows]);

  const value = useMemo<EIP7702ApprovalsContextValue>(
    () => ({
      accountAddress,
      isLoading,
      error: error as Error | undefined,
      data,
      totalCount,
      supportedChains,
      isSupportedAccount,
      selectedRows,
      toggleSelectedRow,
      clearSelectedRows,
      refresh,
      handleEIP7702Revoke,
    }),
    [
      accountAddress,
      isLoading,
      error,
      data,
      totalCount,
      supportedChains,
      isSupportedAccount,
      selectedRows,
      toggleSelectedRow,
      clearSelectedRows,
      refresh,
      handleEIP7702Revoke,
    ],
  );

  return (
    <EIP7702ApprovalsContext.Provider value={value}>
      {children}
    </EIP7702ApprovalsContext.Provider>
  );
}
