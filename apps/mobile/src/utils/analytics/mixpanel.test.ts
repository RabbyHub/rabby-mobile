import i18n from 'i18next';
import { createMMKV } from 'react-native-mmkv';

import { MMKV_FILE_NAMES } from '@/core/storage/mmkvConstants';

const mockCanTrackUserBehavior = jest.fn(() => true);
jest.mock('@/utils/trackingOptOut', () => ({
  canTrackUserBehavior: () => mockCanTrackUserBehavior(),
}));

const mockClient = {
  init: jest.fn(async () => undefined),
  track: jest.fn(),
  reset: jest.fn(),
};
const mockMixpanelConstructor = jest.fn((..._args: unknown[]) => mockClient);
jest.mock('mixpanel-react-native', () => ({
  Mixpanel: function Mixpanel(...args: unknown[]) {
    return mockMixpanelConstructor(...args);
  },
}));

jest.mock('react-native-device-info', () => ({
  getVersion: () => '9.9.9',
}));

import {
  createMixpanelStorageAdapter,
  createMixpanelTracker,
  MIXPANEL_SERVER_URL,
} from './mixpanel';

const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));

const mixpanelStorage = createMMKV({ id: MMKV_FILE_NAMES.MIXPANEL });

describe('mixpanel tracker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCanTrackUserBehavior.mockReturnValue(true);
    mixpanelStorage.clearAll();
  });

  it('stays off without a project token', async () => {
    const tracker = createMixpanelTracker('  ');

    tracker.track('first_event', { source: 'home' });
    await flushPromises();

    expect(tracker.isConfigured()).toBe(false);
    expect(mockMixpanelConstructor).not.toHaveBeenCalled();
  });

  it('does not load the SDK while the user opts out', async () => {
    mockCanTrackUserBehavior.mockReturnValue(false);
    const tracker = createMixpanelTracker('token');

    tracker.track('first_event', { source: 'home' });
    await flushPromises();

    expect(mockMixpanelConstructor).not.toHaveBeenCalled();
  });

  it('loads the SDK once in JavaScript mode and sends each event', async () => {
    const tracker = createMixpanelTracker(' token ');

    tracker.track('first_event', { source: 'home' });
    tracker.track('second_event', { count: 2, is_new: true });
    await flushPromises();

    expect(mockMixpanelConstructor).toHaveBeenCalledTimes(1);
    expect(mockMixpanelConstructor).toHaveBeenCalledWith(
      'token',
      false,
      false,
      expect.objectContaining({ getItem: expect.any(Function) }),
    );
    expect(mockClient.init).toHaveBeenCalledWith(
      false,
      {},
      MIXPANEL_SERVER_URL,
    );
    const appProperties = {
      app_version: '9.9.9',
      app_env: expect.any(String),
      build_channel: expect.any(String),
    };
    expect(mockClient.track.mock.calls).toEqual([
      ['first_event', { source: 'home', ...appProperties }],
      ['second_event', { count: 2, is_new: true, ...appProperties }],
    ]);
  });

  it('sends the language Rabby shows when each event fires', async () => {
    await i18n.init({ lng: 'en-US' });
    const tracker = createMixpanelTracker('token');

    tracker.track('first_event', { source: 'home' });
    // Switched while the SDK still loads, and a caller's own value.
    await i18n.changeLanguage('ja-JP');
    tracker.track('second_event', { app_language: 'zh-CN' });
    await flushPromises();

    expect(
      mockClient.track.mock.calls.map(([event, properties]) => [
        event,
        properties.app_language,
      ]),
    ).toEqual([
      ['first_event', 'en-US'],
      ['second_event', 'ja-JP'],
    ]);
  });

  it('drops an event when the user opts out while the SDK loads', async () => {
    const tracker = createMixpanelTracker('token');

    tracker.track('first_event', { source: 'home' });
    mockCanTrackUserBehavior.mockReturnValue(false);
    await flushPromises();

    expect(mockClient.track).not.toHaveBeenCalled();
  });

  it('gives a loaded client a new anonymous ID on opt-out', async () => {
    const tracker = createMixpanelTracker('token');
    tracker.track('first_event', { source: 'home' });
    await flushPromises();

    mockCanTrackUserBehavior.mockReturnValue(false);
    await tracker.syncWithOptOut();

    expect(mockClient.reset).toHaveBeenCalledTimes(1);
  });

  it('clears stored identity on opt-out before the SDK loads', async () => {
    mixpanelStorage.set('mixpanel-distinct-id', 'previous-id');
    mockCanTrackUserBehavior.mockReturnValue(false);
    const tracker = createMixpanelTracker('token');

    await tracker.syncWithOptOut();

    expect(mixpanelStorage.getAllKeys()).toEqual([]);
    expect(mockMixpanelConstructor).not.toHaveBeenCalled();
  });

  it('leaves stored identity alone while tracking is allowed', async () => {
    mixpanelStorage.set('mixpanel-distinct-id', 'current-id');
    const tracker = createMixpanelTracker('token');

    await tracker.syncWithOptOut();

    expect(mixpanelStorage.getString('mixpanel-distinct-id')).toBe(
      'current-id',
    );
    expect(mockClient.reset).not.toHaveBeenCalled();
  });
});

describe('createMixpanelStorageAdapter', () => {
  it('stores SDK values in MMKV', async () => {
    const storage = createMMKV({ id: 'mixpanel-adapter-test' });
    const adapter = createMixpanelStorageAdapter(storage);

    await adapter.setItem('key', 'value');
    expect(await adapter.getItem('key')).toBe('value');

    await adapter.removeItem('key');
    expect(await adapter.getItem('key')).toBeNull();
  });
});
