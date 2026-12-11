import { AppState, type AppStateStatus } from 'react-native';

import { makeDeviceUUID } from '@/core/apis/device';
import { openapi } from '@/core/request';
import type { ReadonlyStoreApi } from '@/core/state/storeActivity';
import { zCreate } from '@/core/utils/reexports';
import { useActivityStore } from '@/hooks/storeActivity/useActivityStore';
import { subscribeFeedbackChatOpen } from './openFeedbackChat';

const FEEDBACK_UNREAD_POLLING_INTERVAL_MS = 10 * 1000;

type FeedbackUnreadState = {
  unreadCount: number;
};

/** 客服未读数共享状态：仅在活跃页面 + 前台时维持单份 10s 轮询，打开客服即清零 */
const feedbackUnreadStore = zCreate<FeedbackUnreadState>(() => ({
  unreadCount: 0,
}));

let activeSubscriberCount = 0;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let appStateSubscription: { remove: () => void } | null = null;
let fetchInFlight = false;
let sessionEpoch = 0;
let clearVersion = 0;

function isAppActive(state: AppStateStatus = AppState.currentState): boolean {
  return state === 'active';
}

async function fetchFeedbackUnreadCount() {
  if (fetchInFlight || activeSubscriberCount <= 0 || !isAppActive()) {
    return;
  }

  const epoch = sessionEpoch;
  const clearVer = clearVersion;
  fetchInFlight = true;

  try {
    const res = await openapi.getClientFeedbackUnread({
      device_id: makeDeviceUUID().deviceUUID,
    });
    // 若期间暂停轮询或已主动清零未读数，丢弃过期响应
    if (epoch === sessionEpoch && clearVer === clearVersion) {
      const nextCount = Math.max(0, Number(res?.unread_count) || 0);
      feedbackUnreadStore.setState(prev =>
        prev.unreadCount === nextCount ? prev : { unreadCount: nextCount },
      );
    }
  } catch {
    // 轮询失败保持静默，等待下一次轮询重试
  } finally {
    if (epoch === sessionEpoch) {
      fetchInFlight = false;
    }
  }
}

function startPolling() {
  if (pollTimer || activeSubscriberCount <= 0 || !isAppActive()) {
    return;
  }
  fetchFeedbackUnreadCount();
  pollTimer = setInterval(() => {
    fetchFeedbackUnreadCount();
  }, FEEDBACK_UNREAD_POLLING_INTERVAL_MS);
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  sessionEpoch += 1;
  fetchInFlight = false;
}

function clearFeedbackUnreadCount(): void {
  clearVersion += 1;
  feedbackUnreadStore.setState(prev =>
    prev.unreadCount === 0 ? prev : { unreadCount: 0 },
  );
}

// 任意入口打开客服（包括首页失焦期间从设置页进入）都即时清零，且未读本就为 0 时零重绘
subscribeFeedbackChatOpen(clearFeedbackUnreadCount);

function handleAppStateChange(nextState: AppStateStatus) {
  if (nextState === 'active') {
    startPolling();
  } else {
    stopPolling();
  }
}

function retainActivePolling() {
  activeSubscriberCount += 1;
  if (activeSubscriberCount === 1) {
    appStateSubscription = AppState.addEventListener(
      'change',
      handleAppStateChange,
    );
    startPolling();
  }
}

function releaseActivePolling() {
  activeSubscriberCount = Math.max(0, activeSubscriberCount - 1);
  if (activeSubscriberCount === 0) {
    appStateSubscription?.remove();
    appStateSubscription = null;
    stopPolling();
  }
}

/**
 * 结合 `useActivityStore`：页面失焦或卸载时由 `ActivityBoundStore` 自动退订，
 * 从而暂停 10s 轮询与后台重绘；重聚焦时自动重订并恢复轮询。
 */
const activityAwareFeedbackUnreadStore: ReadonlyStoreApi<FeedbackUnreadState> =
  {
    getState: feedbackUnreadStore.getState,
    getInitialState: feedbackUnreadStore.getInitialState,
    subscribe: listener => {
      const unsubscribe = feedbackUnreadStore.subscribe(listener);
      retainActivePolling();
      return () => {
        unsubscribe();
        releaseActivePolling();
      };
    },
  };

/**
 * 订阅客服未读消息数（供首页九宫格 Support 卡片角标使用）：
 * - 接入 `useActivityStore`，页面失焦（含进入客服页）或 App 退后台自动暂停轮询与重绘；
 * - 任意入口调用 `openFeedbackChat()` 时即时清零，未读本就为 0 时不触发多余重绘。
 */
export function useFeedbackUnreadCount(): number {
  return useActivityStore(
    activityAwareFeedbackUnreadStore,
    s => s.unreadCount,
    Object.is,
    { storeLabel: 'feedback-unread-count' },
  );
}
