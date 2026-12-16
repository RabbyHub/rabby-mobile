import type { PerpsViewMode } from '@/core/services/perpsService';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  Easing,
  ReduceMotion,
  cancelAnimation,
  makeMutable,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

const TRAVEL_DURATION_MS = 220;

const toProgress = (mode: PerpsViewMode) => (mode === 'pro' ? 1 : 0);

type PerpsSceneProgress = {
  mode: PerpsViewMode;
  progress: SharedValue<number>;
};

const createSceneProgress = (mode: PerpsViewMode): PerpsSceneProgress => ({
  mode,
  progress: makeMutable(toProgress(mode)),
});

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
 * their own header, so the position is owned above both.
 *
 * A press moves the switch at once, while the route stores the mode and
 * renders the other scene; the UI thread is free until that scene is mounted.
 *
 * Every scene gets a position of its own, created at rest. Its header mounts
 * a new switch: handed a position in flight, that switch would be drawn where
 * the travel was during its render and only follow it after the commit.
 *
 * `mode` is null until the saved preference is known, so entering the route
 * never animates.
 */
export const usePerpsModeTransition = (mode: PerpsViewMode | null) => {
  const [scene, setScene] = useState(() =>
    mode ? createSceneProgress(mode) : null,
  );
  // Derived while rendering, so a scene is committed with its own position.
  if (mode && scene?.mode !== mode) {
    setScene(createSceneProgress(mode));
  }
  const progress = scene?.progress ?? null;

  useEffect(
    () => () => {
      if (progress) {
        cancelAnimation(progress);
      }
    },
    [progress],
  );

  /** Moves the switch of the scene on screen to `target`. */
  const animateToMode = useCallback(
    (target: PerpsViewMode) => {
      if (!progress) {
        return;
      }
      progress.value = withTiming(toProgress(target), {
        duration: TRAVEL_DURATION_MS,
        easing: Easing.out(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      });
    },
    [progress],
  );

  return { animateToMode, progress };
};
