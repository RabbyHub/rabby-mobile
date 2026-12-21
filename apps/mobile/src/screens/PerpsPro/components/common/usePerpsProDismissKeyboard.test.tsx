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
      result.current(action).catch(() => {});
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

  it('drops the action when the owner unmounts during the wait', async () => {
    const action = jest.fn();
    const frames: FrameRequestCallback[] = [];
    let releaseKeyboard: () => void = () => {};
    mockDismissKeyboard.mockReturnValue(
      new Promise<void>(resolve => {
        releaseKeyboard = resolve;
      }),
    );
    jest
      .spyOn(global, 'requestAnimationFrame')
      .mockImplementation(callback => frames.push(callback));

    const { result, unmount } = renderHook(() => usePerpsProDismissKeyboard());

    await act(async () => {
      result.current(action).catch(() => {});
      await Promise.resolve();
    });

    unmount();

    await act(async () => {
      releaseKeyboard();
      await Promise.resolve();
    });
    frames.forEach(frame => frame(0));

    expect(action).not.toHaveBeenCalled();
  });

  it('lets a newer request supersede the pending one', async () => {
    const firstAction = jest.fn();
    const secondAction = jest.fn();
    let releaseKeyboard: () => void = () => {};
    mockDismissKeyboard.mockReturnValue(
      new Promise<void>(resolve => {
        releaseKeyboard = resolve;
      }),
    );
    const { result } = renderHook(() => usePerpsProDismissKeyboard());

    await act(async () => {
      result.current(firstAction).catch(() => {});
      result.current(secondAction).catch(() => {});
      await Promise.resolve();
    });

    await act(async () => {
      releaseKeyboard();
      await Promise.resolve();
    });

    expect(firstAction).not.toHaveBeenCalled();
    expect(secondAction).toHaveBeenCalledTimes(1);
  });
});
