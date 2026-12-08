import { RABBY_MOBILE_MIXPANEL_TOKEN } from '@env';
import type { Mixpanel } from 'mixpanel-react-native';
import { MMKV } from 'react-native-mmkv';

import { APP_RUNTIME_ENV, BUILD_CHANNEL } from '@/constant/env';
import { MMKV_FILE_NAMES } from '@/core/storage/mmkvConstants';
import { canTrackUserBehavior } from '@/utils/trackingOptOut';

// The Mixpanel SDK client. Call sites use track() from '@/utils/analytics', which
// checks event names and properties and redacts addresses before they get
// here.

export type MixpanelEventProperties = Record<
  string,
  string | number | boolean | undefined
>;

/** The project's data residency is US. Another region needs its own host. */
export const MIXPANEL_SERVER_URL = 'https://api.mixpanel.com';

let mixpanelStorage: MMKV | null = null;
function getMixpanelStorage() {
  if (!mixpanelStorage) {
    mixpanelStorage = new MMKV({ id: MMKV_FILE_NAMES.MIXPANEL });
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
      storage.delete(key);
    },
  };
}

function reportMixpanelError(error: unknown) {
  if (__DEV__) {
    console.error('[mixpanel]', error);
  }
}

export function createMixpanelTracker(rawToken: string | undefined) {
  const token = (rawToken || '').trim();
  let clientPromise: Promise<Mixpanel> | null = null;

  const isConfigured = () => token.length > 0;

  const createClient = async () => {
    const [{ Mixpanel: MixpanelClient }, { getVersion }] = await Promise.all([
      import('mixpanel-react-native'),
      import('react-native-device-info'),
    ]);
    // JavaScript mode (useNative: false): no native Mixpanel SDK is linked,
    // and automatic events stay off so only events sent through track() go.
    const client = new MixpanelClient(
      token,
      false,
      false,
      createMixpanelStorageAdapter(getMixpanelStorage()),
    );
    await client.init(
      false,
      {
        app_version: getVersion(),
        app_env: APP_RUNTIME_ENV,
        build_channel: BUILD_CHANNEL,
      },
      MIXPANEL_SERVER_URL,
    );
    return client;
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

    getClient()
      .then(client => {
        // The user may opt out while the SDK loads.
        if (canTrackUserBehavior()) {
          client.track(event, properties);
        }
      })
      .catch(reportMixpanelError);
  };

  /**
   * Called whenever the tracking opt-out preference is applied. Opting out
   * gives the install a new anonymous ID, so opting back in never links to
   * the old one; events queued before the opt-out still upload. The SDK's own
   * opt-out flag is not used: in JavaScript mode it stops the upload loop
   * until the next launch, so events after opting back in would only queue.
   */
  const syncWithOptOut = async () => {
    if (!isConfigured() || canTrackUserBehavior()) {
      return;
    }

    try {
      if (clientPromise) {
        (await clientPromise).reset();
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
