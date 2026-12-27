import { useRef } from 'react';
import { useTabsContext } from 'react-native-collapsible-tab-view/src/hooks';
import { useDerivedValue } from 'react-native-reanimated';

import type { HomeTabName as TabName } from '@/hooks/navigation';
import { useValueFromSharedValue } from '@/hooks/reanimated';

export const useIsFocusedCurrentTab = (tabName: TabName) => {
  const { focusedTab } = useTabsContext();
  // Keep the pager's focus timing, but don't wake this list when two other
  // pages exchange focus. Only the boolean for this page reaches React.
  const focused = useDerivedValue(() => focusedTab.value === tabName);
  const isFocusing = useValueFromSharedValue(focused);
  const hasBeenFocusedRef = useRef(false);
  if (isFocusing) {
    hasBeenFocusedRef.current = true;
  }

  return { isFocused: hasBeenFocusedRef.current, isFocusing };
};
