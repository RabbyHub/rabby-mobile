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
jest.mock('react-native-reanimated', () => ({
  runOnUI:
    (fn: (...args: unknown[]) => void) =>
    (...args: unknown[]) =>
      fn(...args),
}));
// The scene-hosted variant of this hook only needs the context lookups; the
// legacy contract under test must not load the whole scene package.
jest.mock('@rabby-wallet/rn-collapsible-scene-view', () => ({
  useCollapsibleScene: () => ({
    activeTab: 'token',
    scrollToTab: jest.fn(),
  }),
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
});
