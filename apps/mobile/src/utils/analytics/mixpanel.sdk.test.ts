// Runs the real mixpanel-react-native JavaScript mode (its queue, flush loop
// and network code) with only fetch and the consent check replaced, so the
// tests see what would leave the device.
import type { MMKV } from 'react-native-mmkv';

import type { createMixpanelTracker as CreateMixpanelTracker } from './mixpanel';

const mockCanTrackUserBehavior = jest.fn(() => true);
jest.mock('@/utils/trackingOptOut', () => ({
  canTrackUserBehavior: () => mockCanTrackUserBehavior(),
}));

const FLUSH_INTERVAL_MS = 10_000;
const TOKEN = 'test-token';
const QUEUE_KEY = `MIXPANEL_${TOKEN}_/track/_QUEUE`;
const DEVICE_ID_KEY = `MIXPANEL_${TOKEN}_DEVICE_ID`;

type SentEvent = { event: string; properties: Record<string, unknown> };

describe('Mixpanel uploads through the real SDK', () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;
  let storage: MMKV;
  let tracker: ReturnType<typeof CreateMixpanelTracker>;

  const sentEvents = (): SentEvent[] =>
    fetchMock.mock.calls.flatMap(([, init]) =>
      JSON.parse(decodeURIComponent(String(init.body).replace(/^data=/, ''))),
    );
  const queuedEvents = () => JSON.parse(storage.getString(QUEUE_KEY) ?? '[]');

  // Lets the lazily loaded SDK, its storage writes and uploads finish.
  const settle = () => jest.advanceTimersByTimeAsync(0);
  const flush = async () => {
    await jest.advanceTimersByTimeAsync(FLUSH_INTERVAL_MS);
    await settle();
  };

  beforeEach(() => {
    jest.resetModules();
    jest.useFakeTimers();
    mockCanTrackUserBehavior.mockReset().mockReturnValue(true);
    fetchMock = jest.fn(async () => ({ status: 200, json: async () => 1 }));
    global.fetch = fetchMock as unknown as typeof fetch;

    const { MMKV: MMKVStorage } = require('react-native-mmkv');
    const { MMKV_FILE_NAMES } = require('@/core/storage/mmkvConstants');
    storage = new MMKVStorage({ id: MMKV_FILE_NAMES.MIXPANEL });
    storage.clearAll();
    const { createMixpanelTracker } =
      require('./mixpanel') as typeof import('./mixpanel');
    tracker = createMixpanelTracker(TOKEN);
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    global.fetch = originalFetch;
  });

  it('uploads an allowed event on the next flush', async () => {
    tracker.track('first_event', { source: 'home' });
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();

    await flush();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.mixpanel.com/track/?ip=1',
    );
    expect(sentEvents()).toEqual([
      expect.objectContaining({
        event: 'first_event',
        properties: expect.objectContaining({ source: 'home', token: TOKEN }),
      }),
    ]);
    expect(queuedEvents()).toEqual([]);
  });

  it('discards queued events and the anonymous ID on opt-out', async () => {
    tracker.track('queued_event');
    await settle();
    expect(queuedEvents()).toHaveLength(1);
    const deviceIdBefore = storage.getString(DEVICE_ID_KEY);
    expect(deviceIdBefore).toBeTruthy();

    mockCanTrackUserBehavior.mockReturnValue(false);
    await tracker.syncWithOptOut();
    await settle();

    expect(queuedEvents()).toEqual([]);
    expect(storage.getString(DEVICE_ID_KEY)).not.toBe(deviceIdBefore);
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('checks consent at upload time, before the opt-out sync runs', async () => {
    tracker.track('queued_event');
    await settle();

    mockCanTrackUserBehavior.mockReturnValue(false);
    await flush();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(queuedEvents()).toEqual([]);
  });

  it('does not let the SDK retry a failed upload after an opt-out', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    try {
      fetchMock.mockRejectedValueOnce(new Error('offline'));
      tracker.track('queued_event');
      await settle();
      await flush();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(queuedEvents()).toHaveLength(1);

      mockCanTrackUserBehavior.mockReturnValue(false);
      // Longer than the SDK's whole in-request backoff (2s up to 60s).
      await jest.advanceTimersByTimeAsync(120_000);
      await settle();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(queuedEvents()).toEqual([]);
    } finally {
      consoleError.mockRestore();
    }
  });

  it('uploads only new events after opting back in, under a new ID', async () => {
    tracker.track('before_opt_out');
    await settle();
    await flush();
    const [first] = sentEvents();

    tracker.track('discarded_on_opt_out');
    await settle();
    mockCanTrackUserBehavior.mockReturnValue(false);
    await tracker.syncWithOptOut();
    await settle();

    mockCanTrackUserBehavior.mockReturnValue(true);
    tracker.track('after_opt_in');
    await settle();
    await flush();

    const events = sentEvents();
    expect(events.map(({ event }) => event)).toEqual([
      'before_opt_out',
      'after_opt_in',
    ]);
    expect(events[1].properties.distinct_id).toEqual(expect.any(String));
    expect(events[1].properties.distinct_id).not.toBe(
      first.properties.distinct_id,
    );
    // reset() on opt-out clears the SDK's super properties.
    for (const { properties } of events) {
      expect(properties).toEqual(
        expect.objectContaining({
          app_version: expect.any(String),
          app_env: expect.any(String),
          build_channel: expect.any(String),
        }),
      );
    }
  });
});
