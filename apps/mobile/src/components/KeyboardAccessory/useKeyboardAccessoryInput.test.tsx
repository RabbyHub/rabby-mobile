import { renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';

import {
  blurKeyboardAccessoryInputs,
  useBlurKeyboardAccessoryOnRouteBlur,
  useKeyboardAccessoryInput,
} from './useKeyboardAccessoryInput';

const scene = 'swap-amount-accessory';
let mockRouteFocused = true;

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockRouteFocused,
}));

const createInput = () => ({ blur: jest.fn() });

describe('useKeyboardAccessoryInput', () => {
  const initialOS = Platform.OS;

  beforeEach(() => {
    mockRouteFocused = true;
  });

  afterEach(() => {
    jest.replaceProperty(Platform, 'OS', initialOS);
    jest.restoreAllMocks();
  });

  it('gives every input instance its own iOS accessory id', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const first = renderHook(() =>
      useKeyboardAccessoryInput({ baseID: scene }),
    );
    const second = renderHook(() =>
      useKeyboardAccessoryInput({ baseID: scene }),
    );

    expect(first.result.current.inputAccessoryViewID).toMatch(
      new RegExp(`^${scene}-`),
    );
    expect(second.result.current.inputAccessoryViewID).not.toBe(
      first.result.current.inputAccessoryViewID,
    );
  });

  it('does not address an accessory host off iOS', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { result } = renderHook(() =>
      useKeyboardAccessoryInput({ baseID: scene }),
    );

    expect(result.current.inputAccessoryViewID).toBeUndefined();
  });

  it('blurs its own input when Done is pressed', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const input = createInput();
    const { result } = renderHook(() =>
      useKeyboardAccessoryInput({
        baseID: scene,
        inputRef: { current: input },
      }),
    );

    result.current.blurInput();

    expect(input.blur).toHaveBeenCalledTimes(1);
  });

  // The screen's native view leaves the window once it is covered, so
  // `isFocused()` cannot gate the blur; Perps Pro blurs unconditionally too.
  it('blurs the scene input without asking whether it is focused', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const input = createInput();
    renderHook(() =>
      useKeyboardAccessoryInput({
        baseID: scene,
        inputRef: { current: input },
      }),
    );

    blurKeyboardAccessoryInputs();

    expect(input.blur).toHaveBeenCalledTimes(1);
  });

  it('blurs the scene input when its route loses focus', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const input = createInput();
    const inputRef = { current: input };
    const { rerender } = renderHook(() => {
      useKeyboardAccessoryInput({
        baseID: scene,
        inputRef,
      });
      useBlurKeyboardAccessoryOnRouteBlur();
    });

    mockRouteFocused = false;
    rerender(undefined);

    expect(input.blur).toHaveBeenCalledTimes(1);
  });

  it('blurs its own input when the input unmounts', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const input = createInput();

    const { unmount } = renderHook(() =>
      useKeyboardAccessoryInput({
        baseID: scene,
        inputRef: { current: input },
      }),
    );
    unmount();

    expect(input.blur).toHaveBeenCalledTimes(1);
  });

  it('stops tracking an input after it unmounts', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const input = createInput();

    const { unmount } = renderHook(() =>
      useKeyboardAccessoryInput({
        baseID: scene,
        inputRef: { current: input },
      }),
    );
    unmount();
    input.blur.mockClear();

    blurKeyboardAccessoryInputs();

    expect(input.blur).not.toHaveBeenCalled();
  });
});
