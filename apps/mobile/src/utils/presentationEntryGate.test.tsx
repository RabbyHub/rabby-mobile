import React from 'react';
import { act, render, renderHook, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import {
  PresentationEntryFreeze,
  usePresentationEntryGate,
  type PresentationEntryGate,
} from './presentationEntryGate';

const mockReportEntryFreezeTiming = jest.fn(() => null);
jest.mock('@/utils/entryFreezeDiagnostics', () => ({
  reportEntryFreezeTiming: (...args: unknown[]) =>
    mockReportEntryFreezeTiming(...args),
}));

function Harness({
  show = true,
  onGate,
}: {
  show?: boolean;
  onGate?: (gate: PresentationEntryGate) => void;
}) {
  const gate = usePresentationEntryGate({ name: 'test-surface' });
  onGate?.(gate);

  // Mirrors a modal: the surface unmounts its children while closed and
  // mounts them again on the next present.
  return show ? (
    <PresentationEntryFreeze gate={gate} surface="bottom-sheet" name="test">
      <Text testID="surface-body">surface body</Text>
    </PresentationEntryFreeze>
  ) : null;
}

function RetainedHarness({
  onGate,
}: {
  onGate?: (gate: PresentationEntryGate) => void;
}) {
  const gate = usePresentationEntryGate({
    name: 'retained-surface',
    freezeOnClose: false,
  });
  onGate?.(gate);

  // Mirrors a retained sheet: close/reopen keeps the body mounted.
  return (
    <PresentationEntryFreeze gate={gate} surface="bottom-sheet" name="retained">
      <Text testID="retained-body">retained body</Text>
    </PresentationEntryFreeze>
  );
}

describe('usePresentationEntryGate', () => {
  it('releases the body when the opening action starts and records openedAt separately', () => {
    let gate: PresentationEntryGate | undefined;
    const view = render(<Harness onGate={current => (gate = current)} />);

    expect(gate?.supported).toBe(true);
    expect(gate?.frozen).toBe(true);
    expect(screen.queryByTestId('surface-body')).toBeNull();

    act(() => {
      gate?.markStarted();
    });
    expect(gate?.frozen).toBe(false);
    expect(gate?.opened).toBe(true);
    expect(gate?.openedAt).toBeNull();
    expect(gate?.presentationStartedAt).not.toBeNull();
    expect(screen.getByTestId('surface-body')).toBeTruthy();

    act(() => {
      gate?.markOpened();
    });
    expect(gate?.openedAt).not.toBeNull();
    expect(screen.getByTestId('surface-body')).toBeTruthy();

    act(() => {
      gate?.markClosed();
    });
    expect(gate?.frozen).toBe(true);
    view.rerender(
      <Harness show={false} onGate={current => (gate = current)} />,
    );
    expect(screen.queryByTestId('surface-body')).toBeNull();
  });

  it('stays transparent when disabled', () => {
    const { result } = renderHook(() =>
      usePresentationEntryGate({ name: 'disabled', enabled: false }),
    );

    expect(result.current.supported).toBe(false);
    expect(result.current.frozen).toBe(false);

    act(() => {
      result.current.markStarted();
      result.current.markOpened();
    });
    expect(result.current.supported).toBe(false);
    expect(result.current.frozen).toBe(false);
  });

  it('keeps a retained surface warm on close and re-arms only after dismissal', () => {
    const { result } = renderHook(() =>
      usePresentationEntryGate({
        name: 'retained-surface',
        freezeOnClose: false,
      }),
    );

    expect(result.current.frozen).toBe(true);

    act(() => {
      result.current.markStarted();
    });
    expect(result.current.frozen).toBe(false);
    expect(result.current.openedAt).toBeNull();

    act(() => {
      result.current.markOpened();
    });
    expect(result.current.openedAt).not.toBeNull();

    // A retained modal stays mounted after `close()`; its body must stay live
    // instead of being suspended with stale props.
    act(() => {
      result.current.markClosed();
    });
    expect(result.current.opened).toBe(true);
    expect(result.current.frozen).toBe(false);

    // `onDismiss` means the modal unmounted, so the next present is a fresh
    // mount and gets gated again.
    act(() => {
      result.current.markClosed({ force: true });
    });
    expect(result.current.opened).toBe(false);
    expect(result.current.frozen).toBe(true);
  });

  it('measures content mount from opening start and keeps the open clock separate', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    const requestFrame = jest
      .spyOn(global, 'requestAnimationFrame')
      .mockImplementation(callback => {
        rafCallbacks.push(callback);
        return rafCallbacks.length;
      });
    const cancelFrame = jest
      .spyOn(global, 'cancelAnimationFrame')
      .mockImplementation(() => {});
    const nowSpy = jest.spyOn(performance, 'now');
    let now = 1000;
    nowSpy.mockImplementation(() => now);
    mockReportEntryFreezeTiming.mockClear();

    let gate: PresentationEntryGate | undefined;
    try {
      render(<Harness onGate={current => (gate = current)} />);

      act(() => gate?.markStarted());
      expect(rafCallbacks).toHaveLength(1);

      // Content paints during the opening animation.
      act(() => {
        now = 1050;
        rafCallbacks.shift()?.(now);
      });
      expect(mockReportEntryFreezeTiming).not.toHaveBeenCalled();

      // onChange(0) after the opening animation records the reference clock.
      act(() => {
        now = 1250;
        gate?.markOpened();
      });
      expect(mockReportEntryFreezeTiming).toHaveBeenCalledTimes(1);
      expect(mockReportEntryFreezeTiming).toHaveBeenLastCalledWith(
        expect.objectContaining({
          surface: 'bottom-sheet',
          name: 'test',
          totalMs: 250,
          entryMs: 250,
          loadMs: 50,
          postEntryMs: 0,
        }),
      );
    } finally {
      requestFrame.mockRestore();
      cancelFrame.mockRestore();
      nowSpy.mockRestore();
    }
  });

  it('reports post-entry only for the portion that lands after the sheet opens', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    const requestFrame = jest
      .spyOn(global, 'requestAnimationFrame')
      .mockImplementation(callback => {
        rafCallbacks.push(callback);
        return rafCallbacks.length;
      });
    const cancelFrame = jest
      .spyOn(global, 'cancelAnimationFrame')
      .mockImplementation(() => {});
    const nowSpy = jest.spyOn(performance, 'now');
    let now = 1000;
    nowSpy.mockImplementation(() => now);
    mockReportEntryFreezeTiming.mockClear();

    let gate: PresentationEntryGate | undefined;
    try {
      render(<Harness onGate={current => (gate = current)} />);

      act(() => gate?.markStarted());
      act(() => {
        now = 1250;
        gate?.markOpened();
      });
      expect(mockReportEntryFreezeTiming).not.toHaveBeenCalled();

      // Content paints after the sheet has already finished opening.
      act(() => {
        now = 1700;
        rafCallbacks.shift()?.(now);
      });
      expect(mockReportEntryFreezeTiming).toHaveBeenCalledTimes(1);
      expect(mockReportEntryFreezeTiming).toHaveBeenLastCalledWith(
        expect.objectContaining({
          totalMs: 700,
          entryMs: 250,
          loadMs: 700,
          postEntryMs: 450,
        }),
      );
    } finally {
      requestFrame.mockRestore();
      cancelFrame.mockRestore();
      nowSpy.mockRestore();
    }
  });

  it('resets the timing and report guard for each retained presentation', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    const requestFrame = jest
      .spyOn(global, 'requestAnimationFrame')
      .mockImplementation(callback => {
        rafCallbacks.push(callback);
        return rafCallbacks.length;
      });
    const cancelFrame = jest
      .spyOn(global, 'cancelAnimationFrame')
      .mockImplementation(() => {});
    const nowSpy = jest.spyOn(performance, 'now');
    let now = 1000;
    nowSpy.mockImplementation(() => now);
    mockReportEntryFreezeTiming.mockClear();

    let gate: PresentationEntryGate | undefined;
    try {
      render(<RetainedHarness onGate={current => (gate = current)} />);
      expect(screen.queryByTestId('retained-body')).toBeNull();
      expect(gate?.presentationGeneration).toBe(0);

      act(() => gate?.markStarted());
      expect(screen.getByTestId('retained-body')).toBeTruthy();
      expect(gate?.presentationGeneration).toBe(1);
      act(() => {
        now = 1050;
        rafCallbacks.shift()?.(now);
      });

      act(() => {
        now = 1250;
        gate?.markOpened();
      });
      expect(mockReportEntryFreezeTiming).toHaveBeenCalledTimes(1);
      expect(mockReportEntryFreezeTiming).toHaveBeenLastCalledWith(
        expect.objectContaining({
          totalMs: 250,
          entryMs: 250,
          loadMs: 50,
          postEntryMs: 0,
        }),
      );

      act(() => gate?.markClosed());
      expect(screen.getByTestId('retained-body')).toBeTruthy();
      expect(mockReportEntryFreezeTiming).toHaveBeenCalledTimes(1);

      act(() => {
        now = 3000;
        gate?.markStarted();
      });
      expect(gate?.presentationGeneration).toBe(2);
      expect(screen.getByTestId('retained-body')).toBeTruthy();
      act(() => {
        now = 3010;
        rafCallbacks.shift()?.(now);
      });

      act(() => {
        now = 3200;
        gate?.markOpened();
      });
      expect(mockReportEntryFreezeTiming).toHaveBeenCalledTimes(2);
      expect(mockReportEntryFreezeTiming).toHaveBeenLastCalledWith(
        expect.objectContaining({
          totalMs: 200,
          entryMs: 200,
          loadMs: 10,
          postEntryMs: 0,
        }),
      );

      act(() => gate?.markClosed({ force: true }));
      expect(gate?.frozen).toBe(true);
      expect(gate?.opened).toBe(false);
    } finally {
      requestFrame.mockRestore();
      cancelFrame.mockRestore();
      nowSpy.mockRestore();
    }
  });
});
