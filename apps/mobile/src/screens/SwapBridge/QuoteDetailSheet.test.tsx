import React from 'react';
import { Pressable, Text } from 'react-native';
import { fireEvent, render, within } from '@testing-library/react-native';
import { QuoteDetailSheet, useQuoteDetailSheet } from './QuoteDetailSheet';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
}));
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ key: 'quotes' }),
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
jest.mock('@gorhom/bottom-sheet', () => {
  const ReactModule = require('react');
  const { View, Text: NativeText } = require('react-native');
  return {
    __esModule: true,
    default: ReactModule.forwardRef(
      (
        {
          children,
          onClose,
          index,
          footerComponent: Footer,
        }: React.PropsWithChildren<{
          onClose: () => void;
          index: number;
          footerComponent: React.ComponentType;
        }>,
        ref: React.Ref<{ close: () => void }>,
      ) => {
        ReactModule.useImperativeHandle(ref, () => ({ close: onClose }));
        return (
          <View>
            {index === 0 && <NativeText onPress={onClose}>Dismiss</NativeText>}
            {children}
            <Footer />
          </View>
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
    BottomSheetFooter: ({ children }: React.PropsWithChildren) => (
      <View testID="sheet-footer">{children}</View>
    ),
  };
});

// Match DirectSignBtn's imperative ref so that closing the sheet must hand
// the ref back to the still-mounted page button.
const ConfirmAction = React.forwardRef<
  string,
  { inSheet: boolean; disabled: boolean; onPress?: () => void }
>(function ConfirmAction({ inSheet, ...props }, ref) {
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
  onConfirm,
  actionRef,
  children,
}: React.PropsWithChildren<{
  active?: boolean;
  risk?: boolean;
  onConfirm?: () => void;
  actionRef?: React.Ref<string>;
}>) {
  const [checked, setChecked] = React.useState(false);
  const sheet = useQuoteDetailSheet(active, setChecked);
  return (
    <>
      <Pressable onPress={sheet.open}>
        <Text>Open</Text>
      </Pressable>
      <QuoteDetailSheet
        sheet={sheet}
        title="Swap detail"
        footerHeight={100}
        renderFooter={({ inSheet, active: actionActive }) => (
          <ConfirmAction
            inSheet={inSheet}
            ref={actionActive ? actionRef : undefined}
            disabled={inSheet && risk && !checked}
            onPress={risk && !inSheet ? sheet.open : onConfirm}
          />
        )}
        checked={checked}
        showRisk={risk}
        onToggle={() => setChecked(!checked)}>
        {children}
      </QuoteDetailSheet>
    </>
  );
}

it('resets the acknowledgment on dismissal and keeps gas controls mounted', () => {
  const mounted = jest.fn();
  const unmounted = jest.fn();
  function GasRow() {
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
  fireEvent.press(view.getByText('Dismiss'));
  expect(view.queryByText('checked')).toBeNull();
  fireEvent.press(view.getByText('Open'));
  expect(view.getByText('unchecked')).toBeTruthy();
  expect(mounted).toHaveBeenCalledTimes(1);
  expect(unmounted).not.toHaveBeenCalled();
});

it('does not request acknowledgment for a normal quote and closes when inactive', () => {
  const view = render(<Form risk={false} />);
  fireEvent.press(view.getByText('Open'));
  expect(view.getByText('Swap detail')).toBeTruthy();
  expect(view.queryByText('unchecked')).toBeNull();
  view.rerender(<Form risk={false} active={false} />);
  expect(view.queryByText('Swap detail')).toBeNull();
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
