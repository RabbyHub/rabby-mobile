import { useState, useEffect, useRef } from 'react';

export function useDebouncedValue<T>(value: T, delay: number = 1000): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

// 对非空搜索词防抖，清空时同步归零，避免防抖窗口内重输带出旧词
export function useDebouncedSearchKeyword(
  value: string,
  delay: number = 250,
): string {
  const trimmed = value.trim();
  const [debouncedKeyword, setDebouncedKeyword] = useState(trimmed);

  if (!trimmed && debouncedKeyword !== '') {
    setDebouncedKeyword('');
  }

  useEffect(() => {
    if (!trimmed) {
      return;
    }

    const handler = setTimeout(() => {
      setDebouncedKeyword(trimmed);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [trimmed, delay]);

  return trimmed ? debouncedKeyword : '';
}

export function useThrottledValueLeading<T>(value: T, delay: number = 1000): T {
  const [throttled, setThrottled] = useState(value);
  const lastTriggered = useRef<number>(0);

  useEffect(() => {
    const now = Date.now();
    if (now - lastTriggered.current >= delay) {
      setThrottled(value);
      lastTriggered.current = now;
    }
  }, [value, delay]);

  return throttled;
}

export function useThrottledValueTrailing<T>(
  value: T,
  delay: number = 1000,
): T {
  const [throttled, setThrottled] = useState(value);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = setTimeout(() => {
      setThrottled(value);
      timeoutRef.current = null;
    }, delay);

    return () => {
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [value, delay]);

  return throttled;
}
