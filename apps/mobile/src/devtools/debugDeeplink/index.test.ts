jest.mock('@/constant', () => ({ isNonPublicProductionEnv: false }));
jest.mock('./parse', () => ({
  isDebugDeeplinkProtocol: jest.fn(() => true),
  parseDebugDeeplink: jest.fn(() => ({ type: 'debug-open-screen' })),
}));
jest.mock('./handlers', () => ({ handleDebugActions: jest.fn() }));
jest.mock('@/devtools/bizMock/bizMockSession', () => ({
  validateBizMockLinkCapability: jest.fn(),
}));
jest.mock('@/devtools/regressionScenarios/runtime', () => ({
  parseRegressionScenarioLink: jest.fn(() => ({ matched: false })),
}));

import { parseDebugDeeplink } from './parse';
import { handleDebugDeeplink } from './index';

const ctx = {
  runWhenNavigationReady: jest.fn(),
  dispatchWhenNavigationReady: jest.fn(),
  openRabbyGoTarget: jest.fn(),
};

describe('handleDebugDeeplink production gate', () => {
  it('rejects a perfectly valid mock link when the build is not non-production', async () => {
    const handled = await handleDebugDeeplink(
      'rabbymock-regression://go.rabby.io/mobile-mock/?_cmd=debug-open-screen&screen=Settings',
      ctx,
    );

    expect(handled).toBe(false);
    // The env flag must short-circuit before URL parsing or the session gate.
    expect(parseDebugDeeplink).not.toHaveBeenCalled();
  });
});
