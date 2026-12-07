import { PRE_EXEC_SCOPE, resolvePreExecScope } from './preExecScope';

describe('resolvePreExecScope', () => {
  it('returns null without a known feature', () => {
    expect(resolvePreExecScope(undefined)).toBeNull();
    expect(resolvePreExecScope(null)).toBeNull();
    expect(resolvePreExecScope({})).toBeNull();
    expect(resolvePreExecScope({ source: 'walletconnect' })).toBeNull();
    expect(resolvePreExecScope({ category: 'Send' })).toBeNull();
    expect(resolvePreExecScope({ category: 'Security' })).toBeNull();
  });

  it('keeps a swap or bridge approval in the feature it serves', () => {
    expect(
      resolvePreExecScope({
        category: 'Swap',
        source: 'approvalAndSwap|tokenApproval',
      }),
    ).toBe(PRE_EXEC_SCOPE.Swap);
    expect(resolvePreExecScope({ source: 'approvalAndSwap|swap' })).toBe(
      PRE_EXEC_SCOPE.Swap,
    );
    expect(
      resolvePreExecScope({ source: 'approvalAndBridge|tokenApproval' }),
    ).toBe(PRE_EXEC_SCOPE.Bridge);
    expect(resolvePreExecScope({ category: 'Bridge', source: 'bridge' })).toBe(
      PRE_EXEC_SCOPE.Bridge,
    );
  });

  it('tells send token and send NFT apart', () => {
    expect(resolvePreExecScope({ category: 'Send', source: 'sendToken' })).toBe(
      PRE_EXEC_SCOPE.SendToken,
    );
    expect(resolvePreExecScope({ category: 'Send', source: 'sendNFT' })).toBe(
      PRE_EXEC_SCOPE.SendNFT,
    );
  });

  it('falls back to the category for shared sources', () => {
    expect(resolvePreExecScope({ category: 'Swap', source: 'memecoin' })).toBe(
      PRE_EXEC_SCOPE.Swap,
    );
    expect(
      resolvePreExecScope({ category: 'Bridge', source: 'memecoin' }),
    ).toBe(PRE_EXEC_SCOPE.Bridge);
    expect(resolvePreExecScope({ category: 'Perps', source: 'Perps' })).toBe(
      PRE_EXEC_SCOPE.Perps,
    );
  });

  it('maps revokes to their own feature', () => {
    expect(
      resolvePreExecScope({ category: 'Security', source: 'tokenApproval' }),
    ).toBe(PRE_EXEC_SCOPE.Revoke);
  });

  it('prefers the explicit feature over analytics tags', () => {
    expect(
      resolvePreExecScope({
        category: 'Send',
        source: 'sendToken',
        preExecScope: PRE_EXEC_SCOPE.SendNFT,
      }),
    ).toBe(PRE_EXEC_SCOPE.SendNFT);
    expect(
      resolvePreExecScope({
        customAction: 'lending',
        preExecScope: PRE_EXEC_SCOPE.Lending,
      }),
    ).toBe(PRE_EXEC_SCOPE.Lending);
    expect(
      resolvePreExecScope({ preExecScope: PRE_EXEC_SCOPE.GasAccount }),
    ).toBe(PRE_EXEC_SCOPE.GasAccount);
  });

  it('keeps features that swap or bridge in their own scope', () => {
    expect(
      resolvePreExecScope({ preExecScope: PRE_EXEC_SCOPE.ConvertDust }),
    ).toBe(PRE_EXEC_SCOPE.ConvertDust);
    expect(
      resolvePreExecScope({
        category: 'Swap',
        source: 'memecoin',
        preExecScope: PRE_EXEC_SCOPE.MemeCoin,
      }),
    ).toBe(PRE_EXEC_SCOPE.MemeCoin);
    expect(
      resolvePreExecScope({
        category: 'DappActions',
        action: 'Claim',
        preExecScope: PRE_EXEC_SCOPE.DappActions,
      }),
    ).toBe(PRE_EXEC_SCOPE.DappActions);
    expect(resolvePreExecScope({ category: 'DappActions' })).toBeNull();
  });

  it('ignores unknown or non-string values', () => {
    expect(
      resolvePreExecScope({ preExecScope: 'unknown', source: 'swap' }),
    ).toBe(PRE_EXEC_SCOPE.Swap);
    expect(resolvePreExecScope({ preExecScope: 1, source: 2 })).toBeNull();
    expect(resolvePreExecScope({ source: 'toString' })).toBeNull();
    expect(resolvePreExecScope({ category: 'constructor' })).toBeNull();
  });
});
