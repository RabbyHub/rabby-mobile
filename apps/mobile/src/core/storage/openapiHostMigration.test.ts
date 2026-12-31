import type { StorageAdapater } from '@rabby-wallet/persist-store';

import { INITIAL_OPENAPI_URL } from '@/constant';
import {
  LEGACY_OPENAPI_HOST,
  migrateLegacyOpenApiHost,
} from './openapiHostMigration';
import { OpenApiStore } from './openapiStore';
import { APP_STORE_NAMES } from './storeConstant';

function makeMemoryAdapter(initial: Record<string, unknown> = {}) {
  const values = new Map<string, unknown>(Object.entries(initial));
  const adapter: StorageAdapater = {
    getItem: key => (values.get(String(key)) ?? null) as never,
    setItem: (key, value) => {
      values.set(String(key), value);
    },
    removeItem: key => {
      values.delete(String(key));
    },
    clearAll: () => {
      values.clear();
    },
  };
  return { adapter, values };
}

function existingStore(host: string, apiKey = 'existing-key') {
  const { adapter } = makeMemoryAdapter({
    [APP_STORE_NAMES.openapi]: {
      api: { host },
      apiKey,
      apiTime: 1_700_000_000,
    },
  });
  return new OpenApiStore({ storageAdapter: adapter });
}

describe('openapi host migration', () => {
  it('rewrites the retired default host on an existing store', () => {
    const store = existingStore(LEGACY_OPENAPI_HOST);

    expect(migrateLegacyOpenApiHost(store)).toBe(true);
    expect(store.host).toBe(INITIAL_OPENAPI_URL);
    // Credentials are not touched by the migration.
    expect(store.apiKey).toBe('existing-key');
    expect(store.apiTime).toBe(1_700_000_000);
  });

  it('keeps a custom backend host untouched', () => {
    const custom = 'https://openapi.example.test';
    const store = existingStore(custom);

    expect(migrateLegacyOpenApiHost(store)).toBe(false);
    expect(store.host).toBe(custom);
    expect(store.apiKey).toBe('existing-key');
  });

  it('does not rewrite a host that merely shares the legacy prefix', () => {
    const nearMiss = `${LEGACY_OPENAPI_HOST}.example.test`;
    const store = existingStore(nearMiss);

    expect(migrateLegacyOpenApiHost(store)).toBe(false);
    expect(store.host).toBe(nearMiss);
  });
});

describe('notification host at startup', () => {
  it.each([
    ['https://api.rabby.io', 'https://alpha.rabby.io', 'https://api.rabby.io'],
    [
      'https://alpha.rabby.io',
      'https://api.rabby.io',
      'https://alpha.rabby.io',
    ],
    [
      'https://custom.example',
      'https://alpha.rabby.io',
      'https://api.rabby.io',
    ],
  ])(
    'resolves the saved main host %s instead of retaining the previous notification host',
    (main, previous, expected) => {
      const { adapter } = makeMemoryAdapter({
        [APP_STORE_NAMES.openapi]: {
          api: { host: main },
          apiKey: 'existing-key',
          apiTime: 1,
        },
        [APP_STORE_NAMES.notificationOpenapi]: { api: { host: previous } },
      });
      jest.isolateModules(() => {
        jest.doMock('./mmkv', () => ({ appStorage: adapter }));
        const { openApiStore, notificationOpenApiStore } =
          require('./openapiStore') as typeof import('./openapiStore');
        expect(openApiStore.host).toBe(main);
        expect(notificationOpenApiStore.host).toBe(expected);
        expect(notificationOpenApiStore.apiKey).toBe('existing-key');
      });
    },
  );
});
