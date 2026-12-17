import {
  ENTRY_FREEZE_SLOW_TOAST_DEFAULT_RULE_VERSION,
  getEntryFreezeSlowToastEnabled,
  resolveEntryFreezeSlowToastState,
  toggleEntryFreezeSlowToast,
} from './entryFreezeSlowToast';

describe('entryFreezeSlowToast', () => {
  it('defaults to enabled in debug and toggles the persisted display flag', () => {
    expect(getEntryFreezeSlowToastEnabled()).toBe(true);

    expect(toggleEntryFreezeSlowToast()).toBe(false);
    expect(getEntryFreezeSlowToastEnabled()).toBe(false);

    expect(toggleEntryFreezeSlowToast()).toBe(true);
    expect(getEntryFreezeSlowToastEnabled()).toBe(true);

    expect(toggleEntryFreezeSlowToast(false)).toBe(false);
    expect(getEntryFreezeSlowToastEnabled()).toBe(false);
  });

  it('resolves the debug-only default when nothing is persisted', () => {
    expect(
      resolveEntryFreezeSlowToastState({
        persistedState: null,
        defaultEnabled: true,
      }),
    ).toEqual({
      enabled: true,
      defaultRuleVersion: ENTRY_FREEZE_SLOW_TOAST_DEFAULT_RULE_VERSION,
    });

    expect(
      resolveEntryFreezeSlowToastState({
        persistedState: null,
        defaultEnabled: false,
      }),
    ).toEqual({
      enabled: false,
      defaultRuleVersion: ENTRY_FREEZE_SLOW_TOAST_DEFAULT_RULE_VERSION,
    });
  });

  it('discards a value persisted under an older default rule', () => {
    expect(
      resolveEntryFreezeSlowToastState({
        persistedState: { enabled: true },
        defaultEnabled: false,
      }),
    ).toEqual({
      enabled: false,
      defaultRuleVersion: ENTRY_FREEZE_SLOW_TOAST_DEFAULT_RULE_VERSION,
    });
  });

  it('keeps a manual choice made under the current default rule', () => {
    expect(
      resolveEntryFreezeSlowToastState({
        persistedState: {
          enabled: true,
          defaultRuleVersion: ENTRY_FREEZE_SLOW_TOAST_DEFAULT_RULE_VERSION,
        },
        defaultEnabled: false,
      }),
    ).toEqual({
      enabled: true,
      defaultRuleVersion: ENTRY_FREEZE_SLOW_TOAST_DEFAULT_RULE_VERSION,
    });

    expect(
      resolveEntryFreezeSlowToastState({
        persistedState: {
          enabled: false,
          defaultRuleVersion: ENTRY_FREEZE_SLOW_TOAST_DEFAULT_RULE_VERSION,
        },
        defaultEnabled: true,
      }),
    ).toEqual({
      enabled: false,
      defaultRuleVersion: ENTRY_FREEZE_SLOW_TOAST_DEFAULT_RULE_VERSION,
    });
  });
});
