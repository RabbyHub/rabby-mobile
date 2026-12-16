import {
  getEntryFreezeSlowToastEnabled,
  toggleEntryFreezeSlowToast,
} from './entryFreezeSlowToast';

describe('entryFreezeSlowToast', () => {
  it('defaults to enabled and toggles the persisted display flag', () => {
    expect(getEntryFreezeSlowToastEnabled()).toBe(true);

    expect(toggleEntryFreezeSlowToast()).toBe(false);
    expect(getEntryFreezeSlowToastEnabled()).toBe(false);

    expect(toggleEntryFreezeSlowToast()).toBe(true);
    expect(getEntryFreezeSlowToastEnabled()).toBe(true);

    expect(toggleEntryFreezeSlowToast(false)).toBe(false);
    expect(getEntryFreezeSlowToastEnabled()).toBe(false);
  });
});
