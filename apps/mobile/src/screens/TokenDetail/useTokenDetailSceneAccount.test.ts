import { renderHook } from '@testing-library/react-native';

import type { KeyringAccountWithAlias } from '@/hooks/account';
import { useTokenDetailSceneAccount } from './useTokenDetailSceneAccount';

const mockSwitchSceneCurrentAccount = jest.fn();
let mockSceneInfo: {
  isSceneUsingAllAccounts: boolean;
  sceneCurrentAccount: KeyringAccountWithAlias | null;
  finalSceneCurrentAccount: KeyringAccountWithAlias | null;
  sceneCurrentAccountDepKey?: string;
} = {
  isSceneUsingAllAccounts: false,
  sceneCurrentAccount: null,
  finalSceneCurrentAccount: null,
};

jest.mock('@/hooks/accountsSwitcher', () => ({
  isSameAccount: (a: any, b: any) =>
    !!a &&
    !!b &&
    a.address?.toLowerCase() === b.address?.toLowerCase() &&
    a.brandName === b.brandName &&
    a.type === b.type,
  switchSceneCurrentAccount: (...args: unknown[]) =>
    mockSwitchSceneCurrentAccount(...args),
  useSceneAccountInfo: () => mockSceneInfo,
}));

const accountA = {
  address: '0x00000000000000000000000000000000000000aa',
  brandName: 'HD',
  type: 'HD Key Tree',
} as KeyringAccountWithAlias;

const accountB = {
  address: '0x00000000000000000000000000000000000000bb',
  brandName: 'HD',
  type: 'HD Key Tree',
} as KeyringAccountWithAlias;

const accountC = {
  address: '0x00000000000000000000000000000000000000cc',
  brandName: 'HD',
  type: 'HD Key Tree',
} as KeyringAccountWithAlias;

const accountD = {
  address: '0x00000000000000000000000000000000000000dd',
  brandName: 'HD',
  type: 'HD Key Tree',
} as KeyringAccountWithAlias;

describe('useTokenDetailSceneAccount', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountA,
      finalSceneCurrentAccount: accountA,
    };
  });

  it('returns route account on frame 1 and avoids duplicate writes when store already matches', () => {
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountB,
      finalSceneCurrentAccount: accountB,
    };

    const { result, rerender } = renderHook(
      ({ routeAccount }: { routeAccount?: KeyringAccountWithAlias | null }) =>
        useTokenDetailSceneAccount(routeAccount),
      { initialProps: { routeAccount: accountB } },
    );

    expect(result.current.effectiveAccount).toBe(accountB);
    expect(mockSwitchSceneCurrentAccount).not.toHaveBeenCalled();

    // 立即切到 C，首帧即生效（无 1 帧滞后）
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountC,
      finalSceneCurrentAccount: accountC,
    };
    rerender({ routeAccount: accountB });
    expect(result.current.effectiveAccount).toBe(accountC);
    expect(mockSwitchSceneCurrentAccount).not.toHaveBeenCalled();
  });

  it('syncs a new route account when an existing TokenDetail route is reused with updated params', () => {
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountB,
      finalSceneCurrentAccount: accountB,
    };

    const { result, rerender } = renderHook(
      ({ routeAccount }: { routeAccount?: KeyringAccountWithAlias | null }) =>
        useTokenDetailSceneAccount(routeAccount),
      { initialProps: { routeAccount: accountB } },
    );

    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountC,
      finalSceneCurrentAccount: accountC,
    };
    rerender({ routeAccount: accountB });
    expect(result.current.effectiveAccount).toBe(accountC);

    // 复用同一路由并传入新账户 D 时，首帧应切到 D 并同步 store
    rerender({ routeAccount: accountD });
    expect(result.current.effectiveAccount).toBe(accountD);
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledWith(
      'TokenDetail',
      accountD,
      { maybeReEntrant: true },
    );
  });

  it('syncs fallback scene account once when route.params.account is omitted', () => {
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: null,
      finalSceneCurrentAccount: accountA,
    };

    const { result } = renderHook(() => useTokenDetailSceneAccount(undefined));

    expect(result.current.effectiveAccount).toBe(accountA);
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledTimes(1);
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledWith(
      'TokenDetail',
      accountA,
      { maybeReEntrant: true },
    );
  });

  it('falls back to a valid scene account when routeAccount is deleted/unlisted and remains responsive to tapping fallback or other accounts', () => {
    // 路由传入已删除的 accountB，账户列表仅剩 accountA / accountC
    const { result, rerender } = renderHook(
      ({ routeAccount }: { routeAccount?: KeyringAccountWithAlias | null }) =>
        useTokenDetailSceneAccount(routeAccount),
      { initialProps: { routeAccount: accountB } },
    );

    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledTimes(1);
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledWith(
      'TokenDetail',
      accountB,
      { maybeReEntrant: true },
    );

    // store 写入 accountB 后，computeSceneAccountInfo 找不到 B，finalSceneCurrentAccount 回退到 accountA
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountB,
      finalSceneCurrentAccount: accountA,
    };
    rerender({ routeAccount: accountB });
    expect(result.current.effectiveAccount).toBe(accountA);

    // 用户在顶部切址弹窗点选兜底账户 accountA：sceneCurrentAccount 从 B -> A，仍应保持展示 accountA
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountA,
      finalSceneCurrentAccount: accountA,
    };
    rerender({ routeAccount: accountB });
    expect(result.current.effectiveAccount).toBe(accountA);

    // 继续切到 accountC 正常响应且不被旧路由 accountB 回写
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountC,
      finalSceneCurrentAccount: accountC,
    };
    rerender({ routeAccount: accountB });
    expect(result.current.effectiveAccount).toBe(accountC);
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledTimes(1);
  });

  it('keeps routeAccount during cold start before accounts hydrate, then falls back once finalSceneCurrentAccount resolves', () => {
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountB,
      finalSceneCurrentAccount: null,
    };

    const { result, rerender } = renderHook(
      ({ routeAccount }: { routeAccount?: KeyringAccountWithAlias | null }) =>
        useTokenDetailSceneAccount(routeAccount),
      { initialProps: { routeAccount: accountB } },
    );

    expect(result.current.effectiveAccount).toBe(accountB);

    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountB,
      finalSceneCurrentAccount: accountA,
    };
    rerender({ routeAccount: accountB });
    expect(result.current.effectiveAccount).toBe(accountA);
  });

  it('re-syncs routeAccount when existing TokenDetail route is reused for a new token after switching to another account', () => {
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountA,
      finalSceneCurrentAccount: accountA,
    };

    const firstParams = { token: 'eth:eth', account: accountA };
    const { result, rerender } = renderHook(
      ({
        routeAccount,
        routeVisitToken,
      }: {
        routeAccount?: KeyringAccountWithAlias | null;
        routeVisitToken?: unknown;
      }) => useTokenDetailSceneAccount(routeAccount, routeVisitToken),
      {
        initialProps: { routeAccount: accountA, routeVisitToken: firstParams },
      },
    );
    expect(result.current.effectiveAccount).toBe(accountA);

    // 页内切换到 accountB，并在后续普通重渲染（余额/账户刷新）期间保持 accountB
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountB,
      finalSceneCurrentAccount: accountB,
    };
    rerender({ routeAccount: accountA, routeVisitToken: firstParams });
    expect(result.current.effectiveAccount).toBe(accountB);
    rerender({ routeAccount: accountA, routeVisitToken: firstParams });
    expect(result.current.effectiveAccount).toBe(accountB);
    expect(mockSwitchSceneCurrentAccount).not.toHaveBeenCalled();

    // 复用同一 TokenDetail 路由打开新 Token（路由账户仍为 accountA）：首帧应立即展示 accountA 并重新同步 scene store
    const nextParams = { token: 'eth:0xusdc', account: accountA };
    rerender({ routeAccount: accountA, routeVisitToken: nextParams });
    expect(result.current.effectiveAccount).toBe(accountA);
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledWith(
      'TokenDetail',
      accountA,
      { maybeReEntrant: true },
    );
  });

  it('re-syncs routeAccount when existing TokenDetail route is reused with same token and same account via new routeVisitToken', () => {
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountA,
      finalSceneCurrentAccount: accountA,
    };

    const firstParams = { token: 'usdc', account: accountA };
    const { result, rerender } = renderHook(
      ({
        routeAccount,
        routeVisitToken,
      }: {
        routeAccount?: KeyringAccountWithAlias | null;
        routeVisitToken?: unknown;
      }) => useTokenDetailSceneAccount(routeAccount, routeVisitToken),
      {
        initialProps: {
          routeAccount: accountA,
          routeVisitToken: firstParams,
        },
      },
    );
    expect(result.current.effectiveAccount).toBe(accountA);

    // 页内切换到 accountB（路由入参引用不变）
    mockSceneInfo = {
      isSceneUsingAllAccounts: false,
      sceneCurrentAccount: accountB,
      finalSceneCurrentAccount: accountB,
    };
    rerender({
      routeAccount: accountA,
      routeVisitToken: firstParams,
    });
    expect(result.current.effectiveAccount).toBe(accountB);

    // 通过 navigateDeprecated 复用同币种路由重新传入 accountA（新 params 对象引用）
    const nextParams = { token: 'usdc', account: accountA };
    rerender({
      routeAccount: accountA,
      routeVisitToken: nextParams,
    });
    expect(result.current.effectiveAccount).toBe(accountA);
    expect(mockSwitchSceneCurrentAccount).toHaveBeenCalledWith(
      'TokenDetail',
      accountA,
      { maybeReEntrant: true },
    );
  });
});
