import { act, renderHook } from '@testing-library/react-native';

import { usePerpsProDismissKeyboard } from './usePerpsProDismissKeyboard';

const mockDismissKeyboard = jest.fn();

jest.mock('@/utils/keyboard', () => ({
  dismissKeyboard: () => mockDismissKeyboard(),
}));

describe('usePerpsProDismissKeyboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(global, 'requestAnimationFrame').mockImplementation(callback => {
      callback(0);
      return 1;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('runs the action only after the keyboard is gone', async () => {
    const action = jest.fn();
    let releaseKeyboard: () => void = () => {};
    mockDismissKeyboard.mockReturnValue(
      new Promise<void>(resolve => {
        releaseKeyboard = resolve;
      }),
    );
    const { result } = renderHook(() => usePerpsProDismissKeyboard());

    await act(async () => {
      void result.current(action);
      await Promise.resolve();
    });
    expect(action).not.toHaveBeenCalled();

    await act(async () => {
      releaseKeyboard();
      await Promise.resolve();
    });
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('runs the action when the keyboard dismissal resolves immediately', async () => {
    mockDismissKeyboard.mockResolvedValue(undefined);
    const action = jest.fn();
    const { result } = renderHook(() => usePerpsProDismissKeyboard());

    await act(async () => {
      await result.current(action);
    });

    expect(mockDismissKeyboard).toHaveBeenCalledTimes(1);
    expect(action).toHaveBeenCalledTimes(1);
  });
});
