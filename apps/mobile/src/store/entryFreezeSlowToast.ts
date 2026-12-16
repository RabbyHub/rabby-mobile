import { isNonPublicProductionEnv } from '@/constant';
import { zustandByMMKV } from '@/core/storage/mmkv';

export const ENTRY_FREEZE_SLOW_TOAST_STORAGE_KEY = '@EntryFreezeSlowToast';

const entryFreezeSlowToastStore = zustandByMMKV<{ enabled: boolean }>(
  ENTRY_FREEZE_SLOW_TOAST_STORAGE_KEY,
  { enabled: true },
);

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
