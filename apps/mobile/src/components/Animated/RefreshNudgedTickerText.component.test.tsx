import React from 'react';
import { act, render } from '@testing-library/react-native';
import { NavigationContext } from '@react-navigation/native';
import RefreshNudgedTickerText, {
  endAnimatedTickerRefreshNudge,
  startAnimatedTickerRefreshNudge,
} from './RefreshNudgedTickerText';

const mockAnimatedTickerRender = jest.fn();

jest.mock('./AnimatedTickerText', () => {
  const ReactModule = require('react');
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: function MockAnimatedTicker(props: {
      value: { value: string };
      active?: boolean;
      animate?: boolean;
    }) {
      mockAnimatedTickerRender(props);
      return ReactModule.createElement(
        Text,
        { testID: 'inner-ticker' },
        props.value.value,
      );
    },
  };
});

jest.mock('react-native-reanimated', () => {
  const ReactModule = require('react');
  const listeners = new Set<() => void>();
  return {
    __esModule: true,
    makeMutable: (initialValue: unknown) => {
      let current = initialValue;
      return {
        get value() {
          return current;
        },
        set value(next: unknown) {
          current = next;
          listeners.forEach(listener => listener());
        },
      };
    },
    useSharedValue: (value: unknown) => {
      const ref = ReactModule.useRef();
      if (!ref.current) {
        ref.current = { value };
      }
      return ref.current;
    },
    useDerivedValue: (derive: () => unknown) => ({
      get value() {
        return derive();
      },
    }),
    useAnimatedReaction: (
      prepare: () => unknown,
      react: (value: unknown, prev: unknown) => void,
    ) => {
      const prevRef = ReactModule.useRef({ initialized: false, value: null });
      const run = () => {
        const nextValue = prepare();
        const previousValue = prevRef.current.initialized
          ? prevRef.current.value
          : null;
        if (!prevRef.current.initialized || nextValue !== previousValue) {
          prevRef.current = { initialized: true, value: nextValue };
          react(nextValue, previousValue);
        }
      };
      ReactModule.useEffect(() => {
        run();
        listeners.add(run);
        return () => {
          listeners.delete(run);
        };
      });
    },
  };
});

describe('RefreshNudgedTickerText gating', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockAnimatedTickerRender.mockClear();
  });

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

  it('nudges active focused instances on unchanged refresh and skips inactive or blurred ones', () => {
    const listeners: Record<string, Array<() => void>> = {};
    let focused = true;
    const navigation = {
      isFocused: () => focused,
      addListener: (event: string, listener: () => void) => {
        const eventListeners = (listeners[event] = listeners[event] || []);
        eventListeners.push(listener);
        return () => {
          listeners[event] = eventListeners.filter(item => item !== listener);
        };
      },
    };

    const value = { value: '$12.34' };
    const activeView = render(
      <NavigationContext.Provider value={navigation as never}>
        <RefreshNudgedTickerText value={value} lineHeight={42} active />
      </NavigationContext.Provider>,
    );
    const pausedView = render(
      <RefreshNudgedTickerText value={value} lineHeight={42} active={false} />,
    );

    const activeCall = mockAnimatedTickerRender.mock.calls[0][0];
    const pausedCall = mockAnimatedTickerRender.mock.calls[1][0];
    expect(activeCall.active).toBe(true);
    expect(pausedCall.active).toBe(false);

    act(() => {
      const token = startAnimatedTickerRefreshNudge();
      endAnimatedTickerRefreshNudge(token);
    });

    expect(activeCall.value.value).toBe('$12.33');
    expect(pausedCall.value.value).toBe('$12.34');
    expect(pausedView.getByTestId('inner-ticker').props.children).toBe(
      '$12.34',
    );

    act(() => {
      jest.advanceTimersByTime(350);
    });
    expect(activeCall.value.value).toBe('$12.34');

    // Blur disables nudge even for active=true prop.
    act(() => {
      focused = false;
      listeners.blur?.forEach(cb => cb());
    });
    act(() => {
      const blurredToken = startAnimatedTickerRefreshNudge();
      endAnimatedTickerRefreshNudge(blurredToken);
    });
    expect(activeCall.value.value).toBe('$12.34');

    // Stable prop references skip rerendering RefreshNudgedTickerText via React.memo.
    const fontSizeByLength = { maxFontSize: 38, minFontSize: 24, threshold: 8 };
    const callsBeforeMemoRerender = mockAnimatedTickerRender.mock.calls.length;
    activeView.rerender(
      <NavigationContext.Provider value={navigation as never}>
        <RefreshNudgedTickerText
          value={value}
          lineHeight={42}
          active
          fontSizeByLength={fontSizeByLength}
        />
      </NavigationContext.Provider>,
    );
    const callsAfterFirstFontSize = mockAnimatedTickerRender.mock.calls.length;
    expect(callsAfterFirstFontSize).toBe(callsBeforeMemoRerender + 1);

    activeView.rerender(
      <NavigationContext.Provider value={navigation as never}>
        <RefreshNudgedTickerText
          value={value}
          lineHeight={42}
          active
          fontSizeByLength={fontSizeByLength}
        />
      </NavigationContext.Provider>,
    );
    expect(mockAnimatedTickerRender.mock.calls.length).toBe(
      callsAfterFirstFontSize,
    );
  });

  it('drops active nudge immediately on blur even inside the 320ms flash window and clears stale capture on fast refocus', () => {
    const listeners: Record<string, Array<() => void>> = {};
    let focused = true;
    const navigation = {
      isFocused: () => focused,
      addListener: (event: string, listener: () => void) => {
        const eventListeners = (listeners[event] = listeners[event] || []);
        eventListeners.push(listener);
        return () => {
          listeners[event] = eventListeners.filter(item => item !== listener);
        };
      },
    };

    const value = { value: '$12.34' };
    render(
      <NavigationContext.Provider value={navigation as never}>
        <RefreshNudgedTickerText value={value} lineHeight={42} active />
      </NavigationContext.Provider>,
    );

    const getLastCall = () =>
      mockAnimatedTickerRender.mock.calls[
        mockAnimatedTickerRender.mock.calls.length - 1
      ][0];

    expect(getLastCall().trackScreenFocus).toBe(false);
    expect(getLastCall().active).toBe(true);

    act(() => {
      const token = startAnimatedTickerRefreshNudge();
      endAnimatedTickerRefreshNudge(token);
    });
    expect(getLastCall().value.value).toBe('$12.33');

    // Blur mid-320ms nudge window: the render pass itself immediately reverts to raw `value`
    // and passes `active: false` to AnimatedTickerText.
    act(() => {
      focused = false;
      listeners.blur?.forEach(cb => cb());
    });
    expect(getLastCall().active).toBe(false);
    expect(getLastCall().value).toBe(value);
    expect(getLastCall().value.value).toBe('$12.34');

    // Refocusing before the 320ms timer expires must not re-trigger the cleared nudge.
    act(() => {
      focused = true;
      listeners.focus?.forEach(cb => cb());
    });
    expect(getLastCall().active).toBe(true);
    expect(getLastCall().value.value).toBe('$12.34');
  });

  it('skips attaching navigation listeners when trackScreenFocus is false', () => {
    const addListener = jest.fn(() => jest.fn());
    const navigation = {
      isFocused: () => true,
      addListener,
    };

    render(
      <NavigationContext.Provider value={navigation as never}>
        <RefreshNudgedTickerText
          value={{ value: '$12.34' }}
          lineHeight={42}
          trackScreenFocus={false}
        />
      </NavigationContext.Provider>,
    );

    expect(addListener).not.toHaveBeenCalled();
  });
});
