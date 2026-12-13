import { useEffect, useMemo, useRef, useState } from 'react';

import { getAccountIdentityKey } from '@/components/AccountSwitcher/accountSelectHelpers';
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
) {
  const {
    isSceneUsingAllAccounts,
    sceneCurrentAccount,
    finalSceneCurrentAccount,
    sceneCurrentAccountDepKey,
  } = useSceneAccountInfo({
    forScene: 'TokenDetail',
  });

  const routeAccountKey = useMemo(
    () => getAccountIdentityKey(routeAccount),
    [routeAccount],
  );
  const currentAccountIdentity = useMemo(
    () => getAccountIdentityKey(finalSceneCurrentAccount),
    [finalSceneCurrentAccount],
  );
  const storedAccountKey = useMemo(
    () => getAccountIdentityKey(sceneCurrentAccount),
    [sceneCurrentAccount],
  );
  const resolvedDepKey =
    sceneCurrentAccountDepKey ??
    (isSceneUsingAllAccounts ? 'all' : currentAccountIdentity);

  const isRouteAccountSynced =
    !routeAccount ||
    isSameAccount(routeAccount, sceneCurrentAccount) ||
    (!!finalSceneCurrentAccount &&
      isSameAccount(routeAccount, finalSceneCurrentAccount));

  const [acceptedRouteKey, setAcceptedRouteKey] = useState<string | null>(() =>
    isRouteAccountSynced ? routeAccountKey : null,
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
  }, [routeAccountKey]);

  // 未传路由账户时，兜底将当前场景回退账户同步写入 store（与 SceneAccountHeaderPill 保持一致）
  useEffect(() => {
    const {
      routeAccount: initial,
      sceneCurrentAccount: stored,
      finalSceneCurrentAccount: fallback,
    } = latestRef.current;
    if (
      initial ||
      isSceneUsingAllAccounts ||
      !fallback ||
      isSameAccount(stored, fallback)
    ) {
      return;
    }
    switchSceneCurrentAccount('TokenDetail', fallback, {
      maybeReEntrant: true,
    });
  }, [
    isSceneUsingAllAccounts,
    resolvedDepKey,
    routeAccountKey,
    storedAccountKey,
  ]);

  // 同时跟踪场景展示账户与已写入账户：路由账户已删除/不在列表中时，
  // 场景 store 同步完成或用户点选兜底账户也能解除锁定并回退到有效账户
  useEffect(() => {
    const prev = prevSceneIdentityRef.current;
    if (
      isRouteAccountSynced ||
      prev.currentAccountIdentity !== currentAccountIdentity ||
      prev.storedAccountKey !== storedAccountKey
    ) {
      setAcceptedRouteKey(routeAccountKey);
    }
    prevSceneIdentityRef.current = {
      currentAccountIdentity,
      storedAccountKey,
    };
  }, [
    currentAccountIdentity,
    isRouteAccountSynced,
    routeAccountKey,
    storedAccountKey,
  ]);

  const shouldUseSceneAccount =
    !!finalSceneCurrentAccount &&
    (acceptedRouteKey === routeAccountKey || isRouteAccountSynced);

  const effectiveAccount = shouldUseSceneAccount
    ? finalSceneCurrentAccount
    : routeAccount || finalSceneCurrentAccount;

  return {
    effectiveAccount,
  };
}
