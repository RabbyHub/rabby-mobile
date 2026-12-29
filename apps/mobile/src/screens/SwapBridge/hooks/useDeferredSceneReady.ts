import { useEffect, useState } from 'react';

/**
 * 避开 iOS(~350ms) 和 Android(~300ms) 原生入场/切页动画的默认延迟。
 * 动画结束后再静默预拉选币器数据，兼顾首屏流畅度与打开秒开。
 */
export const TOKEN_SELECTOR_PRELOAD_DELAY_MS = 400;

/**
 * 仅在页面处于激活态且持续满指定延迟后返回 true；
 * 失活或卸载时立即取消定时器并复位，避免后台预热页提前发请求。
 */
export function useDeferredSceneReady(
  active: boolean,
  delayMs = TOKEN_SELECTOR_PRELOAD_DELAY_MS,
): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!active) {
      setReady(false);
      return;
    }
    if (delayMs <= 0) {
      setReady(true);
      return;
    }

    const timerId = setTimeout(() => {
      setReady(true);
    }, delayMs);

    return () => {
      clearTimeout(timerId);
    };
  }, [active, delayMs]);

  // 失活瞬间同步返回 false，不等待下一轮 effect 清理
  return active && ready;
}
