import React, { Profiler, StrictMode, Suspense, useLayoutEffect } from 'react';
import { act, render } from '@testing-library/react-native';
import { KEYRING_CLASS } from '@rabby-wallet/keyring-utils';
import type { SignerCtx } from '@/components2024/MiniSignV2/domain/ctx';
import { GlobalSignerPortal } from '@/components2024/MiniSignV2/components/GlobalSignerPortal';
import type { SignatureManager } from '@/components2024/MiniSignV2/state/SignatureManager';
import { registry } from '@/components2024/MiniSignV2/state/SignatureManagerRegistry';
import type { Account } from '@/core/startupServices/preference';
import { useMiniSigner } from './useSigner';

// The registry, SignatureManager, hook and portal are real. The signing service
// (network and keyring), hardware transports, storage and sheet UI are replaced.
jest.mock('@/components2024/MiniSignV2/services/SignatureService', () => ({
  signatureService: {
    fingerprint: (txs: unknown) => JSON.stringify(txs),
    prepare: jest.fn(() => new Promise(() => undefined)),
    openUI: jest.fn(),
    send: jest.fn(),
  },
}));
jest.mock('@/core/apis', () => ({ apiLedger: {}, apiOneKey: {} }));
jest.mock('@/hooks/ledger/useLedgerStatus', () => ({
  callConnectLedgerModal: jest.fn(),
  setLedgerStatus: jest.fn(),
}));
jest.mock('@/hooks/onekey/useOneKeyStatus', () => ({
  callConnectOneKeyModal: jest.fn(),
  setOneKeyStatus: jest.fn(),
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    removeSigningTx: jest.fn(() => Promise.resolve()),
  },
}));
jest.mock('@/utils/chain', () => ({ findChain: jest.fn() }));
jest.mock('@/utils/walletUnlock', () => ({
  ensureWalletUnlockedForAction: jest.fn(() => Promise.resolve(true)),
}));
jest.mock('@/components/Approval/components/SignTx/util', () => ({
  normalizeTxParams: () => ({}),
}));
jest.mock('./miniSignGasStore', () => {
  const store = {
    miniGasLevel: 'normal',
    setMiniGasLevel: jest.fn(),
    miniCustomPrice: {},
    setMiniCustomPrice: jest.fn(),
    fixedCustomGas: {},
    setFixedCustomGas: jest.fn(),
    reset: jest.fn(),
  };
  return {
    useMiniSignGasStoreOrigin: () => store,
    useMemoMiniSignGasStore: () => store,
  };
});
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {} }),
}));
jest.mock('@/utils/styles', () => ({ createGetStyles2024: () => () => ({}) }));
jest.mock('@/core/dimensions', () => ({
  getDimensionsSnapshot: () => ({ width: 400, height: 800 }),
}));
jest.mock(
  '@/components/Approval/components/MiniSignTx/MiniSignTxV2',
  () => () => null,
);
jest.mock('@/components/Approval/components/MiniSignTx/MiniWaiting', () => ({
  MiniWaiting: () => null,
}));
jest.mock('@gorhom/bottom-sheet', () => {
  const { View } = require('react-native');
  return { BottomSheetView: View };
});
jest.mock('@/components/customized/BottomSheet', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    AppBottomSheetModal: ReactLib.forwardRef(
      (
        { children }: React.PropsWithChildren,
        ref: React.Ref<{ present: () => void }>,
      ) => {
        const [presented, setPresented] = ReactLib.useState(false);
        ReactLib.useImperativeHandle(ref, () => ({
          present: () => setPresented(true),
        }));
        return presented ? <View testID="signer-sheet">{children}</View> : null;
      },
    ),
  };
});
jest.mock('@/components/AutoLockView', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: View };
});
jest.mock('@/components/Modal/TrackedModal', () => ({
  TrackedModal: () => null,
}));
jest.mock('@/components/Dialogs/BlockedAddressDialog', () => ({
  BlockedAddressDialog: () => null,
}));

const account = {
  type: KEYRING_CLASS.PRIVATE_KEY,
  address: '0x1',
} as unknown as Account;
const txs = [
  { chainId: 56, from: '0x1', to: '0x2' },
] as unknown as SignerCtx['txs'];

type Signer = ReturnType<typeof useMiniSigner>;

function Caller({
  onSigner,
  suspender,
  signOnMount,
}: {
  onSigner?: (signer: Signer) => void;
  suspender?: { promise: Promise<void>; done: boolean };
  /** Sign from a layout effect, which runs before the signer is registered. */
  signOnMount?: (signer: Signer) => void;
}) {
  const signer = useMiniSigner({ account });
  onSigner?.(signer);

  useLayoutEffect(() => {
    signOnMount?.(signer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (suspender && !suspender.done) {
    throw suspender.promise;
  }
  return null;
}

const createSuspender = () => {
  let release = () => undefined as void;
  const suspender = {
    done: false,
    promise: new Promise<void>(resolve => {
      release = () => {
        suspender.done = true;
        resolve();
      };
    }),
  };
  return { suspender, release: () => release() };
};

const App = ({ children }: React.PropsWithChildren) => (
  <>
    <Suspense fallback={null}>{children}</Suspense>
    <GlobalSignerPortal />
  </>
);

describe('useMiniSigner registration', () => {
  const listener = jest.fn();
  let unsubscribe: () => void;

  beforeEach(() => {
    listener.mockClear();
    unsubscribe = registry.subscribe(listener);
  });

  afterEach(() => {
    unsubscribe();
  });

  it('leaves the registry alone while Suspense discards its renders', async () => {
    const { suspender, release } = createSuspender();
    const seen = new Set<SignatureManager>();
    const onSigner = ({ instance }: Signer) => seen.add(instance);
    const app = () => (
      <App>
        <Caller suspender={suspender} onSigner={onSigner} />
      </App>
    );

    const screen = render(app());
    await act(async () => screen.rerender(app()));
    await act(async () => screen.rerender(app()));

    // Every discarded attempt built its own instance, and none got registered.
    expect(seen.size).toBeGreaterThan(1);
    expect(registry.getSnapshot()).toEqual([]);
    expect(listener).not.toHaveBeenCalled();

    let current: Signer | undefined;
    await act(async () => {
      release();
      screen.rerender(
        <App>
          <Caller
            suspender={suspender}
            onSigner={signer => {
              current = signer;
            }}
          />
        </App>,
      );
    });

    expect(registry.getSnapshot()).toEqual([current?.instance]);
    expect(listener).toHaveBeenCalledTimes(1);

    screen.unmount();
    expect(registry.getSnapshot()).toEqual([]);
  });

  it('shows the signing sheet when signing starts before registration', async () => {
    let registeredAtStart: number | undefined;
    const screen = render(
      <App>
        <Caller
          signOnMount={signer => {
            registeredAtStart = registry.getSnapshot().length;
            signer.instance
              .startUI({ txs, config: { account } })
              .catch(() => undefined);
          }}
        />
      </App>,
    );
    await act(async () => undefined);

    expect(registeredAtStart).toBe(0);
    expect(screen.getByTestId('signer-sheet')).toBeTruthy();
    screen.unmount();
  });

  it('registers the same instance again after a StrictMode remount', () => {
    let current: Signer | undefined;
    const screen = render(
      <StrictMode>
        <Caller
          onSigner={signer => {
            current = signer;
          }}
        />
      </StrictMode>,
    );

    expect(registry.getSnapshot()).toEqual([current?.instance]);

    screen.unmount();
    expect(registry.getSnapshot()).toEqual([]);
  });

  it('keeps signing while Suspense hides a mounted caller, and cancels it on unmount', async () => {
    let current: Signer | undefined;
    const onSigner = (signer: Signer) => {
      current = signer;
    };
    const screen = render(
      <App>
        <Caller onSigner={onSigner} />
      </App>,
    );
    const mounted = current!;
    const settled = jest.fn();
    await act(async () => {
      mounted.openUI({ txs }).then(settled, settled);
    });
    expect(screen.getByTestId('signer-sheet')).toBeTruthy();

    const { suspender } = createSuspender();
    await act(async () =>
      screen.rerender(
        <App>
          <Caller onSigner={onSigner} suspender={suspender} />
        </App>,
      ),
    );
    expect(registry.getSnapshot()).toEqual([mounted.instance]);
    expect(screen.getByTestId('signer-sheet')).toBeTruthy();
    expect(settled).not.toHaveBeenCalled();

    await act(async () => screen.unmount());
    expect(settled).toHaveBeenCalledWith('User cancelled');
    expect(registry.getSnapshot()).toEqual([]);
  });

  // Home mounts one caller per protocol position (DappActions).
  it('updates the portal once when many callers mount or unmount together', async () => {
    const onPortalRender = jest.fn();
    // As in the app, whatever mounts the callers does not re-render the portal.
    const portal = (
      <Profiler id="portal" onRender={onPortalRender}>
        <GlobalSignerPortal />
      </Profiler>
    );
    const app = (count: number) => (
      <>
        {Array.from({ length: count }, (_, index) => (
          <Caller key={index} />
        ))}
        {portal}
      </>
    );
    const screen = render(app(0));

    onPortalRender.mockClear();
    await act(async () => screen.rerender(app(20)));
    expect(registry.getSnapshot()).toHaveLength(20);
    expect(onPortalRender).toHaveBeenCalledTimes(1);

    onPortalRender.mockClear();
    await act(async () => screen.rerender(app(0)));
    expect(registry.getSnapshot()).toHaveLength(0);
    expect(onPortalRender).toHaveBeenCalledTimes(1);

    screen.unmount();
  });
});
