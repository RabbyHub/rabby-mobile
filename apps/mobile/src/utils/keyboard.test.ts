import { Keyboard, Platform } from 'react-native';

import { dismissKeyboard } from './keyboard';

const HIDE_EVENT =
  Platform.OS === 'android' ? 'keyboardDidHide' : 'keyboardWillHide';

describe('dismissKeyboard', () => {
  let listeners: Record<string, (() => void)[]>;

  beforeEach(() => {
    listeners = {};
    jest
      .spyOn(Keyboard, 'addListener')
      .mockImplementation((event: string, listener: () => void) => {
        listeners[event] = [...(listeners[event] ?? []), listener];
        return { remove: jest.fn() } as never;
      });
    jest.spyOn(Keyboard, 'dismiss').mockImplementation(jest.fn());
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  const emitHide = () => {
    (listeners[HIDE_EVENT] ?? []).forEach(listener => listener());
  };

  it('resolves without dismissing when the keyboard is already gone', async () => {
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);

    await dismissKeyboard();

    expect(Keyboard.dismiss).not.toHaveBeenCalled();
  });

  it('waits for the hide event before resolving', async () => {
    jest.useFakeTimers();
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
    let settled = false;

    const pending = dismissKeyboard().then(() => {
      settled = true;
    });
    expect(Keyboard.dismiss).toHaveBeenCalledTimes(1);

    await Promise.resolve();
    expect(settled).toBe(false);

    emitHide();
    if (Platform.OS === 'ios') {
      await jest.advanceTimersByTimeAsync(350);
    }
    await pending;

    expect(settled).toBe(true);
  });

  it('resolves on its own when the hide event never arrives', async () => {
    jest.useFakeTimers();
    jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);

    const pending = dismissKeyboard();
    await jest.advanceTimersByTimeAsync(500);

    await expect(pending).resolves.toBeUndefined();
  });
});
