import { useEffect, useState } from 'react';

import { getAccountIdentityKey } from '@/utils/isSameAccount';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import {
  isSameAccount,
  switchSceneCurrentAccount,
  useSceneAccountInfo,
} from '@/hooks/accountsSwitcher';

const UNSYNCED_VISIT = Symbol('UNSYNCED_TOKEN_DETAIL_VISIT');

/**
 * 统一解析 Token 余额详情页头部与正文的当前展示账户：
 * - 路由显式传入 `account` 时，首帧优先展示该账户并同步到 `TokenDetail` 场景，避免闪现旧场景账户；
 * - 未传路由账户时，将当前兜底账户写入场景 store，保持场景记忆稳定；
 * - 用户在页内切换场景账户后，立即跟随最新选中账户，不再被旧路由参数回写。
 */
export function useTokenDetailSceneAccount(
  routeAccount?: KeyringAccountWithAlias | null,
  routeVisitToken?: unknown,
) {
  const { sceneCurrentAccount, finalSceneCurrentAccount } = useSceneAccountInfo(
    {
      forScene: 'TokenDetail',
    },
  );

  // 用当次导航的 route.params 引用标识一次访问；未传时退化为 routeAccountKey
  const visitKey =
    routeVisitToken !== undefined
      ? routeVisitToken
      : getAccountIdentityKey(routeAccount);

  const isRouteAccountSynced =
    !routeAccount ||
    isSameAccount(routeAccount, sceneCurrentAccount) ||
    isSameAccount(routeAccount, finalSceneCurrentAccount);

  const [syncedVisit, setSyncedVisit] = useState<unknown>(() =>
    isRouteAccountSynced ? visitKey : UNSYNCED_VISIT,
  );

  const fallbackAccountKey = routeAccount
    ? ''
    : getAccountIdentityKey(finalSceneCurrentAccount);

  useEffect(() => {
    const targetAccount = routeAccount || finalSceneCurrentAccount;
    if (!targetAccount || isSameAccount(sceneCurrentAccount, targetAccount)) {
      return;
    }
    switchSceneCurrentAccount('TokenDetail', targetAccount, {
      maybeReEntrant: true,
    });
    // 仅在新的路由访问（visitKey 变化）或无路由账户场景的兜底账户变化时同步，
    // 不监听 sceneCurrentAccount，防止用户页内切址后被旧 routeAccount 回写。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visitKey, fallbackAccountKey]);

  useEffect(() => {
    if (isRouteAccountSynced && syncedVisit !== visitKey) {
      setSyncedVisit(visitKey);
    }
  }, [isRouteAccountSynced, syncedVisit, visitKey]);

  const shouldUseSceneAccount =
    !!finalSceneCurrentAccount &&
    (syncedVisit === visitKey || isRouteAccountSynced);

  return {
    effectiveAccount: shouldUseSceneAccount
      ? finalSceneCurrentAccount
      : routeAccount || finalSceneCurrentAccount,
  };
}
