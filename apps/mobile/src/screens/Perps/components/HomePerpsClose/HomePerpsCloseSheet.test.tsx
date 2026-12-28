import React from 'react';
import { act, render } from '@testing-library/react-native';
import type { Account } from '@/core/startupServices/preference';

jest.mock('@/hooks/perps/usePerpsStore', () => ({
  perpsStore: require('zustand/vanilla').createStore(() => ({
    clearinghouseStateMap: {},
    marketDataMap: {},
  })),
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));
jest.mock('@/hooks/navigation', () => ({
  useRabbyAppNavigation: () => ({}),
}));
jest.mock('@/hooks/perps/navigation/navigateToPreferredPerps', () => ({
  navigateToPreferredPerps: jest.fn(),
}));
jest.mock('@/hooks/perps/perpsActionError', () => ({
  judgeIsBuilderFeeNeedApprove: () => false,
  judgeIsUserAgentIsExpired: async () => false,
}));
jest.mock('@/hooks/perps/showToast', () => ({ showToast: jest.fn() }));
jest.mock('@/utils/address', () => ({
  ellipsisAddress: (address: string) => address,
}));
jest.mock('@/utils/perps', () => ({
  formatPerpsCoin: (coin: string) => coin,
  getFallbackCoinLogoUrl: (coin: string) => `${coin}.png`,
}));
jest.mock('@/screens/PerpsPro/utils/orderError', () => ({
  getPerpsProOrderErrorText: ({ message }: { message: string }) => message,
}));
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components2024/WalletIcon/WalletIcon', () => ({
  WalletIcon: require('react-native').View,
}));
jest.mock(
  '@/screens/PerpsMarketDetail/components/PerpsClosePositionPopup',
  () => ({
    PerpsClosePositionPopup: (props: object) =>
      require('react').createElement(require('react-native').View, {
        ...props,
        testID: 'popup',
      }),
  }),
);
jest.mock('./HomePerpsCloseResultView', () => ({
  HomePerpsCloseResultView: () => null,
  getHomePerpsCloseResultHeight: () => 400,
}));
jest.mock('./closeHomePosition', () => ({ closeHomePosition: jest.fn() }));
jest.mock('@/utils/analytics', () => ({ track: jest.fn() }));

import { track } from '@/utils/analytics';
import { showToast } from '@/hooks/perps/showToast';
import { perpsStore } from '@/hooks/perps/usePerpsStore';
import { closeHomePosition } from './closeHomePosition';
import { HomePerpsCloseSheet } from './HomePerpsCloseSheet';

const account = { address: '0xAbC', brandName: 'x', type: 'x' } as Account;
const mockClose = jest.mocked(closeHomePosition);

const setPositions = (szi?: string) =>
  perpsStore.setState({
    clearinghouseStateMap: {
      '0xabc': {
        assetPositions: szi
          ? [
              {
                position: {
                  coin: 'BTC',
                  entryPx: '100',
                  leverage: { type: 'isolated', value: 40 },
                  marginUsed: '10',
                  positionValue: '110',
                  szi,
                  unrealizedPnl: '10',
                },
              },
            ]
          : [],
      },
    },
  } as never);

const setup = (place: 'home' | 'ongoing' = 'home') => {
  const view = render(
    <HomePerpsCloseSheet target={{ account, coin: 'BTC', place }} />,
  );
  const popup = () => view.getByTestId('popup').props;
  const confirm = () => {
    let closing!: Promise<void>;
    act(() => {
      closing = popup().handleClosePosition({ closePercent: 100 });
    });
    return closing;
  };
  return { confirm, popup };
};

beforeEach(() => {
  jest.clearAllMocks();
  setPositions('1');
});

it.each([
  ['profit', '120'],
  ['loss', '80'],
])(
  'shows the %s of the fill after the last position left the store',
  async (_name, price) => {
    let finish!: (
      outcome: Awaited<ReturnType<typeof closeHomePosition>>,
    ) => void;
    mockClose.mockReturnValue(new Promise(resolve => (finish = resolve)));
    const { confirm, popup } = setup();
    const closing = confirm();
    // A second confirmation while closing orders nothing more.
    await popup().handleClosePosition({ closePercent: 100 });
    expect(mockClose).toHaveBeenCalledTimes(1);

    act(() => setPositions());
    expect(popup().visible).toBe(true);
    await act(async () => {
      finish({
        fill: { acceptance: 'filled', price, size: '1' },
        kind: 'closed',
      });
      await closing;
    });
    expect(jest.mocked(track).mock.calls).toEqual([
      [
        'perps_close_order_placed',
        {
          close_source: 'home_card',
          close_scope: 'single',
          order_type: 'market',
          order_status: 'filled',
          is_full_close: true,
        },
      ],
    ]);
    expect(popup().visible).toBe(true);
    expect(popup().result.content.props.closed).toMatchObject({
      isPartial: false,
      pnl: Number(price) - 100,
    });
  },
);

it('reports a close from the Ongoing tab as its own source', async () => {
  mockClose.mockResolvedValue({
    fill: { acceptance: 'filled', price: '120', size: '1' },
    kind: 'closed',
  } as Awaited<ReturnType<typeof closeHomePosition>>);
  const { confirm } = setup('ongoing');
  await act(async () => confirm());
  expect(track).toHaveBeenCalledTimes(1);
  expect(track).toHaveBeenCalledWith(
    'perps_close_order_placed',
    expect.objectContaining({ close_source: 'ongoing_card' }),
  );
});

it('stays open for a retry when the close failed', async () => {
  mockClose.mockResolvedValue({
    belowMinimum: false,
    error: 'rejected',
    kind: 'failed',
  });
  const { confirm, popup } = setup();
  await act(async () => confirm());
  expect(showToast).toHaveBeenCalledWith('rejected', 'error');
  expect(track).not.toHaveBeenCalled();
  expect(popup().visible).toBe(true);
  expect(popup().result).toBeUndefined();
});

it('closes when the position is gone before confirming', () => {
  const { popup } = setup();
  act(() => setPositions());
  expect(popup().visible).toBe(false);
});
