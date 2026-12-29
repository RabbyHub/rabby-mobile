import { KEYBOARD_ACCESSORY_BAR_HEIGHT } from '@/components/KeyboardAccessory/constants';

export const PERPS_PRO_KEYBOARD_ACCESSORY_ID = 'perps-pro-keyboard-accessory';
// Figma 83992:157364 keeps Pro's teal Done; the shared bar defaults to brand.
export const PERPS_PRO_KEYBOARD_ACCESSORY_DONE_COLOR = '#23C0B0';
// Figma 83992:157364 is a keyboard accessory, not a screen footer button.
export const PERPS_PRO_KEYBOARD_ACCESSORY_HEIGHT =
  KEYBOARD_ACCESSORY_BAR_HEIGHT;

export type PerpsProKeyboardInput = {
  blur: () => void;
  isFocused: () => boolean;
  measureInWindow: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
};

/** The focused field's own value, mirrored beside Done while it is covered. */
export type PerpsProKeyboardSummary = { label: string; value: string };

type FocusedInput = {
  id: string;
  input: PerpsProKeyboardInput;
  minimum: string | null;
  summary?: PerpsProKeyboardSummary;
  scrollTrade: boolean;
  sheetId?: string;
};

type AndroidPresentation = {
  key: number;
  surface: string;
  sheetId?: string;
};

/** Local UI ownership only. A late blur may never clear another input's hint. */
const DEFAULT_KEYBOARD_OWNER = 'default';

export const createPerpsProKeyboardSession = () => {
  // Each focused route mounts its own accessory owner; a stacked route's late
  // blur must not disable the owner that is now focused.
  const enabledOwners = new Set<string>();
  let enabled = false;
  let focused: FocusedInput | null = null;
  let pendingFocus: FocusedInput | null = null;
  let androidKeyboardVisible = false;
  let presentation: AndroidPresentation | null = null;
  let presentationOwner: string | null = null;
  let presentationSequence = 0;
  const listeners = new Set<() => void>();
  const publish = () => listeners.forEach(listener => listener());
  const clearPresentation = () => {
    presentation = null;
    presentationOwner = null;
  };
  const present = (input: FocusedInput) => {
    if (!androidKeyboardVisible) {
      return;
    }
    const surface = input.sheetId
      ? `sheet:${input.sheetId}`
      : input.scrollTrade
      ? 'trade'
      : `input:${input.id}`;
    if (presentation?.surface !== surface) {
      presentation = {
        key: ++presentationSequence,
        surface,
        sheetId: input.sheetId,
      };
    }
    presentationOwner = input.id;
  };
  const unregister = (id: string) => {
    if (pendingFocus?.id === id) {
      pendingFocus = null;
    }
    const changed = focused?.id === id || presentationOwner === id;
    if (focused?.id === id) {
      focused = null;
    }
    if (presentationOwner === id) {
      clearPresentation();
    }
    if (changed) {
      publish();
    }
  };
  return {
    getSnapshot: () => focused,
    getAndroidPresentation: () => presentation,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setEnabled: (next: boolean, owner: string = DEFAULT_KEYBOARD_OWNER) => {
      if (next) {
        enabledOwners.add(owner);
      } else if (!enabledOwners.delete(owner) && enabledOwners.size > 0) {
        // An already inactive owner never owns another route's current input.
        return;
      }
      enabled = enabledOwners.size > 0;
      if (!next) {
        const previous = focused ?? pendingFocus;
        const changed = focused != null || presentation != null;
        pendingFocus = null;
        focused = null;
        androidKeyboardVisible = false;
        clearPresentation();
        if (changed) {
          publish();
        }
        previous?.input.blur();
        return;
      }
      const candidate = pendingFocus;
      pendingFocus = null;
      // Native focus can precede the accessory's activation. Adopt only an
      // input which is still focused; never replay a stale focus event.
      if (candidate?.input.isFocused()) {
        focused = candidate;
        present(candidate);
        publish();
      }
    },
    focus: (input: FocusedInput) => {
      if (!enabled) {
        pendingFocus = input;
        return;
      }
      pendingFocus = null;
      focused = input;
      present(input);
      publish();
    },
    blur: (id: string) => {
      if (pendingFocus?.id === id) {
        pendingFocus = null;
      }
      if (focused?.id !== id) {
        return;
      }
      focused = null;
      // Native blur and focus can arrive in separate JS turns. Keep only the
      // Android surface while the keyboard is open, never a stale input ref.
      publish();
    },
    unregister,
    setAndroidKeyboardVisible: (visible: boolean) => {
      androidKeyboardVisible = enabled && visible;
      const previous = presentation;
      if (!androidKeyboardVisible) {
        clearPresentation();
      } else if (focused) {
        present(focused);
      }
      if (previous !== presentation) {
        publish();
      }
    },
    updateMinimum: (
      id: string,
      minimum: string | null | (() => string | null),
    ) => {
      const current =
        focused?.id === id
          ? focused
          : pendingFocus?.id === id
          ? pendingFocus
          : null;
      if (!current) {
        return;
      }
      // Evaluate an Amount hint only for the current input, not every mounted
      // field or every market update while the keyboard is closed.
      const nextMinimum = typeof minimum === 'function' ? minimum() : minimum;
      if (current.minimum === nextMinimum) {
        return;
      }
      if (current === focused) {
        focused = { ...current, minimum: nextMinimum };
        publish();
      } else {
        pendingFocus = { ...current, minimum: nextMinimum };
      }
    },
    updateSummary: (id: string, summary: PerpsProKeyboardSummary) => {
      if (focused?.id === id) {
        focused = { ...focused, summary };
        publish();
      } else if (pendingFocus?.id === id) {
        pendingFocus = { ...pendingFocus, summary };
      }
    },
  };
};

export const perpsProKeyboardSession = createPerpsProKeyboardSession();

// The main trade inputs are outside the native info list. Reuse that list's
// existing scroll owner only when the keyboard accessory overlaps an input.
let scrollTradeBy: ((distance: number) => void) | null = null;
export const registerPerpsProKeyboardTradeScroll = (
  handler: (distance: number) => void,
) => {
  scrollTradeBy = handler;
  return () => {
    if (scrollTradeBy === handler) {
      scrollTradeBy = null;
    }
  };
};
export const scrollPerpsProTradeAboveKeyboard = (distance: number) => {
  if (distance > 0) {
    scrollTradeBy?.(distance);
  }
};

export const getPerpsProKeyboardAccessoryTop = (
  keyboardScreenY: number,
  hostScreenY: number,
) =>
  Math.max(
    0,
    keyboardScreenY - hostScreenY - PERPS_PRO_KEYBOARD_ACCESSORY_HEIGHT,
  );
