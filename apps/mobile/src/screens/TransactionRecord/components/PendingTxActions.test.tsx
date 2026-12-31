import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { TransactionGroup } from '@/core/services/transactionHistory';
import { PendingTxActions } from './PendingTxActions';

// Component coverage: what the two buttons request and when they refuse to;
// the gas API, the signing flow and presentation are outside this contract.
const mockSendRequest = jest.fn();
const mockGasMarket = jest.fn();
const mockSwitchSigningAccount = jest.fn();
const mockSettleUsedNonces = jest.fn();
const mockToast = { info: jest.fn(), error: jest.fn(), success: jest.fn() };
const mockEmit = jest.fn();
let mockPendings: unknown[];

jest.mock('@/constant', () => ({
  INTERNAL_REQUEST_SESSION: { origin: 'internal' },
}));
jest.mock('@/core/apis', () => ({
  apiProvider: { gasMarketV2: (...args: unknown[]) => mockGasMarket(...args) },
}));
jest.mock('@/core/apis/customTestnet', () => ({ apiCustomTestnet: {} }));
jest.mock('@/core/apis/sendRequest', () => ({
  sendRequest: (...args: unknown[]) => mockSendRequest(...args),
}));
jest.mock('@/core/apis/transactionHistory', () => ({
  apisTransactionHistory: {
    settleUsedNonces: (...args: unknown[]) => mockSettleUsedNonces(...args),
  },
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  getTransactionHistoryListSnapshot: () => ({ pendings: mockPendings }),
}));
jest.mock('@/hooks/account', () => ({
  useAccounts: () => ({
    accounts: [{ address: '0xa', type: 'Simple Key Pair' }],
  }),
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useSwitchSceneCurrentAccount: () => ({
    switchSceneSigningAccount: mockSwitchSigningAccount,
  }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/utils/account', () => ({
  findTxSigningAccount: (accounts: unknown[]) => accounts[0],
}));
jest.mock('@/utils/number', () => ({
  intToHex: (value: number) => `0x${value.toString(16)}`,
}));
jest.mock('@/utils/chain', () => ({
  findChain: ({ id }: { id: number }) => ({ id, serverId: 'eth' }),
}));
jest.mock('@/utils/events', () => ({
  EVENTS: { RELOAD_TX: 'RELOAD_TX' },
  eventBus: { emit: (...args: unknown[]) => mockEmit(...args) },
}));
jest.mock('@/components2024/Toast', () => ({
  get toast() {
    return mockToast;
  },
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components2024/Button', () => ({
  Button: (props: {
    title: string;
    loading: boolean;
    disabled: boolean;
    onPress: () => void;
  }) => {
    const { Text } = require('react-native');
    return (
      <Text
        onPress={props.onPress}
        accessibilityState={{ busy: props.loading, disabled: props.disabled }}>
        {props.title}
      </Text>
    );
  },
}));
const GWEI = 1e9;
const group = (nonce: number) => {
  const rawTx = {
    from: '0xa',
    to: '0xb',
    value: '0x1',
    data: '0xdata',
    nonce: `0x${nonce.toString(16)}`,
    chainId: 1,
    gasPrice: `0x${(10 * GWEI).toString(16)}`,
  };
  const tx = { rawTx, reqId: `req-${nonce}` };
  return {
    address: '0xa',
    chainId: 1,
    nonce,
    isPending: true,
    maxGasTx: tx,
    originTx: tx,
  } as unknown as TransactionGroup;
};

const CANCEL = 'page.transactions.detail.Cancel';
const SPEED_UP = 'page.transactions.detail.SpeedUp';
const press = (title: string) =>
  act(async () => {
    fireEvent.press(screen.getByText(title));
  });
const sentTx = () => mockSendRequest.mock.calls[0][0].data.params[0];

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockPendings = [group(12), group(11)];
  mockGasMarket.mockResolvedValue([{ price: 5 * GWEI }, { price: 30 * GWEI }]);
  mockSendRequest.mockResolvedValue('0xhash');
  mockSettleUsedNonces.mockResolvedValue(11);
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('speeds up with the same tx at a higher gas price', async () => {
  render(<PendingTxActions data={group(11)} />);
  await press(SPEED_UP);

  expect(sentTx()).toEqual({
    from: '0xa',
    to: '0xb',
    value: '0x1',
    data: '0xdata',
    nonce: '0xb',
    chainId: 1,
    gasPrice: `0x${(30 * GWEI).toString(16)}`,
    isSpeedUp: true,
    reqId: 'req-11',
  });
  expect(mockSwitchSigningAccount.mock.calls.at(-1)).toEqual([
    'MultiHistory',
    null,
  ]);
});

/** A nonce whose tx was replaced by one with a higher gas price. */
const replacedGroup = (rawTx: object) => {
  const origin = group(11);
  const maxGasTx = {
    rawTx: { ...origin.maxGasTx.rawTx, ...rawTx },
    reqId: 'req-replacement',
  };
  return { ...origin, maxGasTx } as unknown as TransactionGroup;
};

it('speeds up the cancel that is shown, not the tx it cancels', async () => {
  const data = replacedGroup({
    to: '0xa',
    value: '0x0',
    data: '0x',
    gasPrice: `0x${(20 * GWEI).toString(16)}`,
  });
  mockPendings = [data];
  render(<PendingTxActions data={data} />);
  await press(SPEED_UP);

  expect(sentTx()).toEqual({
    from: '0xa',
    to: '0xa',
    value: '0x0',
    data: '0x',
    nonce: '0xb',
    chainId: 1,
    gasPrice: `0x${(40 * GWEI).toString(16)}`,
    isSpeedUp: true,
    reqId: 'req-replacement',
  });
  expect(mockGasMarket).toHaveBeenCalledWith(
    expect.objectContaining({ tx: data.maxGasTx.rawTx }),
    expect.anything(),
  );
});

it.each([
  ['an EIP-7702 authorization', { authorizationList: [{ address: '0x0' }] }],
  ['a Tempo batch', { calls: [{ to: '0xb', data: '0x1' }] }],
  ['a Tempo access key', { keyAuthorization: { keyId: '0x1' } }],
])('only cancels a tx with %s: a speed up would lose it', async (_, rawTx) => {
  const data = replacedGroup(rawTx);
  mockPendings = [data];
  render(<PendingTxActions data={data} />);

  expect(
    screen.getByText(SPEED_UP).props.accessibilityState.disabled,
  ).toBeTruthy();
  expect(
    screen.getByText(CANCEL).props.accessibilityState.disabled,
  ).toBeFalsy();
  await press(CANCEL);
  expect(sentTx()).toMatchObject({ isCancel: true, to: '0xa', value: '0x0' });
});

it('speeds up a tx whose special fields are empty', async () => {
  const data = replacedGroup({ authorizationList: [], calls: undefined });
  mockPendings = [data];
  render(<PendingTxActions data={data} />);

  expect(
    screen.getByText(SPEED_UP).props.accessibilityState.disabled,
  ).toBeFalsy();
});

it('cancels on-chain right away, at twice the price at least', async () => {
  mockGasMarket.mockResolvedValue([{ price: 5 * GWEI }]);
  render(<PendingTxActions data={group(11)} />);
  await press(CANCEL);

  expect(mockSendRequest).toHaveBeenCalledTimes(1);
  expect(sentTx()).toEqual({
    from: '0xa',
    to: '0xa',
    value: '0x0',
    nonce: '0xb',
    chainId: 1,
    gasPrice: `0x${(20 * GWEI).toString(16)}`,
    isCancel: true,
    reqId: 'req-11',
  });
});

it.each([SPEED_UP, CANCEL])(
  'refuses %s when the tx waits for an earlier one',
  async title => {
    render(<PendingTxActions data={group(12)} />);
    await press(title);

    expect(mockToast.info).toHaveBeenCalledWith(
      'page.activities.signedTx.tips.canNotCancel',
    );
    expect(mockSendRequest).not.toHaveBeenCalled();
  },
);

it.each([
  [SPEED_UP, 'is not pending any more', []],
  [CANCEL, 'has a used nonce', [{ ...group(11), isNonceUsed: true }]],
])('refuses %s right away when the tx %s', async (title, _state, rest) => {
  mockPendings = [group(12), ...rest];
  render(<PendingTxActions data={group(11)} />);
  await press(title);

  expect(mockToast.info).toHaveBeenCalledWith(
    'page.activities.signedTx.tips.nonceUsed',
  );
  expect(mockSettleUsedNonces).not.toHaveBeenCalled();
  expect(mockSendRequest).not.toHaveBeenCalled();
});

it.each([SPEED_UP, CANCEL])(
  'refuses %s when the nonce is already used on chain',
  async title => {
    mockSettleUsedNonces.mockResolvedValue(12);
    render(<PendingTxActions data={group(11)} />);
    await press(title);

    expect(mockSettleUsedNonces).toHaveBeenCalledWith(
      expect.objectContaining({ address: '0xa', chainId: 1 }),
    );
    expect(mockToast.info).toHaveBeenCalledWith(
      'page.activities.signedTx.tips.nonceUsed',
    );
    expect(mockSendRequest).not.toHaveBeenCalled();
    expect(mockSwitchSigningAccount).not.toHaveBeenCalled();
  },
);

it.each([
  [
    'an earlier tx is back in the queue',
    () => [group(11), group(10)],
    'page.activities.signedTx.tips.canNotCancel',
  ],
  ['it is gone', () => [], 'page.activities.signedTx.tips.nonceUsed'],
])(
  'does not open the signing when %s by then',
  async (_, latestPendings, message) => {
    mockGasMarket.mockImplementation(async () => {
      mockPendings = latestPendings();
      return [{ price: 5 * GWEI }];
    });
    render(<PendingTxActions data={group(11)} />);
    await press(CANCEL);

    expect(mockSendRequest).not.toHaveBeenCalled();
    expect(mockToast.info).toHaveBeenCalledWith(message);
    expect(mockSwitchSigningAccount.mock.calls.at(-1)).toEqual([
      'MultiHistory',
      null,
    ]);
  },
);

it.each([SPEED_UP, CANCEL])(
  'refreshes the list instead of %s when it shows a replaced tx',
  async title => {
    mockPendings = [replacedGroup({ to: '0xa' })];
    render(<PendingTxActions data={group(11)} />);
    await press(title);

    expect(mockSendRequest).not.toHaveBeenCalled();
    expect(mockEmit).toHaveBeenCalledWith('RELOAD_TX', {
      addressList: ['0xa'],
    });
  },
);

it('still cancels when the nonce on chain cannot be read', async () => {
  mockSettleUsedNonces.mockRejectedValue(new Error('offline'));
  render(<PendingTxActions data={group(11)} />);
  await press(CANCEL);

  expect(mockSendRequest).toHaveBeenCalledTimes(1);
  expect(mockToast.info).not.toHaveBeenCalled();
});

it('starts one request however often it is tapped', async () => {
  let finish: (hash: string) => void = () => undefined;
  mockSendRequest.mockReturnValue(
    new Promise(resolve => {
      finish = resolve;
    }),
  );
  render(<PendingTxActions data={group(11)} />);
  await press(SPEED_UP);
  await press(SPEED_UP);
  await press(CANCEL);

  expect(mockSendRequest).toHaveBeenCalledTimes(1);

  await act(async () => finish('0xhash'));
  await press(SPEED_UP);
  expect(mockSendRequest).toHaveBeenCalledTimes(2);
});

it('reports a failed preparation and gives the signing account back', async () => {
  mockGasMarket.mockRejectedValue(new Error('gas api down'));
  render(<PendingTxActions data={group(11)} />);
  await press(SPEED_UP);

  expect(mockSendRequest).not.toHaveBeenCalled();
  expect(mockToast.error).toHaveBeenCalledWith('gas api down');
  expect(mockSwitchSigningAccount.mock.calls.at(-1)).toEqual([
    'MultiHistory',
    null,
  ]);
});

it('stays quiet when the user rejects the signing', async () => {
  mockSendRequest.mockRejectedValue(new Error('User rejected'));
  render(<PendingTxActions data={group(11)} />);
  await press(SPEED_UP);

  expect(mockToast.error).not.toHaveBeenCalled();
  expect(mockSwitchSigningAccount.mock.calls.at(-1)).toEqual([
    'MultiHistory',
    null,
  ]);
});
