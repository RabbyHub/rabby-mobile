import type { PerpsViewMode } from '@/core/services/perpsService';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Easing,
  ReduceMotion,
  cancelAnimation,
  makeMutable,
  useReducedMotion,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

const TRAVEL_DURATION_MS = 220;
// The eased travel is within 2px of its end by then.
const COMMIT_LEAD_MS = 150;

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
 * Every frame of the travel is a commit of its own, and those are held back
 * while a React commit is being mounted. A press therefore moves the switch
 * at once and renders nothing; the mode is stored, and the other scene
 * rendered, when the switch has all but arrived. The scene on screen stays
 * until the other one replaces it.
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
  const sceneMode = scene?.mode ?? null;
  const reducedMotion = useReducedMotion();
  // A ref, so the press that starts the travel renders nothing.
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (commitTimerRef.current) {
        clearTimeout(commitTimerRef.current);
        commitTimerRef.current = null;
      }
      if (progress) {
        cancelAnimation(progress);
      }
    },
    [progress],
  );

  /**
   * Moves the switch of the scene on screen to `target` and runs `commit`
   * when it has all but arrived. `commit` stores the mode and resolves whether
   * the scene will change; the switch returns when it resolves false. A press
   * during the travel is ignored.
   */
  const switchMode = useCallback(
    (target: PerpsViewMode, commit: () => Promise<boolean>) => {
      if (!progress || !sceneMode || commitTimerRef.current) {
        return;
      }
      const travelTo = (to: PerpsViewMode) => {
        progress.value = withTiming(toProgress(to), {
          duration: TRAVEL_DURATION_MS,
          easing: Easing.out(Easing.cubic),
          reduceMotion: ReduceMotion.System,
        });
      };
      const runCommit = () => {
        commitTimerRef.current = null;
        void commit().then(saved => {
          if (!saved) {
            travelTo(sceneMode);
          }
        });
      };
      travelTo(target);
      if (reducedMotion) {
        // The switch is already at `target`.
        runCommit();
        return;
      }
      commitTimerRef.current = setTimeout(runCommit, COMMIT_LEAD_MS);
    },
    [progress, reducedMotion, sceneMode],
  );

  return { progress, switchMode };
};
