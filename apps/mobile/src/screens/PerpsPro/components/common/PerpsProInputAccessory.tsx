import { KeyboardAccessoryBar } from '@/components/KeyboardAccessory';
import React, { useCallback, useSyncExternalStore } from 'react';
import { useWindowDimensions } from 'react-native';
import { PerpsProKeyboardMinimum } from './PerpsProKeyboardMinimum';
import { PerpsProKeyboardSummary } from './PerpsProKeyboardSummary';
import { dismissPerpsProKeyboard } from './dismissPerpsProKeyboard';
import {
  getPerpsProKeyboardAccessoryID,
  isFabricInputAccessorySupported,
} from './perpsProKeyboardAccessoryBinding';
import {
  PERPS_PRO_KEYBOARD_ACCESSORY_DONE_COLOR,
  perpsProKeyboardSession,
} from './perpsProKeyboardSession';

const FabricInputAccessory = ({ nativeID }: { nativeID: string }) => {
  const getMinimum = useCallback(() => {
    const focused = perpsProKeyboardSession.getSnapshot();
    return focused && getPerpsProKeyboardAccessoryID(focused.id) === nativeID
      ? focused.minimum
      : null;
  }, [nativeID]);
  // A primitive snapshot keeps unrelated focus/minimum changes out of this leaf.
  const minimum = useSyncExternalStore(
    perpsProKeyboardSession.subscribe,
    getMinimum,
    getMinimum,
  );
  const getSummary = useCallback(() => {
    const focused = perpsProKeyboardSession.getSnapshot();
    return focused && getPerpsProKeyboardAccessoryID(focused.id) === nativeID
      ? focused.summary
      : undefined;
  }, [nativeID]);
  const summary = useSyncExternalStore(
    perpsProKeyboardSession.subscribe,
    getSummary,
    getSummary,
  );
  const { width } = useWindowDimensions();
  return (
    <KeyboardAccessoryBar
      nativeID={nativeID}
      onDone={dismissPerpsProKeyboard}
      doneColor={PERPS_PRO_KEYBOARD_ACCESSORY_DONE_COLOR}
      width={width}
      testIDPrefix="perps-pro-keyboard"
      leftSlot={
        summary ? (
          <PerpsProKeyboardSummary summary={summary} />
        ) : minimum ? (
          <PerpsProKeyboardMinimum minimum={minimum} />
        ) : null
      }
    />
  );
};

/**
 * Render AFTER the associated input, in the same mount/Portal boundary.
 * RN 0.81 Fabric finds only one matching input when the host enters its window.
 * Keep both the host and its unique ID stable across focus and draft updates.
 */
export const PerpsProInputAccessory = React.memo(
  ({ nativeID }: { nativeID: string | undefined }) =>
    isFabricInputAccessorySupported() && nativeID ? (
      <FabricInputAccessory nativeID={nativeID} />
    ) : null,
);
