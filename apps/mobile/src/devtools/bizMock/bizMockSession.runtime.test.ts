jest.mock('@rabby-wallet/react-native-fs', () => ({
  __esModule: true,
  default: {
    DocumentDirectoryPath: '/docs',
    ExternalDirectoryPath: '/ext',
    readFile: jest.fn(),
    writeFile: jest.fn(async () => undefined),
    mkdir: jest.fn(async () => undefined),
  },
}));

import RNFS from '@rabby-wallet/react-native-fs';

import {
  resetBizMockNonceStoreForTests,
  validateBizMockLinkCapability,
} from './bizMockSession';

const token = 'b'.repeat(32);
const mockReadFile = RNFS.readFile as jest.Mock;

function link(nonce: string) {
  const url = new URL(
    'rabbymock-debug://go.rabby.io/mobile-mock/?_cmd=state.dump',
  );
  url.searchParams.set('cap', token);
  url.searchParams.set('nonce', nonce);
  return url.toString();
}

describe('biz-mock deeplink gate', () => {
  beforeEach(() => {
    mockReadFile.mockReset();
    resetBizMockNonceStoreForTests();
  });

  it('rejects an unarmed app', async () => {
    mockReadFile.mockRejectedValue(new Error('ENOENT'));
    await expect(
      validateBizMockLinkCapability(link('unarmed-nonce')),
    ).resolves.toEqual({ ok: false, reason: 'missing-session' });
  });

  it('rejects a replayed link after one accepted dispatch', async () => {
    mockReadFile.mockResolvedValue(
      JSON.stringify({
        schemaVersion: 1,
        token,
        expiresAt: Date.now() + 60_000,
      }),
    );
    const nonce = `replay-${Date.now()}-${Math.random()}`;

    await expect(validateBizMockLinkCapability(link(nonce))).resolves.toEqual({
      ok: true,
    });
    await expect(validateBizMockLinkCapability(link(nonce))).resolves.toEqual({
      ok: false,
      reason: 'replayed-nonce',
    });
  });
});
