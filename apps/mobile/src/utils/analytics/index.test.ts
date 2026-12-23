import { track } from '@/utils/analytics';
import { mixpanel } from '@/utils/analytics/mixpanel';

jest.mock('@/utils/analytics/mixpanel', () => ({
  mixpanel: { track: jest.fn() },
}));

const mixpanelTrack = mixpanel.track as jest.Mock;

// AnalyticsEvents has no events yet, so the runtime tests go through a loose
// signature.
const trackAnyEvent = track as unknown as (
  event: string,
  props: Record<string, string | number | boolean>,
) => void;

// Mixed case, as checksummed addresses are.
const ADDRESS = '0x5853eD4f26A3fCeA565b3FBC698bb19cdF6DEB85';
const TX_HASH = `0x${'ab'.repeat(32)}`;

describe('track', () => {
  beforeEach(() => {
    mixpanelTrack.mockReset();
  });

  it('sends the event to Mixpanel', () => {
    trackAnyEvent('some_event', { source: 'home' });

    expect(mixpanelTrack).toHaveBeenCalledWith('some_event', {
      source: 'home',
    });
  });

  it('redacts addresses and transaction hashes', () => {
    const props = {
      path: `/address/${ADDRESS}`,
      note: `tx ${TX_HASH} done`,
      count: 3,
    };

    trackAnyEvent('some_event', props);

    expect(mixpanelTrack.mock.calls[0][1]).toEqual({
      path: '/address/[redacted]',
      note: 'tx [redacted] done',
      count: 3,
    });
    // The caller's object is left alone.
    expect(props.path).toContain(ADDRESS);
  });

  // `yarn typecheck` enforces this; Jest only transpiles.
  it('accepts only events listed in AnalyticsEvents', () => {
    // @ts-expect-error GA screen views are not Mixpanel events
    track('screen_view', { screen_name: 'Home' });
  });
});
