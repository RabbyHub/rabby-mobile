import type { PerpsViewMode } from '@/core/services/perpsService';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';
import {
  Easing,
  ReduceMotion,
  cancelAnimation,
  makeMutable,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

const PERPS_MODE_TRANSITION_DURATION_MS = 220;

const toProgress = (mode: PerpsViewMode) => (mode === 'pro' ? 1 : 0);

const PerpsModeProgressContext = createContext<SharedValue<number> | null>(
  null,
);

export const PerpsModeProgressProvider = PerpsModeProgressContext.Provider;

/** Simple (0) to Pro (1) position of the mode switch. */
export const usePerpsModeProgress = () => {
  const progress = useContext(PerpsModeProgressContext);
  if (!progress) {
    throw new Error('PerpsModeProgressProvider is missing');
  }
  return progress;
};

/**
 * Route-level owner of the mode switch position. Simple and Pro each mount
 * their own header, so the position must outlive both for the thumb to keep
 * moving while the scenes are exchanged.
 *
 * `mode` is null until the saved preference is known; the position is created
 * at that mode, so entering the route never animates.
 */
export const usePerpsModeTransition = (mode: PerpsViewMode | null) => {
  const progressRef = useRef<SharedValue<number> | null>(null);
  const targetRef = useRef(mode);

  if (mode && !progressRef.current) {
    progressRef.current = makeMutable(toProgress(mode));
    targetRef.current = mode;
  }

  // A mode change that no press announced is applied without animation.
  useLayoutEffect(() => {
    if (!mode || !progressRef.current || targetRef.current === mode) {
      return;
    }
    targetRef.current = mode;
    progressRef.current.value = toProgress(mode);
  }, [mode]);

  useEffect(
    () => () => {
      if (progressRef.current) {
        cancelAnimation(progressRef.current);
      }
    },
    [],
  );

  const animateToMode = useCallback((target: PerpsViewMode) => {
    if (!progressRef.current) {
      return;
    }
    targetRef.current = target;
    progressRef.current.value = withTiming(toProgress(target), {
      duration: PERPS_MODE_TRANSITION_DURATION_MS,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, []);

  return { animateToMode, progress: progressRef.current };
};
