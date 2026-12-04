import { ComplexProtocol } from '@rabby-wallet/rabby-api/dist/types';
import { useCallback, useEffect, useState } from 'react';

import { ProtocolItemEntity } from '@/databases/entities/portocolItem';
import { syncRemoteProtocol } from '@/databases/sync/assets';
import { batchQueryNFTSnapshotWithLocalCache } from '@/databases/hooks/nft';
import type { NftSnapshotLoadOptions } from '@/databases/hooks/nft';
import {
  batchLoadProjects,
  loadPortfolioSnapshot,
} from '@/core/apis/portfolio';

import { TokenItemEntity } from '../entities/tokenitem';
import { AppChainEntity } from '../entities/appchain';
import { formatAppChain, isAppChain } from '@/utils/appchain';
import type { IProtocolItem } from '@/types/assets';
import { complexProtocol2ProtocolItem } from '@/utils/protocol';
import {
  ensureAppChainStoreInitialized,
  useAppChainStore,
} from '@/store/appchain';

export function useAssetsBasicInfo({ enableAutoFetch = false }) {
  const [assetsInfo, setInfo] = useState<{
    uniqueChainAddressCount: number;
    totalRecords: number;
  }>({ uniqueChainAddressCount: 0, totalRecords: 0 });

  const fetchAssetsInfo = useCallback(async () => {
    const [distinctCount, totalRecords] = await Promise.all([
      TokenItemEntity.getCountOfAccount(),
      TokenItemEntity.count(),
    ]);

    setInfo(prev => ({
      ...prev,
      uniqueChainAddressCount: distinctCount ?? 0,
      totalRecords,
    }));
  }, []);

  useEffect(() => {
    if (!enableAutoFetch) {
      return;
    }

    fetchAssetsInfo();
  }, [enableAutoFetch, fetchAssetsInfo]);

  return { assetsInfo, fetchAssetsInfo };
}

export const loadAppChainComplexProtocols = async (
  userAddr: string,
  force = false,
): Promise<ComplexProtocol[]> => {
  try {
    // 从 appchain store 读取数据
    const lowerAddr = userAddr.toLowerCase();
    await ensureAppChainStoreInitialized();
    const fetched = await useAppChainStore
      .getState()
      .getAppChains(lowerAddr, force);
    const appChainMap = useAppChainStore.getState().appChainMap;
    const appChains = Object.prototype.hasOwnProperty.call(
      appChainMap,
      lowerAddr,
    )
      ? appChainMap[lowerAddr] || []
      : fetched ?? (await AppChainEntity.queryByOwner(lowerAddr));

    return appChains.map(app => formatAppChain(app));
  } catch (error) {
    //  just ignore the data
    console.error('app chain list load failed', error);
    return [];
  }
};

async function loadNormalProtocolsWithFallback(
  normalizedAddress: string,
  shouldFetchRemote: boolean,
): Promise<{
  protocols: IProtocolItem[];
  remoteProtocols?: ComplexProtocol[];
}> {
  if (!shouldFetchRemote) {
    const protocols = await ProtocolItemEntity.batchQueryProtocols(
      normalizedAddress,
    );
    return { protocols };
  }

  try {
    const snapshotRes = (await loadPortfolioSnapshot(normalizedAddress)) || [];
    return {
      protocols: snapshotRes.map(p =>
        complexProtocol2ProtocolItem(p, normalizedAddress),
      ),
      remoteProtocols: snapshotRes,
    };
  } catch (error) {
    console.error(
      `Failed to load remote protocols for ${normalizedAddress}, falling back to local cache:`,
      error,
    );
    const cachedProtocols = await ProtocolItemEntity.batchQueryProtocols(
      normalizedAddress,
    );
    return { protocols: cachedProtocols };
  }
}

export const loadProtocols = async (
  address: string,
  force?: boolean,
): Promise<LoadedProtocolResult> => {
  if (!address) {
    return {
      address,
      protocols: [],
    };
  }

  const normalizedAddress = address.toLowerCase();
  const shouldFetchRemote = force
    ? true
    : await ProtocolItemEntity.isExpired(normalizedAddress);

  const [normalResult, appChainProtocols] = await Promise.all([
    loadNormalProtocolsWithFallback(normalizedAddress, shouldFetchRemote),
    loadAppChainComplexProtocols(normalizedAddress, !!force),
  ]);

  const formattedAppChains = appChainProtocols.map(p =>
    complexProtocol2ProtocolItem(p, normalizedAddress),
  );

  return {
    address: normalizedAddress,
    protocols: [...normalResult.protocols, ...formattedAppChains],
    ...(normalResult.remoteProtocols !== undefined
      ? { remoteProtocols: normalResult.remoteProtocols }
      : {}),
  };
};

export type LoadedProtocolResult = {
  address: string;
  protocols: IProtocolItem[];
  remoteProtocols?: ComplexProtocol[];
};

export type LoadedProtocolMapResult = {
  protocolMap: Record<string, IProtocolItem[]>;
  remoteProtocolMap: Record<string, ComplexProtocol[]>;
};

export const loadProtocolsForAddresses = async (
  addresses: string[],
  force?: boolean,
  expirationByAddress?: Record<string, boolean>,
): Promise<LoadedProtocolMapResult> => {
  const lowerAddresses = Array.from(
    new Set(addresses.map(address => address.toLowerCase()).filter(Boolean)),
  );
  if (!lowerAddresses.length) {
    return {
      protocolMap: {},
      remoteProtocolMap: {},
    };
  }

  let resolvedExpiration = expirationByAddress;
  if (!force && !resolvedExpiration) {
    resolvedExpiration =
      typeof ProtocolItemEntity.getExpirationByAddresses === 'function'
        ? await ProtocolItemEntity.getExpirationByAddresses(lowerAddresses)
        : Object.fromEntries(
            await Promise.all(
              lowerAddresses.map(
                async address =>
                  [
                    address,
                    await ProtocolItemEntity.isExpired(address),
                  ] as const,
              ),
            ),
          );
  }

  const [settledNormalResults] = await Promise.all([
    Promise.allSettled(
      lowerAddresses.map(address =>
        loadNormalProtocolsWithFallback(
          address,
          force ? true : resolvedExpiration?.[address] ?? true,
        ),
      ),
    ),
    ensureAppChainStoreInitialized()
      .then(() =>
        useAppChainStore.getState().batchGetAppChains(lowerAddresses, !!force),
      )
      .catch(error => {
        console.error('batch app chain list load failed', error);
      }),
  ]);

  const appChainMap = useAppChainStore.getState().appChainMap;
  const missingAppChainAddresses = lowerAddresses.filter(
    addr => !Object.prototype.hasOwnProperty.call(appChainMap, addr),
  );
  let fallbackAppChainByOwner: Record<string, ComplexProtocol[]> = {};
  if (missingAppChainAddresses.length) {
    try {
      const rawFallback =
        typeof AppChainEntity.queryByOwners === 'function'
          ? await AppChainEntity.queryByOwners(missingAppChainAddresses)
          : Object.fromEntries(
              await Promise.all(
                missingAppChainAddresses.map(
                  async addr =>
                    [addr, await AppChainEntity.queryByOwner(addr)] as const,
                ),
              ),
            );
      fallbackAppChainByOwner = Object.fromEntries(
        Object.entries(rawFallback).map(([owner, items]) => [
          owner.toLowerCase(),
          (items || []).map(item => formatAppChain(item)),
        ]),
      );
    } catch (error) {
      console.error('batch app chain fallback query failed', error);
    }
  }

  const protocolMap: Record<string, IProtocolItem[]> = {};
  const remoteProtocolMap: Record<string, ComplexProtocol[]> = {};

  settledNormalResults.forEach((settled, index) => {
    const address = lowerAddresses[index];
    if (!address) {
      return;
    }
    if (settled.status !== 'fulfilled') {
      console.error(
        `Failed to load protocols for ${address}, retaining existing snapshot:`,
        settled.reason,
      );
      return;
    }

    const normalResult = settled.value;
    const appChainProtocols = Object.prototype.hasOwnProperty.call(
      appChainMap,
      address,
    )
      ? (appChainMap[address] || []).map(item => formatAppChain(item))
      : fallbackAppChainByOwner[address] || [];

    protocolMap[address] = [
      ...normalResult.protocols,
      ...appChainProtocols.map(p => complexProtocol2ProtocolItem(p, address)),
    ];
    if (normalResult.remoteProtocols) {
      remoteProtocolMap[address] = normalResult.remoteProtocols;
    }
  });

  return {
    protocolMap,
    remoteProtocolMap,
  };
};

export const syncSpecificProtocol = async (
  address: string,
  protocolId: string,
  chain: string,
): Promise<IProtocolItem | undefined> => {
  if (!address || !protocolId || !chain) {
    return undefined;
  }

  const isAppChainProtocol = isAppChain(chain);
  let projects: ComplexProtocol[] = [];
  if (isAppChainProtocol) {
    const appChainProtocols = await loadAppChainComplexProtocols(address, true);
    projects = appChainProtocols.filter(i => i.id === protocolId);
  } else {
    projects = (
      await batchLoadProjects(address, [protocolId], false, true)
    ).filter(i => !!i) as ComplexProtocol[];
  }
  if (
    !projects?.length ||
    !projects[0] ||
    !projects[0].portfolio_item_list?.length
  ) {
    if (!isAppChainProtocol) {
      syncRemoteProtocol(address, null, { deleteId: protocolId });
    }
    return undefined;
  }
  if (!isAppChainProtocol) {
    syncRemoteProtocol(address, projects[0]);
  }
  return complexProtocol2ProtocolItem(projects[0], address);
};

export const syncNFTs = async (
  address: string,
  force?: boolean,
  onlySync?: boolean,
  options?: NftSnapshotLoadOptions,
) => {
  return batchQueryNFTSnapshotWithLocalCache(
    {
      id: address,
      isAll: true,
      sortByCredit: true,
    },
    force,
    onlySync,
    options,
  );
};
