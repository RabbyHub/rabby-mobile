import React from 'react';
import { act, render, renderHook, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import {
  PresentationEntryFreeze,
  usePresentationEntryGate,
  type PresentationEntryGate,
} from './presentationEntryGate';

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

describe('usePresentationEntryGate', () => {
  it('holds the body until the surface reports opened and re-gates on the next present', () => {
    let gate: PresentationEntryGate | undefined;
    const view = render(<Harness onGate={current => (gate = current)} />);

    expect(gate?.supported).toBe(true);
    expect(gate?.frozen).toBe(true);
    expect(screen.queryByTestId('surface-body')).toBeNull();

    act(() => {
      gate?.markOpened();
    });
    expect(gate?.frozen).toBe(false);
    expect(screen.getByTestId('surface-body')).toBeTruthy();

    act(() => {
      gate?.markClosed();
    });
    view.rerender(
      <Harness show={false} onGate={current => (gate = current)} />,
    );
    expect(screen.queryByTestId('surface-body')).toBeNull();

    view.rerender(<Harness show onGate={current => (gate = current)} />);
    expect(gate?.frozen).toBe(true);
    expect(screen.queryByTestId('surface-body')).toBeNull();
  });

  it('stays transparent when disabled', () => {
    const { result } = renderHook(() =>
      usePresentationEntryGate({ name: 'disabled', enabled: false }),
    );

    expect(result.current.supported).toBe(false);
    expect(result.current.frozen).toBe(false);

    act(() => {
      result.current.markOpened();
    });
    expect(result.current.supported).toBe(false);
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
      result.current.markOpened();
    });
    expect(result.current.frozen).toBe(false);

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
});
