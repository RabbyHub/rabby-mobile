import {
  buildHomeProjectionSyncPlan,
  createHomeProjectionScheduler,
} from './scheduler';

describe('home portfolio projection scheduler', () => {
  it('expands account invalidation to every dependent projection', () => {
    expect(buildHomeProjectionSyncPlan(['account'])).toEqual({
      account: true,
      balance: true,
      change24h: true,
      curve: true,
    });
  });

  it('keeps resource invalidations scoped to their projection domains', () => {
    expect(buildHomeProjectionSyncPlan(['balance', 'change24h'])).toEqual({
      account: false,
      balance: true,
      change24h: true,
      curve: false,
    });
  });

  it('coalesces a source update burst into one ordered sync plan', () => {
    let currentTime = 1_000;
    const timers: Array<() => void> = [];
    const frames: Array<() => void> = [];
    const onFlush = jest.fn();
    const scheduler = createHomeProjectionScheduler({
      onFlush,
      minIntervalMs: 120,
      now: () => currentTime,
      scheduleTimer: callback => {
        timers.push(callback);
      },
      scheduleFrame: callback => {
        frames.push(callback);
      },
    });

    scheduler.flushNow('account');
    onFlush.mockClear();

    currentTime += 10;
    scheduler.schedule('balance');
    scheduler.schedule('change24h');
    scheduler.schedule('balance');
    scheduler.schedule('curve');

    expect(timers).toHaveLength(1);
    expect(frames).toHaveLength(0);
    expect(onFlush).not.toHaveBeenCalled();

    currentTime += 110;
    timers[0]();
    expect(frames).toHaveLength(1);

    frames[0]();
    expect(onFlush).toHaveBeenCalledTimes(1);
    expect(onFlush).toHaveBeenCalledWith({
      account: false,
      balance: true,
      change24h: true,
      curve: true,
    });
  });

  it('invalidates previously scheduled timers after flushNow so minIntervalMs is preserved', () => {
    let currentTime = 1_000;
    const timers: Array<{ callback: () => void; delayMs: number }> = [];
    const frames: Array<() => void> = [];
    const onFlush = jest.fn();
    const scheduler = createHomeProjectionScheduler({
      onFlush,
      minIntervalMs: 120,
      now: () => currentTime,
      scheduleTimer: (callback, delayMs) => {
        timers.push({ callback, delayMs });
      },
      scheduleFrame: callback => {
        frames.push(callback);
      },
    });

    scheduler.flushNow('account');
    onFlush.mockClear();

    // t + 20ms: 后台刷新挂起 100ms 冷却定时器
    currentTime += 20;
    scheduler.schedule('balance');
    expect(timers).toHaveLength(1);
    expect(timers[0].delayMs).toBe(100);

    // t + 30ms: 切地址执行 flushNow，必须作废旧定时器
    currentTime += 10;
    scheduler.flushNow('account');
    expect(onFlush).toHaveBeenCalledTimes(1);
    onFlush.mockClear();

    // t + 40ms: 新一轮后台更新挂起新的 110ms 冷却定时器
    currentTime += 10;
    scheduler.schedule('balance');
    expect(timers).toHaveLength(2);
    expect(timers[1].delayMs).toBe(110);

    // 旧定时器到期时不得提前刷掉新挂起的更新
    currentTime += 80;
    timers[0].callback();
    expect(frames).toHaveLength(0);
    expect(onFlush).not.toHaveBeenCalled();

    // 只有新定时器到期后才正常 flush
    currentTime += 30;
    timers[1].callback();
    expect(frames).toHaveLength(1);
    frames[0]();
    expect(onFlush).toHaveBeenCalledTimes(1);
    expect(onFlush).toHaveBeenCalledWith({
      account: false,
      balance: true,
      change24h: false,
      curve: false,
    });
  });
});
