import { InteractionManager, Platform } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { StackActions } from '@react-navigation/native';

import { RootNames } from '@/constant/layout';
import { perfEvents } from '@/core/utils/perf';

const mockGetReadyNavigationInstance = jest.fn();
let mockKeyringUnlocked = true;
let mockUnlockSessionValid = false;

jest.mock('@/core/apis/lock', () => ({
  isUnlockSessionValid: () => mockUnlockSessionValid,
}));

jest.mock('@/core/serviceApi/keyring', () => ({
  isKeyringUnlockedSnapshot: () => mockKeyringUnlocked,
}));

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
    mockKeyringUnlocked = true;
    mockUnlockSessionValid = false;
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

  it('pushes fullscreen FeedbackChat, clears covering overlays, and increments refreshKey', () => {
    const dispatch = jest.fn();
    const onGlobalClear = jest.fn();
    const clearSub = perfEvents.subscribe(
      'GLOBAL_CLEAR_ALL_COVERED_COMPONENTS',
      onGlobalClear,
    );
    mockGetReadyNavigationInstance.mockReturnValue({
      getCurrentRoute: () => ({ name: RootNames.Home }),
      getRootState: () => ({
        index: 0,
        routes: [{ name: RootNames.StackRoot }],
      }),
      dispatch,
    });

    const { result } = renderHook(() => useFeedbackChatRefreshKey());
    const beforeKey = result.current;

    act(() => {
      openFeedbackChat();
    });

    clearSub.remove();
    expect(result.current).toBe(beforeKey + 1);
    expect(onGlobalClear).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(
      StackActions.push(RootNames.StackSettings, {
        screen: RootNames.FeedbackChat,
        params: {},
      }),
    );
  });

  it('pushes FeedbackChat directly inside StackSettings when already on Settings stack', () => {
    const dispatch = jest.fn();
    mockGetReadyNavigationInstance.mockReturnValue({
      getCurrentRoute: () => ({ name: RootNames.Settings }),
      getRootState: () => ({
        index: 1,
        routes: [
          { name: RootNames.StackRoot },
          { name: RootNames.StackSettings },
        ],
      }),
      dispatch,
    });

    act(() => {
      openFeedbackChat();
    });

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(
      StackActions.push(RootNames.FeedbackChat, {}),
    );
  });

  it('skips push and overlay clear when already on FeedbackChat while still incrementing refreshKey', () => {
    const dispatch = jest.fn();
    const onGlobalClear = jest.fn();
    const clearSub = perfEvents.subscribe(
      'GLOBAL_CLEAR_ALL_COVERED_COMPONENTS',
      onGlobalClear,
    );
    mockGetReadyNavigationInstance.mockReturnValue({
      getCurrentRoute: () => ({ name: RootNames.FeedbackChat }),
      dispatch,
    });

    const { result } = renderHook(() => useFeedbackChatRefreshKey());
    const beforeKey = result.current;

    act(() => {
      openFeedbackChat();
    });

    clearSub.remove();
    expect(result.current).toBe(beforeKey + 1);
    expect(onGlobalClear).not.toHaveBeenCalled();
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

  it('safely no-ops push and preserves refreshKey when navigation instance is not ready', () => {
    mockGetReadyNavigationInstance.mockReturnValue(null);
    const { result } = renderHook(() => useFeedbackChatRefreshKey());
    const beforeKey = result.current;

    expect(() => {
      act(() => {
        openFeedbackChat();
      });
    }).not.toThrow();
    expect(result.current).toBe(beforeKey);
  });

  it.each([RootNames.Unlock, RootNames.GetStarted])(
    'bails out of pushing and preserves refreshKey when current route is %s',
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

      expect(result.current).toBe(beforeKey);
      expect(dispatch).not.toHaveBeenCalled();
    },
  );

  it('bails out of pushing and preserves refreshKey while keyring is locked (including deferred iOS push)', () => {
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
      getCurrentRoute: () => ({ name: RootNames.SetupWallet }),
      dispatch,
    });

    const { result } = renderHook(() => useFeedbackChatRefreshKey());
    const beforeKey = result.current;

    // 未解锁/引导态直接触发不压栈且不误清红点
    mockKeyringUnlocked = false;
    act(() => {
      openFeedbackChat();
    });
    expect(dispatch).not.toHaveBeenCalled();
    expect(result.current).toBe(beforeKey);

    // iOS 延迟压栈窗口内进入锁屏态同样不压栈、不误清红点
    mockKeyringUnlocked = true;
    act(() => {
      openFeedbackChat({ deferOnIOS: true });
      runAfterTask?.();
      mockKeyringUnlocked = false;
      jest.advanceTimersByTime(300);
    });
    expect(dispatch).not.toHaveBeenCalled();
    expect(result.current).toBe(beforeKey);

    // 免密会话冷启动进首页（keyring 尚未解锁但 unlock session 有效）允许正常打开客服页
    mockKeyringUnlocked = false;
    mockUnlockSessionValid = true;
    mockGetReadyNavigationInstance.mockReturnValue({
      getCurrentRoute: () => ({ name: RootNames.Home }),
      dispatch,
    });
    act(() => {
      jest.advanceTimersByTime(600);
      openFeedbackChat();
    });
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(beforeKey + 1);

    // 已解锁后在添加钱包页（如 SelectAddMethod）正常允许打开客服页
    mockKeyringUnlocked = true;
    mockUnlockSessionValid = false;
    mockGetReadyNavigationInstance.mockReturnValue({
      getCurrentRoute: () => ({ name: RootNames.SelectAddMethod }),
      dispatch,
    });
    act(() => {
      jest.advanceTimersByTime(600);
      openFeedbackChat();
    });
    expect(dispatch).toHaveBeenCalledTimes(2);
    expect(result.current).toBe(beforeKey + 2);

    runAfterSpy.mockRestore();
  });
});
