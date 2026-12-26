import { act, renderHook } from '@testing-library/react-native';
import { makeMutable } from 'react-native-reanimated';
import type { HomeTabName } from '@/hooks/navigation';
import { useIsFocusedCurrentTab } from './share';

const mockFocusedTab = makeMutable<string>('overview');

jest.mock('react-native-collapsible-tab-view/src/hooks', () => ({
  useTabsContext: () => ({ focusedTab: mockFocusedTab }),
}));

const focus = async (name: string) => {
  await act(async () => {
    mockFocusedTab.value = name;
    jest.runOnlyPendingTimers();
  });
};

describe('useIsFocusedCurrentTab', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockFocusedTab.value = 'overview';
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('reads initial focus on the first render, including a direct entry', () => {
    mockFocusedTab.value = 'token';
    const { result } = renderHook(() =>
      useIsFocusedCurrentTab('token' as HomeTabName),
    );

    expect(result.current).toEqual({ isFocused: true, isFocusing: true });
  });

  it('keeps a visited page mounted without rendering for unrelated switches', async () => {
    const renders = jest.fn();
    const { result } = renderHook(() => {
      renders();
      return useIsFocusedCurrentTab('nft' as HomeTabName);
    });
    await focus('overview');
    expect(result.current).toEqual({ isFocused: false, isFocusing: false });

    renders.mockClear();
    await focus('defi');
    expect(renders).not.toHaveBeenCalled();

    await focus('nft');
    expect(result.current).toEqual({ isFocused: true, isFocusing: true });
    // The pager reports an empty name under the Ongoing overlay.
    await focus('');
    expect(result.current).toEqual({ isFocused: true, isFocusing: false });

    renders.mockClear();
    await focus('token');
    await focus('defi');
    expect(renders).not.toHaveBeenCalled();

    await focus('nft');
    expect(result.current).toEqual({ isFocused: true, isFocusing: true });
  });
});
