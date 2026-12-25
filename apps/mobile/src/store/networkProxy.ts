import { isNonPublicProductionEnv } from '@/constant';
import RabbyNetworkProxy from '@/core/native/RabbyNetworkProxy';
import { zustandByMMKV } from '@/core/storage/mmkv';
import { zCreate } from '@/core/utils/reexports';

import {
  NETWORK_PROXY_STORAGE_KEY,
  createDefaultNetworkProxyConfig,
  normalizeStoredNetworkProxyConfig,
  serializeNetworkProxyConfig,
  validateNetworkProxyConfig,
  type NetworkProxyConfig,
} from './networkProxyConfig';

export type SaveNetworkProxyResult =
  | {
      ok: true;
      config: NetworkProxyConfig;
      applied: boolean;
      closedWebSockets: number;
    }
  | {
      ok: false;
      errors: string[];
    };

export type ApplyNetworkProxyNativeResult = {
  applied: boolean;
  closedWebSockets: number;
};

/**
 * Persisted under `@RabbyNetworkProxyConfig` in `mmkv.default`. Native startup
 * reads the exact same key and expects zustand's `{ state, version }` wrapper,
 * so keep `NETWORK_PROXY_STORAGE_KEY` and the config field names in sync with
 * the Android/iOS native readers.
 */
const persistedNetworkProxyStore = isNonPublicProductionEnv
  ? zustandByMMKV<NetworkProxyConfig>(
      NETWORK_PROXY_STORAGE_KEY,
      createDefaultNetworkProxyConfig(),
    )
  : null;
const memoryNetworkProxyStore = zCreate<NetworkProxyConfig>(() =>
  createDefaultNetworkProxyConfig(),
);

export const networkProxyStore = {
  getState: (): NetworkProxyConfig =>
    persistedNetworkProxyStore
      ? persistedNetworkProxyStore.getState()
      : memoryNetworkProxyStore.getState(),
  setConfig: (config: NetworkProxyConfig) => {
    if (persistedNetworkProxyStore) {
      persistedNetworkProxyStore.setState(config, true);
      return;
    }
    memoryNetworkProxyStore.setState(config, true);
  },
  subscribe: (listener: (state: NetworkProxyConfig) => void) => {
    if (persistedNetworkProxyStore) {
      return persistedNetworkProxyStore.subscribe(listener);
    }
    return memoryNetworkProxyStore.subscribe(listener);
  },
};

{
  const current = networkProxyStore.getState();
  const normalized = normalizeStoredNetworkProxyConfig(current);
  if (JSON.stringify(current) !== JSON.stringify(normalized)) {
    networkProxyStore.setConfig(normalized);
  }
}

export function getNetworkProxyConfig(): NetworkProxyConfig {
  return isNonPublicProductionEnv
    ? networkProxyStore.getState()
    : createDefaultNetworkProxyConfig();
}

async function applyNetworkProxyNative(
  config: NetworkProxyConfig,
): Promise<ApplyNetworkProxyNativeResult> {
  if (!isNonPublicProductionEnv) {
    return { applied: false, closedWebSockets: 0 };
  }

  try {
    const result = await RabbyNetworkProxy.applyConfig(
      serializeNetworkProxyConfig(config),
    );
    return {
      applied: Boolean(result?.applied),
      closedWebSockets: Math.max(0, Number(result?.closedWebSockets) || 0),
    };
  } catch (error) {
    console.warn('[NetworkProxy] Failed to apply native config:', error);
    return { applied: false, closedWebSockets: 0 };
  }
}

export async function saveNetworkProxyConfig(
  input: unknown,
): Promise<SaveNetworkProxyResult> {
  if (!isNonPublicProductionEnv) {
    return {
      ok: false,
      errors: [
        'Network proxy rules are only available in non-production builds.',
      ],
    };
  }

  const validation = validateNetworkProxyConfig(input);
  if (!validation.valid || !validation.config) {
    return { ok: false, errors: validation.errors };
  }

  const config = validation.config;
  networkProxyStore.setConfig(config);

  const result = await applyNetworkProxyNative(config);
  return {
    ok: true,
    config,
    applied: result.applied,
    closedWebSockets: result.closedWebSockets,
  };
}

/**
 * Re-read the persisted config from MMKV in native code. This is primarily a
 * debug/recovery hook; normal startup reads MMKV directly from native before
 * the first network request.
 */
export async function reloadNetworkProxyFromMMKV(): Promise<ApplyNetworkProxyNativeResult> {
  if (!isNonPublicProductionEnv) {
    return { applied: false, closedWebSockets: 0 };
  }

  try {
    const result = await RabbyNetworkProxy.reloadFromMMKV();
    return {
      applied: Boolean(result?.applied),
      closedWebSockets: Math.max(0, Number(result?.closedWebSockets) || 0),
    };
  } catch (error) {
    console.warn('[NetworkProxy] Failed to reload native config:', error);
    return { applied: false, closedWebSockets: 0 };
  }
}
