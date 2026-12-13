import { InteractionManager, Platform } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { StackActions } from '@react-navigation/native';

import { RootNames } from '@/constant/layout';
import { perfEvents } from '@/core/utils/perf';

const mockGetReadyNavigationInstance = jest.fn();

jest.mock('@/core/utils/reexports', () => ({
  zCreate: jest.requireActual('zustand').create,
}));

jest.mock('@/utils/navigation', () => ({
  getReadyNavigationInstance: () => mockGetReadyNavigationInstance(),
}));

import {
  openFeedbackChat,
  useFeedbackChatRefreshKey,
} from './openFeedbackChat';

const originalOS = Platform.OS;

const setPlatform = (os: typeof Platform.OS) => {
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    value: os,
  });
};

describe('openFeedbackChat', () => {
  let baseTimeMs = new Date('2026-12-11T00:00:00Z').getTime();

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    // 每个用例单调递增基准时钟，避免跨用例命中模块级 500ms 防抖窗口
    baseTimeMs += 5000;
    jest.setSystemTime(baseTimeMs);
    setPlatform('ios');
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    setPlatform(originalOS);
  });

  it('pushes fullscreen FeedbackChat and increments refreshKey', () => {
    const dispatch = jest.fn();
    mockGetReadyNavigationInstance.mockReturnValue({
      getCurrentRoute: () => ({ name: RootNames.Home }),
      dispatch,
    });

    const { result } = renderHook(() => useFeedbackChatRefreshKey());
    const beforeKey = result.current;

    act(() => {
      openFeedbackChat();
    });

    expect(result.current).toBe(beforeKey + 1);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(
      StackActions.push(RootNames.StackSettings, {
        screen: RootNames.FeedbackChat,
        params: {},
      }),
    );
  });

  it('skips push when already on FeedbackChat while still incrementing refreshKey', () => {
    const dispatch = jest.fn();
    mockGetReadyNavigationInstance.mockReturnValue({
      getCurrentRoute: () => ({ name: RootNames.FeedbackChat }),
      dispatch,
    });

    const { result } = renderHook(() => useFeedbackChatRefreshKey());
    const beforeKey = result.current;

    act(() => {
      openFeedbackChat();
    });

    expect(result.current).toBe(beforeKey + 1);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('throttles rapid double-taps within 500ms and allows push again after 500ms', () => {
    const dispatch = jest.fn();
    mockGetReadyNavigationInstance.mockReturnValue({
      getCurrentRoute: () => ({ name: RootNames.Home }),
      dispatch,
    });

    act(() => {
      openFeedbackChat();
      jest.advanceTimersByTime(200);
      openFeedbackChat();
    });
    expect(dispatch).toHaveBeenCalledTimes(1);

    // 超过 500ms 防抖窗口后允许再次压栈
    act(() => {
      jest.advanceTimersByTime(350);
      openFeedbackChat();
    });
    expect(dispatch).toHaveBeenCalledTimes(2);
  });

  it('defers push on iOS when deferOnIOS is true, and pushes immediately on Android', () => {
    const dispatch = jest.fn();
    let runAfterTask: (() => void) | null = null;
    const runAfterSpy = jest
      .spyOn(InteractionManager, 'runAfterInteractions')
      .mockImplementation((task?: (() => void) | { gen: () => unknown }) => {
        if (typeof task === 'function') {
          runAfterTask = task;
        }
        return {
          then: jest.fn(),
          done: jest.fn(),
          cancel: jest.fn(),
        } as unknown as ReturnType<
          typeof InteractionManager.runAfterInteractions
        >;
      });

    mockGetReadyNavigationInstance.mockReturnValue({
      getCurrentRoute: () => ({ name: RootNames.Home }),
      dispatch,
    });

    // iOS：先等交互完成，再延迟 250ms 压栈
    act(() => {
      openFeedbackChat({ deferOnIOS: true });
    });
    expect(dispatch).not.toHaveBeenCalled();
    expect(runAfterSpy).toHaveBeenCalledTimes(1);

    act(() => {
      runAfterTask?.();
      jest.advanceTimersByTime(249);
    });
    expect(dispatch).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(dispatch).toHaveBeenCalledTimes(1);

    // Android：忽略 deferOnIOS，立即同步压栈
    setPlatform('android');
    act(() => {
      jest.advanceTimersByTime(600);
      openFeedbackChat({ deferOnIOS: true });
    });
    expect(dispatch).toHaveBeenCalledTimes(2);

    runAfterSpy.mockRestore();
  });

  it('safely no-ops push when navigation instance is not ready', () => {
    mockGetReadyNavigationInstance.mockReturnValue(null);
    const { result } = renderHook(() => useFeedbackChatRefreshKey());
    const beforeKey = result.current;

    expect(() => {
      act(() => {
        openFeedbackChat();
      });
    }).not.toThrow();
    expect(result.current).toBe(beforeKey + 1);
  });

  it.each([RootNames.Unlock, RootNames.GetStarted, RootNames.StackGetStarted])(
    'bails out of pushing when current route is %s',
    blockedRoute => {
      const dispatch = jest.fn();
      mockGetReadyNavigationInstance.mockReturnValue({
        getCurrentRoute: () => ({ name: blockedRoute }),
        dispatch,
      });

      const { result } = renderHook(() => useFeedbackChatRefreshKey());
      const beforeKey = result.current;

      act(() => {
        openFeedbackChat();
      });

      expect(result.current).toBe(beforeKey + 1);
      expect(dispatch).not.toHaveBeenCalled();
    },
  );

  it('cancels pending iOS deferred push when GLOBAL_CLEAR_ALL_COVERED_COMPONENTS fires', () => {
    const dispatch = jest.fn();
    let runAfterTask: (() => void) | null = null;
    const cancelInteraction = jest.fn();
    const runAfterSpy = jest
      .spyOn(InteractionManager, 'runAfterInteractions')
      .mockImplementation((task?: (() => void) | { gen: () => unknown }) => {
        if (typeof task === 'function') {
          runAfterTask = task;
        }
        return {
          then: jest.fn(),
          done: jest.fn(),
          cancel: cancelInteraction,
        } as unknown as ReturnType<
          typeof InteractionManager.runAfterInteractions
        >;
      });

    mockGetReadyNavigationInstance.mockReturnValue({
      getCurrentRoute: () => ({ name: RootNames.Home }),
      dispatch,
    });

    // 情况 1：尚在 InteractionManager 阶段被清场事件打断
    act(() => {
      openFeedbackChat({ deferOnIOS: true });
      perfEvents.emit('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS');
    });
    expect(cancelInteraction).toHaveBeenCalledTimes(1);

    // 情况 2：已进入 250ms 延迟计时器阶段被清场事件打断
    act(() => {
      openFeedbackChat({ deferOnIOS: true });
      runAfterTask?.();
      jest.advanceTimersByTime(100);
      perfEvents.emit('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS');
      jest.advanceTimersByTime(500);
    });
    expect(dispatch).not.toHaveBeenCalled();

    runAfterSpy.mockRestore();
  });
});
