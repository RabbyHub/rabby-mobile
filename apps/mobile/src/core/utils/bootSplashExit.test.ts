describe('bootSplashExit', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  it('emits the unified exit signal once across multiple entry surfaces', () => {
    const { perfEvents } = require('./perf');
    const { markBootSplashEntryReady } = require('./bootSplashExit');
    const listener = jest.fn();
    perfEvents.subscribe('BOOT_SPLASH_EXIT_READY', listener);

    markBootSplashEntryReady();
    expect(listener).toHaveBeenCalledTimes(1);

    markBootSplashEntryReady();
    markBootSplashEntryReady();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('lets the safety fallback emit the same exit signal', () => {
    const { perfEvents } = require('./perf');
    const { requestBootSplashExit } = require('./bootSplashExit');
    const listener = jest.fn();
    perfEvents.subscribe('BOOT_SPLASH_EXIT_READY', listener);

    requestBootSplashExit();
    requestBootSplashExit();

    expect(listener).toHaveBeenCalledTimes(1);
  });
});
