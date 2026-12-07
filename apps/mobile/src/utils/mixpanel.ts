import { RABBY_MOBILE_MIXPANEL_TOKEN } from '@env';
import type { Mixpanel } from 'mixpanel-react-native';
import { MMKV } from 'react-native-mmkv';

import { APP_RUNTIME_ENV, BUILD_CHANNEL } from '@/constant/env';
import { MMKV_FILE_NAMES } from '@/core/storage/mmkvConstants';
import type { PreExecScope } from '@/utils/preExecScope';
import { canTrackUserBehavior } from '@/utils/trackingOptOut';

/**
 * The tracking plan. Event and property names are fixed here so that no call
 * site can build one at runtime. Events carry no wallet address, transaction
 * hash, amount or dapp origin; the user stays an anonymous per-install ID.
 */
export type MixpanelEventProperties = {
  /** A navigation route became the current route. */
  screen_viewed: {
    screen_name: string;
  };
  /** The import success screen opened for newly created or imported addresses. */
  wallet_added: {
    wallet_type: string;
    address_count: number;
  };
  /** A signed transaction was broadcast, or handed to Rabby's push service. */
  transaction_submitted: {
    source: 'rabby' | 'dapp';
    /** The built-in feature that sent it; dapp transactions have none. */
    feature?: PreExecScope;
    chain_id: number;
    wallet_type: string;
    gas_payment: 'native' | 'gas_account' | 'gasless';
    kind: 'new' | 'speed_up' | 'cancel';
  };
};

export type MixpanelEventName = keyof MixpanelEventProperties;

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
    // and automatic events stay off so only the events above are sent.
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
  const track = <E extends MixpanelEventName>(
    event: E,
    properties: MixpanelEventProperties[E],
  ) => {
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

const mixpanelTracker = createMixpanelTracker(RABBY_MOBILE_MIXPANEL_TOKEN);

export const isMixpanelConfigured = mixpanelTracker.isConfigured;
export const trackMixpanelEvent = mixpanelTracker.track;
export const syncMixpanelWithOptOut = mixpanelTracker.syncWithOptOut;
