import { parseDebugDeeplink } from './parse';

const base = 'rabbygo-debug://go.rabby.io/mobile-debug/';

describe('parseDebugDeeplink', () => {
  it('parses a screen.open target path', () => {
    const action = parseDebugDeeplink(
      `${base}debug-open-screen?screen=Home&params=${encodeURIComponent(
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
      `rabbygo-debug://go.rabby.io/?_cmd=debug-dump-route&name=home`,
    );
    expect(action).toMatchObject({
      type: 'debug-dump-route',
      debugDumpRoute: { name: 'home' },
    });
  });

  it('parses an injected approval component', () => {
    const action = parseDebugDeeplink(
      `${base}debug-inject-approval?component=SignTx&origin=dapp.example`,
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
      `${base}testkit?screen=DevSwitches&tab=debug`,
    );
    expect(action).toMatchObject({
      type: 'open-testkit-screen',
      testkitParams: { tab: 'debug' },
    });
  });

  it('parses a pager-offset sampling toggle', () => {
    const action = parseDebugDeeplink(`${base}toggle-pager-offset-sampling`);
    expect(action).toMatchObject({
      type: 'toggle-pager-offset-sampling',
    });
  });

  it('ignores links that are not part of the debug protocol', () => {
    expect(parseDebugDeeplink('https://example.com/whatever')).toBeNull();
    expect(parseDebugDeeplink(`${base}not-a-command`)).toBeNull();
    expect(parseDebugDeeplink('not a url')).toBeNull();
  });
});
