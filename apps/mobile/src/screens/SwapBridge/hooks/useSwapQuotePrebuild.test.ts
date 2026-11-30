import { act, renderHook } from '@testing-library/react-native';
import { createSwapQuoteSession } from '../../Swap/hooks/swapQuoteSession';
import { useSwapQuotePrebuild } from './useSwapQuotePrebuild';

function setup() {
  const session = createSwapQuoteSession(jest.fn());
  const requestId = session.beginCycle(true);
  let builtKey = '';
  const clearBuild = () => {
    builtKey = '';
  };
  const build = jest.fn((key: string) => {
    builtKey = key;
  });
  const initialProps = { key: 'A', enabled: true, manual: false };
  const hook = renderHook(
    ({ key, enabled, manual }: typeof initialProps) =>
      useSwapQuotePrebuild({
        session,
        buildKey: key,
        enabled,
        manual,
        build,
        isPaused: () => false,
        hasBuildForKey: currentKey => currentKey === builtKey,
        onCycleStart: clearBuild,
        onSchedule: clearBuild,
      }),
    { initialProps },
  );
  return { ...hook, build, clearBuild, requestId, session };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

it.each([350, 650])(
  'builds the unchanged winner once when the round finishes at %i ms',
  delay => {
    const { build, requestId, session } = setup();
    act(() => jest.advanceTimersByTime(delay));
    act(() => session.finishCycle(requestId));
    act(() => jest.advanceTimersByTime(1000));
    expect(build.mock.calls).toEqual([['A']]);
  },
);

it('builds a better final quote after the early build was used', () => {
  const { build, requestId, session, rerender } = setup();
  act(() => jest.advanceTimersByTime(500));
  rerender({ key: 'B', enabled: true, manual: false });
  act(() => jest.advanceTimersByTime(500));
  expect(build.mock.calls).toEqual([['A']]);
  act(() => session.finishCycle(requestId));
  act(() => jest.advanceTimersByTime(500));
  expect(build.mock.calls).toEqual([['A'], ['B']]);
});

it('uses the final winner when the displayed route changes before the timer fires', () => {
  const { build, requestId, session, rerender } = setup();
  act(() => jest.advanceTimersByTime(350));
  act(() => session.finishCycle(requestId));
  rerender({ key: 'B', enabled: true, manual: false });
  act(() => jest.advanceTimersByTime(1000));
  expect(build.mock.calls).toEqual([['B']]);
});

it('rebuilds when editing clears the transactions and the original quote returns', () => {
  const { build, clearBuild, requestId, session, rerender } = setup();
  act(() => session.finishCycle(requestId));
  act(() => jest.advanceTimersByTime(500));
  rerender({ key: '', enabled: false, manual: false });
  clearBuild();
  rerender({ key: 'A', enabled: true, manual: false });
  act(() => jest.advanceTimersByTime(500));
  expect(build.mock.calls).toEqual([['A'], ['A']]);
});

it('discards a pending build on a new round or when the page leaves', () => {
  const { build, requestId, session, rerender } = setup();
  act(() => {
    session.beginCycle(true);
    session.finishCycle(requestId);
  });
  act(() => jest.advanceTimersByTime(500));
  expect(build).not.toHaveBeenCalled();
  rerender({ key: 'B', enabled: true, manual: true });
  rerender({ key: 'B', enabled: false, manual: true });
  act(() => jest.advanceTimersByTime(500));
  expect(build).not.toHaveBeenCalled();
});
