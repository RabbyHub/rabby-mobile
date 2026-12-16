import { isNonPublicProductionEnv } from '@/constant';
import { appJsonStore, zustandByMMKV } from '@/core/storage/mmkv';

export const ENTRY_FREEZE_SLOW_TOAST_STORAGE_KEY = '@EntryFreezeSlowToast';

/**
 * Bump when the default value changes. Values persisted under an older default
 * rule are discarded so an updated build resolves the new default instead of
 * keeping a value the user never explicitly chose.
 */
export const ENTRY_FREEZE_SLOW_TOAST_DEFAULT_RULE_VERSION = 1;

type EntryFreezeSlowToastState = {
  enabled: boolean;
  defaultRuleVersion: number;
};

const DEFAULT_ENABLED = __DEV__;

export function resolveEntryFreezeSlowToastState(options: {
  persistedState?: Partial<EntryFreezeSlowToastState> | null;
  defaultEnabled: boolean;
  defaultRuleVersion?: number;
}): EntryFreezeSlowToastState {
  const defaultRuleVersion =
    options.defaultRuleVersion ?? ENTRY_FREEZE_SLOW_TOAST_DEFAULT_RULE_VERSION;
  const { persistedState, defaultEnabled } = options;

  if (
    !persistedState ||
    persistedState.defaultRuleVersion !== defaultRuleVersion
  ) {
    return { enabled: defaultEnabled, defaultRuleVersion };
  }

  return {
    enabled:
      typeof persistedState.enabled === 'boolean'
        ? persistedState.enabled
        : defaultEnabled,
    defaultRuleVersion,
  };
}

const persistedRaw = appJsonStore.getItem(
  ENTRY_FREEZE_SLOW_TOAST_STORAGE_KEY,
  null,
) as { state?: Partial<EntryFreezeSlowToastState> } | null;

const entryFreezeSlowToastStore = zustandByMMKV<EntryFreezeSlowToastState>(
  ENTRY_FREEZE_SLOW_TOAST_STORAGE_KEY,
  {
    enabled: DEFAULT_ENABLED,
    defaultRuleVersion: ENTRY_FREEZE_SLOW_TOAST_DEFAULT_RULE_VERSION,
  },
);

const resolvedState = resolveEntryFreezeSlowToastState({
  persistedState: persistedRaw?.state,
  defaultEnabled: DEFAULT_ENABLED,
});
const currentState = entryFreezeSlowToastStore.getState();
if (
  currentState.enabled !== resolvedState.enabled ||
  currentState.defaultRuleVersion !== resolvedState.defaultRuleVersion
) {
  entryFreezeSlowToastStore.setState(resolvedState);
}

export function getEntryFreezeSlowToastEnabled() {
  return (
    isNonPublicProductionEnv && entryFreezeSlowToastStore.getState().enabled
  );
}

export function toggleEntryFreezeSlowToast(nextEnabled?: boolean) {
  if (!isNonPublicProductionEnv) {
    return false;
  }

  let finalValue = false;
  entryFreezeSlowToastStore.setState(prev => {
    finalValue = typeof nextEnabled === 'boolean' ? nextEnabled : !prev.enabled;

    return {
      ...prev,
      enabled: finalValue,
    };
  });

  return finalValue;
}

export function useEntryFreezeSlowToastEnabled() {
  return entryFreezeSlowToastStore(
    state => isNonPublicProductionEnv && state.enabled,
  );
}

export function useToggleEntryFreezeSlowToast() {
  const showEntryFreezeSlowToast = useEntryFreezeSlowToastEnabled();

  return {
    showEntryFreezeSlowToast,
    toggleEntryFreezeSlowToast,
  };
}
