import React, { type ReactNode } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { openapi } from '@/core/request';
import { createStoreActivityScope } from '@/core/state/storeActivity';
import { StoreActivityProvider } from '@/hooks/storeActivity/StoreActivityProvider';
import { useFeedbackUnreadCount } from './useFeedbackUnreadCount';

let openChatListeners: Set<() => void>;

jest.mock('./openFeedbackChat', () => {
  const listeners = new Set<() => void>();
  return {
    __listeners: listeners,
    subscribeFeedbackChatOpen: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
});

jest.mock('@/core/apis/device', () => ({
  makeDeviceUUID: () => ({ deviceUUID: 'shared-unread-device' }),
}));

jest.mock('@/core/request', () => ({
  openapi: {
    getClientFeedbackUnread: jest.fn(),
  },
}));

const getUnread = jest.mocked(openapi.getClientFeedbackUnread);

function emitOpenFeedbackChat() {
  openChatListeners.forEach(listener => listener());
}

describe('useFeedbackUnreadCount', () => {
  let appStateListeners: Set<(state: AppStateStatus) => void>;
  let appStateSpy: jest.SpyInstance;
  let originalAppState: AppStateStatus;

  beforeAll(() => {
    openChatListeners = (
      jest.requireMock('./openFeedbackChat') as {
        __listeners: Set<() => void>;
      }
    ).__listeners;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    originalAppState = AppState.currentState;
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      writable: true,
      value: 'active',
    });
    appStateListeners = new Set();
    appStateSpy = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, handler) => {
        appStateListeners.add(handler);
        return {
          remove: () => {
            appStateListeners.delete(handler);
          },
        };
      });

    // 确保每个用例从 0 开始，不受上个用例残留未读数影响
    act(() => {
      emitOpenFeedbackChat();
    });
    getUnread.mockResolvedValue({ unread_count: 3, status: null });
  });

  afterEach(() => {
    appStateSpy.mockRestore();
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      writable: true,
      value: originalAppState,
    });
    jest.useRealTimers();
  });

  it('shares a single polling loop across multiple mounted consumers and cleans up on last unmount', async () => {
    jest.useFakeTimers();

    const first = renderHook(() => useFeedbackUnreadCount());
    const second = renderHook(() => useFeedbackUnreadCount());

    await waitFor(() => {
      expect(first.result.current).toBe(3);
      expect(second.result.current).toBe(3);
    });
    expect(getUnread).toHaveBeenCalledTimes(1);
    expect(getUnread).toHaveBeenCalledWith({
      device_id: 'shared-unread-device',
    });

    getUnread.mockResolvedValueOnce({ unread_count: 5, status: null });
    await act(async () => {
      jest.advanceTimersByTime(10 * 1000);
    });

    await waitFor(() => {
      expect(first.result.current).toBe(5);
      expect(second.result.current).toBe(5);
    });
    expect(getUnread).toHaveBeenCalledTimes(2);

    first.unmount();
    getUnread.mockResolvedValueOnce({ unread_count: 2, status: null });
    await act(async () => {
      jest.advanceTimersByTime(10 * 1000);
    });
    await waitFor(() => expect(second.result.current).toBe(2));
    expect(getUnread).toHaveBeenCalledTimes(3);

    second.unmount();
    await act(async () => {
      jest.advanceTimersByTime(20 * 1000);
    });
    expect(getUnread).toHaveBeenCalledTimes(3);
  });

  it('pauses polling and avoids rerenders while screen scope is inactive, then resumes on refocus', async () => {
    jest.useFakeTimers();
    const scope = createStoreActivityScope({ active: true, label: 'home' });
    let renderCount = 0;

    const { result, unmount } = renderHook(
      () => {
        renderCount += 1;
        return useFeedbackUnreadCount();
      },
      {
        wrapper: ({ children }: { children: ReactNode }) =>
          React.createElement(StoreActivityProvider, { scope, children }),
      },
    );

    await waitFor(() => expect(result.current).toBe(3));
    expect(getUnread).toHaveBeenCalledTimes(1);

    // 模拟跳进客服页或其他页面：首页失焦后应立刻停止 10s 轮询
    act(() => {
      scope.setActive(false);
    });
    const inactiveRenderCount = renderCount;

    await act(async () => {
      jest.advanceTimersByTime(30 * 1000);
    });
    expect(getUnread).toHaveBeenCalledTimes(1);

    // 即使失焦期间从设置页打开客服触发清零，隐藏首页也不应发生重绘
    act(() => {
      emitOpenFeedbackChat();
    });
    expect(renderCount).toBe(inactiveRenderCount);

    // 回到首页后立即同步清零后的 0 并恢复轮询
    getUnread.mockResolvedValueOnce({ unread_count: 1, status: null });
    act(() => {
      scope.setActive(true);
    });
    await waitFor(() => expect(result.current).toBe(1));
    expect(getUnread).toHaveBeenCalledTimes(2);

    unmount();
    scope.dispose();
  });

  it('pauses polling when app goes to background and resumes on foreground', async () => {
    jest.useFakeTimers();

    const { result, unmount } = renderHook(() => useFeedbackUnreadCount());
    await waitFor(() => expect(result.current).toBe(3));
    expect(getUnread).toHaveBeenCalledTimes(1);

    act(() => {
      (AppState as { currentState: AppStateStatus }).currentState =
        'background';
      appStateListeners.forEach(fn => fn('background'));
    });

    await act(async () => {
      jest.advanceTimersByTime(30 * 1000);
    });
    expect(getUnread).toHaveBeenCalledTimes(1);

    getUnread.mockResolvedValueOnce({ unread_count: 4, status: null });
    act(() => {
      (AppState as { currentState: AppStateStatus }).currentState = 'active';
      appStateListeners.forEach(fn => fn('active'));
    });

    await waitFor(() => expect(result.current).toBe(4));
    expect(getUnread).toHaveBeenCalledTimes(2);

    unmount();
  });

  it('causes zero extra rerenders when unreadCount is already 0 and ignores stale in-flight responses', async () => {
    let resolveUnread!: (value: { unread_count: number; status: null }) => void;
    getUnread.mockReturnValue(
      new Promise(resolve => {
        resolveUnread = resolve;
      }),
    );

    let renderCount = 0;
    const { result, unmount } = renderHook(() => {
      renderCount += 1;
      return useFeedbackUnreadCount();
    });

    expect(result.current).toBe(0);
    expect(getUnread).toHaveBeenCalledTimes(1);
    const rendersBeforeOpen = renderCount;

    // 未读本就为 0 时打开客服：清零版本号递增但不触发多余重绘
    act(() => {
      emitOpenFeedbackChat();
    });
    expect(renderCount).toBe(rendersBeforeOpen);

    // 清零前发出的旧请求回包后应被丢弃
    await act(async () => {
      resolveUnread({ unread_count: 4, status: null });
    });

    expect(result.current).toBe(0);
    expect(renderCount).toBe(rendersBeforeOpen);
    unmount();
  });
});
