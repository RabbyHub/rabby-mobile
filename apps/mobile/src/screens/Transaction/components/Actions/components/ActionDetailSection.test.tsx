import React from 'react';
import { render, screen } from '@testing-library/react-native';
import type { TransactionGroup } from '@/core/services/transactionHistory';
import { ActionDetailSection } from './ActionDetailSection';

// Component coverage: which way out a pending tx gets on its detail page, from
// its real place in the queue. The buttons and the guide have their own tests.
let mockPendings: unknown[];

jest.mock('@/core/serviceApi/transactionHistory', () => ({
  getTransactionHistoryListSnapshot: () => ({ pendings: mockPendings }),
}));
jest.mock('@/screens/TransactionRecord/components/PendingTxActions', () => {
  const { Text } = require('react-native');
  return { PendingTxActions: () => <Text>cancel / speed up</Text> };
});
jest.mock(
  '@/screens/TransactionRecord/components/TransactionPendingDetail',
  () => ({
    TransactionPendingDetail: (props: { children: React.ReactNode }) =>
      props.children,
  }),
);
jest.mock('./QueuedTxGuide', () => {
  const { Text } = require('react-native');
  return { QueuedTxGuide: () => <Text>view first transaction</Text> };
});
jest.mock('@/assets2024/icons/history/IconJumpCC.svg', () => () => null);
jest.mock('@/components/Chain/ChainIconImage', () => () => null);
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components2024/Toast', () => ({ toast: {} }));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {} }),
}));
jest.mock('@/utils/address', () => ({ ellipsisAddress: () => '' }));
jest.mock('@/utils/chain', () => ({ findChain: () => undefined }));
jest.mock('@/utils/number', () => ({ formatAmount: () => '' }));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));
jest.mock('@/utils/time', () => ({ formatIntlTimestamp: () => '' }));
jest.mock('@/utils/transaction', () => ({ openTxExternalUrl: jest.fn() }));
jest.mock('../../AddressItemInDetail', () => ({
  AddressItemInDetail: () => null,
}));
jest.mock('../../TxStatusItem', () => {
  const { Text } = require('react-native');
  return {
    TxStatusItem: (props: { isPending?: boolean }) => (
      <Text>{props.isPending ? 'pending' : 'finished'}</Text>
    ),
  };
});
jest.mock('../../detailColors', () => ({
  makeHistoryDetailColors: () => ({}),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const makeTx = (nonce: number, isPending = true) =>
  ({
    address: '0xa',
    chainId: 1,
    nonce,
    isPending,
    maxGasTx: { address: '0xa', rawTx: {} },
  } as unknown as TransactionGroup);

type Chain = React.ComponentProps<typeof ActionDetailSection>['chain'];
const customNetwork = { isTestnet: true } as Chain;
const detail = (data: TransactionGroup, chain?: Chain) => (
  <ActionDetailSection data={data} chain={chain} accounts={[]} />
);
const shown = () => ({
  actions: !!screen.queryByText('cancel / speed up'),
  guide: !!screen.queryByText('view first transaction'),
});

it.each([
  ['the only pending tx', [100], 100, undefined, { actions: true }],
  ['the first of several', [100, 101], 100, undefined, { actions: true }],
  ['a queued tx', [100, 101], 101, undefined, { guide: true }],
  [
    'the first on a custom network',
    [1, 2],
    1,
    customNetwork,
    { actions: true },
  ],
  ['a queued one on a custom network', [1, 2], 2, customNetwork, {}],
])('offers the right way out for %s', (_, pendings, nonce, chain, expected) => {
  mockPendings = pendings.map(item => makeTx(item));
  render(detail(makeTx(nonce), chain));

  expect(shown()).toEqual({ actions: false, guide: false, ...expected });
});

it('keeps the guide once a queued tx becomes the first one', () => {
  mockPendings = [makeTx(100), makeTx(101)];
  const { rerender } = render(detail(makeTx(101)));

  mockPendings = [makeTx(101)];
  rerender(detail(makeTx(101)));
  expect(shown()).toEqual({ actions: false, guide: true });
});

it('is no longer pending once the outcome is unknown, and says why', () => {
  mockPendings = [makeTx(100)];
  const { rerender } = render(detail(makeTx(100)));
  expect(screen.getByText('pending')).toBeTruthy();

  mockPendings = [makeTx(101)];
  rerender(
    detail({
      ...makeTx(100),
      isNonceUsed: true,
      isOutcomeUnknown: true,
    } as TransactionGroup),
  );
  expect(screen.queryByText('pending')).toBeNull();
  expect(screen.getByText('page.transactions.detail.Unknown')).toBeTruthy();

  expect(shown()).toEqual({ actions: false, guide: false });
  expect(
    screen.getByText('page.activities.signedTx.tips.nonceUsed'),
  ).toBeTruthy();
});

it('offers nothing once the tx is confirmed', () => {
  mockPendings = [makeTx(100)];
  const { rerender } = render(detail(makeTx(100)));

  mockPendings = [];
  rerender(detail(makeTx(100, false)));
  expect(shown()).toEqual({ actions: false, guide: false });
});
