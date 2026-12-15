import { RABBY_MOBILE_MIXPANEL_TOKEN } from '@env';
import i18n from 'i18next';
import type { Mixpanel } from 'mixpanel-react-native';
import type { MixpanelNetwork as MixpanelNetworkModule } from 'mixpanel-react-native/javascript/mixpanel-network';
import { createMMKV, type MMKV } from 'react-native-mmkv';

import { APP_RUNTIME_ENV, BUILD_CHANNEL } from '@/constant/env';
import { MMKV_FILE_NAMES } from '@/core/storage/mmkvConstants';
import { canTrackUserBehavior } from '@/utils/trackingOptOut';

// The Mixpanel SDK client. Call sites use track() from '@/utils/analytics',
// which checks event names and properties and redacts addresses before they
// get here.

export type MixpanelEventProperties = Record<
  string,
  string | number | boolean | undefined
>;

/** The project's data residency is US. Another region needs its own host. */
export const MIXPANEL_SERVER_URL = 'https://api.mixpanel.com';

let mixpanelStorage: MMKV | null = null;
function getMixpanelStorage() {
  if (!mixpanelStorage) {
    mixpanelStorage = createMMKV({ id: MMKV_FILE_NAMES.MIXPANEL });
  }
  return mixpanelStorage;
}

/** The SDK's JavaScript mode persists through an AsyncStorage-shaped store. */
export function createMixpanelStorageAdapter(storage: MMKV) {
  return {
    getItem: async (key: string) => storage.getString(key) ?? null,
    setItem: async (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: async (key: string) => {
      storage.remove(key);
    },
  };
}

function reportMixpanelError(error: unknown) {
  if (__DEV__) {
    console.error('[mixpanel]', error);
  }
}

// sendRequest retries a failed upload itself, with backoff, by calling fetch
// directly, which would bypass the consent check below. A retryCount past its
// limit of 5 makes it try once; the failed batch stays queued, and the next
// flush retries it through the check.
const SKIP_SDK_RETRIES = Number.MAX_SAFE_INTEGER;

const consentGatedNetworks = new WeakSet<object>();

/**
 * Every upload, including retries of queued events, checks consent again.
 * The SDK uploads its queue every flush interval without consulting it. When
 * the user opted out, the batch is dropped: resolving tells the SDK it was
 * sent, so it leaves the queue.
 */
export function gateMixpanelUploadsOnConsent(
  network: typeof MixpanelNetworkModule,
) {
  if (consentGatedNetworks.has(network)) {
    return;
  }
  consentGatedNetworks.add(network);
  const sendRequest = network.sendRequest;
  network.sendRequest = async request => {
    if (!canTrackUserBehavior()) {
      return undefined;
    }
    return sendRequest({ ...request, retryCount: SKIP_SDK_RETRIES });
  };
}

export function createMixpanelTracker(rawToken: string | undefined) {
  const token = (rawToken || '').trim();
  let clientPromise: Promise<{
    client: Mixpanel;
    clearQueues: () => Promise<unknown>;
    appProperties: MixpanelEventProperties;
  }> | null = null;

  const isConfigured = () => token.length > 0;

  const createClient = async () => {
    const [
      { Mixpanel: MixpanelClient },
      { getVersion },
      { MixpanelNetwork },
      { MixpanelQueueManager },
      { MixpanelType },
    ] = await Promise.all([
      import('mixpanel-react-native'),
      import('react-native-device-info'),
      import('mixpanel-react-native/javascript/mixpanel-network'),
      import('mixpanel-react-native/javascript/mixpanel-queue'),
      import('mixpanel-react-native/javascript/mixpanel-constants'),
    ]);
    // Before the client exists: its constructor starts the upload loop.
    gateMixpanelUploadsOnConsent(MixpanelNetwork);
    // JavaScript mode (useNative: false): no native Mixpanel SDK is linked,
    // and automatic events stay off so only events sent through track() go.
    const client = new MixpanelClient(
      token,
      false,
      false,
      createMixpanelStorageAdapter(getMixpanelStorage()),
    );
    await client.init(false, {}, MIXPANEL_SERVER_URL);
    // Sent with each event instead of as SDK super properties, which reset()
    // clears when the user opts out.
    const appProperties = {
      app_version: getVersion(),
      app_env: APP_RUNTIME_ENV,
      build_channel: BUILD_CHANNEL,
    };
    const clearQueues = () =>
      Promise.all(
        Object.values(MixpanelType).map(type =>
          MixpanelQueueManager.clearQueue(token, type),
        ),
      );
    return { client, clearQueues, appProperties };
  };

  const getClient = () => {
    if (!clientPromise) {
      clientPromise = createClient().catch(error => {
        clientPromise = null;
        throw error;
      });
    }
    return clientPromise;
  };

  /**
   * Sends one event when a project token is configured and the user allows
   * behavior tracking. The SDK loads on the first allowed event.
   */
  const track = (event: string, properties: MixpanelEventProperties = {}) => {
    if (!isConfigured() || !canTrackUserBehavior()) {
      return;
    }

    // The language Rabby shows, a code from src/assets/locales/index.json,
    // read when the event fires rather than once the SDK loads. i18next holds
    // the saved setting from the bootstrapI18nReady launch task on. Not
    // getAppLanguage(): @/hooks/lang is a launch-task module that migrates
    // storage when it loads.
    const appLanguage = i18n.language;

    getClient()
      .then(({ client, appProperties }) => {
        // The user may opt out while the SDK loads.
        if (canTrackUserBehavior()) {
          client.track(event, {
            ...properties,
            ...appProperties,
            app_language: appLanguage,
          });
        }
      })
      .catch(reportMixpanelError);
  };

  /**
   * Called whenever the tracking opt-out preference is applied. Opting out
   * discards every queued event and gives the install a new anonymous ID, so
   * opting back in never links to the old one. Uploads check consent too
   * (gateMixpanelUploadsOnConsent), so nothing queued before the opt-out
   * leaves the device while this runs. The SDK's own opt-out flag is not
   * used: in JavaScript mode it does not clear the queue, and it stops the
   * upload loop until the next launch, so events after opting back in would
   * never upload.
   */
  const syncWithOptOut = async () => {
    if (!isConfigured() || canTrackUserBehavior()) {
      return;
    }

    try {
      // A client that failed to load holds nothing in memory; clear storage.
      const loaded = clientPromise && (await clientPromise.catch(() => null));
      if (loaded) {
        await loaded.clearQueues();
        loaded.client.reset();
        return;
      }
      getMixpanelStorage().clearAll();
    } catch (error) {
      reportMixpanelError(error);
    }
  };

  return { isConfigured, track, syncWithOptOut };
}

export const mixpanel = createMixpanelTracker(RABBY_MOBILE_MIXPANEL_TOKEN);

export const syncMixpanelWithOptOut = mixpanel.syncWithOptOut;
