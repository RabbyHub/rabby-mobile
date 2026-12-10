import React, { useEffect, useRef } from 'react';
import { DeviceEventEmitter, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import {
  BottomSheetModal,
  BottomSheetModalProvider,
} from '@gorhom/bottom-sheet';
import { getDimensionsSnapshot } from '@/core/dimensions';

type MockMutable = {
  value: any;
  modifyCalls: number;
  get: () => any;
  set: (next: any) => void;
  modify: (mutator: (current: any) => any) => void;
};

// The mock factory below runs while imports are evaluated, before module-scope
// constants exist, so the registry has to live on `globalThis` and be reached
// through a hoisted declaration.
function mockMutableRegistry(): MockMutable[] {
  return ((globalThis as any).__sheetMockMutables ??= []);
}

/** Layout states of every sheet that ever mounted, in creation order. */
const sheetLayoutStates = () =>
  mockMutableRegistry().filter(
    mutable => mutable.value?.rawContainerHeight !== undefined,
  );

/**
 * Covers the local `@gorhom/bottom-sheet` 5.2.14 patches:
 *
 * 1. a `dismiss` on a never-presented modal stays a no-op. The app mounts
 *    sheets hidden and lets their `visible` effect dismiss them (e.g.
 *    `AccountSelectorPopup` inside `BrowserTab`); without the patch the modal
 *    status is left at `DISMISSING` and the first `present` never renders.
 * 2. the `Dimensions` change listener of `useAnimatedLayout` is removed on
 *    unmount, so dismissed sheets stop reacting to rotations and folds.
 * 3. a close that starts before the sheet's first opening animation settles
 *    still tears the modal down (the inner sheet suppresses `onAnimate` when the
 *    target already equals `animatedCurrentIndex`, so the close token has to be
 *    captured when the close is requested).
 *
 * Both run the real modal instead of a mocked imperative ref. The official
 * reanimated mock only needs two additions for the real sheet: `makeMutable`
 * is identity there, and `useReducedMotion` is missing.
 */
jest.mock('react-native-reanimated', () => {
  const reanimatedMock = jest.requireActual('react-native-reanimated/mock');
  const makeMutable = <T,>(initial: T) => {
    const mutable = {
      value: initial,
      modifyCalls: 0,
      get: () => mutable.value,
      set: (next: T) => {
        mutable.value = next;
      },
      modify: (mutator: (current: T) => T) => {
        mutable.modifyCalls += 1;
        mutable.value = mutator(mutable.value);
      },
    };
    mockMutableRegistry().push(mutable);
    return mutable;
  };
  return { ...reanimatedMock, makeMutable, useReducedMotion: () => false };
});

const HiddenSheet = ({ visible }: { visible: boolean }) => {
  const modalRef = useRef<React.ComponentRef<typeof BottomSheetModal> | null>(
    null,
  );

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.dismiss();
    }
  }, [visible]);

  return (
    <BottomSheetModal ref={modalRef} snapPoints={['50%']}>
      <Text>sheet content</Text>
    </BottomSheetModal>
  );
};

const renderSheet = (visible: boolean) => (
  <BottomSheetModalProvider>
    <HiddenSheet visible={visible} />
  </BottomSheetModalProvider>
);

// `present` defers to a frame callback, so let the modal settle.
const flushModal = async () => {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 50));
  });
};

describe('bottom sheet modal lifecycle', () => {
  it('presents a sheet that was mounted hidden and dismissed before any present', async () => {
    const view = render(renderSheet(false));
    await flushModal();
    expect(screen.queryByText('sheet content')).toBeNull();

    view.rerender(renderSheet(true));
    await flushModal();
    expect(screen.queryByText('sheet content')).not.toBeNull();
  });

  it('tears the sheet down when it is dismissed during the initial opening', async () => {
    const onDismiss = jest.fn();
    const modalRef = React.createRef<React.ComponentRef<
      typeof BottomSheetModal
    > | null>();
    render(
      <BottomSheetModalProvider>
        <BottomSheetModal
          ref={modalRef}
          snapPoints={['50%']}
          onDismiss={onDismiss}>
          <Text>sheet content</Text>
        </BottomSheetModal>
      </BottomSheetModalProvider>,
    );

    act(() => modalRef.current?.present());
    await flushModal();

    // Dismiss while the opening animation is still in flight: the inner sheet
    // reports no `onAnimate` for this close because its target position already
    // equals the current index.
    act(() => modalRef.current?.dismiss());

    // The close completes inside the sheet. This environment cannot animate, so
    // report it the way the inner sheet does.
    const [sheetNode] = screen.UNSAFE_root.findAll(
      node => typeof node.props.onClose === 'function' && !!node.props.onChange,
    );
    act(() => sheetNode.props.onClose());
    await flushModal();

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('sheet content')).toBeNull();
  });

  it('stops dimension work for every unmounted sheet', async () => {
    mockMutableRegistry().length = 0;
    const modalRef = React.createRef<React.ComponentRef<
      typeof BottomSheetModal
    > | null>();
    render(
      <BottomSheetModalProvider>
        <BottomSheetModal ref={modalRef} snapPoints={['50%']}>
          <Text>sheet content</Text>
        </BottomSheetModal>
      </BottomSheetModalProvider>,
    );
    const baseline = sheetLayoutStates().length;

    for (let cycle = 0; cycle < 3; cycle++) {
      act(() => modalRef.current?.present());
      await flushModal();
      expect(screen.queryByText('sheet content')).not.toBeNull();

      // `destroy` unmounts without a close animation, the same teardown a
      // dismissed modal performs for its inner sheet.
      act(() => modalRef.current?.destroy());
      await flushModal();
      expect(screen.queryByText('sheet content')).toBeNull();
    }

    const layoutStates = sheetLayoutStates();
    expect(layoutStates).toHaveLength(baseline + 3);

    const modifyCallsBefore = layoutStates.map(state => state.modifyCalls);
    const window = getDimensionsSnapshot('window');
    act(() =>
      DeviceEventEmitter.emit('didUpdateDimensions', {
        window,
        screen: window,
      }),
    );
    expect(layoutStates.map(state => state.modifyCalls)).toEqual(
      modifyCallsBefore,
    );
  });
});
