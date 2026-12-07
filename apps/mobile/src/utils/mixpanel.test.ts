import { MMKV } from 'react-native-mmkv';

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

const mixpanelStorage = new MMKV({ id: MMKV_FILE_NAMES.MIXPANEL });

describe('mixpanel tracker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCanTrackUserBehavior.mockReturnValue(true);
    mixpanelStorage.clearAll();
  });

  it('stays off without a project token', async () => {
    const tracker = createMixpanelTracker('  ');

    tracker.track('screen_viewed', { screen_name: 'Home' });
    await flushPromises();

    expect(tracker.isConfigured()).toBe(false);
    expect(mockMixpanelConstructor).not.toHaveBeenCalled();
  });

  it('does not load the SDK while the user opts out', async () => {
    mockCanTrackUserBehavior.mockReturnValue(false);
    const tracker = createMixpanelTracker('token');

    tracker.track('screen_viewed', { screen_name: 'Home' });
    await flushPromises();

    expect(mockMixpanelConstructor).not.toHaveBeenCalled();
  });

  it('loads the SDK once in JavaScript mode and sends each event', async () => {
    const tracker = createMixpanelTracker(' token ');

    tracker.track('screen_viewed', { screen_name: 'Home' });
    tracker.track('wallet_added', { wallet_type: 'Ledger', address_count: 2 });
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
      {
        app_version: '9.9.9',
        app_env: expect.any(String),
        build_channel: expect.any(String),
      },
      MIXPANEL_SERVER_URL,
    );
    expect(mockClient.track.mock.calls).toEqual([
      ['screen_viewed', { screen_name: 'Home' }],
      ['wallet_added', { wallet_type: 'Ledger', address_count: 2 }],
    ]);
  });

  it('drops an event when the user opts out while the SDK loads', async () => {
    const tracker = createMixpanelTracker('token');

    tracker.track('screen_viewed', { screen_name: 'Home' });
    mockCanTrackUserBehavior.mockReturnValue(false);
    await flushPromises();

    expect(mockClient.track).not.toHaveBeenCalled();
  });

  it('gives a loaded client a new anonymous ID on opt-out', async () => {
    const tracker = createMixpanelTracker('token');
    tracker.track('screen_viewed', { screen_name: 'Home' });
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
    const storage = new MMKV({ id: 'mixpanel-adapter-test' });
    const adapter = createMixpanelStorageAdapter(storage);

    await adapter.setItem('key', 'value');
    expect(await adapter.getItem('key')).toBe('value');

    await adapter.removeItem('key');
    expect(await adapter.getItem('key')).toBeNull();
  });
});
