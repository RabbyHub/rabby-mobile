import type { Tab } from '@/core/services/browserService';
import {
  browserApis,
  getBrowserTabsSnapshot,
  hydrateBrowserTabs,
  resetTabsStore,
} from './useBrowser';

jest.mock('@/core/serviceApi/browser', () => ({
  browserServiceApi: { updateBrowserTabs: jest.fn(async () => undefined) },
  removeBrowserScreenshot: jest.fn(async () => undefined),
}));

const makeTab = (id: string, isTerminate: boolean): Tab => ({
  id,
  url: `https://${id}.example`,
  initialUrl: `https://${id}.example`,
  openTime: 1,
  isDapp: true,
  isTerminate,
});

const isTerminated = () =>
  Object.fromEntries(
    getBrowserTabsSnapshot().tabs.map(tab => [tab.id, !!tab.isTerminate]),
  );

describe('closing a browser tab', () => {
  beforeEach(async () => {
    resetTabsStore();
    await hydrateBrowserTabs(async () => ({
      activeTabId: 'active',
      tabs: [
        makeTab('unloaded', true),
        makeTab('active', false),
        makeTab('neighbour', true),
      ],
    }));
  });

  afterEach(() => {
    resetTabsStore();
  });

  it('marks only the neighbour it activates as loaded', () => {
    browserApis.closeTab('active');

    expect(getBrowserTabsSnapshot().activeTabId).toBe('neighbour');
    expect(isTerminated()).toEqual({ unloaded: true, neighbour: false });
  });

  it('leaves unloaded tabs alone when an inactive tab is closed', () => {
    browserApis.closeTab('neighbour');

    expect(getBrowserTabsSnapshot().activeTabId).toBe('active');
    expect(isTerminated()).toEqual({ unloaded: true, active: false });
  });
});
