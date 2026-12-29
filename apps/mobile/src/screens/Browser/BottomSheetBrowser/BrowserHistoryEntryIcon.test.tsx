import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

import { BrowserHistoryEntryIcon } from './BrowserHistoryEntryIcon';

// Component contract: the icon follows the pending state of the wallet that the
// dapp in the active tab is connected with. Finding that wallet is real; the
// browser, dapp, account and history sources are doubles.
let mockUrl: string;
let mockDapps: Record<string, unknown>;
let mockPending: Set<string>;
let mockHistoryReady: Promise<void>;
const mockWatchers = new Map<string, (hasPendingTx: boolean) => void>();
const mockUnsubscribe = jest.fn();

jest.mock('@/core/serviceApi/transactionHistory', () => ({
  bindHasPendingTxListener: async (
    address: string,
    listener: (hasPendingTx: boolean) => void,
  ) => {
    await mockHistoryReady;
    listener(mockPending.has(address));
    mockWatchers.set(address, listener);
    return () => {
      mockWatchers.delete(address);
      mockUnsubscribe(address);
    };
  },
}));
jest.mock('@/hooks/browser/useBrowser', () => ({
  useBrowserActiveTabState: () => [{ url: mockUrl }],
}));
jest.mock('@/hooks/useDapps', () => ({
  useDapps: () => ({ dapps: mockDapps }),
}));
jest.mock('@/hooks/account', () => ({
  useAccounts: () => ({ accounts: mockAccounts }),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ colors2024: {} }),
}));
jest.mock('@/assets2024/icons/browser', () => {
  const RN = require('react-native');
  return { RcIconHistoryCC: () => <RN.View testID="clock" /> };
});
jest.mock('@/screens/Home/components/HomePending', () => {
  const RN = require('react-native');
  return { HomePendingSpinner: () => <RN.View testID="spinner" /> };
});

const WALLET_A = '0xAaAaaAaAaaaAaAaAaAaaaAAaAaaaaAaAAaaAAAaA';
const WALLET_B = '0xbBBBbBBBbbbbBbbbbBBBBbbBbbBBbBbbBbbBbBBbb';
const mockAccounts = [WALLET_A, WALLET_B].map(address => ({
  type: 'HD Key Tree',
  brandName: 'HD Key Tree',
  address,
}));
const connectedWith = (address: string) => ({
  isConnected: true,
  currentAccount: mockAccounts.find(item => item.address === address),
});

const setPending = (address: string, hasPendingTx: boolean) =>
  act(() => mockWatchers.get(address)?.(hasPendingTx));
const settle = () => act(async () => {});
const shownIcon = () => {
  const icons = ['clock', 'spinner'].filter(id => screen.queryByTestId(id));
  expect(icons).toHaveLength(1);
  return icons[0];
};

beforeEach(() => {
  mockUnsubscribe.mockClear();
  mockWatchers.clear();
  mockPending = new Set();
  mockHistoryReady = Promise.resolve();
  mockUrl = 'https://app.uniswap.org/swap';
  mockDapps = {
    'https://app.uniswap.org': connectedWith(WALLET_A),
    'https://app.aave.com': connectedWith(WALLET_B),
  };
});

it('is a spinner only while the connected wallet has a pending tx', async () => {
  render(<BrowserHistoryEntryIcon />);
  await settle();
  expect(shownIcon()).toBe('clock');

  setPending(WALLET_A, true);
  expect(shownIcon()).toBe('spinner');

  setPending(WALLET_A, false);
  expect(shownIcon()).toBe('clock');
});

it('stays a clock and watches nothing while the dapp is not connected', async () => {
  mockPending.add(WALLET_A);
  mockDapps = {
    'https://app.uniswap.org': {
      ...connectedWith(WALLET_A),
      isConnected: false,
    },
  };
  render(<BrowserHistoryEntryIcon />);
  await settle();

  expect(shownIcon()).toBe('clock');
  expect(mockWatchers.size).toBe(0);
});

it('follows the wallet of the dapp in the active tab', async () => {
  mockPending.add(WALLET_A);
  const { rerender } = render(<BrowserHistoryEntryIcon />);
  await settle();
  expect(shownIcon()).toBe('spinner');

  // Never shows the pending state of the wallet it has just left.
  mockUrl = 'https://app.aave.com/';
  rerender(<BrowserHistoryEntryIcon />);
  expect(shownIcon()).toBe('clock');
  await settle();
  expect(shownIcon()).toBe('clock');
  expect([...mockWatchers.keys()]).toEqual([WALLET_B]);

  setPending(WALLET_B, true);
  expect(shownIcon()).toBe('spinner');
});

it('stops watching once the button is gone', async () => {
  const view = render(<BrowserHistoryEntryIcon />);
  await settle();
  view.unmount();
  expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
});

it('stops watching when it goes while the history is still loading', async () => {
  let finishLoading = () => {};
  mockHistoryReady = new Promise(resolve => {
    finishLoading = resolve;
  });
  render(<BrowserHistoryEntryIcon />).unmount();
  await act(async () => finishLoading());

  expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
  expect(mockWatchers.size).toBe(0);
});
