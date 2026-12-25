import React from 'react';
import { Text, View } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { BottomSheetSubscreenHeader, useBottomSheetSubscreen } from './index';

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (ctx: object) => object }) => {
    const colors2024 = new Proxy({}, { get: () => '#000000' });
    return {
      styles: getStyle({ colors2024, isLight: true }),
      colors2024,
      isLight: true,
    };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components/AccountSelectModalTx/icons', () => ({
  RcIconNavLeft: require('react-native').View,
}));
jest.mock('@/utils/touch', () => ({ touchedFeedback: jest.fn() }));

type Screen = 'default' | 'child' | 'grandchild';

function HookHarness() {
  const { currentScreen, canGoBack, push, pop, reset } =
    useBottomSheetSubscreen<Screen>('default');
  return (
    <View>
      <Text testID="screen">{currentScreen}</Text>
      <Text testID="can-go-back">{String(canGoBack)}</Text>
      <Text testID="push-child" onPress={() => push('child')}>
        push-child
      </Text>
      <Text testID="push-grandchild" onPress={() => push('grandchild')}>
        push-grandchild
      </Text>
      <Text testID="pop" onPress={pop}>
        pop
      </Text>
      <Text testID="reset" onPress={reset}>
        reset
      </Text>
    </View>
  );
}

describe('useBottomSheetSubscreen', () => {
  it('pushes, pops and resets a nested screen stack', () => {
    const view = render(<HookHarness />);
    expect(view.getByTestId('screen').props.children).toBe('default');
    expect(view.getByTestId('can-go-back').props.children).toBe('false');

    fireEvent.press(view.getByTestId('push-child'));
    expect(view.getByTestId('screen').props.children).toBe('child');
    expect(view.getByTestId('can-go-back').props.children).toBe('true');

    fireEvent.press(view.getByTestId('push-grandchild'));
    expect(view.getByTestId('screen').props.children).toBe('grandchild');

    fireEvent.press(view.getByTestId('pop'));
    expect(view.getByTestId('screen').props.children).toBe('child');

    fireEvent.press(view.getByTestId('reset'));
    expect(view.getByTestId('screen').props.children).toBe('default');
    expect(view.getByTestId('can-go-back').props.children).toBe('false');
  });

  it('never pops below the initial screen', () => {
    const view = render(<HookHarness />);
    fireEvent.press(view.getByTestId('pop'));
    expect(view.getByTestId('screen').props.children).toBe('default');
    expect(view.getByTestId('can-go-back').props.children).toBe('false');
  });
});

describe('BottomSheetSubscreenHeader', () => {
  it('shows back button only when canGoBack and invokes onBack', () => {
    const onBack = jest.fn();
    const view = render(
      <BottomSheetSubscreenHeader
        title="Environment & Network"
        canGoBack={false}
        onBack={onBack}
        backTestID="back"
        titleTestID="title"
      />,
    );
    expect(view.getByTestId('title').props.children).toBe(
      'Environment & Network',
    );
    expect(view.queryByTestId('back')).toBeNull();

    view.rerender(
      <BottomSheetSubscreenHeader
        title="Network Proxy Rules"
        canGoBack
        onBack={onBack}
        backTestID="back"
        titleTestID="title"
      />,
    );
    expect(view.getByTestId('title').props.children).toBe(
      'Network Proxy Rules',
    );
    fireEvent.press(view.getByTestId('back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
