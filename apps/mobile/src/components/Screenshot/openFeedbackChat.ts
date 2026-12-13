import { InteractionManager, Platform } from 'react-native';
import { StackActions } from '@react-navigation/native';

import { RootNames } from '@/constant/layout';
import { perfEvents } from '@/core/utils/perf';
import { zCreate } from '@/core/utils/reexports';
import { getReadyNavigationInstance } from '@/utils/navigation';

const DOUBLE_TAP_GUARD_MS = 500;
const IOS_DEFER_PUSH_DELAY_MS = 250;

const BLOCKED_PUSH_ROUTES = new Set<string>([
  RootNames.FeedbackChat,
  RootNames.Unlock,
  RootNames.GetStarted,
  RootNames.StackGetStarted,
]);

type FeedbackChatRefreshState = {
  refreshKey: number;
};

/** 客服全屏页刷新信号（同时供九宫格未读角标即时清零），零重依赖 */
const feedbackChatRefreshStore = zCreate<FeedbackChatRefreshState>(() => ({
  refreshKey: 0,
}));

let lastPushAt = 0;
let pendingInteraction: { cancel?: () => void } | null = null;
let pendingDeferTimer: ReturnType<typeof setTimeout> | null = null;

function cancelPendingDeferredPush() {
  pendingInteraction?.cancel?.();
  pendingInteraction = null;
  if (pendingDeferTimer) {
    clearTimeout(pendingDeferTimer);
    pendingDeferTimer = null;
  }
}

// 锁屏或清场事件触发时取消挂起的延迟跳转，避免在解锁/引导页上误压栈客服页
perfEvents.subscribe('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS', () => {
  cancelPendingDeferredPush();
});

function dispatchPush() {
  const navigation = getReadyNavigationInstance();
  if (!navigation) {
    return;
  }
  const currentRouteName = navigation.getCurrentRoute()?.name;
  if (currentRouteName && BLOCKED_PUSH_ROUTES.has(currentRouteName)) {
    return;
  }
  const now = Date.now();
  if (now >= lastPushAt && now - lastPushAt < DOUBLE_TAP_GUARD_MS) {
    return;
  }
  lastPushAt = now;
  navigation.dispatch(
    StackActions.push(RootNames.StackSettings, {
      screen: RootNames.FeedbackChat,
      params: {},
    }),
  );
}

export function useFeedbackChatRefreshKey(): number {
  return feedbackChatRefreshStore(s => s.refreshKey);
}

/** 模块级订阅客服打开事件，供未读角标在不触发组件多余重绘的前提下即时清零 */
export function subscribeFeedbackChatOpen(listener: () => void): () => void {
  return feedbackChatRefreshStore.subscribe(listener);
}

/**
 * 打开全屏客服页：立即递增 `refreshKey` 触发已打开页面刷新与九宫格未读角标清零；
 * iOS 从模态框关闭后跳转可传 `deferOnIOS: true` 避开原生模态淡出竞争。
 */
export function openFeedbackChat(options?: { deferOnIOS?: boolean }): void {
  feedbackChatRefreshStore.setState(s => ({ refreshKey: s.refreshKey + 1 }));

  cancelPendingDeferredPush();

  if (options?.deferOnIOS && Platform.OS === 'ios') {
    pendingInteraction = InteractionManager.runAfterInteractions(() => {
      pendingInteraction = null;
      pendingDeferTimer = setTimeout(() => {
        pendingDeferTimer = null;
        dispatchPush();
      }, IOS_DEFER_PUSH_DELAY_MS);
    });
    return;
  }

  dispatchPush();
}
