import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';

import PQueue from 'p-queue';

import type { ApprovalItem } from '@rabby-wallet/biz-utils/dist/isomorphic/approval';
import {
  type AssetApprovalSpender,
  type AssetApprovalItem,
  type ContractApprovalItem,
  type NftApprovalItem,
  type TokenApprovalItem,
  type ApprovalSpenderItemToBeRevoked,
  getContractRiskEvaluation,
  markContractTokenSpender,
  makeComputedRiskAboutValues,
  markParentForAssetItemSpender,
} from '@rabby-wallet/biz-utils/dist/isomorphic/approval';

approvalUtils.setApprovalEnvsOnce({ appIsDev: __DEV__, appIsProd: !__DEV__ });

export {
  type AssetApprovalSpender,
  type AssetApprovalItem,
  type ContractApprovalItem,
  type NftApprovalItem,
  type TokenApprovalItem,
  type ApprovalSpenderItemToBeRevoked,
};

export type ApprovalAssetsItem =
  | approvalUtils.SpenderInNFTApproval
  | approvalUtils.SpenderInTokenApproval;

import { groupBy, sortBy, flatten } from 'lodash';

import { openapi, testOpenapi } from '@/core/request';
import { approvalUtils } from '@rabby-wallet/biz-utils';
import { atom, useAtom, useAtomValue, useSetAtom } from 'jotai';
import { zCreate } from '@/core/utils/reexports';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useSheetModals } from '@/hooks/useSheetModal';
import {
  type RevokeItemDict,
  type ApprovalProcessType,
  makeApprovalIndexURLBase,
  encodeApprovalSpenderKey,
  parseApprovalSpenderSelection,
  toRevokeItem,
  reEvaluateContractRisk,
  sortContractListAsTable,
} from './utils';
import { useSafeAndroidBottomSizes } from '@/hooks/useAppLayout';
import { ApprovalsLayouts } from './layout';
import type { Account } from '@/core/startupServices/preference';
import { getAccountIdentityKey } from '@/components/AccountSwitcher/accountSelectHelpers';
import {
  useAccountScopedRequestGuard,
  type AccountScopedRequestGuard,
} from './accountRequestGuard';

export const FILTER_TYPES = {
  contract: 'contract',
  assets: 'assets',
  EIP7702: 'EIP7702',
} as const;

export const APPROVALS_SEARCH_DEBOUNCE_MS = 250;

// The header is configured once in the navigator options (declarative header
// contract), so the search state it drives has to live outside the screen body.
// Zustand is the project's state solution going forward; jotai is deprecated.
type ApprovalsHeaderState = {
  filterType: keyof typeof FILTER_TYPES;
  searchKw: string;
  debouncedSearchKw: string;
  isSearching: boolean;
};

const approvalsHeaderStore = zCreate<ApprovalsHeaderState>(() => ({
  filterType: 'contract',
  searchKw: '',
  debouncedSearchKw: '',
  isSearching: false,
}));

let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function clearSearchDebounceTimer() {
  if (searchDebounceTimer !== null) {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
}

export const useApprovalsHeaderState = <T>(
  selector: (state: ApprovalsHeaderState) => T,
) =>
  useActivityStore(approvalsHeaderStore, selector, Object.is, {
    storeLabel: 'approvals-header',
  });

export const setApprovalsHeaderState = (
  partial: Partial<Omit<ApprovalsHeaderState, 'debouncedSearchKw'>>,
) => {
  if (partial.searchKw === undefined) {
    approvalsHeaderStore.setState(partial);
    return;
  }

  clearSearchDebounceTimer();
  const nextSearchKw = partial.searchKw;
  if (!nextSearchKw) {
    // 清空搜索或切地址重置时同步清零防抖值，避免旧筛选词滞留 250ms
    approvalsHeaderStore.setState({
      ...partial,
      debouncedSearchKw: '',
    });
    return;
  }

  approvalsHeaderStore.setState(partial);
  searchDebounceTimer = setTimeout(() => {
    searchDebounceTimer = null;
    if (approvalsHeaderStore.getState().searchKw === nextSearchKw) {
      approvalsHeaderStore.setState({ debouncedSearchKw: nextSearchKw });
    }
  }, APPROVALS_SEARCH_DEBOUNCE_MS);
};

const SAFE_LEVEL: Record<string, string> = {
  safe: 'safe',
  warning: 'warning',
  danger: 'danger',
};
const SAFE_LEVEL_MAP: Record<string, number> = {
  safe: 1,
  warning: 10,
  danger: 100,
};
function sortTokenOrNFTApprovalsSpenderList(
  approval: TokenApprovalItem | NftApprovalItem,
) {
  type Tmp =
    | TokenApprovalItem['list'][number]
    | NftApprovalItem['list'][number];
  approval.list = approval.list.sort((a: Tmp, b: Tmp) => {
    const risk_comparison =
      SAFE_LEVEL_MAP[b.risk_level] - SAFE_LEVEL_MAP[a.risk_level];
    if (risk_comparison !== 0) {
      return risk_comparison;
    }

    return (
      b.value - a.value ||
      // @ts-expect-error
      b.id - a.id ||
      // @ts-expect-error
      (b.protocol?.name ?? '') - (a.protocol?.name ?? '')
    );
  });
}

function sortAssetApproval<T extends ApprovalItem>(approvals: T[]) {
  const l = approvals.length;
  const dangerList: T[] = [];
  const warnList: T[] = [];
  const safeListProto: T[] = [];
  for (let i = 0; i < l; i++) {
    const item = approvals[i];
    if (item.risk_level === SAFE_LEVEL.warning) {
      warnList.push(item);
    } else if (item.risk_level === SAFE_LEVEL.danger) {
      dangerList.push(item);
    } else {
      safeListProto.push(item);
    }
  }

  const groupedSafeList = groupBy(safeListProto, item => item.chain);
  const sortedSafeList = sortBy(Object.values(groupedSafeList), 'length').map(
    e => sortBy(e, a => a.list.length).reverse(),
  );

  const safeList = flatten(sortedSafeList.reverse());
  const finalList = [...dangerList, ...warnList, ...safeList];

  return {
    dangerList,
    warnList,
    safeList,
    finalList,
  };
}

function sortContractApproval<T extends ContractApprovalItem>(
  contractApprovals: T[],
) {
  const l = contractApprovals.length;
  const lists = {
    danger2List: [] as ContractApprovalItem[],
    danger1List: [] as ContractApprovalItem[],
    warn2List: [] as ContractApprovalItem[],
    warn1List: [] as ContractApprovalItem[],
  };
  const safeList = [] as ContractApprovalItem[];
  for (let i = 0; i < l; i++) {
    const item = contractApprovals[i];
    const evals = reEvaluateContractRisk(item);
    if (evals.serverLevel === 'danger' && evals.clientLevel === 'danger') {
      lists.danger2List.push(item);
    } else if (
      evals.serverLevel === 'danger' &&
      evals.clientLevel === 'warning'
    ) {
      lists.danger1List.push(item);
    } else if (
      evals.serverLevel === 'danger' ||
      evals.clientLevel === 'danger'
    ) {
      lists.warn2List.push(item);
    } else if (
      evals.serverLevel === 'warning' ||
      evals.clientLevel === 'warning'
    ) {
      lists.warn1List.push(item);
    } else {
      safeList.push(item);
    }
  }

  const groupedSafeList = groupBy(safeList, item => item.chain);
  const sortedSafeList = sortBy(Object.values(groupedSafeList), 'length').map(
    e => sortBy(e, a => a.list.length).reverse(),
  );
  return [
    ...Object.values(lists).reduce(
      (acc, l) => acc.concat(l.sort(sortContractListAsTable)),
      [] as ContractApprovalItem[],
    ),
    ...flatten(sortedSafeList.reverse()).sort(sortContractListAsTable),
  ];
}

const EMPTY_APPROVALS_DATA = {
  contractMap: {} as Record<string, ContractApprovalItem>,
  tokenMap: {} as Record<string, TokenApprovalItem>,
  nftMap: {} as Record<string, NftApprovalItem>,
};

const APPROVALS_SAFE_BOTTOM_SIZES = {
  bottomAreaHeight: ApprovalsLayouts.bottomAreaHeight,
  bottomSheetConfirmAreaHeight: ApprovalsLayouts.bottomSheetConfirmAreaHeight,
};

export function useApprovalsPageOnTop(options: {
  isTestnet?: boolean;
  account: Account | null;
  requestGuard?: AccountScopedRequestGuard;
}) {
  const { account: currentAccount, requestGuard: externalGuard } = options;
  const requestGuard = useAccountScopedRequestGuard(
    currentAccount,
    externalGuard,
  );

  const filterType = useApprovalsHeaderState(state => state.filterType);
  // 根部只订阅防抖后的关键词，避免顶栏每次按键触发整棵 Approvals 三 Tab 树重绘
  const debouncedSearchKw = useApprovalsHeaderState(
    state => state.debouncedSearchKw,
  );
  const setFilterType = useCallback(
    (value: ApprovalsHeaderState['filterType']) =>
      setApprovalsHeaderState({ filterType: value }),
    [],
  );
  const setSearchKw = useCallback(
    (value: string) => setApprovalsHeaderState({ searchKw: value }),
    [],
  );

  // 离页时重置筛选、搜索框与展开态，避免下次进入残留上一次会话状态
  React.useEffect(
    () => () => {
      setApprovalsHeaderState({
        filterType: FILTER_TYPES.contract,
        searchKw: '',
        isSearching: false,
      });
    },
    [],
  );

  const [isLoadingState, setIsLoadingState] = useState(
    Boolean(currentAccount?.address),
  );
  const [approvalsDataState, setApprovalsDataState] = useState<{
    accountAddress: string | null;
    contractMap: Record<string, ContractApprovalItem>;
    tokenMap: Record<string, TokenApprovalItem>;
    nftMap: Record<string, NftApprovalItem>;
  }>({
    accountAddress: null,
    ...EMPTY_APPROVALS_DATA,
  });

  const currentAddress = currentAccount?.address ?? null;
  const accountKey = getAccountIdentityKey(currentAccount);
  const isDataForCurrentAccount =
    !!currentAddress &&
    !!approvalsDataState.accountAddress &&
    isSameAddress(approvalsDataState.accountAddress, currentAddress);

  // 切地址首帧即屏蔽旧地址数据并展示加载骨架屏，防止跨账户误勾选/误撤销
  const approvalsData = isDataForCurrentAccount
    ? approvalsDataState
    : EMPTY_APPROVALS_DATA;
  const isLoading =
    !!currentAddress && (isLoadingState || !isDataForCurrentAccount);

  const loadApprovals = useCallback(async (): Promise<void> => {
    const userAddress = currentAccount?.address;
    if (!accountKey || !userAddress) {
      setIsLoadingState(false);
      setApprovalsDataState({
        accountAddress: null,
        ...EMPTY_APPROVALS_DATA,
      });
      return;
    }

    const token = requestGuard.begin(userAddress, 'approvals');
    if (!token.isCurrent()) {
      return;
    }

    setIsLoadingState(true);
    const openapiClient = options?.isTestnet ? testOpenapi : openapi;
    const queue = new PQueue({ concurrency: 40 });
    let handleAbort: (() => void) | undefined;
    // p-queue.clear() 不会 settle 排队中的 Promise，用 Promise.race 确保 abort 时立刻结束并走 finally 清理
    const abortPromise = new Promise<void>(resolve => {
      if (token.signal.aborted) {
        queue.clear();
        resolve();
        return;
      }
      handleAbort = () => {
        queue.clear();
        resolve();
      };
      token.signal.addEventListener('abort', handleAbort, { once: true });
    });

    try {
      const usedChainList = await openapiClient.usedChainList(userAddress);
      if (!token.isCurrent()) {
        return;
      }

      const apiLevel = 0;
      const nextApprovalsData = {
        contractMap: {} as Record<string, ContractApprovalItem>,
        tokenMap: {} as Record<string, TokenApprovalItem>,
        nftMap: {} as Record<string, NftApprovalItem>,
      };

      if (apiLevel < 1) {
        const nftAuthorizedQueryList = usedChainList.map(e => async () => {
          if (token.signal.aborted || !token.isCurrent()) {
            return;
          }
          try {
            const data = await openapiClient.userNFTAuthorizedList(
              userAddress,
              e.id,
            );
            if (!token.isCurrent()) {
              return;
            }
            if (data.total) {
              data.contracts.forEach(contract => {
                const chainName = contract.chain;
                const contractId = contract.spender.id;
                const spender = contract.spender;

                const keyForNftFromContract = `${chainName}:${contractId}`;
                if (!nextApprovalsData.contractMap[keyForNftFromContract]) {
                  const $riskAboutValues = makeComputedRiskAboutValues(
                    'nft-contract',
                    spender,
                  );
                  nextApprovalsData.contractMap[keyForNftFromContract] = {
                    list: [],
                    chain: e.id,
                    type: 'contract',
                    contractFor: 'nft-contract',
                    $riskAboutValues,
                    $contractRiskEvaluation: getContractRiskEvaluation(
                      spender.risk_level,
                      $riskAboutValues,
                    ),
                    risk_level: spender.risk_level,
                    risk_alert: spender.risk_alert,
                    id: spender.id,
                    name: spender?.protocol?.name || 'Unknown',
                    logo_url: spender.protocol?.logo_url,
                  };
                }
                nextApprovalsData.contractMap[keyForNftFromContract].list.push(
                  contract,
                );

                const nftKey = `${chainName}:${contract.contract_id}`;
                if (!nextApprovalsData.nftMap[nftKey]) {
                  nextApprovalsData.nftMap[nftKey] = {
                    nftContract: contract,
                    list: [],
                    type: 'nft',
                    $riskAboutValues: makeComputedRiskAboutValues(
                      'nft-contract',
                      spender,
                    ),
                    risk_level: 'safe',
                    id: contract.contract_id,
                    name: contract.contract_name,
                    logo_url: (contract as any)?.collection?.logo_url,
                    amount: contract.amount,
                    chain: e.id,
                  };
                }
                nextApprovalsData.nftMap[nftKey].list.push(
                  markParentForAssetItemSpender(
                    spender,
                    nextApprovalsData.nftMap[nftKey],
                    nextApprovalsData.contractMap[keyForNftFromContract],
                    contract,
                  ),
                );
              });

              data.tokens.forEach(tokenItem => {
                const chainName = tokenItem.chain;
                const contractId = tokenItem.spender.id;
                const spender = tokenItem.spender;

                const contractNftKey = `${chainName}:${contractId}`;
                if (!nextApprovalsData.contractMap[contractNftKey]) {
                  const $riskAboutValues = makeComputedRiskAboutValues(
                    'nft',
                    spender,
                  );
                  nextApprovalsData.contractMap[contractNftKey] = {
                    list: [],
                    chain: e.id,
                    risk_level: spender.risk_level,
                    risk_alert: spender.risk_alert,
                    id: spender.id,
                    name: spender?.protocol?.name || 'Unknown',
                    logo_url: spender.protocol?.logo_url,
                    type: 'contract',
                    contractFor: 'nft',
                    $riskAboutValues,
                    $contractRiskEvaluation: getContractRiskEvaluation(
                      spender.risk_level,
                      $riskAboutValues,
                    ),
                  };
                }
                nextApprovalsData.contractMap[contractNftKey].list.push(
                  tokenItem,
                );

                const nftTokenKey = `${chainName}:${tokenItem.contract_id}:${tokenItem.inner_id}`;
                if (!nextApprovalsData.nftMap[nftTokenKey]) {
                  nextApprovalsData.nftMap[nftTokenKey] = {
                    nftToken: tokenItem,
                    list: [],
                    chain: e.id,
                    risk_level: 'safe',
                    id: tokenItem.contract_id,
                    name: tokenItem.contract_name,
                    logo_url:
                      tokenItem?.content ||
                      (tokenItem as any).collection?.logo_url,
                    type: 'nft',
                    $riskAboutValues: makeComputedRiskAboutValues(
                      'nft',
                      spender,
                    ),
                    amount: tokenItem.amount,
                  };
                }
                nextApprovalsData.nftMap[nftTokenKey].list.push(
                  markParentForAssetItemSpender(
                    spender,
                    nextApprovalsData.nftMap[nftTokenKey],
                    nextApprovalsData.contractMap[contractNftKey],
                    tokenItem,
                  ),
                );
              });
            }
          } catch (fetchErr) {
            if (token.isCurrent()) {
              console.error('fetch userNFTAuthorizedList error', fetchErr);
            }
          }
        });

        const tokenAuthorizedQueryList = usedChainList.map(e => async () => {
          if (token.signal.aborted || !token.isCurrent()) {
            return;
          }
          try {
            const data = await openapiClient.tokenAuthorizedList(
              userAddress,
              e.id,
              { restfulPrefix: 'v2' },
            );
            if (!token.isCurrent()) {
              return;
            }
            if (data.length) {
              data.forEach(tokenItem => {
                tokenItem.spenders.forEach(spender => {
                  const shapedToken = markContractTokenSpender(
                    tokenItem,
                    spender,
                  );
                  const chainName = tokenItem.chain;
                  const contractId = spender.id;

                  const contractTokenKey = `${chainName}:${contractId}`;
                  if (!nextApprovalsData.contractMap[contractTokenKey]) {
                    const $riskAboutValues = makeComputedRiskAboutValues(
                      'token',
                      spender,
                    );
                    nextApprovalsData.contractMap[contractTokenKey] = {
                      list: [],
                      chain: tokenItem.chain,
                      risk_level: spender.risk_level,
                      risk_alert: spender.risk_alert,
                      id: spender.id,
                      name: spender?.protocol?.name || 'Unknown',
                      logo_url: spender.protocol?.logo_url,
                      type: 'contract',
                      contractFor: 'token',
                      $riskAboutValues,
                      $contractRiskEvaluation: getContractRiskEvaluation(
                        spender.risk_level,
                        $riskAboutValues,
                      ),
                    };
                  }
                  nextApprovalsData.contractMap[contractTokenKey].list.push(
                    shapedToken,
                  );

                  const tokenId = shapedToken.id;
                  const tokenKey = `${chainName}:${tokenId}`;
                  if (!nextApprovalsData.tokenMap[tokenKey]) {
                    nextApprovalsData.tokenMap[tokenKey] = {
                      list: [],
                      chain: e.id,
                      risk_level: 'safe',
                      id: shapedToken.id,
                      name: shapedToken.symbol,
                      logo_url: shapedToken.logo_url,
                      type: 'token',
                      $riskAboutValues: makeComputedRiskAboutValues(
                        'token',
                        spender,
                      ),
                      balance: shapedToken.balance,
                    };
                  }
                  nextApprovalsData.tokenMap[tokenKey].list.push(
                    markParentForAssetItemSpender(
                      spender,
                      nextApprovalsData.tokenMap[tokenKey],
                      nextApprovalsData.contractMap[contractTokenKey],
                      shapedToken,
                    ),
                  );
                });
              });
            }
          } catch (fetchErr) {
            if (token.isCurrent()) {
              console.error('fetch tokenAuthorizedList error:', fetchErr);
            }
          }
        });
        const addAllPromise = queue.addAll([
          ...nftAuthorizedQueryList,
          ...tokenAuthorizedQueryList,
        ]);
        addAllPromise.catch(() => undefined);
        await Promise.race([addAllPromise, abortPromise]);
      }

      if (!token.isCurrent()) {
        return;
      }

      Object.values(nextApprovalsData.tokenMap).forEach(v =>
        sortTokenOrNFTApprovalsSpenderList(v),
      );
      Object.values(nextApprovalsData.nftMap).forEach(v =>
        sortTokenOrNFTApprovalsSpenderList(v),
      );

      setApprovalsDataState({
        accountAddress: userAddress.toLowerCase(),
        ...nextApprovalsData,
      });
    } catch (err) {
      if (token.isCurrent()) {
        console.debug('[useApprovalsPage] error', err);
        // 同账户刷新失败保留已有授权列表，避免弱网误报 No approvals；仅首次加载无该账户数据时落地空态退出骨架屏
        setApprovalsDataState(prev =>
          prev.accountAddress && isSameAddress(prev.accountAddress, userAddress)
            ? prev
            : {
                accountAddress: userAddress.toLowerCase(),
                ...EMPTY_APPROVALS_DATA,
              },
        );
      }
    } finally {
      if (handleAbort) {
        token.signal.removeEventListener('abort', handleAbort);
      }
      queue.clear();
      if (token.isCurrent()) {
        setIsLoadingState(false);
      }
    }
  }, [accountKey, currentAccount?.address, options?.isTestnet, requestGuard]);

  const sortedContractList: ContractApprovalItem[] = useMemo(() => {
    if (approvalsData.contractMap) {
      const contractList = Object.values(approvalsData.contractMap);

      return sortContractApproval(contractList);
    }
    return [];
  }, [approvalsData.contractMap]);

  const sortedAssetsList = useMemo(() => {
    const assetsList = [
      ...flatten(
        Object.values(approvalsData.tokenMap || {}).map(
          (item: TokenApprovalItem) => item.list,
        ),
      ),
      ...flatten(
        Object.values(approvalsData.nftMap || {}).map(item => item.list),
      ),
    ] as AssetApprovalItem['list'][number][];

    return assetsList;
  }, [approvalsData.tokenMap, approvalsData.nftMap]);

  const {
    // sortedFlattenedAssetstList,
    sortedTokenApprovals,
    sortedNftApprovals,
  } = useMemo(() => {
    const tokenAssets = Object.values(approvalsData.tokenMap || {});
    const nftAssets = Object.values(approvalsData.nftMap || {});

    // const assetsList = [
    //   ...flatten(tokenAssets.map(item => item.list)),
    //   ...flatten(nftAssets.map(item => item.list)),
    // ] as AssetApprovalItem['list'][number][];

    return {
      // descending order by approved amounts
      sortedTokenApprovals: sortAssetApproval(tokenAssets).finalList,
      // descending order by approved amounts
      sortedNftApprovals: sortAssetApproval(nftAssets).finalList,
      // sortedFlattenedAssetstList: assetsList,
    };
    // return [...dangerList, ...warnList, ...flatten(sortedList.reverse())];
  }, [approvalsData.tokenMap, approvalsData.nftMap]);

  const {
    displaySortedContractList,
    displaySortedAssetApprovalList,
    // displaySortedFlattenedAssetsList,
  } = useMemo(() => {
    const result = {
      displaySortedContractList: sortedContractList,
      displaySortedAssetApprovalList: [] as (
        | TokenApprovalItem
        | NftApprovalItem
      )[],
      // displaySortedFlattenedAssetsList: sortedFlattenedAssetstList,
    };
    const trimmedSearchKw = debouncedSearchKw?.trim()?.toLowerCase();
    if (trimmedSearchKw) {
      result.displaySortedContractList = sortedContractList.filter(e => {
        return [e.id, e.risk_alert || '', e.name, e.id, e.chain].some(i =>
          i.toLowerCase().includes(trimmedSearchKw),
        );
      });

      result.displaySortedAssetApprovalList = [
        ...sortedTokenApprovals.filter(e => {
          return [e.id, e.risk_alert || '', e.name, e.id, e.chain].some(i =>
            i.toLowerCase().includes(trimmedSearchKw),
          );
        }),
        ...sortedNftApprovals.filter(e => {
          return [e.id, e.risk_alert || '', e.name, e.id, e.chain].some(i =>
            i.toLowerCase().includes(trimmedSearchKw),
          );
        }),
      ];
    } else {
      result.displaySortedAssetApprovalList = [
        ...sortedTokenApprovals,
        ...sortedNftApprovals,
      ];
    }

    return result;
  }, [
    sortedContractList,
    sortedTokenApprovals,
    sortedNftApprovals,
    debouncedSearchKw,
  ]);

  // 根 Hook 只写不读，避免详情弹窗开合或勾选变更触发整棵 Approvals 页面树重绘
  const setRevoke = useSetAtom(revokeAtom);
  const setFocusedApproval = useSetAtom(focusedApprovalAtom);
  const sheetModals = useAtomValue(sheetModalRefAtom);

  const resetRevokeMaps = useCallback(() => {
    setRevoke({ ...DFLT_REVOKE });
  }, [setRevoke]);

  const resetFocusedApprovals = useCallback(() => {
    sheetModals.approvalContractDetail.current?.dismiss();
    sheetModals.approvalAssetDetail.current?.dismiss();
    setFocusedApproval({ contract: null, asset: null });
  }, [setFocusedApproval, sheetModals]);

  useEffect(() => {
    resetRevokeMaps();
  }, [accountKey, approvalsDataState, resetRevokeMaps]);

  useEffect(() => {
    resetFocusedApprovals();
  }, [accountKey, resetFocusedApprovals]);

  useEffect(
    () => () => {
      resetRevokeMaps();
      resetFocusedApprovals();
    },
    [resetFocusedApprovals, resetRevokeMaps],
  );

  const rawSafeSizeInfo = useSafeAndroidBottomSizes(
    APPROVALS_SAFE_BOTTOM_SIZES,
  );
  const safeSizeInfo = useMemo(
    () => ({
      androidBottomOffset: rawSafeSizeInfo.androidBottomOffset,
      safeSizes: {
        bottomAreaHeight: rawSafeSizeInfo.safeSizes.bottomAreaHeight,
        bottomSheetConfirmAreaHeight:
          rawSafeSizeInfo.safeSizes.bottomSheetConfirmAreaHeight,
      },
      cutOffSizes: {
        bottomAreaHeight: rawSafeSizeInfo.cutOffSizes.bottomAreaHeight,
        bottomSheetConfirmAreaHeight:
          rawSafeSizeInfo.cutOffSizes.bottomSheetConfirmAreaHeight,
      },
    }),
    [
      rawSafeSizeInfo.androidBottomOffset,
      rawSafeSizeInfo.safeSizes.bottomAreaHeight,
      rawSafeSizeInfo.safeSizes.bottomSheetConfirmAreaHeight,
      rawSafeSizeInfo.cutOffSizes.bottomAreaHeight,
      rawSafeSizeInfo.cutOffSizes.bottomSheetConfirmAreaHeight,
    ],
  );

  const contractEmptyStatus = useMemo(() => {
    if (!sortedContractList.length) {
      return 'none' as const;
    }

    if (!displaySortedContractList.length) {
      return 'no-matched' as const;
    }

    return false;
  }, [sortedContractList, displaySortedContractList]);

  const assetEmptyStatus = useMemo(() => {
    if (!sortedTokenApprovals.length && !sortedNftApprovals.length) {
      return 'none' as const;
    }

    if (!displaySortedAssetApprovalList.length) {
      return 'no-matched' as const;
    }

    return false;
  }, [
    sortedTokenApprovals,
    sortedNftApprovals,
    displaySortedAssetApprovalList,
  ]);

  return useMemo(
    () => ({
      isLoading,
      loadApprovals,
      contractEmptyStatus,
      assetEmptyStatus,
      searchKw: debouncedSearchKw,
      setSearchKw,

      filterType,
      setFilterType,

      account: currentAccount,
      displaySortedContractList,
      displaySortedAssetApprovalList,
      safeSizeInfo,
      displaySortedAssetsList: sortedAssetsList,
    }),
    [
      isLoading,
      loadApprovals,
      contractEmptyStatus,
      assetEmptyStatus,
      debouncedSearchKw,
      setSearchKw,
      filterType,
      setFilterType,
      currentAccount,
      displaySortedContractList,
      displaySortedAssetApprovalList,
      safeSizeInfo,
      sortedAssetsList,
    ],
  );
}

export const ApprovalsPageContext = React.createContext<
  ReturnType<typeof useApprovalsPageOnTop>
>({
  isLoading: false,
  loadApprovals: async () => undefined,
  contractEmptyStatus: false,
  assetEmptyStatus: false,
  searchKw: '',
  setSearchKw: () => {},
  filterType: 'contract',
  setFilterType: () => {},
  account: null,
  displaySortedContractList: [],
  displaySortedAssetApprovalList: [],
  safeSizeInfo: {
    androidBottomOffset: 0,
    safeSizes: {
      bottomAreaHeight: ApprovalsLayouts.bottomAreaHeight,
      bottomSheetConfirmAreaHeight:
        ApprovalsLayouts.bottomSheetConfirmAreaHeight,
    },
    cutOffSizes: {
      bottomAreaHeight: ApprovalsLayouts.bottomAreaHeight,
      bottomSheetConfirmAreaHeight:
        ApprovalsLayouts.bottomSheetConfirmAreaHeight,
    },
  },
  displaySortedAssetsList: [],
});

export function useApprovalsPage() {
  return React.useContext(ApprovalsPageContext);
}

const focusedApprovalAtom = atom<{
  contract: ContractApprovalItem | null;
  asset: AssetApprovalItem | null;
}>({
  contract: null,
  asset: null,
});

const sheetModalRefAtom = atom({
  approvalContractDetail: React.createRef<BottomSheetModal>(),
  approvalAssetDetail: React.createRef<BottomSheetModal>(),
});

export function useFocusedApprovalOnApprovals() {
  const [focusedApproval, setFocusedApproval] = useAtom(focusedApprovalAtom);
  const sheetModals = useAtomValue(sheetModalRefAtom);

  const sheetModalsOps = useSheetModals(sheetModals);
  const { toggleShowSheetModal } = sheetModalsOps;

  const {
    contractFocusingRevokeMap,
    assetFocusingRevokeMap,
    startFocusApprovalRevokes,
    confirmSelectedRevoke,
  } = useRevokeApprovals();

  const toggleFocusedContractItem = React.useCallback(
    (
      options:
        | { contractItem: ContractApprovalItem }
        | {
            contractItemToBlur: ContractApprovalItem | null;
            isConfirmSelected?: boolean;
          },
    ) => {
      if ('contractItem' in options) {
        toggleShowSheetModal('approvalContractDetail', true);
        setFocusedApproval(prev => ({
          ...prev,
          contract: options.contractItem,
        }));
        startFocusApprovalRevokes('contract', options.contractItem);
      } else if (options.contractItemToBlur) {
        if (options.isConfirmSelected) {
          confirmSelectedRevoke('contract', options.contractItemToBlur);
        }
        setFocusedApproval(prev => ({ ...prev, contract: null }));
        // `onDismiss` fires after the modal unmounted: never dismiss again here.
      }
    },
    [
      toggleShowSheetModal,
      setFocusedApproval,
      startFocusApprovalRevokes,
      confirmSelectedRevoke,
    ],
  );

  const toggleFocusedAssetItem = React.useCallback(
    (
      options:
        | { assetItem: AssetApprovalItem }
        | {
            assetItemToBlur: AssetApprovalItem | null;
            isConfirmSelected?: boolean;
          },
    ) => {
      if ('assetItem' in options) {
        toggleShowSheetModal('approvalAssetDetail', true);
        setFocusedApproval(prev => ({ ...prev, asset: options.assetItem }));
        startFocusApprovalRevokes('assets', options.assetItem);
      } else if (options.assetItemToBlur) {
        if (options.isConfirmSelected) {
          confirmSelectedRevoke('assets', options.assetItemToBlur);
        }
        setFocusedApproval(prev => ({ ...prev, asset: null }));
        // Same as `toggleFocusedContractItem`: no second dismiss.
      }
    },
    [
      toggleShowSheetModal,
      setFocusedApproval,
      startFocusApprovalRevokes,
      confirmSelectedRevoke,
    ],
  );

  return {
    ...sheetModalsOps,
    contractFocusingRevokeMap,
    focusedContractApproval: focusedApproval.contract,
    assetFocusingRevokeMap,
    focusedAssetApproval: focusedApproval.asset,
    toggleFocusedContractItem,
    toggleFocusedAssetItem,
  };
}

type RevokePickTarget = 'final' | 'focusing';
const DFLT_REVOKE = {
  contract: {},
  contractFocusing: {},
  assets: {},
  assetsFocusing: {},
};
const revokeAtom = atom<{
  contract: RevokeItemDict;
  contractFocusing: RevokeItemDict;
  assets: RevokeItemDict;
  assetsFocusing: RevokeItemDict;
}>({ ...DFLT_REVOKE });
export function useRevokeApprovals() {
  const [
    {
      contract: contractRevokeMap,
      contractFocusing: contractFocusingRevokeMap,
      assets: assetRevokeMap,
      assetsFocusing: assetFocusingRevokeMap,
    },
    setRevoke,
  ] = useAtom(revokeAtom);

  const resetRevokeMaps = React.useCallback(
    (type?: keyof typeof DFLT_REVOKE) => {
      switch (type) {
        case 'contract':
          setRevoke(prev => ({ ...prev, contract: {} }));
          break;
        case 'contractFocusing':
          setRevoke(prev => ({ ...prev, contractFocusing: {} }));
          break;
        case 'assets':
          setRevoke(prev => ({ ...prev, assets: {} }));
          break;
        case 'assetsFocusing':
          setRevoke(prev => ({ ...prev, assetsFocusing: {} }));
          break;
        default:
          setRevoke({ ...DFLT_REVOKE });
      }
    },
    [setRevoke],
  );

  const startFocusApprovalRevokes = React.useCallback(
    (
      type: ApprovalProcessType,
      approval: ContractApprovalItem | AssetApprovalItem,
    ) => {
      setRevoke(prev => {
        const result = parseApprovalSpenderSelection(
          approval,
          type,
          type === 'contract'
            ? {
                curAllSelectedMap: prev.contract,
              }
            : {
                curAllSelectedMap: prev.assets,
              },
        );

        return type === 'contract'
          ? {
              ...prev,
              contractFocusing: result.curSelectedMap,
            }
          : {
              ...prev,
              assetsFocusing: result.curSelectedMap,
            };
      });
    },
    [setRevoke],
  );
  const confirmSelectedRevoke = React.useCallback(
    (
      type: ApprovalProcessType,
      focusingApproval: ContractApprovalItem | AssetApprovalItem,
    ) => {
      setRevoke(prev => {
        const result = parseApprovalSpenderSelection(
          focusingApproval,
          type,
          type === 'contract'
            ? {
                curAllSelectedMap: prev.contract,
                nextKeepMap: prev.contractFocusing,
              }
            : {
                curAllSelectedMap: prev.assets,
                nextKeepMap: prev.assetsFocusing,
              },
        );

        return type === 'contract'
          ? {
              ...prev,
              contract: result.postSelectedMap,
              contractFocusing: {},
            }
          : {
              ...prev,
              assets: result.postSelectedMap,
              assetsFocusing: {},
            };
      });
    },
    [setRevoke],
  );

  return {
    contractRevokeMap,
    contractFocusingRevokeMap,

    assetRevokeMap,
    assetFocusingRevokeMap,

    startFocusApprovalRevokes,
    confirmSelectedRevoke,
    resetRevokeMaps,
  };
}
export function useRevokeContractSpenders() {
  const focusedApproval = useAtomValue(focusedApprovalAtom);
  const [revokes, setRevoke] = useAtom(revokeAtom);

  const toggleSelectContractSpender = React.useCallback(
    (
      ctx: {
        approval: ContractApprovalItem;
        contractApproval:
          | ContractApprovalItem['list'][number]
          | ContractApprovalItem['list'][number][]
          | null;
      },
      target: RevokePickTarget = 'final',
    ) => {
      const approval = ctx.approval;

      const revokeKey =
        target === 'final' ? 'contract' : ('contractFocusing' as const);

      if (!ctx.contractApproval) {
        const approvalIndexBase = makeApprovalIndexURLBase(approval);

        setRevoke(prev => {
          const contractRevokeMap = { ...prev[revokeKey] };

          Object.keys(contractRevokeMap).forEach(k => {
            if (k.startsWith(approvalIndexBase)) {
              delete contractRevokeMap[k];
            }
          });

          return { ...prev, [revokeKey]: contractRevokeMap };
        });
        return;
      }

      const contractList = Array.isArray(ctx.contractApproval)
        ? ctx.contractApproval
        : [ctx.contractApproval];
      const isToggledSingle = contractList.length === 1;

      setRevoke(prev => {
        const contractRevokeMap = { ...prev[revokeKey] };

        contractList.forEach(contract => {
          const contractRevokeKey = encodeApprovalSpenderKey(
            ctx.approval,
            contract,
            true,
          );
          if (!contractRevokeKey) {
            __DEV__ &&
              console.warn(
                '[toggleSelectContractSpender] contractRevokeKey is empty',
              );
            return;
          }
          if (isToggledSingle && contractRevokeMap[contractRevokeKey]) {
            delete contractRevokeMap[contractRevokeKey];
          } else {
            contractRevokeMap[contractRevokeKey] = toRevokeItem(
              approval,
              contract,
              true,
            )!;
          }
        });
        return { ...prev, [revokeKey]: contractRevokeMap };
      });
    },
    [setRevoke],
  );
  const { nextShouldPickAllFocusingContracts } = React.useMemo(() => {
    return {
      nextShouldPickAllFocusingContracts: !parseApprovalSpenderSelection(
        focusedApproval.contract,
        'contract',
        { curAllSelectedMap: revokes.contractFocusing },
      ).isSelectedAll,
    };
  }, [revokes.contractFocusing, focusedApproval.contract]);

  const onSelectAllContractApprovals = React.useCallback(
    (
      targetApproval: ContractApprovalItem,
      nextSelectAll: boolean,
      pickTarget: RevokePickTarget,
    ) => {
      if (!targetApproval) {
        return;
      }

      toggleSelectContractSpender(
        {
          approval: targetApproval,
          contractApproval: nextSelectAll ? targetApproval?.list || [] : null,
        },
        pickTarget,
      );
    },
    [toggleSelectContractSpender],
  );

  return {
    nextShouldPickAllFocusingContracts,
    contractRevokeMap: revokes.contract,
    toggleSelectContractSpender,
    onSelectAllContractApprovals,
  };
}

export type ToggleSelectApprovalSpenderCtx = {
  /** @description if only one spender provided, it will be treated as the one to be toggled selection */
  spender: null | AssetApprovalSpender | AssetApprovalSpender[];
  nextSelect?: boolean;
};
export function useRevokeAssetSpenders() {
  const focusedApproval = useAtomValue(focusedApprovalAtom);
  const [revokes, setRevoke] = useAtom(revokeAtom);

  const toggleSelectAssetSpender = React.useCallback(
    (
      ctx: ToggleSelectApprovalSpenderCtx & { approval: AssetApprovalItem },
      target: RevokePickTarget = 'final',
    ) => {
      const revokeKey =
        target === 'final' ? 'assets' : ('assetsFocusing' as const);

      const inputSpender = ctx.spender || [];
      let nextSelect = ctx.nextSelect;

      const spenders = (
        Array.isArray(inputSpender) ? inputSpender : [inputSpender]
      ).filter(Boolean) as AssetApprovalSpender[];
      const isToggledSingle = spenders.length === 1;

      setRevoke(prev => {
        const assetRevokeMap = { ...prev[revokeKey] };

        spenders.forEach(spender => {
          const revokeSpenderKey = encodeApprovalSpenderKey(
            spender.$assetContract!,
            spender.$assetToken!,
            spender,
          );

          if (isToggledSingle) {
            nextSelect = !assetRevokeMap[revokeSpenderKey];
          }

          if (!nextSelect) {
            delete assetRevokeMap[revokeSpenderKey];
          } else {
            assetRevokeMap[revokeSpenderKey] = toRevokeItem(
              spender.$assetContract!,
              spender.$assetToken!,
              spender,
            )!;
          }
        });

        return { ...prev, [revokeKey]: assetRevokeMap };
      });
    },
    [setRevoke],
  );
  const nextShouldPickAllFocusingAsset = React.useMemo(() => {
    const { isSelectedAll } = parseApprovalSpenderSelection(
      focusedApproval.asset,
      'assets',
      { curAllSelectedMap: revokes.assetsFocusing },
    );
    return !isSelectedAll;
  }, [revokes.assetsFocusing, focusedApproval.asset]);

  const onSelectAllAsset = React.useCallback(
    (
      targetApproval: AssetApprovalItem,
      nextSelectAll: boolean,
      pickTarget: RevokePickTarget,
    ) => {
      if (!targetApproval) {
        return;
      }

      toggleSelectAssetSpender(
        {
          approval: targetApproval,
          spender: targetApproval.list,
          nextSelect: nextSelectAll,
        },
        pickTarget,
      );
    },
    [toggleSelectAssetSpender],
  );

  return {
    assetRevokeMap: revokes.assets,
    toggleSelectAssetSpender,
    nextShouldPickAllFocusingAsset,
    onSelectAllAsset,
  };
}
