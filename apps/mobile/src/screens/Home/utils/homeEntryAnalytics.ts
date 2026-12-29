import { MultiHomeFeatTitle } from '@/constant/newStyle';
import {
  track,
  type HomeEntryClickedProperties,
  type HomeEntryId,
} from '@/utils/analytics';
import type { HomeFeaturePlace } from './homeFeatureLayout';

// `home_entry_clicked` reports a tap that does something on one of the Home's
// controls or feature cards. Swipes, automatic refreshes and navigation the
// app starts by itself are not reported.

type HomeEntryPlacement = Pick<
  HomeEntryClickedProperties,
  'screen_id' | 'entry_section' | 'entry_name'
>;

type HomeFeatureEntryId = Extract<
  HomeEntryId,
  | 'swap'
  | 'bridge'
  | 'send'
  | 'receive'
  | 'perps'
  | 'transactions'
  | 'stocks'
  | 'approvals'
  | 'memecoin'
  | 'watchlist'
  | 'lending'
  | 'gas_deposit'
  | 'convert_dust'
  | 'rabby_points'
  | 'settings'
  | 'support'
>;

type PerpsCardEntryId = Extract<HomeEntryId, 'perps_card' | 'perps_card_close'>;

export type HomeControlId = Exclude<
  HomeEntryId,
  HomeFeatureEntryId | PerpsCardEntryId
>;

/** Controls that always sit in the same place on the Home. */
const HOME_CONTROLS: Record<HomeControlId, HomeEntryPlacement> = {
  balance_visibility: {
    screen_id: 'home',
    entry_section: 'header',
    entry_name: 'Balance Visibility',
  },
  header_feedback: {
    screen_id: 'home',
    entry_section: 'header',
    entry_name: 'Feedback',
  },
  header_add: { screen_id: 'home', entry_section: 'header', entry_name: 'Add' },
  header_settings: {
    screen_id: 'home',
    entry_section: 'header',
    entry_name: 'Settings',
  },
  header_edit: {
    screen_id: 'home_more_features',
    entry_section: 'header',
    entry_name: 'Edit',
  },
  portfolio_expand: {
    screen_id: 'home',
    entry_section: 'balance_card',
    entry_name: 'Portfolio Expand',
  },
  balance_change_24h: {
    screen_id: 'home',
    entry_section: 'balance_card',
    entry_name: '24h Balance Change',
  },
  wallet_selector: {
    screen_id: 'home',
    entry_section: 'balance_card',
    entry_name: 'Wallet Selector',
  },
  // The new-user card under the balance, on the Home's first floor.
  deposit_assets_card: {
    screen_id: 'home',
    entry_section: 'balance_card',
    entry_name: 'Deposit Assets Card',
  },
  bottom_home: {
    screen_id: 'home_more_features',
    entry_section: 'bottom_bar',
    entry_name: 'Bottom Home',
  },
  search_website: {
    screen_id: 'home_more_features',
    entry_section: 'bottom_bar',
    entry_name: 'Search Website',
  },
};

/** Properties only some controls carry, with the state after the click. */
type HomeControlExtras = {
  balance_visibility: Required<
    Pick<HomeEntryClickedProperties, 'balance_visibility_after'>
  >;
  balance_change_24h: Required<
    Pick<HomeEntryClickedProperties, 'balance_change_24h_after'>
  >;
};

export function trackHomeControlClick<Id extends HomeControlId>(
  entryId: Id,
  ...[extras]: Id extends keyof HomeControlExtras ? [HomeControlExtras[Id]] : []
) {
  const properties: HomeEntryClickedProperties = {
    ...HOME_CONTROLS[entryId],
    entry_id: entryId,
    ...extras,
  };
  track('home_entry_clicked', properties);
}

/** Where a Perps position card is shown: the Home, or the Ongoing tab. */
export type PerpsCardPlace = 'home' | 'ongoing';

const PERPS_CARD_ENTRY_NAMES: Record<PerpsCardEntryId, string> = {
  perps_card: 'Perps Card',
  perps_card_close: 'Perps Card Close',
};

/**
 * The Home and the Ongoing tab show the same Perps position cards, so a tap is
 * reported on the screen it was made on.
 */
export function trackPerpsCardClick(
  entryId: PerpsCardEntryId,
  place: PerpsCardPlace,
) {
  track('home_entry_clicked', {
    screen_id: place,
    entry_section: 'perps_card',
    entry_id: entryId,
    entry_name: PERPS_CARD_ENTRY_NAMES[entryId],
  });
}

/** The pages of the second floor: "More Features", or a website category. */
export type HomeDrawerPage = 'more_features' | 'websites';

/**
 * Home and search sit under every page of the second floor, but they are
 * reported only under "More Features", the page their `screen_id` names.
 */
export function trackHomeBottomBarClick(
  entryId: 'bottom_home' | 'search_website',
  page: HomeDrawerPage,
) {
  if (page !== 'more_features') {
    return;
  }
  trackHomeControlClick(entryId);
}

/** Feature cards. Cards without an entry here are not reported. */
const HOME_FEATURE_ENTRIES: Partial<
  Record<
    MultiHomeFeatTitle,
    { entry_id: HomeFeatureEntryId; entry_name: string }
  >
> = {
  [MultiHomeFeatTitle.Swap]: { entry_id: 'swap', entry_name: 'Swap' },
  [MultiHomeFeatTitle.Bridge]: { entry_id: 'bridge', entry_name: 'Bridge' },
  [MultiHomeFeatTitle.Send]: { entry_id: 'send', entry_name: 'Send' },
  [MultiHomeFeatTitle.Receive]: { entry_id: 'receive', entry_name: 'Receive' },
  [MultiHomeFeatTitle.Perps]: { entry_id: 'perps', entry_name: 'Perps' },
  [MultiHomeFeatTitle.History]: {
    entry_id: 'transactions',
    entry_name: 'Transactions',
  },
  [MultiHomeFeatTitle.Stocks]: { entry_id: 'stocks', entry_name: 'Stocks' },
  [MultiHomeFeatTitle.Approvals]: {
    entry_id: 'approvals',
    entry_name: 'Approvals',
  },
  [MultiHomeFeatTitle.MemeCoin]: {
    entry_id: 'memecoin',
    entry_name: 'Memecoin',
  },
  [MultiHomeFeatTitle.Watchlist]: {
    entry_id: 'watchlist',
    entry_name: 'Watchlist',
  },
  [MultiHomeFeatTitle.Lending]: { entry_id: 'lending', entry_name: 'Lending' },
  [MultiHomeFeatTitle.GasAccount]: {
    entry_id: 'gas_deposit',
    entry_name: 'Gas Deposit',
  },
  [MultiHomeFeatTitle.ConvertDust]: {
    entry_id: 'convert_dust',
    entry_name: 'Convert Dust',
  },
  [MultiHomeFeatTitle.Points]: {
    entry_id: 'rabby_points',
    entry_name: 'Rabby Points',
  },
  [MultiHomeFeatTitle.Settings]: {
    entry_id: 'settings',
    entry_name: 'Settings',
  },
  [MultiHomeFeatTitle.Support]: {
    entry_id: 'support',
    entry_name: 'Support',
  },
};

/**
 * The user moves feature cards between the two floors, so a card is reported
 * on the floor it was tapped on.
 */
export function trackHomeFeatureClick(
  key: MultiHomeFeatTitle,
  place: HomeFeaturePlace,
) {
  const entry = HOME_FEATURE_ENTRIES[key];
  if (!entry) {
    return;
  }
  track('home_entry_clicked', {
    screen_id: place === 'home' ? 'home' : 'home_more_features',
    entry_section: 'features',
    ...entry,
  });
}
