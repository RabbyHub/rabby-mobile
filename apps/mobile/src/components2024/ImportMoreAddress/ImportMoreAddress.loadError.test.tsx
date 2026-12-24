import React from 'react';
import { TouchableOpacity } from 'react-native';
import { act, render, waitFor } from '@testing-library/react-native';
import { LedgerKeyring } from '@rabby-wallet/eth-keyring-ledger';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { keccak256 } from 'ethereumjs-util';

/**
 * Runs the real list, the real Ledger API with its queue, the real Ledger
 * keyring and the real error mapping. Only the device is simulated. Trezor and
 * OneKey reads are simulated at their API.
 */
let mockKeyring: LedgerKeyring;
let mockListProps: any;
let mockSheetProps: any;
const mockToastShow = jest.fn();
const mockRemoveModal = jest.fn();
let mockDeriveAddresses: (start: number) => Promise<unknown>;
const mockHardwareApi = {
  getAddresses: (start: number) => mockDeriveAddresses(start),
  getCurrentAccounts: async () => [],
  getMaxAccountLimit: () => undefined,
};

jest.mock(
  'p-queue/dist',
  () => ({ default: jest.requireActual('p-queue').default }),
  { virtual: true },
);
jest.mock('@/components2024/Toast', () => ({
  toast: { show: (message: string) => mockToastShow(message) },
}));
jest.mock('@/core/apis/keyring', () => ({
  getKeyring: async () => mockKeyring,
}));
jest.mock('@/core/serviceApi/keyring', () => ({ keyringServiceApi: {} }));
jest.mock('@/core/serviceApi/preference', () => ({ preferenceServiceApi: {} }));
jest.mock('@/utils/ledger', () => ({ bindLedgerEvents: jest.fn() }));
jest.mock('@/utils/bluetoothPermissions', () => ({
  UpdateFirmwareAlert: jest.fn(),
}));
jest.mock('@ledgerhq/react-native-hw-transport-ble', () => ({
  __esModule: true,
  default: { disconnectDevice: jest.fn() },
}));
jest.mock('i18next', () => {
  const t = (key: string) => key;
  return { __esModule: true, default: { t }, t };
});
jest.mock('react-i18next', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});
jest.mock('@/core/apis', () => ({
  apiLedger: jest.requireActual('@/core/apis/ledger'),
  get apiTrezor() {
    return mockHardwareApi;
  },
  get apiOneKey() {
    return mockHardwareApi;
  },
  get apiKeystone() {
    return mockHardwareApi;
  },
}));
jest.mock('@/core/apis/mnemonic', () => ({}));
jest.mock('@/core/utils/secretVault', () => ({}));
jest.mock('@/utils/walletUnlock', () => ({}));
jest.mock('@/utils/navigation', () => ({ replace: jest.fn() }));
jest.mock('@/hooks/navigation', () => ({}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));
jest.mock('@/constant/layout', () => ({ RootNames: {} }));
jest.mock('@/hooks/account', () => {
  const accounts: unknown[] = [];
  return { useAccounts: () => ({ accounts }) };
});
jest.mock('@/components/Typography', () => ({ Text: 'Text' }));
jest.mock('@/assets2024/icons/common/setting-cc.svg', () => 'SettingSVG');
jest.mock('@/components/HDSetting/util', () => ({
  getAccountBalance: async () => 0,
}));
jest.mock('@/components/HDSetting/MainContainer', () => ({
  settingAtom: jest
    .requireActual('jotai')
    .atom({ hdPath: 'LedgerLive', startNumber: 1 }),
}));
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({
  createGlobalBottomSheetModal2024: () => 'setting-modal',
  removeGlobalBottomSheetModal2024: (id: string) => mockRemoveModal(id),
}));
jest.mock('@/components2024/GlobalBottomSheetModal/types', () => ({
  MODAL_NAMES: {},
}));
jest.mock('./AccountListView', () => ({
  AccountListView: (props: unknown) => {
    mockListProps = props;
    return null;
  },
}));
jest.mock('./LoadFailedSheet', () => ({
  LoadFailedSheet: (props: unknown) => {
    mockSheetProps = props;
    return null;
  },
}));
jest.mock('./LoadingSkeleton', () => ({ LoadingSkeleton: () => null }));
jest.mock('../Button', () => ({ Button: () => null }));

const { ImportMoreAddress } =
  require('./ImportMoreAddress') as typeof import('./ImportMoreAddress');

// Same name and message as the errors thrown by @ledgerhq/errors
const lockedError = () =>
  Object.assign(new Error('Ledger device: Locked device (0x5515)'), {
    name: 'LockedDeviceError',
  });
const disconnectedError = () =>
  Object.assign(new Error('DisconnectedDevice'), {
    name: 'DisconnectedDevice',
  });
let deviceError: () => Error = lockedError;
let locked = false;
let lockAfterReads = Infinity;
let lockedReads = 0;
// A locked Ledger may also leave a read without any answer
let silent = false;

function createLedger() {
  const keyring = new LedgerKeyring({
    getTransport: async () => ({}),
    transportType: 'ble',
  });
  keyring.makeApp = async () => {
    keyring.app = {
      getAddress: async (path: string) => {
        await new Promise(resolve => setTimeout(resolve, 1));
        if (lockAfterReads-- <= 0) {
          locked = true;
        }
        if (silent) {
          await new Promise(() => {});
        }
        if (locked) {
          lockedReads++;
          throw deviceError();
        }
        const address = `0x${keccak256(Buffer.from(path))
          .toString('hex')
          .slice(0, 40)}`;
        return { address, publicKey: `pub:${path}` };
      },
    } as unknown as LedgerKeyring['app'];
  };
  return keyring;
}

const sleep = (ms: number) =>
  act(() => new Promise<void>(resolve => setTimeout(resolve, ms)));
const listedIndexes = () =>
  (mockListProps?.accounts ?? []).map((a: { index: number }) => a.index);

const failureShown = () =>
  waitFor(() => expect(mockSheetProps.visible).toBe(true));
const answer = (shouldRetry: boolean) =>
  act(async () => mockSheetProps.onClosed(shouldRetry));
const expectNoGaps = () => {
  const indexes = listedIndexes();
  expect(indexes).toEqual(indexes.map((_: number, i: number) => i + 1));
};

describe('ImportMoreAddress when reading addresses fails', () => {
  const originalDev = (global as any).__DEV__;
  const onCancel = jest.fn();
  let view: ReturnType<typeof render>;

  beforeAll(async () => {
    global.requestIdleCallback = ((cb: () => void) =>
      setTimeout(cb, 0)) as unknown as typeof requestIdleCallback;
    // core/apis/ledger creates its queue in a timer
    await new Promise(resolve => setTimeout(resolve, 0));
  });

  beforeEach(() => {
    // The published app
    (global as any).__DEV__ = false;
    jest.spyOn(console, 'error').mockImplementation(() => {});
    onCancel.mockReset();
    mockToastShow.mockReset();
    mockRemoveModal.mockReset();
    mockListProps = undefined;
    mockSheetProps = undefined;
    deviceError = lockedError;
    locked = false;
    lockAfterReads = Infinity;
    lockedReads = 0;
    silent = false;
    mockKeyring = createLedger();
    // The header list of imported addresses is not under test
    mockKeyring.getCurrentAccounts = async () => [];
  });

  afterEach(() => {
    view?.unmount();
    jest.useRealTimers();
    (global as any).__DEV__ = originalDev;
    jest.restoreAllMocks();
  });

  const open = (type = KEYRING_TYPE.LedgerKeyring) => {
    view = render(
      <ImportMoreAddress
        params={{ type, brandName: type }}
        onCancel={onCancel}
      />,
    );
  };

  it.each([
    ['locked', lockedError],
    ['disconnected', disconnectedError],
  ])('asks to unlock a %s Ledger once and then waits', async (_, error) => {
    deviceError = error;
    locked = true;
    open();
    await failureShown();
    await sleep(2500);

    expect(mockSheetProps.brand).toBe('Ledger');
    expect(mockSheetProps.reason).toBe(
      'page.newAddress.ledger.error.lockedOrNoEthApp',
    );
    expect(lockedReads).toBe(1);
    expect(mockToastShow).not.toHaveBeenCalled();
  });

  it('asks again when the retry fails too', async () => {
    locked = true;
    open();
    await failureShown();
    await answer(true);
    await waitFor(() => expect(lockedReads).toBe(2));

    await failureShown();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('asks again when a Ledger that is still locked gives no answer', async () => {
    locked = true;
    open();
    await failureShown();
    jest.useFakeTimers();
    silent = true;
    await answer(true);
    expect(mockSheetProps.visible).toBe(false);
    await act(() => jest.advanceTimersByTimeAsync(13_000));
    expect(mockSheetProps.visible).toBe(true);
    expect(mockSheetProps.reason).toBe(
      'page.newAddress.ledger.error.lockedOrNoEthApp',
    );

    silent = false;
    locked = false;
    await answer(true);
    await act(() => jest.advanceTimersByTimeAsync(1_000));
    expect(listedIndexes().length).toBeGreaterThan(3);
    expectNoGaps();
  });

  it('continues without repeating rows after a retry', async () => {
    lockAfterReads = 6;
    open();
    await failureShown();
    const loadedRows = listedIndexes().length;
    expect(loadedRows).toBeGreaterThan(0);
    lockAfterReads = Infinity;
    locked = false;
    await answer(true);
    await waitFor(() =>
      expect(listedIndexes().length).toBeGreaterThan(loadedRows + 3),
    );

    expect(mockSheetProps.visible).toBe(false);
    expectNoGaps();
  });

  it('keeps the loaded rows after a cancel', async () => {
    lockAfterReads = 6;
    open();
    await failureShown();
    const loadedRows = listedIndexes().length;
    await answer(false);
    await sleep(100);

    expect(onCancel).not.toHaveBeenCalled();
    expect(mockSheetProps.visible).toBe(false);
    expect(mockListProps.loading).toBe(false);
    expect(listedIndexes()).toHaveLength(loadedRows);
    expect(lockedReads).toBe(1);
  });

  it('closes the page after a cancel when nothing was loaded', async () => {
    locked = true;
    open();
    await failureShown();
    await answer(false);

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(mockRemoveModal).not.toHaveBeenCalled();
  });

  it('closes the HD path settings together with the page', async () => {
    locked = true;
    open();
    await act(async () => {
      view.UNSAFE_getAllByType(TouchableOpacity)[0].props.onPress();
    });
    await failureShown();
    await answer(false);

    expect(mockRemoveModal).toHaveBeenCalledWith('setting-modal');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it.each([
    [KEYRING_TYPE.TrezorKeyring, 'Trezor'],
    [KEYRING_TYPE.OneKeyKeyring, 'OneKey'],
  ])('does not prompt the user of %s again unasked', async (type, brand) => {
    const derive = jest.fn(async () => {
      throw new Error('Cancelled');
    });
    mockDeriveAddresses = derive;
    open(type);
    await failureShown();
    await sleep(2500);

    expect(mockSheetProps.brand).toBe(brand);
    expect(mockSheetProps.reason).toBe('Cancelled');
    expect(derive).toHaveBeenCalledTimes(1);

    await answer(true);
    await waitFor(() => expect(derive).toHaveBeenCalledTimes(2));
    await failureShown();
  });

  it('retries other wallets by itself with the error on the page', async () => {
    let failed = false;
    mockDeriveAddresses = async start => {
      if (start === 2 && !failed) {
        failed = true;
        throw new Error('Cancelled');
      }
      return [
        { address: `0x${String(start).padStart(40, '0')}`, index: start + 1 },
      ];
    };
    open(KEYRING_TYPE.KeystoneKeyring);
    await waitFor(() => view.getByText('page.newAddress.ledger.error.unknown'));
    expect(mockSheetProps.visible).toBe(false);
    await waitFor(() => expect(listedIndexes().length).toBeGreaterThan(5), {
      timeout: 4000,
    });

    expect(!!view.queryByText('page.newAddress.ledger.error.unknown')).toBe(
      false,
    );
    expectNoGaps();
  });
});
