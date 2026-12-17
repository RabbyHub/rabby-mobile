import React from 'react';
import { PortalProvider } from '@gorhom/portal';
import {
  SignatureInstanceProvider,
  useSignatureInstance,
} from '@/components2024/MiniSignV2/state/SignatureInstanceContext';
import type { SignatureManager } from '@/components2024/MiniSignV2/state/SignatureManager';
import { Keyboard, Pressable, Text } from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';
import {
  QuoteDetailSheet,
  useQuoteActionRef,
  useQuoteDetailSheet,
} from './QuoteDetailSheet';
import type { QuoteConfirmReason } from './quoteConfirmation';
import { BridgeSlippage } from '../Bridge/components/BridgeSlippage';
import { QuoteEntry } from './QuoteEntry';
import type { QuoteStatus } from './quoteDisplay';

jest.mock('@/assets2024/icons/bridge/IconBluePolygon.svg', () => () => null);
jest.mock('@/components2024/CustomSkeleton', () => ({
  CustomSkeleton: () => null,
}));
jest.mock('@/constant/layout', () => ({
  BOTTOM_BUTTON_SINGLE_HEIGHT: 52,
  BOTTOM_BUTTON_TOP_OFFSET: 12,
}));
jest.mock('@/components2024/Button', () => ({
  Button: ({ title, onPress }: { title: string; onPress: () => void }) => {
    const NativeText = require('react-native').Text;
    return <NativeText onPress={onPress}>{title}</NativeText>;
  },
}));
jest.mock('@rneui/base', () => ({
  Input: require('react-native').TextInput,
}));
jest.mock('@/assets2024/icons/common/close-cc.svg', () => () => null);
jest.mock('@/assets2024/icons/bridge/IconRefreshCC.svg', () => () => null);
jest.mock('@/assets/icons/common/right-2-cc.svg', () => () => null);
jest.mock('@/assets2024/icons/common/arrow-right-cc.svg', () => () => null);
jest.mock('@/assets2024/icons/swap/waring.svg', () => () => null);

jest.mock('@/assets2024/icons/common/warning-circle-cc.svg', () => () => null);

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  runOnJS: (func: () => void) => func,
  useAnimatedReaction: <T,>(
    read: () => T,
    react: (current: T, previous: T | null) => void,
  ) => {
    const previous = require('react').useRef(null);
    mockRunReaction = () => {
      const current = read();
      react(current, previous.current);
      previous.current = current;
    };
  },
  useSharedValue: (initial: number) =>
    require('react').useRef({
      value: initial,
      get() {
        return this.value;
      },
    }).current,
  useDerivedValue: (read: () => number) => ({
    get value() {
      return read();
    },
  }),
}));
jest.mock('@/components2024/MiniSignV2/state/SignatureManager', () => ({
  signatureManager: { instanceId: 'global' },
}));
const pageSigner = { instanceId: 'page' } as SignatureManager;
jest.mock('@/components/customized/BottomSheet', () => ({
  AppBottomSheetModal: require('@gorhom/bottom-sheet').BottomSheetModal,
}));
jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {} }),
}));
jest.mock('@/utils/styles', () => ({ createGetStyles2024: () => () => ({}) }));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components2024/CheckBox', () => ({
  CheckBoxRect: ({ checked }: { checked: boolean }) => {
    const NativeText = require('react-native').Text;
    return <NativeText>{checked ? 'checked' : 'unchecked'}</NativeText>;
  },
}));

// Only the native sheet animation is synchronous here. Keep children mounted
// when closed so we can detect a remount of the gas selector on open/close.
const mockSnapToIndex = jest.fn();
let mockRunReaction: () => void = jest.fn();
const mockAnimationState = { value: { status: 2, nextIndex: -1 } };
const mockDetents = { value: {} as { closedDetentPosition?: number } };
const mockPosition = { value: 0 };
const mockSheetState = { value: 'open' };
const mockSheetIndex = { value: 0 };
const mockSheetHeight = { value: 320 };
const mockFooterPosition = { value: 200 };
jest.mock('@gorhom/bottom-sheet', () => {
  const ReactModule = require('react');
  const { View, Text: NativeText } = require('react-native');
  const { Portal } = require('@gorhom/portal');
  const SheetContext = ReactModule.createContext(null);
  return {
    __esModule: true,
    ANIMATION_STATUS: { RUNNING: 1, STOPPED: 2 },
    SHEET_STATE: { CLOSED: 'closed' },
    BottomSheetHandle: () => null,
    useBottomSheet: () => ReactModule.useContext(SheetContext),
    useBottomSheetInternal: () => ({
      animatedSheetState: mockSheetState,
      animatedAnimationState: mockAnimationState,
      animatedDetentsState: mockDetents,
      animatedPosition: mockPosition,
      animatedIndex: mockSheetIndex,
      animatedSheetHeight: mockSheetHeight,
    }),
    BottomSheetFooterContainer: ({
      footerComponent: Footer,
    }: {
      footerComponent: React.ComponentType<{
        animatedFooterPosition: { value: number };
      }>;
    }) => <Footer animatedFooterPosition={mockFooterPosition} />,
    BottomSheetModal: ReactModule.forwardRef(
      (
        {
          children,
          onChange,
          onDismiss,
          animatedIndex,
          index,
          handleComponent: Handle,
          enableDismissOnClose,
        }: React.PropsWithChildren<{
          onChange: (index: number) => void;
          onDismiss: () => void;
          animatedIndex: { value: number };
          index: number;
          handleComponent: React.ComponentType;
          enableDismissOnClose: boolean;
        }>,
        ref: React.Ref<{
          close: () => void;
          snapToIndex: (index: number) => void;
        }>,
      ) => {
        const [mounted, setMounted] = ReactModule.useState(false);
        const [position, setPosition] = ReactModule.useState(index);
        const close = () => {
          animatedIndex.value = -1;
          setPosition(-1);
          onChange(-1);
          if (enableDismissOnClose !== false) {
            setMounted(false);
          }
        };
        ReactModule.useImperativeHandle(ref, () => ({
          close,
          present: () => setMounted(true),
          destroy: () => setMounted(false),
          snapToIndex: (next: number) => {
            mockSnapToIndex(next);
            animatedIndex.value = next;
            setPosition(next);
          },
        }));
        if (!mounted) {
          return null;
        }
        return (
          <Portal>
            <View
              testID="sheet"
              index={index}
              animatedIndex={animatedIndex}
              accessibilityElementsHidden={position < 0}
              onChange={onChange}
              onDismiss={() => {
                animatedIndex.value = -1;
                setPosition(-1);
                setMounted(false);
                onDismiss();
              }}>
              <SheetContext.Provider value={{ close }}>
                <Handle />
              </SheetContext.Provider>
              {position === 0 && (
                <NativeText onPress={close}>Dismiss</NativeText>
              )}
              {children}
            </View>
          </Portal>
        );
      },
    ),
    BottomSheetScrollView: ({
      children,
      enableFooterMarginAdjustment,
    }: React.PropsWithChildren<{ enableFooterMarginAdjustment: boolean }>) => (
      <View
        testID="scroll"
        enableFooterMarginAdjustment={enableFooterMarginAdjustment}>
        {children}
      </View>
    ),
    BottomSheetFooter: (props: React.PropsWithChildren) => (
      <View testID="sheet-footer" {...props} />
    ),
  };
});

// Match DirectSignBtn's imperative ref so that closing the sheet must hand
// the ref back to the still-mounted page button.
const ConfirmAction = React.forwardRef<
  string,
  { inSheet: boolean; disabled: boolean; onPress?: () => void }
>(function ConfirmAction({ inSheet, ...props }, ref) {
  expect(useSignatureInstance()).toBe(pageSigner);
  const id = inSheet ? 'sheet-action' : 'page-action';
  React.useImperativeHandle(ref, () => id, [id]);
  return (
    <Pressable {...props} testID={id}>
      <Text>Confirm</Text>
    </Pressable>
  );
});

function Form({
  active = true,
  risk = true,
  reason,
  status,
  onConfirm,
  actionRef,
  children,
}: React.PropsWithChildren<{
  active?: boolean;
  risk?: boolean;
  reason?: QuoteConfirmReason;
  status?: QuoteStatus;
  onConfirm?: () => void;
  actionRef?: React.RefObject<string | null>;
}>) {
  const [checked, setChecked] = React.useState(false);
  const sheet = useQuoteDetailSheet(active, setChecked);
  const fallbackRef = React.useRef<string>(null);
  const bindAction = useQuoteActionRef(actionRef ?? fallbackRef);
  return (
    <PortalProvider>
      <SignatureInstanceProvider instance={pageSigner}>
        <Pressable onPress={sheet.open}>
          <Text>Open</Text>
        </Pressable>
        <QuoteEntry
          status={status}
          confirmReason={reason}
          title="Price detail"
          slippage="3"
          onOpen={sheet.open}
          onRetry={jest.fn()}
        />
        <QuoteDetailSheet
          sheet={sheet}
          title="Price detail"
          footerHeight={100}
          confirmReason={reason}
          renderFooter={({ inSheet, active: actionActive }) => (
            <ConfirmAction
              inSheet={inSheet}
              ref={actionActive ? bindAction : undefined}
              disabled={
                status === 'loading' ||
                !!reason ||
                (inSheet && risk && !checked)
              }
              onPress={risk && !inSheet ? sheet.open : onConfirm}
            />
          )}
          checked={checked}
          showRisk={risk}
          onToggle={() => setChecked(!checked)}>
          {children}
        </QuoteDetailSheet>
      </SignatureInstanceProvider>
    </PortalProvider>
  );
}

it('keeps the retained sheet off screen when the Duo window changes height', () => {
  const actionRef = React.createRef<string>();
  const view = render(<Form risk={false} actionRef={actionRef} />);
  // Gorhom starts at the cover display height, even on the unfolded screen.
  mockPosition.value = 678;
  mockDetents.value = {};
  act(mockRunReaction);
  expect(mockPosition.value).toBe(678);
  mockDetents.value = { closedDetentPosition: 951 };
  act(mockRunReaction);
  expect(mockPosition.value).toBe(951);
  expect(actionRef.current).toBe('page-action');

  // An opening animation may start before React unmounts the closed observer.
  mockAnimationState.value = { status: 1, nextIndex: 0 };
  mockPosition.value = 800;
  mockDetents.value = { closedDetentPosition: 900 };
  act(mockRunReaction);
  expect(mockPosition.value).toBe(800);

  mockAnimationState.value = { status: 2, nextIndex: -1 };
  mockDetents.value = { closedDetentPosition: 678 };
  act(mockRunReaction);
  expect(mockPosition.value).toBe(678);
  fireEvent.press(view.getByText('Open'));
  mockPosition.value = 350;
  mockDetents.value = { closedDetentPosition: 951 };
  act(mockRunReaction);
  expect(mockPosition.value).toBe(350);
  expect(actionRef.current).toBe('sheet-action');

  fireEvent.press(view.getByText('Dismiss'));
  act(mockRunReaction);
  expect(mockPosition.value).toBe(951);
  expect(actionRef.current).toBe('page-action');
});

it('moves the footer with the sheet while opening and dragging it closed', () => {
  const view = render(<Form status="ready" />);
  fireEvent.press(view.getByText('Open'));
  const position =
    view.getByTestId('sheet-footer').props.animatedFooterPosition;

  // The stock footer moves up relative to the sheet as it slides down.
  // Keep its offset from the handle constant, including before it is visible.
  for (const hidden of [0.875, 0.5, 0, 0.25, 0.75, 0]) {
    mockSheetIndex.value = -hidden;
    mockFooterPosition.value = 200 - hidden * mockSheetHeight.value;
    expect(position.value).toBe(200);
  }
});

it.each(['swap', 'bridge'] as const)(
  'edits %s slippage without authorizing the old or missing quote',
  async type => {
    const confirm = jest.fn();
    let resolve!: () => void;
    const persisted = new Promise<void>(done => {
      resolve = done;
    });
    const onChange = jest.fn(() => persisted);
    const form = (status: QuoteStatus, value: string) => (
      <Form
        risk={false}
        status={status}
        onConfirm={confirm}
        reason={status === 'noQuote' ? 'noQuote' : undefined}>
        <BridgeSlippage
          type={type}
          value={type === 'swap' ? '2.5' : value}
          displaySlippage={value}
          visible
          showWarning
          onChange={onChange}
          autoSlippage={type === 'swap' && value === '1'}
          isCustomSlippage
          setAutoSlippage={jest.fn()}
          setIsCustomSlippage={jest.fn()}
        />
      </Form>
    );
    // Swap's auto suggestion can differ from the stored manual value.
    const view = render(form('noQuote', '1'));
    fireEvent.press(view.getByText('page.swap.no-quote-found'));
    expect(view.getByTestId('sheet-action')).toBeDisabled();
    fireEvent.press(view.getByText('page.swap.slippage-tolerance'));
    const input = view.getByPlaceholderText('0.1');
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    fireEvent(input, 'focus');
    fireEvent.changeText(input, '2.5');
    expect(onChange).not.toHaveBeenCalled();
    // A quote can arrive while the draft is still on the keyboard.
    view.rerender(form('ready', '1'));
    expect(view.queryByText('Confirm')).toBeNull();
    fireEvent.press(view.getByText('global.Done'));
    expect(dismiss).toHaveBeenCalledTimes(1);
    dismiss.mockRestore();
    fireEvent(input, 'blur');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('2.5');
    expect(view.queryByText('Confirm')).toBeNull();
    expect(confirm).not.toHaveBeenCalled();
    view.rerender(form('loading', '2.5'));
    await act(async () => {
      resolve();
      await persisted;
    });
    expect(view.getByTestId('sheet-action')).toBeDisabled();
    view.rerender(form('ready', '2.5'));
    expect(view.getByTestId('sheet-action')).toBeEnabled();
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.press(view.getByTestId('sheet-action'));
    expect(confirm).toHaveBeenCalledTimes(1);
  },
);

it('explains insufficient gas in the detail entry and keeps the sheet deposit row accessible', () => {
  const view = render(
    <Form risk={false} status="ready" reason="notEnoughGas">
      <Text>Deposit</Text>
    </Form>,
  );
  const key = 'page.swap.confirmDisabled.notEnoughGas';
  expect(view.getByTestId('page-action')).toBeDisabled();
  fireEvent.press(view.getByText(key));
  expect(view.getByText('Deposit')).toBeTruthy();
  expect(view.getByTestId('sheet-action')).toBeDisabled();
  expect(within(view.getByTestId('sheet-footer')).queryByText(key)).toBeNull();
  fireEvent.press(view.getByText('Dismiss'));
  view.rerender(<Form risk={false} status="ready" />);
  expect(view.queryByText(key)).toBeNull();
  expect(view.getByTestId('page-action')).toBeEnabled();
});

it('shows no loading hint in the sheet or on the page during a refresh', () => {
  const view = render(<Form risk={false} status="ready" />);
  fireEvent.press(view.getByText('Open'));
  view.rerender(<Form risk={false} status="loading" />);
  const footer = within(view.getByTestId('sheet-footer'));
  expect(footer.getByText(/.+/)).toHaveTextContent('Confirm');
  expect(view.getByTestId('sheet-action')).toBeDisabled();
  fireEvent.press(view.getByText('Dismiss'));
  expect(view.queryByText('Price detail')).toBeNull();
  expect(view.getByTestId('page-action')).toBeDisabled();
});

it('restores the page action when closing before the first snap skips onChange', () => {
  const actionRef = React.createRef<string>();
  const view = render(<Form actionRef={actionRef} risk={false} />);
  fireEvent.press(view.getByText('Open'));
  const { animatedIndex } = view.getByTestId('sheet').props;
  act(mockRunReaction);
  expect(actionRef.current).toBe('sheet-action');
  act(() => {
    animatedIndex.value = -1;
    mockSheetState.value = 'closed';
    mockAnimationState.value = { status: 1, nextIndex: -1 };
    mockRunReaction();
  });
  expect(actionRef.current).toBe('sheet-action');
  mockAnimationState.value = { status: 2, nextIndex: -1 };
  act(mockRunReaction);
  mockSheetState.value = 'open';
  expect(view.queryByTestId('sheet-action')).toBeNull();
  expect(actionRef.current).toBe('page-action');
  fireEvent.press(view.getByText('Open'));
  expect(actionRef.current).toBe('sheet-action');
});

it('restores gas selection and the page action after global dismissal', () => {
  const actionRef = React.createRef<string>();
  const view = render(
    <Form actionRef={actionRef}>
      <Text>Gas</Text>
    </Form>,
  );
  fireEvent.press(view.getByText('Open'));
  fireEvent.press(view.getByText('unchecked'));
  fireEvent(view.getByTestId('sheet'), 'dismiss');
  expect(actionRef.current).toBe('page-action');
  expect(view.queryByText('Gas')).toBeNull();
  expect(view.getByText('Gas', { includeHiddenElements: true })).toBeTruthy();
  fireEvent.press(view.getByText('Open'));
  expect(view.getByText('unchecked')).toBeTruthy();
  expect(actionRef.current).toBe('sheet-action');
});

it.each([-0.01, 0])(
  'keeps the sheet action active on a stale close at index %s after a resize',
  index => {
    mockSnapToIndex.mockClear();
    const actionRef = React.createRef<string>();
    const onConfirm = jest.fn();
    const view = render(
      <Form status="ready" actionRef={actionRef} onConfirm={onConfirm} />,
    );
    fireEvent.press(view.getByText('Open'));
    const action = view.getByTestId('sheet-action');
    const { animatedIndex, onChange } = view.getByTestId('sheet').props;
    act(() => {
      animatedIndex.value = index;
      onChange(-1);
    });

    expect(mockSnapToIndex).toHaveBeenNthCalledWith(2, 0);
    expect(view.getByTestId('sheet-action')).toBe(action);
    expect(action).toBeDisabled();
    expect(actionRef.current).toBe('sheet-action');
    expect(view.queryByTestId('page-action')).toBeNull();
    fireEvent.press(view.getByText('Dismiss'));
    expect(actionRef.current).toBe('page-action');
    expect(mockSnapToIndex).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  },
);

it('opens only on request, even if a quote refresh resizes the sheet', () => {
  mockSnapToIndex.mockClear();
  const view = render(<Form status="ready" />);
  fireEvent.press(view.getByText('Open'));
  expect(mockSnapToIndex).toHaveBeenCalledWith(0);
  expect(
    view.getByTestId('sheet', { includeHiddenElements: true }).props.index,
  ).toBe(-1);
  view.rerender(<Form status="loading" />);
  fireEvent.press(view.getByText('Dismiss'));
  view.rerender(<Form status="ready" />);
  expect(view.queryByTestId('sheet-action')).toBeNull();
  expect(view.getByTestId('page-action')).toBeEnabled();
  expect(mockSnapToIndex).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getByText('Open'));
  expect(mockSnapToIndex).toHaveBeenCalledTimes(2);
  expect(view.getByTestId('sheet-action')).toBeDisabled();
});

it('resets the acknowledgment on header close and keeps gas controls mounted', () => {
  const mounted = jest.fn();
  const unmounted = jest.fn();
  function GasRow() {
    expect(useSignatureInstance()).toBe(pageSigner);
    React.useEffect(() => {
      mounted();
      return () => unmounted();
    }, []);
    return <Text>Gas</Text>;
  }
  const view = render(
    <Form>
      <GasRow />
    </Form>,
  );
  expect(mounted).toHaveBeenCalledTimes(1);
  expect(view.queryByText('Gas')).toBeNull();
  fireEvent.press(view.getByText('Open'));
  expect(view.getByText('Gas')).toBeTruthy();
  fireEvent.press(view.getByText('unchecked'));
  expect(view.getByText('checked')).toBeTruthy();
  const close = view.getByRole('button', { name: 'global.closeButton' });
  expect(
    within(view.getByTestId('scroll')).queryByRole('button', {
      name: 'global.closeButton',
    }),
  ).toBeNull();
  fireEvent.press(close);
  expect(view.queryByTestId('sheet-action')).toBeNull();
  expect(view.queryByText('checked')).toBeNull();
  fireEvent.press(view.getByText('Open'));
  expect(view.getByText('unchecked')).toBeTruthy();
  expect(mounted).toHaveBeenCalledTimes(1);
  expect(unmounted).not.toHaveBeenCalled();
});

it('does not request acknowledgment for a normal quote and closes when inactive', () => {
  const view = render(<Form risk={false} />);
  fireEvent.press(view.getByText('Open'));
  expect(view.getByText('Price detail')).toBeTruthy();
  expect(view.queryByText('unchecked')).toBeNull();
  view.rerender(<Form risk={false} active={false} />);
  expect(view.queryByText('Price detail')).toBeNull();
});

it('keeps the page action mounted under the sheet and preserves the risk gate', () => {
  const onConfirm = jest.fn();
  const view = render(
    <Form onConfirm={onConfirm}>
      <Text>Quote rows</Text>
    </Form>,
  );
  const pageAction = view.getByTestId('page-action');
  fireEvent.press(pageAction);
  expect(onConfirm).not.toHaveBeenCalled();
  const footer = within(view.getByTestId('sheet-footer'));
  const scroll = view.getByTestId('scroll');
  expect(scroll.props.enableFooterMarginAdjustment).toBe(true);
  expect(within(scroll).getByText('Quote rows')).toBeTruthy();
  expect(within(scroll).queryByText('Confirm')).toBeNull();
  const button = footer.getByText('Confirm');
  expect(view.getByText('Confirm')).toBe(button);
  expect(view.getByTestId('page-action', { includeHiddenElements: true })).toBe(
    pageAction,
  );
  expect(view.queryByTestId('page-action')).toBeNull();
  fireEvent.press(button);
  expect(onConfirm).not.toHaveBeenCalled();
  fireEvent.press(footer.getByText('unchecked'));
  expect(footer.getByText('checked')).toBeTruthy();
  expect(footer.getByText('Confirm')).toBe(button);
  fireEvent.press(button);
  expect(onConfirm).toHaveBeenCalledTimes(1);

  fireEvent.press(view.getByText('Dismiss'));
  expect(view.queryByTestId('sheet-footer')).toBeNull();
  expect(view.getByTestId('page-action')).toBe(pageAction);
  fireEvent.press(pageAction);
  expect(view.getByText('unchecked')).toBeTruthy();
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

it('uses the same confirmation handler on the page and in the footer without a warning', () => {
  const onConfirm = jest.fn();
  const actionRef = React.createRef<string>();
  const view = render(
    <Form risk={false} onConfirm={onConfirm} actionRef={actionRef} />,
  );
  const pageButton = view.getByTestId('page-action');
  expect(actionRef.current).toBe('page-action');
  fireEvent.press(pageButton);
  expect(onConfirm).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getByText('Open'));
  expect(actionRef.current).toBe('sheet-action');
  fireEvent.press(pageButton);
  expect(onConfirm).toHaveBeenCalledTimes(1);
  const footer = within(view.getByTestId('sheet-footer'));
  expect(footer.queryByText('unchecked')).toBeNull();
  fireEvent.press(footer.getByText('Confirm'));
  expect(onConfirm).toHaveBeenCalledTimes(2);
  fireEvent.press(view.getByText('Dismiss'));
  expect(actionRef.current).toBe('page-action');
  expect(view.getByTestId('page-action')).toBe(pageButton);
  fireEvent.press(pageButton);
  expect(onConfirm).toHaveBeenCalledTimes(3);
});
