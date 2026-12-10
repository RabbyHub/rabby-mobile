import { parseDebugDeeplink } from './parse';

const base = 'rabbymock-debug://go.rabby.io/mobile-mock/';

describe('parseDebugDeeplink', () => {
  it('parses a screen.open target path', () => {
    const action = parseDebugDeeplink(
      `${base}?_cmd=debug-open-screen&screen=Home&params=${encodeURIComponent(
        '{"tab":"assets"}',
      )}`,
    );
    expect(action).toMatchObject({
      type: 'debug-open-screen',
      debugOpenScreen: { screen: 'Home', params: { tab: 'assets' } },
    });
  });

  it('parses the same command through ?_cmd=', () => {
    const action = parseDebugDeeplink(
      `${base}?_cmd=debug-dump-route&name=home`,
    );
    expect(action).toMatchObject({
      type: 'debug-dump-route',
      debugDumpRoute: { name: 'home' },
    });
  });

  it('parses an injected approval component', () => {
    const action = parseDebugDeeplink(
      `${base}?_cmd=debug-inject-approval&component=SignTx&origin=dapp.example`,
    );
    expect(action).toMatchObject({
      type: 'debug-inject-approval',
      debugInjectApproval: {
        component: 'SignTx',
        origin: 'dapp.example',
      },
    });
  });

  it('parses a testkit screen', () => {
    const action = parseDebugDeeplink(
      `${base}?_cmd=open-testkit&screen=DevSwitches&tab=debug`,
    );
    expect(action).toMatchObject({
      type: 'open-testkit-screen',
      testkitParams: { tab: 'debug' },
    });
  });

  it('parses a pager-offset sampling toggle', () => {
    const action = parseDebugDeeplink(
      `${base}?_cmd=toggle-pager-offset-sampling`,
    );
    expect(action).toMatchObject({
      type: 'toggle-pager-offset-sampling',
    });
  });

  it('parses a render-audit window', () => {
    const action = parseDebugDeeplink(
      `${base}?_cmd=debug-render-audit&action=idle&label=swap.page&cycle=swap.quote&settleMs=1200&durationMs=65000&quietMs=800&maxSettleMs=10000&requireCycles=1`,
    );
    expect(action).toMatchObject({
      type: 'debug-render-audit',
      debugRenderAuditAction: 'idle',
      debugRenderAuditLabel: 'swap.page',
      debugRenderAuditCycleLabel: 'swap.quote',
      debugRenderAuditSettleMs: 1200,
      debugRenderAuditDurationMs: 65000,
      debugRenderAuditQuietMs: 800,
      debugRenderAuditMaxSettleMs: 10000,
      debugRenderAuditRequireCycles: true,
    });
  });

  it('ignores links that are not part of the debug protocol', () => {
    expect(parseDebugDeeplink('https://example.com/whatever')).toBeNull();
    expect(parseDebugDeeplink(`${base}?_cmd=not-a-command`)).toBeNull();
    expect(parseDebugDeeplink('not a url')).toBeNull();
  });

  it('rejects debug commands on the legacy rabbygo scheme', () => {
    expect(
      parseDebugDeeplink(
        'rabbygo-debug://go.rabby.io/mobile-debug/?_cmd=debug-open-screen&screen=Home',
      ),
    ).toBeNull();
    expect(
      parseDebugDeeplink('rabbygo-regression://go.rabby.io/?_cmd=open-testkit'),
    ).toBeNull();
  });
});
