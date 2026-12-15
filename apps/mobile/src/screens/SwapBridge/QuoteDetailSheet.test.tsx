import React from 'react';
import { Pressable, Text } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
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
        }: React.PropsWithChildren<{ onClose: () => void; index: number }>,
        ref: React.Ref<{ close: () => void }>,
      ) => {
        ReactModule.useImperativeHandle(ref, () => ({ close: onClose }));
        return (
          <View>
            {index === 0 && <NativeText onPress={onClose}>Dismiss</NativeText>}
            {children}
          </View>
        );
      },
    ),
    BottomSheetScrollView: View,
  };
});

function Form({
  active = true,
  risk = true,
  children,
}: React.PropsWithChildren<{
  active?: boolean;
  risk?: boolean;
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
