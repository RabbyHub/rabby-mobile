import { zustandByMMKV } from '@/core/storage/mmkv';

import { homeDrawerLastPageApi } from './homeDrawerLastPage';

jest.mock('@/core/storage/mmkv', () => ({
  zustandByMMKV: jest.fn((_key: string, initialState: object) => {
    const { create } = jest.requireActual(
      'zustand',
    ) as typeof import('zustand');
    return create(() => initialState);
  }),
}));

describe('homeDrawerLastPageApi', () => {
  it('reads no storage until it is first used', () => {
    expect(zustandByMMKV).not.toHaveBeenCalled();
  });

  it('keeps the last page in a persisted store, empty at first', () => {
    expect(homeDrawerLastPageApi.get()).toBeNull();
    expect(zustandByMMKV).toHaveBeenCalledWith('@homeDrawerLastPage', {
      page: null,
    });
  });

  it('remembers the page set last', () => {
    homeDrawerLastPageApi.set('favorite');
    homeDrawerLastPageApi.set('more');
    expect(homeDrawerLastPageApi.get()).toBe('more');
    expect(zustandByMMKV).toHaveBeenCalledTimes(1);
  });
});
