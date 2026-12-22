import { renderHook } from '@testing-library/react-native';

import { useDrawerPageScrollGestureProps } from './drawerPageGesture';

jest.mock('@/core/native/utils', () => ({ IS_ANDROID: true }));

describe('useDrawerPageScrollGestureProps', () => {
  it('runs the page scroll alongside the drawer pull only', () => {
    const drawerGestureRef = { current: null };
    const { result } = renderHook(() =>
      useDrawerPageScrollGestureProps(drawerGestureRef),
    );

    expect(result.current.simultaneousHandlers).toEqual([drawerGestureRef]);
  });

  it('lets the Android pager swipe cancel a running scroll', () => {
    const { result } = renderHook(() =>
      useDrawerPageScrollGestureProps({ current: null }),
    );

    expect(result.current.disallowInterruption).toBe(false);
  });
});
