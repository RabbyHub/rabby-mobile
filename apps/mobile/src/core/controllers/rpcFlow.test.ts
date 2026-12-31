import 'reflect-metadata';
import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';

const mockCaptureException = jest.fn();
const mockAutoConnect = jest.fn();
const mockHasDappPermission = jest.fn(() => true);
const mockEthRequestAccounts = jest.fn();
const mockFindChain = jest.fn();
const mockRequestApproval = jest.fn();
const mockEthSendTransaction = jest.fn();
const mockEthSignTypedData = jest.fn();
const mockValidateTypedData = jest.fn();
const mockWalletSwitchEthereumChain = jest.fn();
const mockPersonalEcRecover = jest.fn();
const mockGetDapp = jest.fn();
const mockGetConnectedDapp = jest.fn();
const mockUpdateDapp = jest.fn();
const mockSetCurrentRequestDeferFn = jest.fn();
let mockCurrentDeferFn: unknown;
const mockUnLock = jest.fn();
const mockEnsureNotificationServiceReady = jest.fn();
const mockEnsureDappServiceReady = jest.fn();
const mockSyncCustomTestnetChainList = jest.fn();
const mockGetCustomTestnetList = jest.fn();
const mockGetTestnetChainList = jest.fn();

jest.mock('@sentry/react-native', () => ({
  captureException: (...args: unknown[]) => mockCaptureException(...args),
}));

jest.mock('@/utils/chain', () => ({
  findChain: (...args: unknown[]) => mockFindChain(...args),
}));

jest.mock('@/constant/chains', () => ({
  CHAINS_ENUM: {
    ETH: 'eth',
  },
  getTestnetChainList: (...args: unknown[]) => mockGetTestnetChainList(...args),
}));

jest.mock('@/core/serviceApi/autoConnect', () => ({
  autoConnectServiceApi: {
    autoConnect: (...args: unknown[]) => mockAutoConnect(...args),
  },
}));

jest.mock('@/core/serviceApi/dapp', () => ({
  ensureDappServiceReady: (...args: unknown[]) =>
    mockEnsureDappServiceReady(...args),
  getConnectedDappSnapshot: (...args: unknown[]) =>
    mockGetConnectedDapp(...args),
  getDappSnapshot: (...args: unknown[]) => mockGetDapp(...args),
  hasDappPermissionSnapshot: (...args: unknown[]) =>
    mockHasDappPermission(...args),
  updateDappSync: (...args: unknown[]) => mockUpdateDapp(...args),
}));

jest.mock('@/core/serviceApi/notification', () => ({
  ensureNotificationServiceReady: (...args: unknown[]) =>
    mockEnsureNotificationServiceReady(...args),
  notificationServiceApi: {
    requestApproval: (...args: unknown[]) => mockRequestApproval(...args),
  },
  setCurrentRequestDeferFnSync: (...args: unknown[]) =>
    mockSetCurrentRequestDeferFn(...args),
  unlockNotificationSync: (...args: unknown[]) => mockUnLock(...args),
}));

jest.mock('@/core/serviceApi/preference', () => ({
  getFallbackAccountSnapshot: jest.fn(),
}));

jest.mock('../services', () => ({
  autoConnectService: {
    autoConnect: jest.fn(),
  },
  dappService: {
    getDapp: (...args: unknown[]) => mockGetDapp(...args),
    updateDapp: (...args: unknown[]) => mockUpdateDapp(...args),
    hasPermission: jest.fn(() => true),
    getConnectedDapp: (...args: unknown[]) => mockGetConnectedDapp(...args),
  },
  keyringService: {},
  notificationService: {
    requestApproval: (...args: unknown[]) => mockRequestApproval(...args),
    setCurrentRequestDeferFn: (...args: unknown[]) =>
      mockSetCurrentRequestDeferFn(...args),
    unLock: (...args: unknown[]) => mockUnLock(...args),
  },
  preferenceService: {
    getFallbackAccount: jest.fn(),
  },
}));

jest.mock('@/core/serviceApi/customTestnet', () => ({
  customTestnetServiceApi: {
    syncChainList: (...args: unknown[]) =>
      mockSyncCustomTestnetChainList(...args),
    getList: (...args: unknown[]) => mockGetCustomTestnetList(...args),
  },
}));

jest.mock('./provider', () => ({
  __esModule: true,
  default: {
    ethRequestAccounts: (...args: unknown[]) => mockEthRequestAccounts(...args),
    ethSendTransaction: (...args: unknown[]) => mockEthSendTransaction(...args),
    ethSignTypedData: (...args: unknown[]) => mockEthSignTypedData(...args),
    ethSignTypedDataV1: (...args: unknown[]) => mockEthSignTypedData(...args),
    ethSignTypedDataV3: (...args: unknown[]) => mockEthSignTypedData(...args),
    ethSignTypedDataV4: (...args: unknown[]) => mockEthSignTypedData(...args),
    walletSwitchEthereumChain: (...args: unknown[]) =>
      mockWalletSwitchEthereumChain(...args),
    personalEcRecover: (...args: unknown[]) => mockPersonalEcRecover(...args),
  },
}));

jest.mock('../apis/dapp', () => ({
  connect: jest.fn(),
}));

jest.mock('@/utils/events', () => ({
  eventBus: {
    emit: jest.fn(),
  },
  EVENTS: {
    SIGN_FINISHED: 'SIGN_FINISHED',
  },
}));

jest.mock('@/utils/number', () => ({
  intToHex: jest.fn(value => `0x${Number(value).toString(16)}`),
}));

jest.mock('../utils/signEvent', () => ({
  waitSignComponentAmounted: jest.fn(),
  cancelSignComponentAmounted: jest.fn(),
}));

jest.mock('./gnosisController', () => ({
  gnosisController: {
    watchMessage: jest.fn(),
  },
}));

jest.mock('@/utils/errorTxRetry', () => ({
  getRetryTxRecommendNonce: jest.fn(),
  getRetryTxType: jest.fn(),
}));

jest.mock('@/utils/walletUnlockGuard', () => ({
  ensureWalletUnlocked: jest.fn(),
}));

jest.mock('@/utils/walletUnlockError', () => ({
  isWalletUnlockCancelled: jest.fn(),
}));

import rpcFlow from './rpcFlow';
import type { ProviderRequest } from './type';
import { INTERNAL_REQUEST_ORIGIN } from '@/constant/internalRequest';
import { connect } from '../apis/dapp';

const account = {
  address: '0x1111111111111111111111111111111111111111',
  type: 'Simple Key Pair',
  brandName: 'Rabby',
};

describe('rpcFlow SignTx chain guard', () => {
  let originalGetMetadata: unknown;

  beforeAll(() => {
    originalGetMetadata = (Reflect as any).getMetadata;
    (Reflect as any).getMetadata = jest.fn((key, _target, propertyKey) => {
      if (key === 'APPROVAL' && propertyKey === 'ethSendTransaction') {
        return ['SignTx'];
      }
      return undefined;
    });
  });

  afterAll(() => {
    if (originalGetMetadata) {
      (Reflect as any).getMetadata = originalGetMetadata;
    } else {
      delete (Reflect as any).getMetadata;
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockAutoConnect.mockResolvedValue(undefined);
    mockFindChain.mockReturnValue(null);
    mockGetCustomTestnetList.mockReturnValue([]);
    mockGetTestnetChainList.mockReturnValue([]);
    mockGetDapp.mockReturnValue(undefined);
    mockGetConnectedDapp.mockReturnValue({
      chainId: 'eth',
    });
  });

  it('rejects unsupported SignTx chain before opening approval', async () => {
    await expect(
      rpcFlow({
        data: {
          method: 'eth_sendTransaction',
          params: [
            {
              from: account.address,
              to: '0x2222222222222222222222222222222222222222',
              chainId: 999999,
            },
          ],
        },
        session: {
          origin: 'https://ethena.fi',
          name: 'Ethena',
          icon: '',
        },
        account,
      } as any),
    ).rejects.toMatchObject({
      code: -32602,
      message: 'Unsupported chainId for eth_sendTransaction',
    });

    expect(mockRequestApproval).not.toHaveBeenCalled();
    expect(mockEnsureDappServiceReady).toHaveBeenCalledTimes(1);
    expect(mockEnsureNotificationServiceReady).toHaveBeenCalledTimes(1);
    expect(mockEthSendTransaction).not.toHaveBeenCalled();
    expect(mockUnLock).not.toHaveBeenCalled();
    expect(mockCaptureException).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({
        tags: expect.objectContaining({
          scene: 'rpcFlow',
          approvalType: 'SignTx',
          method: 'eth_sendTransaction',
          source: 'dapp',
        }),
        extra: expect.objectContaining({
          origin: 'https://ethena.fi',
          rawChainId: 999999,
          normalizedChainId: 999999,
          connectedDappChainId: 'eth',
        }),
      }),
    );
  });

  it('syncs custom testnet chains before SignTx chain validation', async () => {
    const customChain = {
      enum: 'CUSTOM_9001',
      id: 9001,
      serverId: 'custom_9001',
    };
    mockGetCustomTestnetList.mockReturnValue([customChain]);
    mockGetConnectedDapp.mockReturnValue({
      chainId: 'CUSTOM_9001',
    });
    mockFindChain.mockImplementation(({ enum: chainEnum, id }: any) => {
      if (
        mockSyncCustomTestnetChainList.mock.calls.length &&
        (id === 9001 || chainEnum === 'CUSTOM_9001')
      ) {
        return customChain;
      }
      return null;
    });
    mockRequestApproval.mockResolvedValue({
      chainId: 9001,
    });
    mockEthSendTransaction.mockResolvedValue('0xhash');

    await expect(
      rpcFlow({
        data: {
          method: 'eth_sendTransaction',
          params: [
            {
              from: account.address,
              to: '0x2222222222222222222222222222222222222222',
            },
          ],
        },
        session: {
          origin: 'https://custom.example',
          name: 'Custom Dapp',
          icon: '',
        },
        account,
      } as any),
    ).resolves.toBe('0xhash');

    expect(mockSyncCustomTestnetChainList).toHaveBeenCalled();
    expect(mockRequestApproval).toHaveBeenCalled();
    expect(mockCaptureException).not.toHaveBeenCalled();
  });

  it('does not resync custom testnet chains when chain store is already warm', async () => {
    const customChain = {
      enum: 'CUSTOM_9001',
      id: 9001,
      serverId: 'custom_9001',
    };
    mockGetCustomTestnetList.mockReturnValue([customChain]);
    mockGetTestnetChainList.mockReturnValue([customChain]);
    mockGetConnectedDapp.mockReturnValue({
      chainId: 'CUSTOM_9001',
    });
    mockFindChain.mockImplementation(({ enum: chainEnum, id }: any) => {
      if (id === 9001 || chainEnum === 'CUSTOM_9001') {
        return customChain;
      }
      return null;
    });
    mockRequestApproval.mockResolvedValue({
      chainId: 9001,
    });
    mockEthSendTransaction.mockResolvedValue('0xhash');

    await expect(
      rpcFlow({
        data: {
          method: 'eth_sendTransaction',
          params: [
            {
              from: account.address,
              to: '0x2222222222222222222222222222222222222222',
            },
          ],
        },
        session: {
          origin: 'https://custom.example',
          name: 'Custom Dapp',
          icon: '',
        },
        account,
      } as any),
    ).resolves.toBe('0xhash');

    expect(mockSyncCustomTestnetChainList).not.toHaveBeenCalled();
    expect(mockRequestApproval).toHaveBeenCalled();
    expect(mockCaptureException).not.toHaveBeenCalled();
  });
});

describe('rpcFlow SignTx parameter normalization', () => {
  let originalGetMetadata: unknown;

  const createRequest = (
    txOverrides: Record<string, unknown> = {},
    origin = 'https://dapp.example',
  ) =>
    ({
      data: {
        method: 'eth_sendTransaction',
        params: [
          {
            from: account.address,
            to: '0x2222222222222222222222222222222222222222',
            gas: '0x5208',
            gasPrice: '0x1',
            chainId: 8453,
            ...txOverrides,
          },
        ],
      },
      session: {
        origin,
        name: 'Dapp',
        icon: '',
      },
      account,
    } as ProviderRequest);

  beforeAll(() => {
    originalGetMetadata = (Reflect as any).getMetadata;
    (Reflect as any).getMetadata = jest.fn((key, _target, propertyKey) => {
      if (key === 'APPROVAL' && propertyKey === 'ethSendTransaction') {
        return ['SignTx'];
      }
      return undefined;
    });
  });

  afterAll(() => {
    if (originalGetMetadata) {
      (Reflect as any).getMetadata = originalGetMetadata;
    } else {
      delete (Reflect as any).getMetadata;
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockHasDappPermission.mockReturnValue(true);
    mockGetCustomTestnetList.mockReturnValue([]);
    mockGetTestnetChainList.mockReturnValue([]);
    mockGetDapp.mockReturnValue(undefined);
    mockGetConnectedDapp.mockReturnValue({ chainId: 'base' });
    mockFindChain.mockImplementation(({ id }: any) =>
      id === 8453 ? { id: 8453, enum: 'base', serverId: 'base' } : null,
    );
    mockRequestApproval.mockResolvedValue({});
    mockEthSendTransaction.mockResolvedValue('0xhash');
  });

  it.each<[unknown, string]>([
    ['0x00Ab', '0x00ab'],
    ['0xDe0b6b3a7640000', '0xde0b6b3a7640000'],
    ['Ab', '0xab'],
    ['10', '0x10'],
    [1e18, '0xde0b6b3a7640000'],
    ['0x', '0x0'],
    ['', '0x0'],
    [null, '0x0'],
  ])(
    'uses the same normalized value for approval and the transaction controller for %p',
    async (value, expected) => {
      await expect(
        rpcFlow(createRequest({ value, nonce: '0x0', gasPrice: '0xAB' })),
      ).resolves.toBe('0xhash');

      const approvalTx = mockRequestApproval.mock.calls[0][0].params.data[0];
      const controllerTx =
        mockEthSendTransaction.mock.calls[0][0].data.params[0];
      for (const tx of [approvalTx, controllerTx]) {
        expect(tx).toMatchObject({ value: expected, gasPrice: '0xAB' });
      }
    },
  );

  it.each([
    { method: 'eth_sendTransaction', operation: 1 },
    { method: 'ethSendTransaction', operation: '0x1' },
    { method: 'eth_sendTransaction', operation: 0 },
    { method: 'eth_sendTransaction', operation: 'invalid' },
  ])(
    'strips Safe operation $operation from $method',
    async ({ method, operation }) => {
      const request = createRequest({
        operation,
        data: '0xab',
        value: '0x00Ab',
      });
      request.data.method = method;
      request.account = { ...account, type: KEYRING_TYPE.GnosisKeyring };

      await expect(rpcFlow(request)).resolves.toBe('0xhash');

      const approvalTx = mockRequestApproval.mock.calls[0][0].params.data[0];
      const controllerTx =
        mockEthSendTransaction.mock.calls[0][0].data.params[0];
      for (const tx of [approvalTx, controllerTx]) {
        expect(tx).not.toHaveProperty('operation');
        expect(tx).toMatchObject({ data: '0xab', value: '0x00ab' });
      }
    },
  );

  it('preserves the operation of an internal Safe queue proposal', async () => {
    const proposal = { operation: 1, isViewGnosisSafe: true };
    const request = createRequest(proposal, INTERNAL_REQUEST_ORIGIN);
    request.account = { ...account, type: KEYRING_TYPE.GnosisKeyring };

    await expect(rpcFlow(request)).resolves.toBe('0xhash');

    const approvalTx = mockRequestApproval.mock.calls[0][0].params.data[0];
    const controllerTx = mockEthSendTransaction.mock.calls[0][0].data.params[0];
    expect(approvalTx).toMatchObject(proposal);
    expect(controllerTx).toMatchObject(proposal);
  });

  it('normalizes WalletConnect values and strips the Safe operation', async () => {
    const request = createRequest({ value: '0x00Ab', operation: 1 });
    request.requestContext = {
      source: 'walletconnect',
      origin: request.session.origin,
      chainId: 8453,
    };

    await expect(rpcFlow(request)).resolves.toBe('0xhash');

    const approvalTx = mockRequestApproval.mock.calls[0][0].params.data[0];
    const controllerTx = mockEthSendTransaction.mock.calls[0][0].data.params[0];
    for (const tx of [approvalTx, controllerTx]) {
      expect(tx).toMatchObject({ value: '0x00ab' });
      expect(tx).not.toHaveProperty('operation');
    }
  });

  it('strips the Safe operation without adding an omitted value', async () => {
    await expect(rpcFlow(createRequest({ operation: 1 }))).resolves.toBe(
      '0xhash',
    );

    const approvalTx = mockRequestApproval.mock.calls[0][0].params.data[0];
    const controllerTx = mockEthSendTransaction.mock.calls[0][0].data.params[0];
    for (const tx of [approvalTx, controllerTx]) {
      expect(tx).not.toHaveProperty('value');
      expect(tx).not.toHaveProperty('operation');
    }
  });

  it.each([
    {
      source: 'dapp',
      txOverrides: { data: null },
      expected: { data: '0x' },
    },
    {
      source: 'walletconnect',
      txOverrides: { authorizationList: null },
      expected: {},
    },
    {
      source: 'walletconnect',
      txOverrides: { data: null, authorizationList: null, value: '0x00Ab' },
      expected: { data: '0x', value: '0x00ab' },
    },
  ] as const)(
    'normalizes optional null fields for $source with $txOverrides',
    async ({ source, txOverrides, expected }) => {
      const request = createRequest(txOverrides);
      request.requestContext = {
        source,
        origin: request.session.origin,
        chainId: 8453,
      };

      await expect(rpcFlow(request)).resolves.toBe('0xhash');

      const approvalTx = mockRequestApproval.mock.calls[0][0].params.data[0];
      const controllerTx =
        mockEthSendTransaction.mock.calls[0][0].data.params[0];
      for (const tx of [approvalTx, controllerTx]) {
        expect(tx).toMatchObject(expected);
        expect(tx).not.toHaveProperty('authorizationList');
        if (!('value' in txOverrides)) {
          expect(tx).not.toHaveProperty('value');
        }
      }
    },
  );

  it.each([
    { value: 'not-a-quantity' },
    { value: -1 },
    { value: true },
    { gasPrice: NaN },
    { data: 42 },
    { authorizationList: {} },
    { type: '0x04', authorizationList: null },
    { data: null, authorizationList: [{}] },
  ])(
    'rejects invalid external transaction fields before connecting or approval: %p',
    async txOverrides => {
      await expect(rpcFlow(createRequest(txOverrides))).rejects.toMatchObject({
        code: -32602,
      });

      expect(mockHasDappPermission).not.toHaveBeenCalled();
      expect(mockRequestApproval).not.toHaveBeenCalled();
      expect(mockEthSendTransaction).not.toHaveBeenCalled();
      expect(mockUnLock).not.toHaveBeenCalled();
    },
  );

  it.each(['isSpeedUp', 'isCancel'])(
    'does not rewrite internal %s transaction values',
    async flag => {
      const request = createRequest(
        { value: '0x00Ab', [flag]: true },
        INTERNAL_REQUEST_ORIGIN,
      );

      await expect(rpcFlow(request)).resolves.toBe('0xhash');

      const approvalTx = mockRequestApproval.mock.calls[0][0].params.data[0];
      const controllerTx =
        mockEthSendTransaction.mock.calls[0][0].data.params[0];
      for (const tx of [approvalTx, controllerTx]) {
        expect(tx).toMatchObject({ value: '0x00Ab', [flag]: true });
      }
    },
  );
});

describe('rpcFlow typed-data chain pinning', () => {
  let originalGetMetadata: unknown;
  const makeRequest = (
    method = 'eth_signTypedData_v4',
    domainChainId?: number,
  ): ProviderRequest => ({
    data: {
      method,
      params: /^eth_signTypedData(_v1)?$/.test(method)
        ? [
            [{ name: 'message', type: 'string', value: 'test' }],
            account.address,
          ]
        : [
            account.address,
            JSON.stringify({ domain: { chainId: domainChainId }, message: {} }),
          ],
    },
    session: { origin: 'https://example.com', name: 'Example', icon: '' },
    account,
  });

  beforeAll(() => {
    originalGetMetadata = (Reflect as any).getMetadata;
    (Reflect as any).getMetadata = jest.fn((key, _target, propertyKey) => {
      if (key !== 'APPROVAL') return undefined;
      if (propertyKey.startsWith('ethSignTypedData')) {
        return ['SignTypedData', mockValidateTypedData];
      }
      if (propertyKey === 'walletSwitchEthereumChain') {
        return ['SwitchChain', () => true];
      }
      return undefined;
    });
  });

  afterAll(() => {
    if (originalGetMetadata) {
      (Reflect as any).getMetadata = originalGetMetadata;
    } else {
      delete (Reflect as any).getMetadata;
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetCustomTestnetList.mockReturnValue([]);
    mockGetTestnetChainList.mockReturnValue([]);
    mockGetDapp.mockReturnValue(undefined);
    mockGetConnectedDapp.mockReturnValue({ chainId: 'eth' });
    mockFindChain.mockImplementation(({ enum: chainEnum }) =>
      chainEnum === 'eth' ? { id: 1, enum: 'eth' } : null,
    );
    mockValidateTypedData.mockReturnValue(undefined);
    mockRequestApproval.mockResolvedValue({});
    mockEthSignTypedData.mockResolvedValue('0xsignature');
    mockWalletSwitchEthereumChain.mockResolvedValue(null);
  });

  it.each<[string, number | undefined]>([
    ['eth_signTypedData', undefined],
    ['eth_signTypedData_v1', undefined],
    ['eth_signTypedData_v3', 1],
    ['eth_signTypedData_v4', 1],
    ['eth_signTypedData_v3', undefined],
    ['eth_signTypedData_v4', undefined],
  ])(
    'pins %s with domain chain %s before validation and approval',
    async (method, chainId) => {
      mockValidateTypedData.mockImplementation(request => {
        expect(request.requestContext.chainId).toBe(1);
      });
      const approvalOpened = new Promise<() => void>(resolve => {
        mockRequestApproval.mockImplementation(
          () => new Promise(approve => resolve(() => approve({}))),
        );
      });
      const signing = rpcFlow(makeRequest(method, chainId));
      const approve = await Promise.race([
        approvalOpened,
        signing.then(() => {
          throw new Error('Signing completed before approval');
        }),
      ]);

      expect(mockValidateTypedData).toHaveBeenCalledWith(
        expect.objectContaining({
          requestContext: expect.objectContaining({ chainId: 1 }),
        }),
      );
      const approval = mockRequestApproval.mock.calls[0][0];
      expect(approval.params.requestContext.chainId).toBe(1);

      mockGetConnectedDapp.mockReturnValue({ chainId: 'bsc' });
      expect(approval.params.requestContext.chainId).toBe(1);
      approve();

      await expect(signing).resolves.toBe('0xsignature');
      expect(mockEthSignTypedData).toHaveBeenCalledWith(
        expect.objectContaining({
          requestContext: expect.objectContaining({ chainId: 1 }),
        }),
      );
    },
  );

  it.each([
    ['eth_sign_typed_data_v1', 'eth_signTypedData_v1'],
    ['ethSignTypedDataV1', 'eth_signTypedData_v1'],
    ['eth_sign_typed_data', 'eth_signTypedData'],
    ['ethSignTypedData', 'eth_signTypedData'],
    ['eth_sign_typed_data_v3', 'eth_signTypedData_v3'],
    ['ethSignTypedDataV4', 'eth_signTypedData_v4'],
    ['eth_sign_typed_data_v_1', 'eth_signTypedData_v1'],
    ['eth_sign_typed_data_v_3', 'eth_signTypedData_v3'],
    ['eth_sign_typed_data_v_4', 'eth_signTypedData_v4'],
  ])(
    'accepts %s and presents the matching canonical method for approval',
    async (method, canonicalMethod) => {
      const request = makeRequest(canonicalMethod, 1);
      request.data.method = method;
      await expect(rpcFlow(request)).resolves.toBe('0xsignature');
      expect(mockRequestApproval.mock.calls[0][0].params).toMatchObject({
        method: canonicalMethod,
        data: request.data.params,
      });
      expect(mockEthSignTypedData.mock.calls[0][0].data.params).toBe(
        request.data.params,
      );
      expect(request.data.method).toBe(method);
    },
  );

  it('starts a retry from the mounted waiting UI without another mount event', async () => {
    const { waitSignComponentAmounted } =
      jest.requireMock('../utils/signEvent');
    // Only the initial mount emits; a retry comes from the same mounted UI.
    waitSignComponentAmounted
      .mockResolvedValueOnce(true)
      .mockReturnValue(new Promise(() => {}));
    mockRequestApproval
      .mockResolvedValueOnce({ uiRequestComponent: 'LedgerHardwareWaiting' })
      .mockReturnValueOnce(new Promise(() => {}));
    mockEthSignTypedData
      .mockRejectedValueOnce(new Error('device busy'))
      .mockResolvedValueOnce('0xretried');

    void rpcFlow(makeRequest());
    await new Promise(resolve => setImmediate(resolve));
    expect(mockEthSignTypedData).toHaveBeenCalledTimes(1);

    const retry = mockSetCurrentRequestDeferFn.mock.calls.at(-1)[0];
    await expect(retry(true)).resolves.toBe('0xretried');
    expect(mockEthSignTypedData).toHaveBeenCalledTimes(2);
  });

  it('leaves a failed signing to the waiting UI without rejecting', async () => {
    const { waitSignComponentAmounted } =
      jest.requireMock('../utils/signEvent');
    const { eventBus } = jest.requireMock('@/utils/events');
    waitSignComponentAmounted.mockResolvedValue(true);
    mockRequestApproval
      .mockResolvedValueOnce({ uiRequestComponent: 'PrivatekeyWaiting' })
      .mockResolvedValueOnce('0xfromWaitingUi');
    mockEthSignTypedData.mockRejectedValue(new Error('device busy'));
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);

    try {
      await expect(rpcFlow(makeRequest())).resolves.toBe('0xfromWaitingUi');
      await new Promise(resolve => setImmediate(resolve));

      expect(eventBus.emit).toHaveBeenCalledWith('SIGN_FINISHED', {
        success: false,
        errorMsg: 'device busy',
        signingOperationId: expect.any(String),
      });
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('binds waiting params, retries and completion to one signing operation', async () => {
    const { waitSignComponentAmounted } =
      jest.requireMock('../utils/signEvent');
    const { eventBus } = jest.requireMock('@/utils/events');
    waitSignComponentAmounted.mockResolvedValue(true);
    mockRequestApproval
      .mockResolvedValueOnce({ uiRequestComponent: 'PrivatekeyWaiting' })
      .mockResolvedValueOnce('0xfromWaitingUi');
    mockEthSignTypedData.mockResolvedValue('0xsignature-a');

    await expect(rpcFlow(makeRequest())).resolves.toBe('0xfromWaitingUi');
    await new Promise(resolve => setImmediate(resolve));

    const waitingApproval = mockRequestApproval.mock.calls[1][0];
    const { signingOperationId } = waitingApproval.params;
    expect(signingOperationId).toEqual(expect.any(String));
    expect(waitSignComponentAmounted).toHaveBeenCalledWith(signingOperationId);
    expect(mockSetCurrentRequestDeferFn).toHaveBeenCalledWith(
      expect.any(Function),
      signingOperationId,
    );
    expect(eventBus.emit).toHaveBeenCalledWith('SIGN_FINISHED', {
      success: true,
      data: '0xsignature-a',
      signingOperationId,
    });
  });

  it('does not start signing when its waiting mount was cancelled', async () => {
    const { waitSignComponentAmounted, cancelSignComponentAmounted } =
      jest.requireMock('../utils/signEvent');
    const { eventBus } = jest.requireMock('@/utils/events');
    waitSignComponentAmounted.mockResolvedValue(false);
    mockRequestApproval
      .mockResolvedValueOnce({ uiRequestComponent: 'LedgerHardwareWaiting' })
      .mockRejectedValueOnce(new Error('user cancel'));

    await expect(rpcFlow(makeRequest())).rejects.toThrow('user cancel');
    await new Promise(resolve => setImmediate(resolve));

    expect(mockEthSignTypedData).not.toHaveBeenCalled();
    expect(eventBus.emit).not.toHaveBeenCalled();
    expect(cancelSignComponentAmounted).toHaveBeenCalledWith(
      expect.any(String),
    );
  });

  describe('Safe owner signing', () => {
    const openSafeOwnerApproval = (registerDuringApproval?: () => void) => {
      const { waitSignComponentAmounted } =
        jest.requireMock('../utils/signEvent');
      waitSignComponentAmounted.mockResolvedValue(true);
      mockSetCurrentRequestDeferFn.mockImplementation(fn => {
        mockCurrentDeferFn = fn;
      });
      mockRequestApproval
        .mockImplementationOnce(async () => {
          registerDuringApproval?.();
          return { uiRequestComponent: 'PrivatekeyWaiting', isGnosis: true };
        })
        .mockReturnValueOnce(new Promise(() => {}));
      void rpcFlow(makeRequest());
      return new Promise(resolve => setImmediate(resolve));
    };

    it('keeps the retry fn the owner signing registered', async () => {
      const ownerRetry = jest.fn();
      mockCurrentDeferFn = jest.fn();

      await openSafeOwnerApproval(() =>
        mockSetCurrentRequestDeferFn(ownerRetry),
      );

      expect(mockCurrentDeferFn).toBe(ownerRetry);
    });
  });

  it.each<['walletconnect' | 'internal', number | undefined]>([
    ['walletconnect', 56],
    ['internal', undefined],
    ['internal', 137],
  ])('preserves the %s request chain %s', async (source, chainId) => {
    const request = makeRequest();
    if (source === 'walletconnect') {
      request.requestContext = {
        source,
        origin: request.session.origin,
        chainId,
      };
    } else {
      request.session.origin = INTERNAL_REQUEST_ORIGIN;
      request.data.$ctx = { chainId };
    }

    await expect(rpcFlow(request)).resolves.toBe('0xsignature');
    expect(
      mockRequestApproval.mock.calls[0][0].params.requestContext,
    ).toMatchObject({
      source,
      chainId,
    });
    expect(mockGetConnectedDapp).not.toHaveBeenCalled();
  });

  it('rejects an unknown dapp chain before validation or approval', async () => {
    mockGetConnectedDapp.mockReturnValue({ chainId: 'unknown' });

    await expect(rpcFlow(makeRequest())).rejects.toMatchObject({
      code: -32602,
      message: 'Unsupported chainId for typed data',
    });
    expect(mockValidateTypedData).not.toHaveBeenCalled();
    expect(mockRequestApproval).not.toHaveBeenCalled();
    expect(mockEthSignTypedData).not.toHaveBeenCalled();
  });

  it('does not pin or open an approval for a promptless chain switch', async () => {
    const request = makeRequest();
    request.data = {
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x38' }],
    };

    await expect(rpcFlow(request)).resolves.toBeNull();
    expect(
      mockWalletSwitchEthereumChain.mock.calls[0][0].requestContext.chainId,
    ).toBeUndefined();
    expect(mockGetConnectedDapp).not.toHaveBeenCalled();
    expect(mockRequestApproval).not.toHaveBeenCalled();
  });
});

describe('rpcFlow error propagation without an approval UI', () => {
  let originalGetMetadata: unknown;
  const request: ProviderRequest = {
    data: { method: 'personal_ecRecover', params: ['0x00', '0x00'] },
    session: { origin: 'https://example.com', name: 'Example', icon: '' },
    account,
  };

  beforeAll(() => {
    originalGetMetadata = (Reflect as any).getMetadata;
    (Reflect as any).getMetadata = jest.fn(() => undefined);
  });

  afterAll(() => {
    if (originalGetMetadata) {
      (Reflect as any).getMetadata = originalGetMetadata;
    } else {
      delete (Reflect as any).getMetadata;
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetCustomTestnetList.mockReturnValue([]);
    mockGetTestnetChainList.mockReturnValue([]);
  });

  it('rejects when the handler throws synchronously', async () => {
    mockPersonalEcRecover.mockImplementation(() => {
      throw new Error('Missing signature parameter');
    });

    await expect(rpcFlow(request)).rejects.toThrow(
      'Missing signature parameter',
    );
  });

  it('rejects when the handler returns a rejected promise', async () => {
    mockPersonalEcRecover.mockRejectedValue(new Error('boom'));

    await expect(rpcFlow(request)).rejects.toThrow('boom');
  });
});

describe('rpcFlow disconnected dapps', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Reflect, 'getMetadata').mockReturnValue(undefined);
    mockHasDappPermission.mockReturnValue(false);
    mockGetDapp.mockReturnValue(undefined);
    mockGetCustomTestnetList.mockReturnValue([]);
    mockGetTestnetChainList.mockReturnValue([]);
    mockAutoConnect.mockResolvedValue(undefined);
    mockEthRequestAccounts.mockResolvedValue([account.address]);
    mockRequestApproval.mockResolvedValue({
      defaultAccount: account,
      defaultChain: 'eth',
    });
  });

  afterEach(() => {
    mockHasDappPermission.mockReturnValue(true);
    jest.restoreAllMocks();
  });

  const request = () =>
    ({
      data: { method: 'eth_requestAccounts', params: [] },
      session: {
        origin: 'https://dapp.example',
        name: 'Dapp',
        icon: '',
        $mobileCtx: {},
      },
    } as ProviderRequest);

  it('requires approval after disconnect', async () => {
    mockGetDapp.mockReturnValue({ isConnected: false });
    await expect(rpcFlow(request())).resolves.toEqual([account.address]);
    expect(mockAutoConnect).not.toHaveBeenCalled();
    expect(mockRequestApproval).toHaveBeenCalledWith(
      expect.objectContaining({ approvalComponent: 'Connect' }),
      expect.anything(),
    );
    expect(connect).toHaveBeenCalledWith(
      expect.objectContaining({ isAutoConnect: false }),
    );
  });

  it('preserves first-time automatic connection', async () => {
    mockAutoConnect.mockResolvedValue({ defaultAccount: account });
    await expect(rpcFlow(request())).resolves.toEqual([account.address]);
    expect(mockRequestApproval).not.toHaveBeenCalled();
    expect(connect).toHaveBeenCalledWith(
      expect.objectContaining({ isAutoConnect: true }),
    );
  });

  it('requires approval when no automatic connection is available', async () => {
    await expect(rpcFlow(request())).resolves.toEqual([account.address]);
    expect(mockRequestApproval).toHaveBeenCalledWith(
      expect.objectContaining({ approvalComponent: 'Connect' }),
      expect.anything(),
    );
    expect(connect).toHaveBeenCalledWith(
      expect.objectContaining({ isAutoConnect: false }),
    );
  });

  it('keeps a dapp disconnected when reconnection is rejected', async () => {
    mockGetDapp.mockReturnValue({ isConnected: false });
    mockRequestApproval.mockRejectedValue(new Error('User rejected'));
    await expect(rpcFlow(request())).rejects.toThrow('User rejected');
    expect(connect).not.toHaveBeenCalled();
    expect(mockEthRequestAccounts).not.toHaveBeenCalled();
  });
});
