import { useEffect, useRef } from 'react';
import { isSameAddress } from '@rabby-wallet/base-utils/dist/isomorphic/address';
import type { KeyringAccount } from '@rabby-wallet/keyring-utils';

import { getAccountIdentityKey } from '@/components/AccountSwitcher/accountSelectHelpers';

type AccountScopedRequestToken = {
  readonly address: string;
  readonly scopeKey: string;
  readonly signal: AbortSignal;
  readonly isCurrent: () => boolean;
};

export type AccountScopedRequestGuard = {
  /** 切换账户或卸载时调用：递增账户代次并立刻中止全部 scope 的在途请求 */
  resetAccount: (nextAddress?: string | null) => void;
  /** 为指定 scope 开启新一轮请求：仅中止同 scope 旧请求，不干扰兄弟 Tab */
  begin: (address: string, scopeKey?: string) => AccountScopedRequestToken;
  /** 单独中止指定 scope，不影响其他 scope */
  cancelScope: (scopeKey?: string) => void;
  /** 当前绑定的小写地址 */
  getCurrentAddress: () => string | null;
};

type ScopeEntry = {
  generation: number;
  controller: AbortController;
};

function normalizeAddress(address?: string | null): string | null {
  const trimmed = typeof address === 'string' ? address.trim() : '';
  return trimmed ? trimmed.toLowerCase() : null;
}

function createAbortedToken(
  address: string,
  scopeKey: string,
): AccountScopedRequestToken {
  const controller = new AbortController();
  controller.abort();
  return {
    address,
    scopeKey,
    signal: controller.signal,
    isCurrent: () => false,
  };
}

/**
 * 账户维度 + 多 Tab 分域防竞态守卫（用于 Approvals 的 Contracts/Assets 与 EIP-7702 双请求流）。
 *
 * - 切地址或卸载调用 `resetAccount`：递增账户代次并 abort 所有 scope，阻断慢请求回写（含 A->B->A 快速连切）；
 * - 单 Tab 刷新调用 `begin(address, scopeKey)`：仅中止同 `scopeKey` 旧请求，不打断其他 Tab。
 */
export function createAccountScopedRequestGuard(
  initialAddress?: string | null,
): AccountScopedRequestGuard {
  let activeAddress = normalizeAddress(initialAddress);
  let accountGeneration = 0;
  const scopes = new Map<string, ScopeEntry>();

  const abortAllScopes = () => {
    scopes.forEach(entry => {
      entry.controller.abort();
    });
    scopes.clear();
  };

  const resetAccount = (nextAddress?: string | null) => {
    accountGeneration += 1;
    activeAddress = normalizeAddress(nextAddress);
    abortAllScopes();
  };

  const cancelScope = (scopeKey = 'default') => {
    const prev = scopes.get(scopeKey);
    if (!prev) {
      return;
    }
    prev.controller.abort();
    scopes.delete(scopeKey);
  };

  const begin = (
    address: string,
    scopeKey = 'default',
  ): AccountScopedRequestToken => {
    const normalized = normalizeAddress(address);
    if (!normalized) {
      return createAbortedToken('', scopeKey);
    }

    if (activeAddress === null) {
      activeAddress = normalized;
    } else if (!isSameAddress(activeAddress, normalized)) {
      // 过期的旧地址回调不得反向覆盖当前已切换的新账户
      return createAbortedToken(normalized, scopeKey);
    }

    const prev = scopes.get(scopeKey);
    if (prev) {
      prev.controller.abort();
    }

    const nextScopeGeneration = (prev?.generation ?? 0) + 1;
    const controller = new AbortController();
    scopes.set(scopeKey, {
      generation: nextScopeGeneration,
      controller,
    });

    const capturedAccountGen = accountGeneration;
    const capturedScopeGen = nextScopeGeneration;

    return {
      address: normalized,
      scopeKey,
      signal: controller.signal,
      isCurrent: () =>
        !controller.signal.aborted &&
        accountGeneration === capturedAccountGen &&
        activeAddress !== null &&
        isSameAddress(activeAddress, normalized) &&
        scopes.get(scopeKey)?.generation === capturedScopeGen,
    };
  };

  return {
    resetAccount,
    begin,
    cancelScope,
    getCurrentAddress: () => activeAddress,
  };
}

/** 复用外部守卫，或在无外部守卫时懒创建本地守卫并自动随账户变化重置、卸载中止 */
export function useAccountScopedRequestGuard(
  account?: Pick<KeyringAccount, 'address' | 'type' | 'brandName'> | null,
  externalGuard?: AccountScopedRequestGuard,
): AccountScopedRequestGuard {
  const accountKey = getAccountIdentityKey(account);
  const localGuardRef = useRef<AccountScopedRequestGuard | null>(null);
  const lastKeyRef = useRef(accountKey);

  if (!externalGuard) {
    if (!localGuardRef.current) {
      localGuardRef.current = createAccountScopedRequestGuard(account?.address);
      lastKeyRef.current = accountKey;
    } else if (lastKeyRef.current !== accountKey) {
      lastKeyRef.current = accountKey;
      localGuardRef.current.resetAccount(account?.address);
    }
  }

  useEffect(
    () => () => {
      if (!externalGuard) {
        localGuardRef.current?.resetAccount(null);
      }
    },
    [externalGuard],
  );

  return externalGuard ?? localGuardRef.current!;
}
