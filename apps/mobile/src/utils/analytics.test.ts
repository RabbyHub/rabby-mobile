function mockNativeHelpers() {
  jest.doMock('react-native-haptic-feedback', () => ({
    trigger: jest.fn(),
  }));
  jest.doMock('@/core/native/RNHelpers', () => ({
    __esModule: true,
    default: {
      iosExcludeFileFromBackup: jest.fn(() => Promise.resolve(true)),
    },
  }));
}

function loadAnalytics(preference: Record<string, unknown>) {
  jest.resetModules();
  mockNativeHelpers();

  const logScreenViewMock = jest.fn().mockResolvedValue(undefined);
  const setAnalyticsCollectionEnabledMock = jest
    .fn()
    .mockResolvedValue(undefined);
  const analyticsFactoryMock = jest.fn(() => ({
    logScreenView: logScreenViewMock,
    setAnalyticsCollectionEnabled: setAnalyticsCollectionEnabledMock,
  }));

  jest.doMock('@react-native-firebase/analytics', () => ({
    __esModule: true,
    default: analyticsFactoryMock,
  }));

  const trackMixpanelEventMock = jest.fn();
  jest.doMock('@/utils/mixpanel', () => ({
    trackMixpanelEvent: trackMixpanelEventMock,
  }));

  const { appStorage } =
    require('@/core/storage/mmkv') as typeof import('@/core/storage/mmkv');
  const { APP_STORE_NAMES } =
    require('@/core/storage/storeConstant') as typeof import('@/core/storage/storeConstant');

  appStorage.clearAll();
  appStorage.setItem(APP_STORE_NAMES.preference, preference);

  const analyticsModule =
    require('./analytics') as typeof import('./analytics');

  return {
    analyticsModule,
    logScreenViewMock,
    setAnalyticsCollectionEnabledMock,
    trackMixpanelEventMock,
  };
}

describe('analytics', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('@react-native-firebase/analytics');
    jest.dontMock('@/utils/mixpanel');
    jest.dontMock('@/core/native/RNHelpers');
    jest.dontMock('react-native-haptic-feedback');
  });

  it('does not send GA screen views while opted out', async () => {
    const {
      analyticsModule,
      logScreenViewMock,
      setAnalyticsCollectionEnabledMock,
    } = loadAnalytics({
      userBehaviorTrackingOptOut: true,
    });

    await analyticsModule.analytics.logScreenView({
      screen_name: 'Home',
      screen_class: 'Home',
    });

    expect(setAnalyticsCollectionEnabledMock).toHaveBeenCalledWith(false);
    expect(logScreenViewMock).not.toHaveBeenCalled();
  });

  it('sends GA screen views when tracking is allowed', async () => {
    const {
      analyticsModule,
      logScreenViewMock,
      setAnalyticsCollectionEnabledMock,
    } = loadAnalytics({
      userBehaviorTrackingOptOut: false,
    });

    await analyticsModule.analytics.logScreenView({
      screen_name: 'Home',
      screen_class: 'Home',
    });

    expect(setAnalyticsCollectionEnabledMock).toHaveBeenCalledWith(true);
    expect(logScreenViewMock).toHaveBeenCalledWith({
      screen_name: 'Home',
      screen_class: 'Home',
    });
  });

  it('sends screen views to Mixpanel only when tracking is allowed', async () => {
    const allowed = loadAnalytics({ userBehaviorTrackingOptOut: false });
    await allowed.analyticsModule.analytics.logScreenView({
      screen_name: 'Home',
      screen_class: 'Home',
    });
    expect(allowed.trackMixpanelEventMock).toHaveBeenCalledWith(
      'screen_viewed',
      { screen_name: 'Home' },
    );

    const optedOut = loadAnalytics({ userBehaviorTrackingOptOut: true });
    await optedOut.analyticsModule.analytics.logScreenView({
      screen_name: 'Home',
      screen_class: 'Home',
    });
    expect(optedOut.trackMixpanelEventMock).not.toHaveBeenCalled();
  });

  it('skips Mixpanel for a screen view without a name', async () => {
    const { analyticsModule, trackMixpanelEventMock } = loadAnalytics({
      userBehaviorTrackingOptOut: false,
    });

    await analyticsModule.analytics.logScreenView({
      screen_name: '',
      screen_class: '',
    });

    expect(trackMixpanelEventMock).not.toHaveBeenCalled();
  });

  it('only exposes screen view reporting', () => {
    const { analyticsModule } = loadAnalytics({
      userBehaviorTrackingOptOut: false,
    });

    expect(Object.keys(analyticsModule.analytics)).toEqual(['logScreenView']);
    expect(analyticsModule).not.toHaveProperty('matomoRequestEvent');
  });
});
