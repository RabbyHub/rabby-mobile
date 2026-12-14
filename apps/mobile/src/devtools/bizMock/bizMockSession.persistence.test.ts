jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('@rabby-wallet/react-native-fs', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      DocumentDirectoryPath: '/docs',
      ExternalDirectoryPath: '/ext',
      readFile: jest.fn(async (path: string) => {
        if (!store.has(path)) {
          throw new Error('ENOENT');
        }
        return store.get(path)!;
      }),
      writeFile: jest.fn(async (path: string, data: string) => {
        store.set(path, data);
      }),
      mkdir: jest.fn(async () => {}),
      __store: store,
    },
  };
});

import RNFS from '@rabby-wallet/react-native-fs';

import {
  resetBizMockNonceStoreForTests,
  validateBizMockLinkCapability,
} from './bizMockSession';

const store = (RNFS as unknown as { __store: Map<string, string> }).__store;
const sessionPath = '/docs/biz-mock/session.json';
const session = {
  schemaVersion: 1,
  token: 't'.repeat(32),
  expiresAt: Date.now() + 60_000,
};
const link = `rabbymock-regression://go.rabby.io/mobile-mock/?_cmd=state.dump&cap=${session.token}&nonce=nonce-1`;

describe('biz-mock capability persistence', () => {
  beforeEach(() => {
    store.clear();
    store.set(sessionPath, JSON.stringify(session));
    resetBizMockNonceStoreForTests();
    jest.clearAllMocks();
  });

  it('rejects a replay after an app restart, with the session still valid', async () => {
    expect(await validateBizMockLinkCapability(link)).toEqual({ ok: true });

    // Restart: in-memory state gone, the sandbox file remains.
    resetBizMockNonceStoreForTests();

    expect(await validateBizMockLinkCapability(link)).toEqual({
      ok: false,
      reason: 'replayed-nonce',
    });
  });

  it('fails closed when the replay store cannot be written', async () => {
    (RNFS.writeFile as jest.Mock).mockRejectedValueOnce(new Error('disk full'));

    expect(await validateBizMockLinkCapability(link)).toEqual({
      ok: false,
      reason: 'nonce-store-unavailable',
    });
  });
});
