import { useEffect, useRef, useState } from 'react';

import { getAccountIdentityKey } from '@/utils/isSameAccount';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import {
  isSameAccount,
  switchSceneCurrentAccount,
  useSceneAccountInfo,
} from '@/hooks/accountsSwitcher';

/**
 * 统一解析 Token 余额详情页头部与正文的当前展示账户：
 * - 路由显式传入 `account` 时，首帧优先展示该账户并幂等同步到 `TokenDetail` 场景，避免闪现旧场景账户；
 * - 用户在页内切换场景账户后，立即切到最新选中的场景账户，避免一帧滞后或被旧路由参数回写。
 */
export function useTokenDetailSceneAccount(
  routeAccount?: KeyringAccountWithAlias | null,
  routeSyncKey?: string,
  routeVisitToken?: unknown,
) {
  const { sceneCurrentAccount, finalSceneCurrentAccount } = useSceneAccountInfo(
    {
      forScene: 'TokenDetail',
    },
  );

  const routeAccountKey = getAccountIdentityKey(routeAccount);
  // 同路由复用（含传入相同 chain/id 与原 account）时通过新入参引用递增序号，确保重新同步 routeAccount
  const routeVisitRef = useRef(routeVisitToken);
  const routeVisitSeqRef = useRef(0);
  if (
    routeVisitToken !== undefined &&
    routeVisitRef.current !== routeVisitToken
  ) {
    routeVisitRef.current = routeVisitToken;
    routeVisitSeqRef.current += 1;
  }
  const visitSuffix =
    routeVisitSeqRef.current > 0 ? `#${routeVisitSeqRef.current}` : '';
  // 路由复用切换新 Token 但账户与旧路由相同时，仍需重新同步 routeAccount，避免停留在上一次页内切换的账户
  const routeTargetKey = routeSyncKey
    ? `${routeSyncKey}${visitSuffix}|${routeAccountKey}`
    : `${routeAccountKey}${visitSuffix}`;
  const currentAccountIdentity = getAccountIdentityKey(
    finalSceneCurrentAccount,
  );
  const storedAccountKey = getAccountIdentityKey(sceneCurrentAccount);

  const isRouteAccountSynced =
    !routeAccount ||
    isSameAccount(routeAccount, sceneCurrentAccount) ||
    isSameAccount(routeAccount, finalSceneCurrentAccount);

  const [acceptedRouteKey, setAcceptedRouteKey] = useState<string | null>(() =>
    isRouteAccountSynced ? routeTargetKey : null,
  );
  const prevSceneIdentityRef = useRef({
    currentAccountIdentity,
    storedAccountKey,
  });
  const latestRef = useRef({
    routeAccount,
    sceneCurrentAccount,
    finalSceneCurrentAccount,
  });
  latestRef.current = {
    routeAccount,
    sceneCurrentAccount,
    finalSceneCurrentAccount,
  };

  // 路由显式指定账户且与当前场景 store 不一致时同步一次，避免页内切换后被回写
  useEffect(() => {
    const { routeAccount: initial, sceneCurrentAccount: stored } =
      latestRef.current;
    if (initial && !isSameAccount(stored, initial)) {
      switchSceneCurrentAccount('TokenDetail', initial, {
        maybeReEntrant: true,
      });
    }
  }, [routeTargetKey]);

  // 未传路由账户时，兜底将当前场景回退账户同步写入 store，保持顶栏与正文一致
  useEffect(() => {
    const {
      routeAccount: initial,
      sceneCurrentAccount: stored,
      finalSceneCurrentAccount: fallback,
    } = latestRef.current;
    if (initial || !fallback || isSameAccount(stored, fallback)) {
      return;
    }
    switchSceneCurrentAccount('TokenDetail', fallback, {
      maybeReEntrant: true,
    });
  }, [currentAccountIdentity, routeTargetKey, storedAccountKey]);

  // 同时跟踪场景展示账户与已写入账户：路由账户已删除/不在列表中时，
  // 场景 store 同步完成或用户点选兜底账户也能解除锁定并回退到有效账户
  useEffect(() => {
    const prev = prevSceneIdentityRef.current;
    if (
      isRouteAccountSynced ||
      prev.currentAccountIdentity !== currentAccountIdentity ||
      prev.storedAccountKey !== storedAccountKey
    ) {
      setAcceptedRouteKey(routeTargetKey);
    }
    prevSceneIdentityRef.current = {
      currentAccountIdentity,
      storedAccountKey,
    };
  }, [
    currentAccountIdentity,
    isRouteAccountSynced,
    routeTargetKey,
    storedAccountKey,
  ]);

  const shouldUseSceneAccount =
    !!finalSceneCurrentAccount &&
    (acceptedRouteKey === routeTargetKey || isRouteAccountSynced);

  const effectiveAccount = shouldUseSceneAccount
    ? finalSceneCurrentAccount
    : routeAccount || finalSceneCurrentAccount;

  return {
    effectiveAccount,
  };
}
