import { InteractionManager, Platform } from 'react-native';
import { StackActions } from '@react-navigation/native';

import { RootNames } from '@/constant/layout';
import { isUnlockSessionValid } from '@/core/apis/lock';
import { isKeyringUnlockedSnapshot } from '@/core/serviceApi/keyring';
import { perfEvents } from '@/core/utils/perf';
import { zCreate } from '@/core/utils/reexports';
import { getReadyNavigationInstance } from '@/utils/navigation';

const DOUBLE_TAP_GUARD_MS = 500;
const IOS_DEFER_PUSH_DELAY_MS = 250;

const BLOCKED_PUSH_ROUTES = new Set<string>([
  RootNames.Unlock,
  RootNames.GetStarted,
]);

/** 客服全屏页刷新信号（同时供九宫格未读角标即时清零），零重依赖 */
const feedbackChatRefreshStore = zCreate<{ refreshKey: number }>(() => ({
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

function bumpFeedbackChatRefreshKey() {
  feedbackChatRefreshStore.setState(s => ({ refreshKey: s.refreshKey + 1 }));
}

function dispatchPush() {
  const navigation = getReadyNavigationInstance();
  if (
    !navigation ||
    (!isKeyringUnlockedSnapshot() && !isUnlockSessionValid())
  ) {
    return;
  }
  const currentRouteName = navigation.getCurrentRoute()?.name;
  if (currentRouteName === RootNames.FeedbackChat) {
    // 已在客服页内：不重复压栈，但仍触发页内刷新与未读角标清零
    bumpFeedbackChatRefreshKey();
    return;
  }
  if (currentRouteName && BLOCKED_PUSH_ROUTES.has(currentRouteName)) {
    return;
  }
  const now = Date.now();
  if (now - lastPushAt < DOUBLE_TAP_GUARD_MS) {
    return;
  }
  lastPushAt = now;
  bumpFeedbackChatRefreshKey();
  // 收起 Dapp 浏览器与遮挡型 BottomSheet，避免新压入的全屏客服页被全局浮层盖住
  perfEvents.emit('GLOBAL_CLEAR_ALL_COVERED_COMPONENTS');
  const rootState = navigation.getRootState?.();
  const activeRootRouteName = rootState?.routes?.[rootState.index]?.name;
  if (activeRootRouteName === RootNames.StackSettings) {
    navigation.dispatch(StackActions.push(RootNames.FeedbackChat, {}));
    return;
  }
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
 * 打开全屏客服页：仅在确认压栈或已在客服页时递增 `refreshKey`（同步清零九宫格未读红点）；
 * iOS 从模态框关闭后跳转可传 `deferOnIOS: true` 避开原生模态淡出竞争。
 */
export function openFeedbackChat(options?: { deferOnIOS?: boolean }): void {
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
