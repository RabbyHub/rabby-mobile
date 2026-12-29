import { useCallback, useContext, useId, useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import {
  perpsProKeyboardSession,
  type PerpsProKeyboardInput,
  type PerpsProKeyboardSummary,
} from './perpsProKeyboardSession';
import { PerpsProKeyboardSheetContext } from './PerpsProKeyboardSheetContext';
import { getPerpsProKeyboardAccessoryID } from './perpsProKeyboardAccessoryBinding';

export const usePerpsProKeyboardInput = (
  inputRef: RefObject<PerpsProKeyboardInput | null | undefined>,
  {
    enabled = true,
    getMinimum,
    minimum = null,
    scrollTrade = false,
    sheetId: providedSheetId,
    summary,
  }: {
    enabled?: boolean;
    getMinimum?: () => string | null;
    minimum?: string | null;
    scrollTrade?: boolean;
    sheetId?: string;
    /** Shown on the left of Done; takes precedence over the minimum. */
    summary?: PerpsProKeyboardSummary;
  } = {},
) => {
  const id = useId();
  const contextSheetId = useContext(PerpsProKeyboardSheetContext);
  const sheetId = providedSheetId ?? contextSheetId;
  const minimumRef = useRef({ getMinimum, minimum });
  minimumRef.current = { getMinimum, minimum };
  useLayoutEffect(() => {
    perpsProKeyboardSession.updateMinimum(id, getMinimum ?? minimum);
  }, [getMinimum, id, minimum]);
  const summaryRef = useRef(summary);
  summaryRef.current = summary;
  const summaryLabel = summary?.label;
  const summaryValue = summary?.value;
  useLayoutEffect(() => {
    // Keyed by content: callers may pass a new object on every render.
    if (summaryLabel !== undefined && summaryValue !== undefined) {
      perpsProKeyboardSession.updateSummary(id, {
        label: summaryLabel,
        value: summaryValue,
      });
    }
  }, [id, summaryLabel, summaryValue]);
  useLayoutEffect(() => () => perpsProKeyboardSession.unregister(id), [id]);
  useLayoutEffect(() => {
    if (!enabled) {
      perpsProKeyboardSession.unregister(id);
    }
  }, [enabled, id]);
  const onFocus = useCallback(() => {
    if (enabled && inputRef.current) {
      perpsProKeyboardSession.focus({
        id,
        input: inputRef.current,
        minimum: minimumRef.current.getMinimum
          ? minimumRef.current.getMinimum()
          : minimumRef.current.minimum,
        scrollTrade,
        sheetId,
        ...(summaryRef.current ? { summary: summaryRef.current } : {}),
      });
    }
  }, [enabled, id, inputRef, scrollTrade, sheetId]);
  const onBlur = useCallback(() => perpsProKeyboardSession.blur(id), [id]);
  return {
    inputAccessoryViewID: getPerpsProKeyboardAccessoryID(id),
    onBlur,
    onFocus,
  };
};
