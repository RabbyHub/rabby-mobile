const mockIsCached = jest.fn();
const mockPreloadComponent = jest.fn();
const mockRegisterAppScreen = jest.fn();
const mockSettingsRegistration = jest.fn();

jest.mock('@/perfs/apis', () => ({
  registerAppScreen: (config: { name: string }) =>
    mockRegisterAppScreen(config),
}));

jest.mock('@/perfs/loadables/settingsNavigatorScreens', () => {
  mockSettingsRegistration();
  return jest.requireActual('@/perfs/loadables/settingsNavigatorScreens.lazy');
});

jest.mock('@/constant', () => ({
  isNonPublicProductionEnv: false,
}));

jest.mock('@/constant/layout', () => ({
  RootNames: new Proxy(
    {},
    {
      get: (_target, property) => String(property),
    },
  ),
}));

jest.mock('react-native-bundle-splitter', () => ({
  isCached: (...args: unknown[]) => mockIsCached(...args),
  preload: () => ({
    component: (...args: unknown[]) => mockPreloadComponent(...args),
  }),
}));

describe('preloads', () => {
  const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    mockIsCached.mockReturnValue(false);
  });

  afterAll(() => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = originalDev;
  });

  it('shares one bundle preload while the same component is in flight', async () => {
    let resolvePreload: (() => void) | undefined;
    mockPreloadComponent.mockReturnValue(
      new Promise<void>(resolve => {
        resolvePreload = resolve;
      }),
    );
    const { preloadTransactionHotNavigator } = require('./preloads');

    const first = preloadTransactionHotNavigator();
    const second = preloadTransactionHotNavigator();

    expect(mockPreloadComponent).toHaveBeenCalledTimes(1);
    resolvePreload?.();
    await Promise.all([first, second]);
  });

  it('allows retry after a preload failure', async () => {
    mockPreloadComponent
      .mockRejectedValueOnce(new Error('preload failed'))
      .mockResolvedValueOnce(undefined);
    const { preloadTransactionHotNavigator } = require('./preloads');

    await expect(preloadTransactionHotNavigator()).rejects.toThrow(
      'preload failed',
    );
    await expect(preloadTransactionHotNavigator()).resolves.toBeUndefined();

    expect(mockPreloadComponent).toHaveBeenCalledTimes(2);
  });

  it('resolves the registered navigator before an explicit Perps push', async () => {
    const {
      PRELOAD_NAVIGATORS,
      prepareTransactionNavigatorForPerpsNavigation,
    } = require('./preloads');

    await prepareTransactionNavigatorForPerpsNavigation();

    expect(mockPreloadComponent).toHaveBeenCalledWith(
      PRELOAD_NAVIGATORS.StackTransaction,
    );
  });

  it('does not reload a navigator that bundle-splitter already cached', async () => {
    mockIsCached.mockReturnValue(true);
    const {
      prepareTransactionNavigatorForPerpsNavigation,
    } = require('./preloads');

    await prepareTransactionNavigatorForPerpsNavigation();

    expect(mockPreloadComponent).not.toHaveBeenCalled();
  });

  it('loads the lightweight screen registration before preloading its name', async () => {
    const { preloadHomeShortcutNavigators } = require('./preloads');

    await preloadHomeShortcutNavigators();

    for (const [registration, screenName] of [
      [mockSettingsRegistration, 'Settings'],
    ] as const) {
      const preloadCallIndex = mockPreloadComponent.mock.calls.findIndex(
        ([name]) => name === screenName,
      );
      expect(preloadCallIndex).toBeGreaterThanOrEqual(0);
      expect(registration).toHaveBeenCalledTimes(1);
      expect(registration.mock.invocationCallOrder[0]).toBeLessThan(
        mockPreloadComponent.mock.invocationCallOrder[preloadCallIndex],
      );
    }
  });

  it('preloads Settings and its navigator under their registered names', async () => {
    jest.requireActual('@/perfs/loadables/navigators.lazy');
    const { preloadSettingsScreen } = require('./preloads');

    await preloadSettingsScreen();

    // bundle-splitter throws on a name nobody registered, and the screen then
    // opens on its blank Suspense fallback.
    const registeredNames = mockRegisterAppScreen.mock.calls.map(
      ([{ name }]) => name,
    );
    const preloadedNames = mockPreloadComponent.mock.calls.map(
      ([name]) => name,
    );
    expect(preloadedNames).toEqual(['StackSettings', 'Settings']);
    expect(registeredNames).toEqual(expect.arrayContaining(preloadedNames));
  });
});
