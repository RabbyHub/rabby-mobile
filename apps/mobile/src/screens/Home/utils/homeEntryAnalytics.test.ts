import { MultiHomeFeatTitle } from '@/constant/newStyle';
import { track } from '@/utils/analytics';
import {
  trackHomeBottomBarClick,
  trackHomeControlClick,
  trackHomeFeatureClick,
  trackPerpsCardClick,
} from './homeEntryAnalytics';

jest.mock('@/utils/analytics', () => ({ track: jest.fn() }));

const mockTrack = jest.mocked(track);

beforeEach(() => {
  mockTrack.mockClear();
});

// The mobile rows of the event spec: screen_id, entry_section, entry_id and
// entry_name for each control.
describe('controls', () => {
  it.each([
    ['header_feedback', 'home', 'header', 'Feedback'],
    ['header_add', 'home', 'header', 'Add'],
    ['header_settings', 'home', 'header', 'Settings'],
    ['header_edit', 'home_more_features', 'header', 'Edit'],
    ['portfolio_expand', 'home', 'balance_card', 'Portfolio Expand'],
    ['wallet_selector', 'home', 'balance_card', 'Wallet Selector'],
    ['deposit_assets_card', 'home', 'balance_card', 'Deposit Assets Card'],
    ['bottom_home', 'home_more_features', 'bottom_bar', 'Bottom Home'],
    ['search_website', 'home_more_features', 'bottom_bar', 'Search Website'],
  ] as const)('%s', (entryId, screenId, section, name) => {
    trackHomeControlClick(entryId);
    expect(mockTrack).toHaveBeenCalledWith('home_entry_clicked', {
      screen_id: screenId,
      entry_section: section,
      entry_id: entryId,
      entry_name: name,
    });
  });

  it('adds the balance visibility after the click', () => {
    trackHomeControlClick('balance_visibility', {
      balance_visibility_after: 'hidden',
    });
    expect(mockTrack).toHaveBeenCalledWith('home_entry_clicked', {
      screen_id: 'home',
      entry_section: 'header',
      entry_id: 'balance_visibility',
      entry_name: 'Balance Visibility',
      balance_visibility_after: 'hidden',
    });
  });

  it('adds the 24h chart state after the click', () => {
    trackHomeControlClick('balance_change_24h', {
      balance_change_24h_after: 'expanded',
    });
    expect(mockTrack).toHaveBeenCalledWith('home_entry_clicked', {
      screen_id: 'home',
      entry_section: 'balance_card',
      entry_id: 'balance_change_24h',
      entry_name: '24h Balance Change',
      balance_change_24h_after: 'expanded',
    });
  });

  it('requires the state after the click exactly where the spec has one', () => {
    // These calls only document the types: yarn typecheck enforces them.
    const typeChecks = () => {
      // @ts-expect-error the balance visibility toggle reports its new state
      trackHomeControlClick('balance_visibility');
      // @ts-expect-error other controls carry no state
      trackHomeControlClick('header_add', {
        balance_visibility_after: 'hidden',
      });
    };
    expect(typeChecks).toBeInstanceOf(Function);
  });
});

describe('Perps position cards', () => {
  it.each([
    ['perps_card', 'home', 'Perps Card'],
    ['perps_card', 'ongoing', 'Perps Card'],
    ['perps_card_close', 'home', 'Perps Card Close'],
    ['perps_card_close', 'ongoing', 'Perps Card Close'],
  ] as const)('%s on %s', (entryId, place, name) => {
    trackPerpsCardClick(entryId, place);
    expect(mockTrack.mock.calls).toEqual([
      [
        'home_entry_clicked',
        {
          screen_id: place,
          entry_section: 'perps_card',
          entry_id: entryId,
          entry_name: name,
        },
      ],
    ]);
  });
});

describe('bottom bar', () => {
  it.each(['bottom_home', 'search_website'] as const)(
    '%s is reported under "More Features" only',
    entryId => {
      trackHomeBottomBarClick(entryId, 'websites');
      expect(mockTrack).not.toHaveBeenCalled();
      trackHomeBottomBarClick(entryId, 'more_features');
      expect(mockTrack).toHaveBeenCalledTimes(1);
      expect(mockTrack).toHaveBeenCalledWith(
        'home_entry_clicked',
        expect.objectContaining({
          screen_id: 'home_more_features',
          entry_id: entryId,
        }),
      );
    },
  );
});

describe('feature cards', () => {
  it.each([
    [MultiHomeFeatTitle.Swap, 'swap', 'Swap'],
    [MultiHomeFeatTitle.Bridge, 'bridge', 'Bridge'],
    [MultiHomeFeatTitle.Send, 'send', 'Send'],
    [MultiHomeFeatTitle.Receive, 'receive', 'Receive'],
    [MultiHomeFeatTitle.Perps, 'perps', 'Perps'],
    [MultiHomeFeatTitle.History, 'transactions', 'Transactions'],
    [MultiHomeFeatTitle.Stocks, 'stocks', 'Stocks'],
    [MultiHomeFeatTitle.Approvals, 'approvals', 'Approvals'],
    [MultiHomeFeatTitle.MemeCoin, 'memecoin', 'Memecoin'],
    [MultiHomeFeatTitle.Watchlist, 'watchlist', 'Watchlist'],
    [MultiHomeFeatTitle.Lending, 'lending', 'Lending'],
    [MultiHomeFeatTitle.GasAccount, 'gas_deposit', 'Gas Deposit'],
    [MultiHomeFeatTitle.ConvertDust, 'convert_dust', 'Convert Dust'],
    [MultiHomeFeatTitle.Points, 'rabby_points', 'Rabby Points'],
    [MultiHomeFeatTitle.Settings, 'settings', 'Settings'],
    [MultiHomeFeatTitle.Support, 'support', 'Support'],
  ])('%s', (key, entryId, name) => {
    trackHomeFeatureClick(key, 'home');
    expect(mockTrack).toHaveBeenCalledWith('home_entry_clicked', {
      screen_id: 'home',
      entry_section: 'features',
      entry_id: entryId,
      entry_name: name,
    });
  });

  it('reports a card on the floor it was tapped on', () => {
    trackHomeFeatureClick(MultiHomeFeatTitle.Swap, 'home');
    trackHomeFeatureClick(MultiHomeFeatTitle.Swap, 'more');
    expect(mockTrack.mock.calls.map(([, props]) => props.screen_id)).toEqual([
      'home',
      'home_more_features',
    ]);
  });

  it('ignores cards that are not on the Home', () => {
    trackHomeFeatureClick(MultiHomeFeatTitle.Dapps, 'home');
    trackHomeFeatureClick(MultiHomeFeatTitle.TEST_DAPP, 'more');
    expect(mockTrack).not.toHaveBeenCalled();
  });
});
