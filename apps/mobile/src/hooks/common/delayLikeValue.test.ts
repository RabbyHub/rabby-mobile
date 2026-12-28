import { act, renderHook } from '@testing-library/react-native';

import {
  useDebouncedSearchKeyword,
  useDebouncedValue,
  useThrottledValueLeading,
  useThrottledValueTrailing,
} from './delayLikeValue';

describe('delayLikeValue hooks', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Date, 'now').mockReturnValue(0);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('useDebouncedValue delays updates until the timeout completes', async () => {
    const { result, rerender } = renderHook(
      ({ value, delay }: { value: string; delay: number }) =>
        useDebouncedValue(value, delay),
      {
        initialProps: {
          value: 'a',
          delay: 20,
        },
      },
    );

    rerender({
      value: 'b',
      delay: 20,
    });

    expect(result.current).toBe('a');

    await act(async () => {
      await jest.advanceTimersByTimeAsync(20);
    });

    expect(result.current).toBe('b');
  });

  it('useThrottledValueLeading updates immediately only after the delay window has elapsed', () => {
    const nowSpy = jest.spyOn(Date, 'now');
    const { result, rerender } = renderHook(
      ({ value, delay }: { value: string; delay: number }) =>
        useThrottledValueLeading(value, delay),
      {
        initialProps: {
          value: 'a',
          delay: 100,
        },
      },
    );

    expect(result.current).toBe('a');

    nowSpy.mockReturnValue(50);
    rerender({
      value: 'b',
      delay: 100,
    });
    expect(result.current).toBe('a');

    nowSpy.mockReturnValue(100);
    rerender({
      value: 'c',
      delay: 100,
    });
    expect(result.current).toBe('c');
  });

  it('useThrottledValueTrailing keeps only the latest pending value', async () => {
    const { result, rerender } = renderHook(
      ({ value, delay }: { value: string; delay: number }) =>
        useThrottledValueTrailing(value, delay),
      {
        initialProps: {
          value: 'a',
          delay: 20,
        },
      },
    );

    rerender({
      value: 'b',
      delay: 20,
    });
    rerender({
      value: 'c',
      delay: 20,
    });

    expect(result.current).toBe('a');

    await act(async () => {
      await jest.advanceTimersByTimeAsync(20);
    });

    expect(result.current).toBe('c');
  });

  it('useDebouncedSearchKeyword resets immediately on clear and handles new or same-keyword retyping', () => {
    const { result, rerender } = renderHook(
      ({ value, delay }: { value: string; delay: number }) =>
        useDebouncedSearchKeyword(value, delay),
      {
        initialProps: {
          value: '',
          delay: 250,
        },
      },
    );

    expect(result.current).toBe('');

    // 输入带空格关键词，防抖到期后返回裁剪值
    rerender({ value: '  AAA  ', delay: 250 });
    expect(result.current).toBe('');
    act(() => {
      jest.advanceTimersByTime(250);
    });
    expect(result.current).toBe('AAA');

    // 清空时立即归零，防抖窗口内输新词不得复活旧词 AAA
    rerender({ value: '   ', delay: 250 });
    expect(result.current).toBe('');
    act(() => {
      jest.advanceTimersByTime(50);
    });
    rerender({ value: 'BBB', delay: 250 });
    expect(result.current).toBe('');
    act(() => {
      jest.advanceTimersByTime(250);
    });
    expect(result.current).toBe('BBB');

    // 清空后重输同名关键词 BBB，到期后仍正常生效不卡空
    rerender({ value: '', delay: 250 });
    expect(result.current).toBe('');
    rerender({ value: 'BBB', delay: 250 });
    expect(result.current).toBe('');
    act(() => {
      jest.advanceTimersByTime(250);
    });
    expect(result.current).toBe('BBB');
  });
});
