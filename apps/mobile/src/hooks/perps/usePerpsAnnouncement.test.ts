import { act, renderHook } from '@testing-library/react-native';

import { fetchPerpsEvents } from '@/core/apis/perpsEvents';

import {
  refreshPerpsAnnouncements,
  usePerpsAnnouncement,
} from './usePerpsAnnouncement';

jest.mock('@/core/apis/perpsEvents', () => ({ fetchPerpsEvents: jest.fn() }));
jest.mock('@/core/storage/mmkv', () => ({
  zustandByMMKV: (_key: string, initialValue: object) =>
    require('zustand').create(() => initialValue),
}));
jest.mock('@/core/utils/reexports', () => ({
  zCreate: require('zustand').create,
}));
jest.mock('@/hooks/perps/usePerpsStore', () => ({
  perpsStore: (selector: (state: object) => unknown) =>
    selector({ currentClearinghouseState: null }),
}));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: jest.fn() }));

const mockFetch = fetchPerpsEvents as jest.Mock;

const maintenance = () => ({
  content: '',
  end_at: null,
  id: 'maintenance',
  source_url: '',
  start_at: null,
  symbols: [],
  title: 'title',
  type: 'maintenance',
  type_label: 'Maintenance',
});

describe('refreshPerpsAnnouncements', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('keeps the announcement identity when a refresh brings no change', async () => {
    jest.setSystemTime(new Date('2030-01-01T00:00:00Z'));
    mockFetch.mockImplementation(async () => [maintenance()]);
    const { result } = renderHook(() => usePerpsAnnouncement());

    await act(() => refreshPerpsAnnouncements());
    const first = result.current;
    expect(first?.id).toBe('maintenance');

    jest.advanceTimersByTime(60 * 1000);
    await act(() => refreshPerpsAnnouncements());
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(result.current).toBe(first);
  });

  it('waits before retrying a failed request', async () => {
    jest.setSystemTime(new Date('2030-01-02T00:00:00Z'));
    mockFetch.mockRejectedValue(new Error('unavailable'));

    await refreshPerpsAnnouncements();
    await refreshPerpsAnnouncements();
    expect(mockFetch).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(15 * 1000);
    await refreshPerpsAnnouncements();
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});
