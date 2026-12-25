import { useCallback, useEffect } from 'react';
import { makeSWRKeyAsyncFunc } from '@/core/utils/concurrency';
import addressBalanceStore from '@/store/balance';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';

export type AddressBalanceUpdaterSource =
  | 'Unknown'
  | 'TokenDetail'
  | 'DefiDetail'
  | 'LendingDetail';

type GetAddressBalanceOptions = {
  force?: boolean;
  fromScene: AddressBalanceUpdaterSource;
};
const getAddressBalance = makeSWRKeyAsyncFunc(
  async (address: string, options: GetAddressBalanceOptions) => {
    const { force } = options || {};
    try {
      await addressBalanceStore.getTotalBalance(address, force, {
        scene: options.fromScene,
        requester: 'useCurrentBalance.getAddressBalance',
        endpoint: 'openapi.getTotalBalanceV2',
      });
    } catch (e) {
      try {
        const { error_code } = JSON.parse((e as Error).message);
        if (error_code === 2) {
          // const missingChains = err_chain_ids.map((serverId: string) => {
          //   const chain = findChainByServerID(serverId);
          //   return chain?.name;
          // });
          return;
        }
      } catch (error) {
        console.error(error);
      }
    }
  },
  ctx => {
    const addr = ctx.args[0];
    const force = ctx.args[1]?.force;
    const fromScene = ctx.args[1]?.fromScene || 'Unknown';
    return `getAddressBalance-${addr}-force:${
      force ? '1' : '0'
    }-fromScene:${fromScene}`;
  },
);

function useIsLoadingBalance(address?: string) {
  const normalizedAddress = address?.toLowerCase() || '';
  const balanceLoading = useActivityStore(
    addressBalanceStore.useStore,
    state => {
      const meta = state.metaMap[normalizedAddress];
      return (
        !meta?.hasValue && (!!meta?.isHydrating || !!meta?.isFetchingRemote)
      );
    },
    Object.is,
    { storeLabel: 'address-balance' },
  );

  return { balanceLoading };
}

function useAddressBalance(address?: string) {
  const normalizedAddress = address?.toLowerCase() || '';
  const balanceData = useActivityStore(
    addressBalanceStore.useStore,
    state => state.valueMap[normalizedAddress],
    Object.is,
    { storeLabel: 'address-balance' },
  );
  const balance = balanceData?.totalBalance ?? null;
  const evmBalance = balanceData?.evmBalance ?? null;

  return { balance, evmBalance };
}

export default function useCurrentBalance(options: {
  address?: string;
  AUTO_FETCH?: boolean;
  fromScene: AddressBalanceUpdaterSource;
}) {
  const { address, fromScene } = options;
  const balanceLoadingState = useIsLoadingBalance(address);
  const { balance } = useAddressBalance(address);

  const fetchBalance = useCallback(
    async (params: Omit<GetAddressBalanceOptions, 'address' | 'fromScene'>) => {
      if (!address) {
        return;
      }
      return getAddressBalance(address, { force: params.force, fromScene });
    },
    [address, fromScene],
  );

  useEffect(() => {
    if (!address) {
      return;
    }

    if (options?.AUTO_FETCH) {
      fetchBalance({ force: true });
    }
  }, [address, options?.AUTO_FETCH, fetchBalance]);

  return {
    ...balanceLoadingState,
    balance,
    fetchBalance,
  };
}
