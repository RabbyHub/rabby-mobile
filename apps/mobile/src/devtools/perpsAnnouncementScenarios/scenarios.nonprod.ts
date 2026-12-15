/** Inputs the scenarios read from the live Perps state when they load. */
export type PerpsAnnouncementScenarioContext = {
  /** UTC seconds. */
  now: number;
  /** Coins the current Perps account holds. */
  heldCoins: string[];
  /** A HIP-3 market (`dex:COIN`) present in the market list, if any. */
  hip3Coin: string | null;
};

export type PerpsAnnouncementScenario = {
  id: string;
  group: string;
  label: string;
  /** What the tester should see. */
  expect: string;
  /** The raw response body; throwing simulates a failed request. */
  build?: (ctx: PerpsAnnouncementScenarioContext) => unknown;
};

/** Every mock event id starts with this, so they never collide with real ids. */
export const PERPS_ANNOUNCEMENT_SCENARIO_ID_PREFIX = 'mock-perps-announcement-';

/** A coin no account holds and no market lists. */
const UNKNOWN_COIN = 'MOCKNOTLISTED';
const HOUR = 60 * 60;

type RawEvent = {
  id: string;
  type: string;
  type_label: string;
  title: string;
  content: string;
  start_at: number | null;
  end_at: number | null;
  symbols: string[];
  source_url: string;
};

const event = (
  scenario: string,
  index: number,
  fields: Partial<RawEvent> & Pick<RawEvent, 'type' | 'title'>,
): RawEvent => ({
  id: `${PERPS_ANNOUNCEMENT_SCENARIO_ID_PREFIX}${scenario}-${index}`,
  type_label: '',
  content: '',
  start_at: null,
  end_at: null,
  symbols: [],
  source_url: '',
  ...fields,
});

const displayName = (coin: string) => coin.split(':').pop() ?? coin;

const listing = (scenario: string, index: number, coin: string) =>
  event(scenario, index, {
    type: 'listing',
    type_label: 'New',
    title: `${displayName(coin)}–USDC is live`,
    content: `${displayName(coin)}–USDC perpetuals are now available.`,
    symbols: [coin],
    source_url: 'https://app.hyperliquid.xyz/trade',
  });

const transferPause = (scenario: string, index: number) =>
  event(scenario, index, {
    type: 'transfer_pause',
    type_label: 'Paused',
    title: 'Deposits and withdrawals',
    content:
      'Deposits and withdrawals are temporarily paused while the bridge is upgraded.\n\nTrading is not affected.',
  });

const maintenance = (
  scenario: string,
  index: number,
  ctx: PerpsAnnouncementScenarioContext,
  withEnd = true,
) =>
  event(scenario, index, {
    type: 'maintenance',
    type_label: 'Maintenance',
    title: withEnd ? '{time} (30 min)' : '{time}',
    content:
      'There will be a network upgrade. Expect about 10 minutes of downtime.',
    start_at: ctx.now + 2 * HOUR,
    end_at: withEnd ? ctx.now + 2 * HOUR + HOUR / 2 : null,
    source_url: 'https://hyperliquid.statuspage.io',
  });

const delisting = (
  scenario: string,
  index: number,
  ctx: PerpsAnnouncementScenarioContext,
  coin: string,
) =>
  event(scenario, index, {
    type: 'delisting',
    type_label: 'Delisting',
    title: `${displayName(coin)}–USDC on {time}`,
    content: `Validators will vote on whether to delist ${displayName(
      coin,
    )}. Positions still open at delisting are settled at the oracle price.`,
    start_at: ctx.now + 24 * HOUR,
    symbols: [coin],
    source_url: 'https://app.hyperliquid.xyz/announcement',
  });

const corporateAction = (
  scenario: string,
  index: number,
  ctx: PerpsAnnouncementScenarioContext,
  coin: string,
) =>
  event(scenario, index, {
    type: 'corporate_action',
    type_label: 'Settlement',
    title: `${displayName(coin)} on {time}`,
    content: [
      `## ${displayName(coin)} corporate action`,
      '',
      '- Open positions are settled at the reference price.',
      '- New positions are disabled one hour before settlement.',
      '',
      '[Read the official notice](https://hyperliquid.gitbook.io)',
    ].join('\n'),
    start_at: ctx.now + 6 * HOUR,
    symbols: [coin],
    source_url: 'https://hyperliquid.gitbook.io',
  });

/** A held coin, or one nobody holds so the tester sees the gap. */
const heldCoin = (ctx: PerpsAnnouncementScenarioContext) =>
  ctx.heldCoins[0] ?? UNKNOWN_COIN;

export const PERPS_ANNOUNCEMENT_LIVE_SCENARIO_ID = 'live';

export const PERPS_ANNOUNCEMENT_SCENARIOS: readonly PerpsAnnouncementScenario[] =
  [
    {
      id: PERPS_ANNOUNCEMENT_LIVE_SCENARIO_ID,
      group: 'Basic',
      label: 'Live API',
      expect: 'Requests the backend, same as production.',
    },
    {
      id: 'empty',
      group: 'Basic',
      label: 'Empty list',
      expect: 'No announcement.',
      build: () => [],
    },
    {
      id: 'listing',
      group: 'Single type',
      label: 'Listing · BTC',
      expect: 'Green. Tap dismisses it and opens BTC.',
      build: () => [listing('listing', 0, 'BTC')],
    },
    {
      id: 'listing_hip3',
      group: 'Single type',
      label: 'Listing · HIP-3 market',
      expect:
        'Green. Tap dismisses it and opens the HIP-3 market (none listed: no navigation).',
      build: ctx => [
        listing('listing_hip3', 0, ctx.hip3Coin ?? `xyz:${UNKNOWN_COIN}`),
      ],
    },
    {
      id: 'listing_unlisted',
      group: 'Single type',
      label: 'Listing · market not listed',
      expect: 'Green. Tap only dismisses it; no navigation.',
      build: () => [listing('listing_unlisted', 0, UNKNOWN_COIN)],
    },
    {
      id: 'transfer_pause',
      group: 'Single type',
      label: 'Transfer pause',
      expect: 'Orange. Tap opens the detail popup; Got it dismisses it.',
      build: () => [transferPause('transfer_pause', 0)],
    },
    {
      id: 'maintenance',
      group: 'Single type',
      label: 'Maintenance · with end time',
      expect: 'Orange. Title shows the local start time + "(30 min)".',
      build: ctx => [maintenance('maintenance', 0, ctx)],
    },
    {
      id: 'maintenance_open_ended',
      group: 'Single type',
      label: 'Maintenance · no end time',
      expect: 'Orange. Title shows only the local start time.',
      build: ctx => [maintenance('maintenance_open_ended', 0, ctx, false)],
    },
    {
      id: 'delisting_held',
      group: 'Holder only',
      label: 'Delisting · held coin',
      expect: 'Red, when the account holds a position.',
      build: ctx => [delisting('delisting_held', 0, ctx, heldCoin(ctx))],
    },
    {
      id: 'delisting_not_held',
      group: 'Holder only',
      label: 'Delisting · coin not held',
      expect: 'No announcement.',
      build: ctx => [delisting('delisting_not_held', 0, ctx, UNKNOWN_COIN)],
    },
    {
      id: 'corporate_action_held',
      group: 'Holder only',
      label: 'Corporate action · held coin',
      expect: 'Red, when the account holds a position. Detail is Markdown.',
      build: ctx => [
        corporateAction('corporate_action_held', 0, ctx, heldCoin(ctx)),
      ],
    },
    {
      id: 'corporate_action_not_held',
      group: 'Holder only',
      label: 'Corporate action · coin not held',
      expect: 'No announcement.',
      build: ctx => [
        corporateAction('corporate_action_not_held', 0, ctx, UNKNOWN_COIN),
      ],
    },
    {
      id: 'priority',
      group: 'Priority',
      label: 'Green + orange + red',
      expect:
        'Red first (needs a position); dismiss it for orange, then green.',
      build: ctx => [
        listing('priority', 0, 'BTC'),
        maintenance('priority', 1, ctx),
        delisting('priority', 2, ctx, heldCoin(ctx)),
      ],
    },
    {
      id: 'same_tone',
      group: 'Priority',
      label: 'Two orange events',
      expect:
        'Transfer pause first (backend order); dismiss it for maintenance.',
      build: ctx => [
        transferPause('same_tone', 0),
        maintenance('same_tone', 1, ctx),
      ],
    },
    {
      id: 'long_title',
      group: 'Copy',
      label: 'Long title',
      expect: 'One line, truncated with an ellipsis.',
      build: ctx => [
        event('long_title', 0, {
          type: 'maintenance',
          type_label: 'Maintenance',
          title:
            'Scheduled network upgrade for validators and the bridge starting {time}, expect intermittent order placement delays',
          content: 'Long title scenario.',
          start_at: ctx.now + HOUR,
        }),
      ],
    },
    {
      id: 'no_label_no_content',
      group: 'Copy',
      label: 'No type label, empty content',
      expect: 'Orange title without a bold label; popup shows only the title.',
      build: () => [
        event('no_label_no_content', 0, {
          type: 'transfer_pause',
          title: 'Deposits and withdrawals',
        }),
      ],
    },
    {
      id: 'invalid_items',
      group: 'Errors',
      label: 'Unknown type and broken items',
      expect: 'Only the transfer pause shows; the rest is dropped.',
      build: () => [
        event('invalid_items', 0, { type: 'airdrop', title: 'Unknown type' }),
        { type: 'maintenance', title: 'No id' },
        { id: `${PERPS_ANNOUNCEMENT_SCENARIO_ID_PREFIX}no-title`, type: 'x' },
        null,
        'not an object',
        transferPause('invalid_items', 1),
      ],
    },
    {
      id: 'non_list_body',
      group: 'Errors',
      label: 'Response is not a list',
      expect: 'Keeps the previous announcement (pick another scenario first).',
      build: () => ({ error: 'bad gateway' }),
    },
    {
      id: 'request_failed',
      group: 'Errors',
      label: 'Request fails',
      expect: 'Keeps the previous announcement (pick another scenario first).',
      build: () => {
        throw new Error('Mock hyperliquid_events request failure');
      },
    },
  ];

export const findPerpsAnnouncementScenario = (id: string) =>
  PERPS_ANNOUNCEMENT_SCENARIOS.find(scenario => scenario.id === id);
