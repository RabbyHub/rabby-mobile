import { act, renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';

import { useTokenSelectorModalVisible } from './useTokenSelectorModalVisible';

function setup() {
  const onVisibleChanged = jest.fn();
  const sheet = { toggleShow: jest.fn(), canReopen: jest.fn(() => true) };
  const { result, unmount } = renderHook(() =>
    useTokenSelectorModalVisible({ onVisibleChanged }),
  );
  result.current.tokenSelectorModalRef.current = sheet;
  const setVisible = (
    visible: boolean,
    options?: Parameters<typeof result.current.setTokenSelectorVisible>[1],
  ) => act(() => result.current.setTokenSelectorVisible(visible, options));
  const open = () => setVisible(true, { batchReopen: true });
  const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));
  return {
    result,
    sheet,
    onVisibleChanged,
    unmount,
    setVisible,
    open,
    advance,
  };
}

describe('token selector presentation timing', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.replaceProperty(Platform, 'OS', 'android');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('batches only a retained Android reopen and leaves fresh mounts and closing delayed', () => {
    const { result, sheet, open, setVisible, onVisibleChanged, advance } =
      setup();
    sheet.canReopen.mockReturnValueOnce(false);
    open();
    expect(sheet.toggleShow).toHaveBeenCalledWith(true);
    expect(onVisibleChanged).toHaveBeenCalledWith(true);
    advance(99);
    expect(result.current.visible).toBe(false);
    advance(1);
    expect(result.current.visible).toBe(true);

    setVisible(false);
    expect(sheet.toggleShow).toHaveBeenLastCalledWith(false);
    expect(result.current.visible).toBe(true);
    advance(100);
    expect(result.current.visible).toBe(false);

    open();
    expect(result.current.visible).toBe(true);
    expect(result.current.visibleRef.current).toBe(true);
    const afterTap = result.current;
    advance(150);
    expect(result.current).toBe(afterTap);
    expect(onVisibleChanged.mock.calls).toEqual([[true], [false], [true]]);
  });

  it('preserves the ref-only selection close and both queued writes on a rapid reopen', () => {
    const { result, open, setVisible, advance } = setup();
    open();
    setVisible(false, { noTriggerRerender: true });
    advance(60);
    setVisible(false);
    advance(40);
    expect(result.current.visibleRef.current).toBe(false);
    expect(result.current.visible).toBe(true);
    open();
    expect(result.current.visibleRef.current).toBe(false);
    advance(60);
    expect(result.current.visible).toBe(false);
    advance(40);
    expect(result.current.visible).toBe(true);
  });

  it('lets the closed render commit if a tap arrives as the close timer fires', () => {
    const { sheet, result, open, setVisible, advance } = setup();
    // The native close has finished. The handle still describes the last
    // committed React tree while the close and the new tap are batched.
    sheet.canReopen.mockImplementation(() => !result.current.visible);
    open();
    setVisible(false);
    act(() => {
      jest.advanceTimersByTime(100);
      expect(result.current.visibleRef.current).toBe(false);
      result.current.setTokenSelectorVisible(true, { batchReopen: true });
    });
    expect(result.current.visible).toBe(false);
    advance(100);
    expect(result.current.visible).toBe(true);
  });

  it('keeps imperative opens and explicit delays ordered, cancelling pending work on unmount', () => {
    const { sheet, result, setVisible, advance, unmount } = setup();
    setVisible(true);
    expect(result.current.visible).toBe(false);
    advance(100);
    expect(result.current.visible).toBe(true);
    setVisible(false);
    advance(100);
    sheet.toggleShow.mockClear();
    setVisible(true, {
      batchReopen: true,
      delayShowModal: 25,
      delaySetState: 150,
    });
    advance(24);
    expect(sheet.toggleShow).not.toHaveBeenCalled();
    advance(1);
    expect(sheet.toggleShow).toHaveBeenCalledWith(true);
    advance(124);
    expect(result.current.visible).toBe(false);
    advance(1);
    expect(result.current.visible).toBe(true);
    setVisible(false, { delayShowModal: 50 });
    unmount();
    advance(200);
    expect(sheet.toggleShow).toHaveBeenCalledTimes(1);
    expect(result.current.visibleRef.current).toBe(true);
  });

  it('keeps the iOS reopen delay', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const { result, open, advance } = setup();
    open();
    expect(result.current.visible).toBe(false);
    advance(100);
    expect(result.current.visible).toBe(true);
  });
});
