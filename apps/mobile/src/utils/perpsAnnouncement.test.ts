import type { PerpsEvent } from '@/core/apis/perpsEvents';

import {
  formatPerpsAnnouncementTitle,
  pickPerpsAnnouncement,
} from './perpsAnnouncement';

const event = (overrides: Partial<PerpsEvent>): PerpsEvent => ({
  content: '',
  end_at: null,
  id: 'id',
  source_url: '',
  start_at: null,
  symbols: [],
  title: 'title',
  type: 'listing',
  type_label: 'New',
  ...overrides,
});

describe('pickPerpsAnnouncement', () => {
  const events = [
    event({ id: 'listing', type: 'listing' }),
    event({ id: 'maintenance', type: 'maintenance' }),
    event({ id: 'delisting', symbols: ['xyz:SNXX'], type: 'delisting' }),
    event({ id: 'unknown', type: 'future_type' }),
  ];

  it('shows holder-only events to holders first, then orange, then green', () => {
    expect(
      pickPerpsAnnouncement({
        dismissedIds: {},
        events,
        heldCoins: new Set(['xyz:SNXX']),
      })?.id,
    ).toBe('delisting');
    expect(
      pickPerpsAnnouncement({ dismissedIds: {}, events, heldCoins: new Set() })
        ?.id,
    ).toBe('maintenance');
    expect(
      pickPerpsAnnouncement({
        dismissedIds: { maintenance: true },
        events,
        heldCoins: new Set(['BTC']),
      })?.id,
    ).toBe('listing');
    expect(
      pickPerpsAnnouncement({
        dismissedIds: { listing: true, maintenance: true },
        events,
        heldCoins: new Set(),
      }),
    ).toBeNull();
  });

  it('skips a listing for the market the screen already shows', () => {
    const listings = [
      event({ id: 'btc', symbols: ['BTC'], type: 'listing' }),
      event({ id: 'eth', symbols: ['ETH'], type: 'listing' }),
    ];
    const pick = (currentCoin?: string) =>
      pickPerpsAnnouncement({
        currentCoin,
        dismissedIds: {},
        events: listings,
        heldCoins: new Set(),
      })?.id;
    expect(pick()).toBe('btc');
    expect(pick('BTC')).toBe('eth');
    expect(pick('ETH')).toBe('btc');
  });
});

describe('formatPerpsAnnouncementTitle', () => {
  it('replaces every {time} with the local start time', () => {
    const startAt = Date.UTC(2026, 11, 10, 16, 0) / 1000;
    const title = formatPerpsAnnouncementTitle(
      { start_at: startAt, title: '{time} – {time}' },
      'en-US',
    );
    const [first, second] = title.split(' – ');
    expect(first).toBe(second);
    expect(first).toMatch(/^Dec 1[01], \d{2}:\d{2}$/);
    expect(
      formatPerpsAnnouncementTitle(
        { start_at: null, title: 'USELESS–USDC is live' },
        'en-US',
      ),
    ).toBe('USELESS–USDC is live');
  });
});
