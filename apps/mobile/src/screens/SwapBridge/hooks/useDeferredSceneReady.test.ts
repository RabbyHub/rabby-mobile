import React from 'react';
import { Text } from 'react-native';
import { act, render } from '@testing-library/react-native';
import {
  TOKEN_SELECTOR_PRELOAD_DELAY_MS,
  useDeferredSceneReady,
} from './useDeferredSceneReady';

describe('useDeferredSceneReady', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function Harness({ active, delayMs }: { active: boolean; delayMs?: number }) {
    const ready = useDeferredSceneReady(active, delayMs);
    return React.createElement(Text, { testID: 'ready' }, String(ready));
  }

  it('stays false while inactive and becomes true after delay when active', () => {
    const view = render(React.createElement(Harness, { active: false }));
    expect(view.getByTestId('ready').props.children).toBe('false');

    act(() => {
      jest.advanceTimersByTime(TOKEN_SELECTOR_PRELOAD_DELAY_MS * 2);
    });
    expect(view.getByTestId('ready').props.children).toBe('false');

    view.rerender(React.createElement(Harness, { active: true }));
    expect(view.getByTestId('ready').props.children).toBe('false');

    act(() => {
      jest.advanceTimersByTime(TOKEN_SELECTOR_PRELOAD_DELAY_MS - 1);
    });
    expect(view.getByTestId('ready').props.children).toBe('false');

    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(view.getByTestId('ready').props.children).toBe('true');
  });

  it('cancels pending timer and resets immediately on deactivation', () => {
    const view = render(React.createElement(Harness, { active: true }));

    act(() => {
      jest.advanceTimersByTime(200);
    });
    expect(view.getByTestId('ready').props.children).toBe('false');

    // 失活后原定时器必须被取消
    view.rerender(React.createElement(Harness, { active: false }));
    act(() => {
      jest.advanceTimersByTime(TOKEN_SELECTOR_PRELOAD_DELAY_MS);
    });
    expect(view.getByTestId('ready').props.children).toBe('false');

    // 再次激活后需要重新计时完整延迟
    view.rerender(React.createElement(Harness, { active: true }));
    expect(view.getByTestId('ready').props.children).toBe('false');
    act(() => {
      jest.advanceTimersByTime(TOKEN_SELECTOR_PRELOAD_DELAY_MS);
    });
    expect(view.getByTestId('ready').props.children).toBe('true');

    // 已就绪时失活必须同步回落为 false
    view.rerender(React.createElement(Harness, { active: false }));
    expect(view.getByTestId('ready').props.children).toBe('false');
  });
});
