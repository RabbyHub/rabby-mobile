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
  runOnJS,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

const TRAVEL_DURATION_MS = 220;
const REVEAL_DURATION_MS = 160;

const timing = (duration: number) => ({
  duration,
  easing: Easing.out(Easing.cubic),
  reduceMotion: ReduceMotion.System,
});

const toProgress = (mode: PerpsViewMode) => (mode === 'pro' ? 1 : 0);

export type PerpsModeTransitionValues = {
  /** Simple (0) to Pro (1) position of the mode switch. */
  progress: SharedValue<number>;
  /** Clear (0) to covered (1) state of the scene below the header. */
  veil: SharedValue<number>;
};

/**
 * `travelling`: the switch is moving and React is left alone.
 * `saving`: the switch is at rest and the new mode is being stored.
 * `swapping`: the mode is stored and the route has yet to render its scene.
 */
type PerpsModeTransitionPhase = 'idle' | 'travelling' | 'saving' | 'swapping';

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
 * Route-level owner of the Simple/Pro transition. Simple and Pro each mount
 * their own header and scene, so the values must outlive both.
 *
 * Exchanging the scenes is the heaviest commit of the route and stalls every
 * animation that overlaps it. The switch therefore travels first while the
 * veil covers the old scene, the scenes are exchanged while nothing moves, and
 * the veil then uncovers the new scene.
 *
 * `mode` is null until the saved preference is known; the values are created
 * at that mode, so entering the route never animates.
 */
export const usePerpsModeTransition = (mode: PerpsViewMode | null) => {
  const valuesRef = useRef<PerpsModeTransitionValues | null>(null);
  const targetRef = useRef(mode);
  const renderedModeRef = useRef(mode);
  const phaseRef = useRef<PerpsModeTransitionPhase>('idle');
  const commitRef = useRef<(() => Promise<boolean>) | null>(null);
  // Identifies the current travel so a late callback of an abandoned one is
  // ignored.
  const travelRef = useRef(0);
  const revealFrameRef = useRef<number | null>(null);

  if (mode && !valuesRef.current) {
    valuesRef.current = {
      progress: makeMutable(toProgress(mode)),
      veil: makeMutable(0),
    };
    targetRef.current = mode;
  }

  const cancelReveal = useCallback(() => {
    if (revealFrameRef.current !== null) {
      cancelAnimationFrame(revealFrameRef.current);
      revealFrameRef.current = null;
    }
  }, []);

  const revealOnceSwapped = useCallback(() => {
    if (
      phaseRef.current !== 'swapping' ||
      renderedModeRef.current !== targetRef.current
    ) {
      return;
    }
    phaseRef.current = 'idle';
    cancelReveal();
    // The new scene is committed, but mounting it still occupies the UI
    // thread. Two frames later that work is done and the fade runs whole.
    revealFrameRef.current = requestAnimationFrame(() => {
      revealFrameRef.current = requestAnimationFrame(() => {
        revealFrameRef.current = null;
        if (valuesRef.current) {
          valuesRef.current.veil.value = withTiming(
            0,
            timing(REVEAL_DURATION_MS),
          );
        }
      });
    });
  }, [cancelReveal]);

  const returnToRenderedMode = useCallback(() => {
    phaseRef.current = 'idle';
    commitRef.current = null;
    const values = valuesRef.current;
    const renderedMode = renderedModeRef.current;
    if (!values || !renderedMode) {
      return;
    }
    targetRef.current = renderedMode;
    const travel = timing(TRAVEL_DURATION_MS);
    values.progress.value = withTiming(toProgress(renderedMode), travel);
    values.veil.value = withTiming(0, travel);
  }, []);

  const settle = useCallback(
    (travel: number, saved: boolean) => {
      if (travel !== travelRef.current || phaseRef.current !== 'saving') {
        return;
      }
      if (!saved) {
        returnToRenderedMode();
        return;
      }
      phaseRef.current = 'swapping';
      revealOnceSwapped();
    },
    [returnToRenderedMode, revealOnceSwapped],
  );

  const handleTravelEnd = useCallback(
    (travel: number, arrived: boolean) => {
      if (travel !== travelRef.current || phaseRef.current !== 'travelling') {
        return;
      }
      const commit = commitRef.current;
      if (!arrived || !commit) {
        returnToRenderedMode();
        return;
      }
      commitRef.current = null;
      phaseRef.current = 'saving';
      commit().then(
        saved => settle(travel, saved),
        () => settle(travel, false),
      );
    },
    [returnToRenderedMode, settle],
  );

  useLayoutEffect(() => {
    renderedModeRef.current = mode;
    const values = valuesRef.current;
    if (!mode || !values) {
      return;
    }
    if (targetRef.current === mode) {
      revealOnceSwapped();
      return;
    }
    // A mode change that no press announced is applied without animation.
    travelRef.current += 1;
    phaseRef.current = 'idle';
    commitRef.current = null;
    cancelReveal();
    targetRef.current = mode;
    values.progress.value = toProgress(mode);
    values.veil.value = 0;
  }, [cancelReveal, mode, revealOnceSwapped]);

  useEffect(
    () => () => {
      travelRef.current += 1;
      cancelReveal();
      if (valuesRef.current) {
        cancelAnimation(valuesRef.current.progress);
        cancelAnimation(valuesRef.current.veil);
      }
    },
    [cancelReveal],
  );

  /**
   * Moves the switch to `target` and runs `commit` once it is at rest.
   * `commit` stores the mode and resolves whether the scene will change; the
   * switch returns when it resolves false. A press during a transition that
   * has not reached its scene is ignored.
   */
  const switchMode = useCallback(
    (target: PerpsViewMode, commit: () => Promise<boolean>) => {
      const values = valuesRef.current;
      if (!values || phaseRef.current !== 'idle') {
        return;
      }
      cancelReveal();
      const travel = travelRef.current + 1;
      travelRef.current = travel;
      phaseRef.current = 'travelling';
      targetRef.current = target;
      commitRef.current = commit;
      const travelTiming = timing(TRAVEL_DURATION_MS);
      values.veil.value = withTiming(1, travelTiming);
      values.progress.value = withTiming(
        toProgress(target),
        travelTiming,
        finished => {
          'worklet';
          runOnJS(handleTravelEnd)(travel, finished === true);
        },
      );
    },
    [cancelReveal, handleTravelEnd],
  );

  return { switchMode, values: valuesRef.current };
};
