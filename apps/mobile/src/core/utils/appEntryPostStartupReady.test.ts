import { jest } from '@jest/globals';
import { InteractionManager } from 'react-native';

import {
  emitAppEntryPostStartupReadyOnce,
  getAppEntryPostStartupReady,
  getAppEntryPostStartupReadySnapshot,
  resetAppEntryPostStartupReady,
  runAfterAppEntryPostStartupReady,
  runAppEntryPostStartupOnce,
  scheduleAppEntryPostStartupReady,
  subscribeAppEntryPostStartupReadyOnce,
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
      .mockImplementation(task => {
        const result = typeof task === 'function' ? task() : task?.gen();
        return Object.assign(Promise.resolve(result), {
          cancel: jest.fn(),
          done: jest.fn(),
        });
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
      emitAppEntryPostStartupReadyOnce('get-started', 'entry_surface_settled'),
    ).toBe(true);
    expect(
      emitAppEntryPostStartupReadyOnce('home', 'home_post_startup_ready'),
    ).toBe(false);
    runAfterAppEntryPostStartupReady(late, { label: 'test_late' });

    expect(waiting).toHaveBeenCalledTimes(1);
    expect(late).toHaveBeenCalledTimes(1);
    expect(getAppEntryPostStartupReady()).toBe(true);
    expect(getAppEntryPostStartupReadySnapshot()).toEqual({
      ready: true,
      readyAt: expect.any(Number),
      surface: 'get-started',
      reason: 'entry_surface_settled',
    });
  });

  it('delivers once subscribers once and does not replay them late', () => {
    const waiting = jest.fn();
    const late = jest.fn();

    subscribeAppEntryPostStartupReadyOnce(waiting);
    subscribeAppEntryPostStartupReadyOnce(waiting);
    expect(
      emitAppEntryPostStartupReadyOnce('unlock', 'entry_surface_settled'),
    ).toBe(true);
    expect(
      emitAppEntryPostStartupReadyOnce('home', 'home_post_startup_ready'),
    ).toBe(false);
    subscribeAppEntryPostStartupReadyOnce(late);

    expect(waiting).toHaveBeenCalledTimes(1);
    expect(late).not.toHaveBeenCalled();
  });

  it('runs a keyed once callback at most once across re-registration', () => {
    const callback = jest.fn();

    runAppEntryPostStartupOnce('warmup-key', callback);
    runAppEntryPostStartupOnce('warmup-key', callback);
    emitAppEntryPostStartupReadyOnce('get-started', 'entry_surface_settled');

    expect(callback).toHaveBeenCalledTimes(1);

    runAppEntryPostStartupOnce('warmup-key', callback);
    expect(callback).toHaveBeenCalledTimes(1);

    const otherCallback = jest.fn();
    runAppEntryPostStartupOnce('other-key', otherCallback);
    expect(otherCallback).toHaveBeenCalledTimes(1);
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
