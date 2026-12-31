import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { TransactionGroup } from '@/core/services/transactionHistory';
import {
  HistoryLayerNavigationContext,
  type HistoryLayerNavigation,
} from '../../../historyLayerNavigation';
import { QueuedTxGuide } from './QueuedTxGuide';

// Component coverage: where the entry leads for each state of the queue;
// the queue refresh and the navigation itself have their own tests.
const mockRefresh = jest.fn();
const mockOpenHistory = jest.fn();
const mockToastInfo = jest.fn();
let mockRouteKey: string;
let mockIsUnderContext: boolean;
const mockCloseModal = jest.fn();
const mockAccount = { address: '0xa', type: 'Simple Key Pair' };

jest.mock('@/components/AccountSelectModalTx/hooks', () => ({
  useAccountSelectModalCtx: () => ({
    isUnderContext: mockIsUnderContext,
    fnCloseModal: mockCloseModal,
  }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components2024/Button', () => ({
  Button: ({ title, onPress }: { title: string; onPress: () => void }) => {
    const { Text } = require('react-native');
    return <Text onPress={onPress}>{title}</Text>;
  },
}));
jest.mock('@/components2024/Toast', () => ({
  toast: { info: (...args: unknown[]) => mockToastInfo(...args) },
}));
jest.mock('@/core/apis/transactionHistory', () => ({
  apisTransactionHistory: {
    refreshFirstPendingNonce: (...args: unknown[]) => mockRefresh(...args),
  },
}));
jest.mock('@/hooks/account', () => ({
  storeApiAccounts: { getAccounts: () => [mockAccount] },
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
jest.mock('@/utils/navigation', () => ({
  navigationRef: { getCurrentRoute: () => ({ key: mockRouteKey }) },
}));
jest.mock('../../../utils/openHistoryAtPendingTx', () => ({
  openHistoryAtPendingTx: (...args: unknown[]) => mockOpenHistory(...args),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const data = {
  address: '0xa',
  chainId: 1,
  nonce: 102,
} as unknown as TransactionGroup;
const NOT_FOUND = 'page.transactions.detail.FirstTxNotFound';
const press = () =>
  act(async () => {
    fireEvent.press(screen.getByText('page.transactions.detail.ViewFirstTx'));
  });

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockRouteKey = 'detail';
  mockIsUnderContext = false;
});

afterEach(() => {
  jest.restoreAllMocks();
});

it.each([
  ['the new first tx after an earlier one got confirmed', 101],
  ['this tx once it is the first one', 102],
])('leads to %s', async (_, nonce) => {
  mockRefresh.mockResolvedValue(nonce);
  render(<QueuedTxGuide data={data} />);
  await press();

  expect(mockOpenHistory).toHaveBeenCalledWith({
    target: { address: '0xa', chainId: 1, nonce },
    account: mockAccount,
    closeModal: undefined,
  });
  expect(mockToastInfo).not.toHaveBeenCalled();
});

it('closes the modal it is shown in', async () => {
  mockIsUnderContext = true;
  mockRefresh.mockResolvedValue(101);
  render(<QueuedTxGuide data={data} />);
  await press();

  expect(mockOpenHistory).toHaveBeenCalledWith(
    expect.objectContaining({ closeModal: mockCloseModal }),
  );
});

it.each([
  ['the refresh fails', () => mockRefresh.mockRejectedValue(new Error('x'))],
  ['nothing is pending', () => mockRefresh.mockResolvedValue(undefined)],
  ['only later txs are pending', () => mockRefresh.mockResolvedValue(103)],
])('stays and says so when %s', async (_, arrange) => {
  arrange();
  render(<QueuedTxGuide data={data} />);
  await press();

  expect(mockToastInfo).toHaveBeenCalledWith(NOT_FOUND);
  expect(mockOpenHistory).not.toHaveBeenCalled();
});

it('does nothing more once this tx got confirmed and the guide is gone', async () => {
  let finish: (nonce?: number) => void = () => undefined;
  mockRefresh.mockReturnValue(
    new Promise(resolve => {
      finish = resolve;
    }),
  );
  const { unmount } = render(<QueuedTxGuide data={data} />);
  await press();
  unmount();
  await act(async () => finish(undefined));

  expect(mockOpenHistory).not.toHaveBeenCalled();
  expect(mockToastInfo).not.toHaveBeenCalled();
});

it('does not navigate when the user has already moved on', async () => {
  mockRefresh.mockImplementation(async () => {
    mockRouteKey = 'another page';
    return 101;
  });
  render(<QueuedTxGuide data={data} />);
  await press();

  expect(mockOpenHistory).not.toHaveBeenCalled();
  expect(mockToastInfo).not.toHaveBeenCalled();
});

describe('in the history layer above a dapp', () => {
  let layerRouteKey: string;
  const layer = {
    backToPendingTx: jest.fn(),
    getCurrentRouteKey: () => layerRouteKey,
  } as unknown as HistoryLayerNavigation;
  const renderInLayer = () =>
    render(
      <HistoryLayerNavigationContext.Provider value={layer}>
        <QueuedTxGuide data={data} />
      </HistoryLayerNavigationContext.Provider>,
    );

  beforeEach(() => {
    layerRouteKey = 'detail in the layer';
  });

  it('goes back to the list of the layer, not to a page below the browser', async () => {
    mockRefresh.mockResolvedValue(101);
    renderInLayer();
    await press();

    expect(layer.backToPendingTx).toHaveBeenCalledWith({
      address: '0xa',
      chainId: 1,
      nonce: 101,
    });
    expect(mockOpenHistory).not.toHaveBeenCalled();
  });

  it('stays when the user has opened another page of the layer', async () => {
    mockRefresh.mockImplementation(async () => {
      layerRouteKey = 'token in the layer';
      return 101;
    });
    renderInLayer();
    await press();

    expect(layer.backToPendingTx).not.toHaveBeenCalled();
    expect(mockToastInfo).not.toHaveBeenCalled();
  });
});
