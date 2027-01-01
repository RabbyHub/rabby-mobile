import { act, renderHook } from '@testing-library/react-native';

import {
  DEFERRED_BLUR_DELAY_MS,
  useIsFocusedDeferredBlur,
} from './useIsFocusedDeferredBlur';

type FocusEvent = 'focus' | 'blur';

const mockListeners: Record<FocusEvent, Set<() => void>> = {
  focus: new Set(),
  blur: new Set(),
};
let mockNavigationIsFocused = true;
const mockNavigation = {
  isFocused: () => mockNavigationIsFocused,
  addListener: (event: FocusEvent, listener: () => void) => {
    mockListeners[event].add(listener);
    return () => mockListeners[event].delete(listener);
  },
};

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
}));

function emit(event: FocusEvent) {
  act(() => {
    mockNavigationIsFocused = event === 'focus';
    mockListeners[event].forEach(listener => listener());
  });
}

function advance(ms: number) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}

describe('useIsFocusedDeferredBlur', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockNavigationIsFocused = true;
    mockListeners.focus.clear();
    mockListeners.blur.clear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('starts from the current focus state', () => {
    mockNavigationIsFocused = false;
    const { result } = renderHook(() => useIsFocusedDeferredBlur());

    expect(result.current).toBe(false);
  });

  it('keeps reporting focus until the blur delay has passed', () => {
    const { result } = renderHook(() => useIsFocusedDeferredBlur());

    emit('blur');
    expect(result.current).toBe(true);

    advance(DEFERRED_BLUR_DELAY_MS - 1);
    expect(result.current).toBe(true);

    advance(1);
    expect(result.current).toBe(false);
  });

  it('reports focus at once', () => {
    mockNavigationIsFocused = false;
    const { result } = renderHook(() => useIsFocusedDeferredBlur());

    emit('focus');

    expect(result.current).toBe(true);
  });

  it('drops a pending blur when focus returns first', () => {
    const { result } = renderHook(() => useIsFocusedDeferredBlur());

    emit('blur');
    advance(DEFERRED_BLUR_DELAY_MS - 1);
    emit('focus');
    advance(DEFERRED_BLUR_DELAY_MS);

    expect(result.current).toBe(true);
  });

  it('restarts the delay on a repeated blur', () => {
    const { result } = renderHook(() => useIsFocusedDeferredBlur());

    emit('blur');
    advance(DEFERRED_BLUR_DELAY_MS - 1);
    emit('blur');
    advance(DEFERRED_BLUR_DELAY_MS - 1);
    expect(result.current).toBe(true);

    advance(1);
    expect(result.current).toBe(false);
  });

  it('stops listening and drops a pending blur on unmount', () => {
    const { unmount } = renderHook(() => useIsFocusedDeferredBlur());

    emit('blur');
    unmount();

    expect(mockListeners.focus.size).toBe(0);
    expect(mockListeners.blur.size).toBe(0);
    expect(jest.getTimerCount()).toBe(0);
  });
});
