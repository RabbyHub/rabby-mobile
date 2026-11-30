import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  cancelAnimation,
  makeMutable,
  runOnJS,
  SharedValue,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated';

type ExtractValueType<T> = T extends SharedValue<infer U> ? U : never;
export function useValueFromSharedValue<T extends SharedValue<any>>(
  sv: T,
  enabled = true,
) {
  const [value, setValue] = useState<ExtractValueType<T>>(() => sv.value);
  const source = enabled ? sv : undefined;
  const listening = useRef(enabled);
  useLayoutEffect(() => {
    listening.current = enabled;
    return () => {
      listening.current = false;
    };
  }, [enabled]);
  const publish = useCallback((next: ExtractValueType<T>) => {
    // A UI-thread callback can already be queued when the screen loses focus.
    if (listening.current) setValue(next);
  }, []);
  useAnimatedReaction(
    () => source?.value,
    next => {
      if (source) runOnJS(publish)(next);
    },
    [source, publish],
  );

  return value;
}

/**
 * @see file://./../../node_modules/react-native-reanimated/src/hook/useSharedValue.ts
 * @param sv: SV
 * @returns
 */
export function useSVFromMutable<SV extends SharedValue<any>>(sv: SV): SV {
  const isv = useSharedValue(sv.value) as SV;

  useAnimatedReaction(
    () => {
      return sv.value;
    },
    cur => {
      isv.value = cur;
    },
  );
  // const [mutable] = useState(() => sv);
  // useEffect(() => {
  //   return () => {
  //     cancelAnimation(mutable);
  //   };
  // }, [mutable]);

  return isv;
}
