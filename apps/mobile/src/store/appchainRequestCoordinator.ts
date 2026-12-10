import { openapi } from '@/core/request';
import { APPCHAIN_EXPIRED_TIME } from '@/databases/entities/appchain';
import type {
  AppChainItem,
  PortfolioItem,
} from '@rabby-wallet/rabby-api/dist/types';
import PQueue from 'p-queue';

/**
 * 用于展示的 AppChain 数据结构
 */
export interface IAppChainItem {
  id: string;
  name: string;
  site_url: string;
  logo_url: string;
  is_support_portfolio: boolean;
  is_visible: boolean;
  portfolio_item_list: PortfolioItem[];
  // 计算的总价值
  netWorth: number;
}

export type AppChainListMap = Record<string, IAppChainItem[]>;

export type InFlightAppChainFetch = {
  seq: number;
  force: boolean;
  promise: Promise<IAppChainItem[] | undefined>;
};

export const getAppChainQueue = new PQueue({
  interval: 1000,
  intervalCap: 10,
});

const APPCHAIN_BATCH_FORCE_COALESCE_MS = 2 * 1000;

export const inFlightAppChainFetches = new Map<string, InFlightAppChainFetch>();
export const lastRemoteFetchedAtByAddress = new Map<string, number>();
export const lastForceFetchedAtByAddress = new Map<string, number>();
export const remoteRequestSeqByAddress = new Map<string, number>();

export const canReuseInFlight = (
  inFlight: InFlightAppChainFetch | undefined,
  force: boolean,
): inFlight is InFlightAppChainFetch =>
  Boolean(inFlight && (!force || inFlight.force));

export const nextRemoteRequestSeq = (lowerAddress: string) => {
  const next = (remoteRequestSeqByAddress.get(lowerAddress) || 0) + 1;
  remoteRequestSeqByAddress.set(lowerAddress, next);
  return next;
};

export const isLatestRemoteRequestSeq = (lowerAddress: string, seq: number) =>
  (remoteRequestSeqByAddress.get(lowerAddress) || 0) === seq;

export const invalidateInMemoryAppChains = () => {
  lastRemoteFetchedAtByAddress.clear();
  lastForceFetchedAtByAddress.clear();
  inFlightAppChainFetches.clear();
  remoteRequestSeqByAddress.forEach((seq, address) => {
    remoteRequestSeqByAddress.set(address, seq + 1);
  });
};

export const hasRecentForcedAppChains = (
  appChainMap: AppChainListMap,
  lowerAddress: string,
) => {
  const forcedAt = lastForceFetchedAtByAddress.get(lowerAddress);
  return (
    typeof forcedAt === 'number' &&
    Date.now() - forcedAt <= APPCHAIN_BATCH_FORCE_COALESCE_MS &&
    Object.prototype.hasOwnProperty.call(appChainMap, lowerAddress)
  );
};

export const hasFreshInMemoryAppChains = (
  appChainMap: AppChainListMap,
  lowerAddress: string,
) => {
  const fetchedAt = lastRemoteFetchedAtByAddress.get(lowerAddress);
  return (
    typeof fetchedAt === 'number' &&
    Date.now() - fetchedAt <= APPCHAIN_EXPIRED_TIME &&
    Object.prototype.hasOwnProperty.call(appChainMap, lowerAddress)
  );
};

export const fetchAppChainListOrThrow = async (address: string) => {
  const { apps, error_apps } = await openapi.getAppChainList(address);
  if (error_apps?.length) {
    throw new Error(
      `getAppChainList returned error_apps for ${address}: ${
        error_apps
          .map(item => item.id)
          .filter(Boolean)
          .join(',') || error_apps.length
      }`,
    );
  }
  return apps ?? [];
};

/**
 * 将 AppChainItem 转换为 IAppChainItem
 */
export const toAppChainItem = (item: AppChainItem): IAppChainItem => {
  const netWorth = (item.portfolio_item_list ?? []).reduce((acc, portfolio) => {
    return acc + (portfolio.stats?.net_usd_value ?? 0);
  }, 0);

  return {
    id: item.id,
    name: item.name,
    site_url: item.site_url,
    logo_url: item.logo_url,
    is_support_portfolio: item.is_support_portfolio,
    is_visible: item.is_visible,
    portfolio_item_list: item.portfolio_item_list ?? [],
    netWorth,
  };
};
