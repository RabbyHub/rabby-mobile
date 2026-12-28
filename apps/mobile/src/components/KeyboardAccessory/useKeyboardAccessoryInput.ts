import { useCallback, useId, useLayoutEffect } from 'react';
import { Platform } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

type AccessoryInput = {
  current?: { blur(): void } | null;
};

/** Inputs whose scene currently hosts an accessory bar. */
const sceneInputs = new Set<AccessoryInput>();

export function hasKeyboardAccessory(input: { blur(): void }) {
  for (const ref of sceneInputs) {
    if (ref.current === input) {
      return true;
    }
  }
  return false;
}

/**
 * The native accessory outlives its JS host: an input still first responder when
 * its route goes away keeps the (by then empty) container above whatever
 * keyboard shows next. Blur those inputs when the route loses focus.
 *
 * Blur unconditionally, like Perps Pro: once the screen is covered its native
 * view leaves the window, so `isFocused()` reports `false` while the input is
 * still the first responder. Blurring an input that is not focused is a no-op.
 */
export const blurKeyboardAccessoryInputs = () => {
  sceneInputs.forEach(input => input.current?.blur());
};

/** Call from a scene screen: blur its accessory input when the route goes away. */
export const useBlurKeyboardAccessoryOnRouteBlur = () => {
  const isFocused = useIsFocused();
  useLayoutEffect(() => {
    if (!isFocused) {
      blurKeyboardAccessoryInputs();
    }
  }, [isFocused]);
  return isFocused;
};

/**
 * iOS Fabric pairs an `InputAccessoryView` with the first input in the window
 * whose `inputAccessoryViewID` matches, and leaves that input's
 * `inputAccessoryView` in place when the host unmounts. A per-scene constant ID
 * therefore lets several mounted inputs share — and then orphan — one accessory
 * content view: the next input that reuses such a native view shows an empty
 * 48pt strip above its keyboard.
 *
 * Give every input instance its own ID and release the keyboard before that
 * input goes away, the same way Perps Pro does.
 */
export const useKeyboardAccessoryInput = ({
  baseID,
  inputRef,
}: {
  /** Scene prefix, e.g. `swap-amount-accessory`; the suffix is per input. */
  baseID: string;
  /** Blurred with the scene, never through whichever input is focused later. */
  inputRef?: AccessoryInput;
}) => {
  const instanceID = useId();
  const blurInput = useCallback(() => {
    inputRef?.current?.blur();
  }, [inputRef]);
  useLayoutEffect(() => {
    const input = inputRef;
    if (!input) {
      return;
    }
    sceneInputs.add(input);
    return () => {
      sceneInputs.delete(input);
      // An input removed while still first responder would otherwise leave its
      // accessory container above the next keyboard.
      input.current?.blur();
    };
  }, [inputRef]);
  return {
    inputAccessoryViewID:
      Platform.OS === 'ios' ? `${baseID}-${instanceID}` : undefined,
    /** Done blurs this input directly; `Keyboard.dismiss` alone depends on RN
     * tracking the focused input. */
    blurInput,
  };
};
