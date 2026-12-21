let mockIsNonPublicProductionEnv = true;

jest.mock('@/constant', () => ({
  get isNonPublicProductionEnv() {
    return mockIsNonPublicProductionEnv;
  },
}));
jest.mock('@/core/storage/mmkv', () => ({
  zustandByMMKV: (_key: string, initialValue: object) =>
    require('zustand').create(() => initialValue),
}));
jest.mock('@/hooks/perps/usePerpsStore', () => ({
  perpsStore: {
    getState: () => ({
      currentClearinghouseState: {
        assetPositions: [{ position: { coin: 'ETH' } }],
      },
      marketDataMap: {},
    }),
  },
}));
jest.mock('@/core/request', () => ({ openapi: {} }));

import {
  getPerpsAnnouncementScenarioSource,
  perpsAnnouncementScenarioSetting,
} from './source.nonprod';

describe('getPerpsAnnouncementScenarioSource', () => {
  beforeEach(() => {
    mockIsNonPublicProductionEnv = true;
    perpsAnnouncementScenarioSetting.setState({
      enabled: true,
      scenarioId: 'priority',
    });
  });

  it('serves validated scenario events, holder-only ones keyed to held coins', async () => {
    const events = await getPerpsAnnouncementScenarioSource()!.load();
    expect(events.map(event => event.type)).toEqual([
      'listing',
      'maintenance',
      'delisting',
    ]);
    expect(events[2].symbols).toEqual(['ETH']);
  });

  it('falls back to the backend when off, on Live API, or in production', () => {
    perpsAnnouncementScenarioSetting.setState({ scenarioId: 'live' });
    expect(getPerpsAnnouncementScenarioSource()).toBeNull();

    perpsAnnouncementScenarioSetting.setState({
      enabled: false,
      scenarioId: 'priority',
    });
    expect(getPerpsAnnouncementScenarioSource()).toBeNull();

    perpsAnnouncementScenarioSetting.setState({ enabled: true });
    mockIsNonPublicProductionEnv = false;
    expect(getPerpsAnnouncementScenarioSource()).toBeNull();
  });
});
