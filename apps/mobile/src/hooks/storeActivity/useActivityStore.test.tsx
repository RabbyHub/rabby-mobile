import React, { StrictMode, type ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { createStore } from 'zustand/vanilla';

import { createStoreActivityScope } from '@/core/state/storeActivity';
import { StoreActivityProvider } from './StoreActivityProvider';
import { useActivityStore, useScopedActivityStore } from './useActivityStore';
import TestRenderer from 'react-test-renderer';
import { StoreActivityBoundary } from './StoreActivityBoundary';

type TestState = {
  count: number;
  unrelated: number;
};

function createWrapper(
  scope: ReturnType<typeof createStoreActivityScope>,
  strict = false,
) {
  return function Wrapper({ children }: { children: ReactNode }) {
    const content = (
      <StoreActivityProvider scope={scope}>{children}</StoreActivityProvider>
    );
    return strict ? <StrictMode>{content}</StrictMode> : content;
  };
}

describe('useActivityStore', () => {
  it('stops store-driven renders while inactive and catches up once', () => {
    const store = createStore<TestState>(() => ({
      count: 0,
      unrelated: 0,
    }));
    const scope = createStoreActivityScope({ active: true, label: 'home' });
    const selector = jest.fn((state: TestState) => state.count);
    let renderCount = 0;

    const { result, rerender } = renderHook(
      ({ marker }: { marker: number }) => {
        renderCount += 1;
        return {
          marker,
          value: useActivityStore(store, selector, Object.is, {
            storeLabel: 'test',
          }),
        };
      },
      {
        initialProps: { marker: 0 },
        wrapper: createWrapper(scope),
      },
    );

    expect(result.current.value).toBe(0);

    act(() => {
      store.setState({ count: 1, unrelated: 0 });
    });

    expect(result.current.value).toBe(1);
    const activeRenderCount = renderCount;

    act(() => {
      scope.setActive(false);
    });
    const selectorCallsAfterBlur = selector.mock.calls.length;

    act(() => {
      for (let count = 2; count <= 100; count += 1) {
        store.setState({ count, unrelated: count });
      }
    });

    expect(result.current.value).toBe(1);
    expect(renderCount).toBe(activeRenderCount);
    expect(selector).toHaveBeenCalledTimes(selectorCallsAfterBlur);

    rerender({ marker: 1 });
    expect(result.current).toEqual({ marker: 1, value: 1 });

    const renderCountBeforeResume = renderCount;
    act(() => {
      scope.setActive(true);
    });

    expect(result.current.value).toBe(100);
    expect(renderCount).toBe(renderCountBeforeResume + 1);
    expect(scope.getDiagnostics().stores).toEqual([
      expect.objectContaining({
        label: 'test',
        catchUpCount: 1,
      }),
    ]);
  });

  it('uses selector equality to avoid unrelated renders while active', () => {
    const store = createStore<TestState>(() => ({
      count: 0,
      unrelated: 0,
    }));
    const scope = createStoreActivityScope({ active: true });
    let renderCount = 0;

    const { result } = renderHook(
      () => {
        renderCount += 1;
        return useActivityStore(store, state => state.count);
      },
      {
        wrapper: createWrapper(scope),
      },
    );

    act(() => {
      store.setState({ count: 0, unrelated: 1 });
    });

    expect(result.current).toBe(0);
    expect(renderCount).toBe(1);
  });

  it('keeps subscription counts stable under StrictMode and cleans up', () => {
    const store = createStore<TestState>(() => ({
      count: 0,
      unrelated: 0,
    }));
    const scope = createStoreActivityScope({ active: true });

    const { unmount } = renderHook(
      () => useActivityStore(store, state => state.count),
      {
        wrapper: createWrapper(scope, true),
      },
    );

    expect(scope.getDiagnostics().stores).toEqual([
      expect.objectContaining({
        consumerCount: 1,
        sourceSubscribed: true,
      }),
    ]);

    unmount();

    expect(scope.getDiagnostics().stores).toEqual([
      expect.objectContaining({
        consumerCount: 0,
        sourceSubscribed: false,
      }),
    ]);
  });

  it('falls back to an always-active scope outside a provider', () => {
    const store = createStore<TestState>(() => ({
      count: 0,
      unrelated: 0,
    }));
    const { result } = renderHook(() =>
      useActivityStore(store, state => state.count),
    );

    act(() => {
      store.setState({ count: 1, unrelated: 0 });
    });

    expect(result.current).toBe(1);
  });
});

it.each(['hook', 'boundary'])(
  'freezes and resumes the %s store after Strict Mode replays its effects',
  kind => {
    const store = createStore(() => ({ count: 0 }));
    const subscribe = store.subscribe;
    let listeners = 0;
    store.subscribe = fn => {
      listeners++;
      const off = subscribe(fn);
      return () => {
        listeners--;
        off();
      };
    };
    const replay = jest.fn();
    let seen = -1;
    function Value({ value }: { value: number }) {
      React.useLayoutEffect(() => {
        seen = value;
      });
      React.useEffect(() => {
        replay();
      }, []);
      return null;
    }
    function HookScene({ active }: { active: boolean }) {
      return (
        <Value
          value={useScopedActivityStore(active, store, state => state.count)}
        />
      );
    }
    function BoundValue() {
      return <Value value={useActivityStore(store, state => state.count)} />;
    }
    const scene = (active: boolean) =>
      kind === 'hook' ? (
        <HookScene active={active} />
      ) : (
        <StoreActivityBoundary label="strict-tab" active={active}>
          <BoundValue />
        </StoreActivityBoundary>
      );
    const options = {
      unstable_strictMode: true,
      unstable_isConcurrent: true,
      createNodeMock: () => null,
    };
    let root!: TestRenderer.ReactTestRenderer;
    act(() => {
      root = TestRenderer.create(scene(true), options);
    });
    try {
      expect(replay).toHaveBeenCalledTimes(2);
      act(() => root.update(scene(false)));
      act(() => store.setState({ count: 1 }));
      expect(seen).toBe(0);
      expect(listeners).toBe(0);
      act(() => root.update(scene(true)));
      expect(seen).toBe(1);
      expect(listeners).toBe(1);
      act(() => store.setState({ count: 2 }));
      expect(seen).toBe(2);
    } finally {
      act(() => root.unmount());
    }
    expect(listeners).toBe(0);
  },
);
