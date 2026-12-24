import { InteractionManager } from 'react-native';

import {
  getAppEntryPostStartupReady,
  markAppEntryPostStartupReady,
  resetAppEntryPostStartupReady,
  runAfterAppEntryPostStartupReady,
  scheduleAppEntryPostStartupReady,
} from './appEntryPostStartupReady';

describe('app entry post-startup readiness', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    resetAppEntryPostStartupReady();
    jest.spyOn(console, 'info').mockImplementation(() => undefined);
    jest.spyOn(global, 'requestAnimationFrame').mockImplementation(callback => {
      return setTimeout(() => callback(Date.now()), 0) as unknown as number;
    });
    jest
      .spyOn(global, 'cancelAnimationFrame')
      .mockImplementation(id => clearTimeout(id as unknown as NodeJS.Timeout));
    jest
      .spyOn(InteractionManager, 'runAfterInteractions')
      .mockImplementation(callback => {
        callback();
        return { cancel: jest.fn() } as ReturnType<
          typeof InteractionManager.runAfterInteractions
        >;
      });
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('releases waiting callbacks exactly once and runs late callbacks immediately', () => {
    const waiting = jest.fn();
    const late = jest.fn();

    runAfterAppEntryPostStartupReady(waiting, { label: 'test_waiting' });
    expect(getAppEntryPostStartupReady()).toBe(false);

    expect(
      markAppEntryPostStartupReady('get-started', 'entry_surface_settled'),
    ).toBe(true);
    expect(
      markAppEntryPostStartupReady('home', 'home_post_startup_ready'),
    ).toBe(false);
    runAfterAppEntryPostStartupReady(late, { label: 'test_late' });

    expect(waiting).toHaveBeenCalledTimes(1);
    expect(late).toHaveBeenCalledTimes(1);
    expect(getAppEntryPostStartupReady()).toBe(true);
  });

  it('supports a fallback when no entry surface dispatches the neutral event', async () => {
    const callback = jest.fn();
    runAfterAppEntryPostStartupReady(callback, {
      fallbackMs: 5000,
      label: 'test_fallback',
    });

    await jest.advanceTimersByTimeAsync(4999);
    expect(callback).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('dispatches after frames, interactions, and the post-startup defer window', async () => {
    const cancel = scheduleAppEntryPostStartupReady('unlock');

    await jest.advanceTimersByTimeAsync(500);
    expect(getAppEntryPostStartupReady()).toBe(true);
    cancel();
  });

  it('does not dispatch when the entry surface unmounts before settling', async () => {
    const cancel = scheduleAppEntryPostStartupReady('unlock');

    await jest.advanceTimersByTimeAsync(100);
    cancel();
    await jest.advanceTimersByTimeAsync(1000);

    expect(getAppEntryPostStartupReady()).toBe(false);
  });
});
