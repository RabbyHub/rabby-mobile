import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

// Component coverage: whether the card of the last bridge is shown, from the
// local record and what the bridge's own history knows.
let mockLocal: Record<string, unknown> | null;
let mockHistory: unknown;

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  useRoute: () => ({ key: 'route' }),
}));
jest.mock('@react-native-community/hooks', () => ({
  useAppState: () => 'active',
}));
jest.mock('@/core/serviceApi/transactionHistory', () => ({
  transactionHistoryServiceApi: {
    getRecentPendingTxHistory: async () => mockLocal,
  },
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  useScreenSceneAccountContext: () => ({ ofScreen: 'SwapBridge' }),
}));
jest.mock('@/hooks/theme', () => ({ useTheme2024: () => ({ styles: {} }) }));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('../hooks/useBridgeRecord', () => ({
  useBridgeRecord: (record: object) => ({ ...record, history: mockHistory }),
}));
jest.mock('../hooks/useBridgeStatus', () => ({ useBridgeStatus: () => ({}) }));
jest.mock('../hooks/historyPending', () => ({
  setBridgeHistoryPending: jest.fn(),
}));
jest.mock('../utils/navigation', () => ({ openBridgeDetail: jest.fn() }));
jest.mock('../utils/support', () => ({ openBridgeSupport: jest.fn() }));
jest.mock('../utils/status', () => ({
  getBridgeHistoryPendingStatus: jest.fn(),
}));
jest.mock('../constants', () => ({ ONE_DAY_MS: 24 * 60 * 60 * 1000 }));
jest.mock('./BridgeProgressCard', () => {
  const { Text } = require('react-native');
  return { BridgeProgressCard: () => <Text>bridge card</Text> };
});

import { BridgePendingTxItem } from './PendingTxItem';

const known = { from_tx: { tx_id: '0x1' } };

it.each([
  ['a pending bridge', false, undefined, true],
  ['one the lists leave out', true, undefined, false],
  ['one the lists leave out, but the bridge knows', true, known, true],
])('%s', async (_name, isOutcomeUnknown, history, isShown) => {
  mockLocal = {
    address: '0xa',
    hash: '0x1',
    status: 'pending',
    createdAt: Date.now(),
    isOutcomeUnknown,
  };
  mockHistory = history;
  render(
    <BridgePendingTxItem userAddress="0xa">{card => card}</BridgePendingTxItem>,
  );
  await act(async () => {});

  expect(!!screen.queryByText('bridge card')).toBe(isShown);
});
