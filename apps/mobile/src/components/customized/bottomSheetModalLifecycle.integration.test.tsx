import React, { useEffect, useRef } from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import {
  BottomSheetModal,
  BottomSheetModalProvider,
} from '@gorhom/bottom-sheet';

/**
 * Covers the local `@gorhom/bottom-sheet` 5.2.14 patch that keeps a `dismiss`
 * on a never-presented modal a no-op. The app mounts sheets hidden and lets
 * their `visible` effect dismiss them (e.g. `AccountSelectorPopup` inside
 * `BrowserTab`); without the patch that leaves the modal status at
 * `DISMISSING` and the first `present` never renders the portal.
 *
 * Run the real modal, not a mocked imperative ref, so the vendored package's
 * modal lifecycle is what is asserted.
 *
 * The official reanimated mock only needs two additions for the real sheet:
 * `makeMutable` is identity there, and `useReducedMotion` is missing.
 */
jest.mock('react-native-reanimated', () => {
  const reanimatedMock = jest.requireActual('react-native-reanimated/mock');
  const makeMutable = <T,>(initial: T) => {
    const mutable = {
      value: initial,
      get: () => mutable.value,
      set: (next: T) => {
        mutable.value = next;
      },
      modify: (mutator: (current: T) => T) => {
        mutable.value = mutator(mutable.value);
      },
    };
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
});
