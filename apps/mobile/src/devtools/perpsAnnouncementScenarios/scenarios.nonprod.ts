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
  /** What the tester should see: Chinese line, then English line. */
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
      group: '基础 / Basic',
      label: '真实接口 / Live API',
      expect:
        '请求后端接口，与生产一致。\nRequests the backend, same as production.',
    },
    {
      id: 'empty',
      group: '基础 / Basic',
      label: '空列表 / Empty list',
      expect: '不显示公告。\nNo announcement.',
      build: () => [],
    },
    {
      id: 'listing',
      group: '单一类型 / Single type',
      label: '上新 · BTC / Listing · BTC',
      expect:
        '绿色。当前交易对是 BTC 时（Pro、BTC 详情页）不显示；其它页面点击后关闭并打开 BTC。\nGreen. Hidden where BTC is the current market (Pro, BTC detail); elsewhere a tap dismisses it and opens BTC.',
      build: () => [listing('listing', 0, 'BTC')],
    },
    {
      id: 'listing_hip3',
      group: '单一类型 / Single type',
      label: '上新 · HIP-3 市场 / Listing · HIP-3 market',
      expect:
        '绿色。点击后关闭并打开该 HIP-3 市场（无 HIP-3 市场时不跳转）。\nGreen. Tap dismisses it and opens the HIP-3 market (none listed: no navigation).',
      build: ctx => [
        listing('listing_hip3', 0, ctx.hip3Coin ?? `xyz:${UNKNOWN_COIN}`),
      ],
    },
    {
      id: 'listing_unlisted',
      group: '单一类型 / Single type',
      label: '上新 · 市场不存在 / Listing · market not listed',
      expect:
        '绿色。点击只关闭，不跳转。\nGreen. Tap only dismisses it; no navigation.',
      build: () => [listing('listing_unlisted', 0, UNKNOWN_COIN)],
    },
    {
      id: 'transfer_pause',
      group: '单一类型 / Single type',
      label: '暂停充提 / Transfer pause',
      expect:
        '橙色。点击打开详情弹窗，点 Got it 后关闭。\nOrange. Tap opens the detail popup; Got it dismisses it.',
      build: () => [transferPause('transfer_pause', 0)],
    },
    {
      id: 'maintenance',
      group: '单一类型 / Single type',
      label: '维护 · 有结束时间 / Maintenance · with end time',
      expect:
        '橙色。标题显示本地开始时间 +「(30 min)」。\nOrange. Title shows the local start time + "(30 min)".',
      build: ctx => [maintenance('maintenance', 0, ctx)],
    },
    {
      id: 'maintenance_open_ended',
      group: '单一类型 / Single type',
      label: '维护 · 无结束时间 / Maintenance · no end time',
      expect:
        '橙色。标题只显示本地开始时间。\nOrange. Title shows only the local start time.',
      build: ctx => [maintenance('maintenance_open_ended', 0, ctx, false)],
    },
    {
      id: 'delisting_held',
      group: '仅持仓可见 / Holder only',
      label: '下架 · 持仓币种 / Delisting · held coin',
      expect:
        '红色，仅当账户有该币种持仓时显示。\nRed, when the account holds a position.',
      build: ctx => [delisting('delisting_held', 0, ctx, heldCoin(ctx))],
    },
    {
      id: 'delisting_not_held',
      group: '仅持仓可见 / Holder only',
      label: '下架 · 未持仓币种 / Delisting · coin not held',
      expect: '不显示公告。\nNo announcement.',
      build: ctx => [delisting('delisting_not_held', 0, ctx, UNKNOWN_COIN)],
    },
    {
      id: 'corporate_action_held',
      group: '仅持仓可见 / Holder only',
      label: '公司行动 · 持仓币种 / Corporate action · held coin',
      expect:
        '红色，仅当账户有该币种持仓时显示；详情为 Markdown。\nRed, when the account holds a position. Detail is Markdown.',
      build: ctx => [
        corporateAction('corporate_action_held', 0, ctx, heldCoin(ctx)),
      ],
    },
    {
      id: 'corporate_action_not_held',
      group: '仅持仓可见 / Holder only',
      label: '公司行动 · 未持仓币种 / Corporate action · coin not held',
      expect: '不显示公告。\nNo announcement.',
      build: ctx => [
        corporateAction('corporate_action_not_held', 0, ctx, UNKNOWN_COIN),
      ],
    },
    {
      id: 'priority',
      group: '优先级 / Priority',
      label: '绿 + 橙 + 红 / Green + orange + red',
      expect:
        '先显示红色（需有持仓）；关闭后显示橙色，再显示绿色。\nRed first (needs a position); dismiss it for orange, then green.',
      build: ctx => [
        listing('priority', 0, 'BTC'),
        maintenance('priority', 1, ctx),
        delisting('priority', 2, ctx, heldCoin(ctx)),
      ],
    },
    {
      id: 'same_tone',
      group: '优先级 / Priority',
      label: '两条橙色公告 / Two orange events',
      expect:
        '先显示暂停充提（按后端顺序）；关闭后显示维护。\nTransfer pause first (backend order); dismiss it for maintenance.',
      build: ctx => [
        transferPause('same_tone', 0),
        maintenance('same_tone', 1, ctx),
      ],
    },
    {
      id: 'long_title',
      group: '文案 / Copy',
      label: '超长标题 / Long title',
      expect:
        '单行显示，超出以省略号截断。\nOne line, truncated with an ellipsis.',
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
      group: '文案 / Copy',
      label: '无类型标签、无正文 / No type label, empty content',
      expect:
        '橙色标题，无加粗标签；弹窗只显示标题。\nOrange title without a bold label; popup shows only the title.',
      build: () => [
        event('no_label_no_content', 0, {
          type: 'transfer_pause',
          title: 'Deposits and withdrawals',
        }),
      ],
    },
    {
      id: 'invalid_items',
      group: '异常 / Errors',
      label: '未知类型与损坏数据 / Unknown type and broken items',
      expect:
        '只显示暂停充提，其余数据被丢弃。\nOnly the transfer pause shows; the rest is dropped.',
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
      group: '异常 / Errors',
      label: '返回不是列表 / Response is not a list',
      expect:
        '保留上一次的公告（请先选择其它场景）。\nKeeps the previous announcement (pick another scenario first).',
      build: () => ({ error: 'bad gateway' }),
    },
    {
      id: 'request_failed',
      group: '异常 / Errors',
      label: '请求失败 / Request fails',
      expect:
        '保留上一次的公告（请先选择其它场景）。\nKeeps the previous announcement (pick another scenario first).',
      build: () => {
        throw new Error('Mock hyperliquid_events request failure');
      },
    },
  ];

export const findPerpsAnnouncementScenario = (id: string) =>
  PERPS_ANNOUNCEMENT_SCENARIOS.find(scenario => scenario.id === id);
