import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';
import { LedgerKeyring } from '@rabby-wallet/eth-keyring-ledger';
import { KEYRING_CLASS, KEYRING_TYPE } from '@rabby-wallet/keyring-utils';
import { keccak256 } from 'ethereumjs-util';

/**
 * Runs the real list, the real Ledger API with its queue, the real Ledger
 * keyring and the real error mapping. Only the device is simulated.
 */
let mockKeyring: LedgerKeyring;
let mockListProps: any;
const mockToastShow = jest.fn();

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
jest.mock('@/components2024/GlobalBottomSheetModal', () => ({}));
jest.mock('@/components2024/GlobalBottomSheetModal/types', () => ({
  MODAL_NAMES: {},
}));
jest.mock('./AccountListView', () => ({
  AccountListView: (props: unknown) => {
    mockListProps = props;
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
const UNLOCK_HINT = 'page.newAddress.ledger.error.lockedOrNoEthApp';

describe('ImportMoreAddress when the Ledger locks itself', () => {
  const originalDev = (global as any).__DEV__;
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
    mockToastShow.mockReset();
    mockListProps = undefined;
    deviceError = lockedError;
    locked = false;
    lockAfterReads = Infinity;
    lockedReads = 0;
    mockKeyring = createLedger();
    // The header list of imported addresses is not under test
    mockKeyring.getCurrentAccounts = async () => [];
  });

  afterEach(() => {
    view?.unmount();
    (global as any).__DEV__ = originalDev;
    jest.restoreAllMocks();
  });

  const open = () => {
    view = render(
      <ImportMoreAddress
        params={{
          type: KEYRING_TYPE.LedgerKeyring,
          brandName: KEYRING_CLASS.HARDWARE.LEDGER,
        }}
        onCancel={() => {}}
      />,
    );
  };

  it.each([
    ['locked', lockedError],
    ['disconnected', disconnectedError],
  ])('keeps the unlock hint on the page while %s', async (_, error) => {
    deviceError = error;
    locked = true;
    open();
    await waitFor(() => view.getByText(UNLOCK_HINT));
    // Long enough for a retry to fail again
    await sleep(2500);

    expect(lockedReads).toBeGreaterThan(1);
    view.getByText(UNLOCK_HINT);
    expect(mockToastShow).not.toHaveBeenCalled();
  });

  it('does not hammer the locked device', async () => {
    locked = true;
    open();
    await sleep(1000);

    expect(lockedReads).toBe(1);
  });

  it('continues by itself, without repeating rows, once unlocked', async () => {
    lockAfterReads = 6;
    open();
    await waitFor(() => expect(lockedReads).toBeGreaterThan(0));
    await waitFor(() => view.getByText(UNLOCK_HINT));
    lockAfterReads = Infinity;
    locked = false;
    await waitFor(() => expect(listedIndexes().length).toBeGreaterThan(10), {
      timeout: 5000,
    });

    expect(view.queryByText(UNLOCK_HINT)).toBeNull();
    const indexes = listedIndexes();
    expect(indexes).toEqual(indexes.map((_: number, i: number) => i + 1));
  }, 10000);

  it('stops asking the device after the page is closed', async () => {
    locked = true;
    open();
    await waitFor(() => expect(lockedReads).toBeGreaterThan(0));
    view.unmount();
    await sleep(100);
    const readsAfterClose = lockedReads;
    await sleep(2500);

    expect(lockedReads).toBe(readsAfterClose);
  }, 10000);
});
