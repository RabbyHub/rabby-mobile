import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useRefState } from '@/hooks/common/useRefState';
import type { SheetModalShowType } from '@/hooks/useSheetModal';

export function useTokenSelectorModalVisible(options?: {
  onVisibleChanged?: (visible: boolean) => void;
}) {
  const {
    state: visible,
    stateRef: visibleRef,
    setRefState: setVisible,
  } = useRefState(false);

  const { onVisibleChanged } = options || {};
  const onVisibleChangedRef = useRef(onVisibleChanged);
  useEffect(() => {
    onVisibleChangedRef.current = onVisibleChanged;
  }, [onVisibleChanged]);

  const tokenSelectorModalRef = useRef<TokenSelectorSheetModalInst>(null);
  const pending = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = pending.current;
    return () => {
      timers.forEach(timer => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const setTokenSelectorVisible = useCallback(
    (
      visible: boolean,
      options?: {
        batchReopen?: boolean;
        delayShowModal?: number;
        delaySetState?: number;
        noTriggerRerender?: boolean;
      },
    ) => {
      onVisibleChangedRef.current?.(visible);

      const {
        delayShowModal = 0,
        delaySetState = 100,
        noTriggerRerender = false,
      } = options || {};
      const sheet = tokenSelectorModalRef.current;
      // A retained sheet already has its list and native handle. Batch a
      // normal reopen with the tap instead of committing again mid-slide.
      // Keep the original ordering for a fresh mount or an in-flight close.
      const batchReopen =
        Platform.OS === 'android' &&
        visible &&
        options?.batchReopen &&
        !delayShowModal &&
        options.delaySetState == null &&
        !noTriggerRerender &&
        !visibleRef.current &&
        !pending.current.size &&
        sheet?.canReopen();

      const schedule = (callback: () => void, delay: number) => {
        const timer = setTimeout(() => {
          pending.current.delete(timer);
          callback();
        }, delay);
        pending.current.add(timer);
      };

      if (delayShowModal) {
        schedule(() => {
          tokenSelectorModalRef.current?.toggleShow(visible);
        }, delayShowModal);
      } else {
        sheet?.toggleShow(visible);
      }

      if (batchReopen) {
        setVisible(true);
      } else {
        schedule(() => {
          setVisible(visible, !noTriggerRerender);
        }, Math.max(delaySetState, 100));
      }
    },
    [setVisible, visibleRef],
  );

  return {
    visible,
    visibleRef,
    setTokenSelectorVisible,
    tokenSelectorModalRef,
  };
}
export type TokenSelectorSheetModalInst = {
  canReopen: () => boolean;
  toggleShow: (nextShown: SheetModalShowType) => void;
};
