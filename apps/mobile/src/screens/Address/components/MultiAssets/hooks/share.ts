import { useMemo, useRef } from 'react';
import { useCollapsibleScene } from '@rabby-wallet/rn-collapsible-scene-view';

import type { HomeTabName as TabName } from '@/hooks/navigation';

export const useIsFocusedCurrentTab = (tabName: TabName) => {
  const hasBeenFocusedRef = useRef(false);
  const { activeTab: focusedTab } = useCollapsibleScene();

  const isFocused = useMemo(() => {
    const currentFocused = focusedTab === tabName;
    if (currentFocused) {
      hasBeenFocusedRef.current = true;
    }
    return hasBeenFocusedRef.current;
  }, [focusedTab, tabName]);

  const isFocusing = useMemo(() => {
    return focusedTab === tabName;
  }, [focusedTab, tabName]);

  return { isFocused, isFocusing };
};
