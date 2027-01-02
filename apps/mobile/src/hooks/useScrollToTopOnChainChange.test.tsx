import { act, renderHook } from '@testing-library/react-native';

import { useScrollToTopOnChainChange } from './useScrollToTopOnChainChange';

const mockScrollTo = jest.fn();
const mockNativeScrollTo = jest.fn();
const mockTabsContext: {
  refMap: {
    token: {
      current?: {
        getScrollResponder: () => {
          scrollTo: typeof mockNativeScrollTo;
          props?: { contentInset?: { top?: number } };
        };
      } | null;
    };
  };
  contentInset: { value: number };
  scrollY?: { value: number[] };
  scrollYCurrent?: { value: number };
  tabNames?: { value: string[] };
  focusedTab?: { value: string };
} = {
  refMap: { token: {} },
  contentInset: { value: 0 },
};

jest.mock('react-native-collapsible-tab-view/src/hooks', () => ({
  useScroller: () => mockScrollTo,
  useTabNameContext: () => 'token',
  useTabsContext: () => mockTabsContext,
}));
let mockNavigationIsFocused = true;
const mockFocusListeners = new Set<() => void>();
const mockBlurListeners = new Set<() => void>();
const mockNavigation = {
  isFocused: () => mockNavigationIsFocused,
  addListener: (event: string, listener: () => void) => {
    const listeners = event === 'blur' ? mockBlurListeners : mockFocusListeners;
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
}));
jest.mock('react-native-reanimated', () => ({
  runOnUI:
    (fn: (...args: unknown[]) => void) =>
    (...args: unknown[]) =>
      fn(...args),
}));

const flushFrames = () =>
  act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 350));
  });

type ScrollToTopProps = Parameters<typeof useScrollToTopOnChainChange>[0];

describe('useScrollToTopOnChainChange', () => {
  beforeEach(() => {
    mockScrollTo.mockClear();
    mockNativeScrollTo.mockClear();
    mockNavigationIsFocused = true;
    mockTabsContext.refMap.token = {};
    mockTabsContext.contentInset.value = 0;
    mockTabsContext.scrollY = undefined;
    mockTabsContext.scrollYCurrent = undefined;
    mockTabsContext.tabNames = undefined;
    mockTabsContext.focusedTab = undefined;
  });

  it('scrolls to top when the chain changes on the current tab', async () => {
    const { rerender } = renderHook(
      (props: ScrollToTopProps) => useScrollToTopOnChainChange(props),
      { initialProps: { chain: undefined, isCurrentTab: true } },
    );

    rerender({ chain: 'eth', isCurrentTab: true });
    await flushFrames();

    expect(mockScrollTo).toHaveBeenCalledTimes(2);
    expect(mockScrollTo).toHaveBeenLastCalledWith(
      {},
      0,
      0,
      false,
      expect.any(String),
    );
  });

  it('defers the scroll while the tab is not current and runs on refocus', async () => {
    const { rerender } = renderHook(
      (props: ScrollToTopProps) => useScrollToTopOnChainChange(props),
      { initialProps: { chain: undefined, isCurrentTab: true } },
    );

    rerender({ chain: 'eth', isCurrentTab: false });
    await flushFrames();
    expect(mockScrollTo).not.toHaveBeenCalled();

    rerender({ chain: 'eth', isCurrentTab: true });
    await flushFrames();
    expect(mockScrollTo).toHaveBeenCalledTimes(2);
    expect(mockScrollTo).toHaveBeenLastCalledWith(
      {},
      0,
      0,
      false,
      expect.any(String),
    );
  });

  it('scrolls to the visual top instead of the first row', async () => {
    mockTabsContext.contentInset.value = 36;
    mockTabsContext.refMap.token = {
      current: {
        getScrollResponder: () => ({ scrollTo: mockNativeScrollTo }),
      },
    };
    const { rerender } = renderHook(
      (props: ScrollToTopProps) => useScrollToTopOnChainChange(props),
      { initialProps: { chain: undefined, isCurrentTab: true } },
    );

    rerender({ chain: 'eth', isCurrentTab: true });
    await flushFrames();

    expect(mockNativeScrollTo).toHaveBeenLastCalledWith({
      x: 0,
      y: -36,
      animated: false,
    });
    expect(mockScrollTo).not.toHaveBeenCalled();
  });

  it.each([0, 32])(
    'uses the applied inset %s instead of the shared inset',
    async appliedInset => {
      mockTabsContext.contentInset.value = 36;
      mockTabsContext.refMap.token = {
        current: {
          getScrollResponder: () => ({
            scrollTo: mockNativeScrollTo,
            props: { contentInset: { top: appliedInset } },
          }),
        },
      };
      const { rerender } = renderHook(
        (props: ScrollToTopProps) => useScrollToTopOnChainChange(props),
        { initialProps: { chain: undefined, isCurrentTab: true } },
      );

      rerender({ chain: 'eth', isCurrentTab: true });
      await flushFrames();

      expect(mockNativeScrollTo).toHaveBeenLastCalledWith({
        x: 0,
        y: -appliedInset,
        animated: false,
      });
    },
  );

  it('resets scroll offset and shared scrollY when resetKey changes without a chain change', async () => {
    mockTabsContext.scrollY = { value: [0, 640, 0, 0] };
    mockTabsContext.scrollYCurrent = { value: 640 };
    mockTabsContext.tabNames = { value: ['overview', 'token', 'defi', 'nft'] };
    mockTabsContext.focusedTab = { value: 'token' };
    mockTabsContext.refMap.token = {
      current: {
        getScrollResponder: () => ({
          scrollTo: mockNativeScrollTo,
          props: { contentInset: { top: 0 } },
        }),
      },
    };

    const { result, rerender } = renderHook(
      (props: ScrollToTopProps) => useScrollToTopOnChainChange(props),
      {
        initialProps: {
          chain: undefined,
          resetKey: 'all:0x1,0x2:ready',
          isCurrentTab: true,
        },
      },
    );

    expect(result.current).toBe(false);

    rerender({
      chain: undefined,
      resetKey: 'single:0x2:ready',
      isCurrentTab: true,
    });

    expect(result.current).toBe(true);
    expect(mockTabsContext.scrollY.value[1]).toBe(0);
    expect(mockTabsContext.scrollYCurrent.value).toBe(0);
    expect(mockNativeScrollTo).toHaveBeenCalledWith({
      x: 0,
      y: -0,
      animated: false,
    });

    await flushFrames();
    expect(result.current).toBe(false);
    expect(mockNativeScrollTo).toHaveBeenCalledTimes(2);
  });

  it('defers resetKey scroll until the screen and tab become active', async () => {
    mockTabsContext.scrollY = { value: [0, 480, 0, 0] };
    mockTabsContext.scrollYCurrent = { value: 480 };
    mockTabsContext.tabNames = { value: ['overview', 'token', 'defi', 'nft'] };
    mockTabsContext.focusedTab = { value: 'token' };
    mockTabsContext.refMap.token = {
      current: {
        getScrollResponder: () => ({
          scrollTo: mockNativeScrollTo,
          props: { contentInset: { top: 0 } },
        }),
      },
    };

    const { rerender } = renderHook(
      (props: ScrollToTopProps) => useScrollToTopOnChainChange(props),
      {
        initialProps: {
          chain: undefined,
          resetKey: 'all:0x1,0x2:ready',
          isCurrentTab: true,
        },
      },
    );

    rerender({
      chain: undefined,
      resetKey: 'single:0x2:ready',
      isCurrentTab: false,
    });
    await flushFrames();
    expect(mockNativeScrollTo).not.toHaveBeenCalled();

    rerender({
      chain: undefined,
      resetKey: 'single:0x2:ready',
      isCurrentTab: true,
    });
    await flushFrames();
    expect(mockTabsContext.scrollY.value[1]).toBe(0);
    expect(mockTabsContext.scrollYCurrent.value).toBe(0);
    expect(mockNativeScrollTo).toHaveBeenCalledTimes(2);
  });

  it('holds the scroll while the screen is covered and runs it on refocus', async () => {
    const { rerender } = renderHook(
      (props: ScrollToTopProps) => useScrollToTopOnChainChange(props),
      { initialProps: { chain: undefined, isCurrentTab: true } },
    );

    // `isCurrentTab` still reports the tab as current, as under a deferred blur.
    mockNavigationIsFocused = false;
    rerender({ chain: 'eth', isCurrentTab: true });
    await flushFrames();
    expect(mockScrollTo).not.toHaveBeenCalled();

    mockNavigationIsFocused = true;
    act(() => {
      mockFocusListeners.forEach(listener => listener());
    });
    await flushFrames();

    expect(mockScrollTo).toHaveBeenCalledTimes(2);
  });

  it('does not re-render a tab that is not current when the screen refocuses', async () => {
    let renderCount = 0;
    const { rerender } = renderHook(
      (props: ScrollToTopProps) => {
        renderCount += 1;
        return useScrollToTopOnChainChange(props);
      },
      { initialProps: { chain: undefined, isCurrentTab: false } },
    );

    rerender({ chain: 'eth', isCurrentTab: false });
    await flushFrames();
    const rendersBeforeFocus = renderCount;

    act(() => {
      mockFocusListeners.forEach(listener => listener());
    });
    await flushFrames();

    expect(renderCount).toBe(rendersBeforeFocus);
    expect(mockScrollTo).not.toHaveBeenCalled();
  });

  it('stops an anchor timer that is already armed when the screen blurs and resumes on refocus', async () => {
    let renderCount = 0;
    const { rerender, result } = renderHook(
      (props: ScrollToTopProps) => {
        renderCount += 1;
        return useScrollToTopOnChainChange(props);
      },
      { initialProps: { chain: undefined, isCurrentTab: true } },
    );

    // The reset starts while the screen is focused and arms the anchor timer.
    rerender({ chain: 'eth', isCurrentTab: true });
    expect(mockScrollTo).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(true);

    // `isCurrentTab` stays true, as under a deferred blur.
    mockNavigationIsFocused = false;
    act(() => {
      mockBlurListeners.forEach(listener => listener());
    });
    const rendersAfterBlur = renderCount;
    await flushFrames();

    expect(renderCount).toBe(rendersAfterBlur);
    expect(result.current).toBe(true);
    expect(mockScrollTo).toHaveBeenCalledTimes(1);

    mockNavigationIsFocused = true;
    act(() => {
      mockFocusListeners.forEach(listener => listener());
    });
    await flushFrames();

    expect(result.current).toBe(false);
    expect(mockScrollTo).toHaveBeenCalledTimes(3);
  });
});
