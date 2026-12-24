import { LedgerKeyring } from '@rabby-wallet/eth-keyring-ledger';
import { LedgerHDPathType } from '@rabby-wallet/eth-keyring-ledger/dist/utils';

/** Runs the real API, queue and keyring. Only the device is simulated. */
let mockKeyring: LedgerKeyring;
const mockDisconnect = jest.fn();

jest.mock(
  'p-queue/dist',
  () => ({ default: jest.requireActual('p-queue').default }),
  { virtual: true },
);
jest.mock('./keyring', () => ({ getKeyring: async () => mockKeyring }));
jest.mock('@/core/serviceApi/keyring', () => ({ keyringServiceApi: {} }));
jest.mock('@/core/serviceApi/preference', () => ({ preferenceServiceApi: {} }));
jest.mock('@/utils/ledger', () => ({ bindLedgerEvents: jest.fn() }));
jest.mock('@/utils/bluetoothPermissions', () => ({
  UpdateFirmwareAlert: jest.fn(),
}));
jest.mock('@ledgerhq/react-native-hw-transport-ble', () => ({
  __esModule: true,
  default: { disconnectDevice: async (id: string) => mockDisconnect(id) },
}));
jest.mock('i18next', () => ({ t: (key: string) => key }));

const ledger = require('./ledger') as typeof import('./ledger');

// A read is a path, a connection is 'connect'
let silentAt: string | undefined;
let failAt: string | undefined;
let requests: string[] = [];
let dropConnection: (() => void) | undefined;

async function request(name: string) {
  requests.push(name);
  if (name === failAt) {
    throw new Error('device error');
  }
  if (name === silentAt) {
    await new Promise((_, reject) => {
      dropConnection = () => reject(new Error('disconnected'));
    });
  }
}

const noAnswer = expect.objectContaining({ name: 'DisconnectedDevice' });
const settle = <T>(promise: Promise<T>) =>
  promise.then(
    value => ({ value }),
    error => ({ error }),
  );

describe('Ledger reads', () => {
  beforeAll(async () => {
    // The queue is created in a timer
    await new Promise(resolve => setTimeout(resolve, 0));
  });

  beforeEach(() => {
    jest.useFakeTimers();
    silentAt = undefined;
    failAt = undefined;
    requests = [];
    dropConnection = undefined;
    mockDisconnect.mockReset();
    mockDisconnect.mockImplementation(() => dropConnection?.());
    mockKeyring = new LedgerKeyring({ transportType: 'ble' });
    mockKeyring.setDeviceId('ledger-id');
    mockKeyring.setHDPathType(LedgerHDPathType.LedgerLive);
    mockKeyring.makeApp = async () => {
      if (silentAt === 'connect') {
        await request('connect');
      }
      mockKeyring.app = {
        getAddress: async (path: string) => {
          await request(path.replace('m/', ''));
          return { address: `address:${path}`, publicKey: `key:${path}` };
        },
      } as unknown as LedgerKeyring['app'];
    };
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each(['connect', "44'/60'/0'/0/0"])(
    'gives up when %s gets no answer and reads again afterwards',
    async silent => {
      silentAt = silent;
      const read = settle(ledger.getAddresses(0, 1));
      await jest.advanceTimersByTimeAsync(10_000);
      expect(mockDisconnect).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(2_000);

      expect(await read).toEqual({ error: noAnswer });
      expect(mockDisconnect).toHaveBeenCalledWith('ledger-id');

      silentAt = undefined;
      await expect(ledger.getAddresses(0, 1)).resolves.toHaveLength(1);
    },
  );

  it('reads again even when disconnecting ends nothing', async () => {
    mockDisconnect.mockImplementation(() => {
      throw new Error('not connected');
    });
    silentAt = 'connect';
    const read = settle(ledger.getAddresses(0, 1));
    await jest.advanceTimersByTimeAsync(13_000);
    expect(await read).toEqual({ error: noAnswer });

    silentAt = undefined;
    await expect(ledger.getAddresses(0, 1)).resolves.toHaveLength(1);
  });

  it('does not wait again for the reads queued behind', async () => {
    silentAt = 'connect';
    const reads = [
      settle(ledger.getAddresses(0, 1)),
      settle(ledger.getAddresses(1, 2)),
      settle(ledger.getCurrentAccounts()),
    ];
    await jest.advanceTimersByTimeAsync(12_000);

    expect(await Promise.all(reads)).toEqual([
      { error: noAnswer },
      { error: noAnswer },
      { error: noAnswer },
    ]);
    expect(requests).toEqual(['connect']);
  });

  it('switches the HD path ahead of the next read', async () => {
    const switched = ledger.setCurrentUsedHDPathType(LedgerHDPathType.BIP44);
    const read = ledger.getAddresses(1, 2);
    await jest.runAllTimersAsync();

    await switched;
    expect(await read).toEqual([
      expect.objectContaining({ address: "address:44'/60'/0'/0/1" }),
    ]);
  });

  it('switches the HD path although the Ledger gives no answer', async () => {
    silentAt = 'connect';
    const switched = settle(
      ledger.setCurrentUsedHDPathType(LedgerHDPathType.BIP44),
    );
    await jest.advanceTimersByTimeAsync(12_000);

    expect(await switched).toEqual({ error: noAnswer });
    expect(mockKeyring.hdPath).toBe("m/44'/60'/0'/0");
  });

  it('keeps the HD path when the accounts of each path fail to load', async () => {
    failAt = "44'/60'/0'/0/1"; // BIP44, second address
    const loaded = settle(ledger.getInitialAccounts());
    await jest.runAllTimersAsync();

    expect(await loaded).toEqual({ error: new Error('device error') });
    expect(mockKeyring.hdPath).toBe("m/44'/60'/0'/0/0");
  });
});
