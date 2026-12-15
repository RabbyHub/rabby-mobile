import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

import { PerpsModeSwitch } from './PerpsModeSwitch';

jest.mock(
  '@/assets2024/icons/perps/PerpsModeSimple-cc.svg',
  () => 'SimpleIcon',
);

jest.mock('@/assets2024/icons/perps/PerpsModeProCC.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) =>
    ReactModule.createElement(View, { ...props, testID: 'mode-pro-icon' });
});

jest.mock('@/components/Typography', () => {
  const { Text } = require('react-native');
  return { Text };
});

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colors2024 = new Proxy({}, { get: (_target, key) => String(key) });
    return { colors2024, styles: getStyle({ colors2024 }) };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: () => 'New' }),
}));

describe('PerpsModeSwitch', () => {
  it('shows the active label on the pill and only invokes the inactive mode', () => {
    const onSelectMode = jest.fn();
    const screen = render(
      <PerpsModeSwitch activeMode="simple" onSelectMode={onSelectMode} />,
    );

    expect(
      screen.getByTestId('perps-mode-simple').props.accessibilityState,
    ).toEqual({ disabled: true, selected: true });
    expect(
      screen.getByTestId('perps-mode-pro').props.accessibilityState,
    ).toEqual({ disabled: false, selected: false });
    expect(
      StyleSheet.flatten(screen.getByText('Simple').props.style),
    ).toMatchObject({
      fontFamily: 'SF Pro Rounded',
      fontSize: 13,
      fontWeight: '700',
      lineHeight: 16,
    });
    expect(screen.queryByText('Pro')).toBeNull();
    expect(
      StyleSheet.flatten(screen.getByTestId('perps-mode-simple').props.style),
    ).toMatchObject({ backgroundColor: 'neutral-bg-1', paddingHorizontal: 8 });
    expect(
      StyleSheet.flatten(screen.getByTestId('perps-mode-pro').props.style),
    ).toMatchObject({ width: 46 });
    expect(screen.getByTestId('mode-pro-icon').props.color).toBe(
      'neutral-secondary',
    );

    fireEvent.press(screen.getByTestId('perps-mode-simple'));
    expect(onSelectMode).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('perps-mode-pro'));
    expect(onSelectMode).toHaveBeenCalledWith('pro');
  });

  it('disables both options while a mode save is in flight', () => {
    const onSelectMode = jest.fn();
    const screen = render(
      <PerpsModeSwitch activeMode="pro" disabled onSelectMode={onSelectMode} />,
    );

    expect(
      screen.getByTestId('perps-mode-simple').props.accessibilityState,
    ).toEqual({ disabled: true, selected: false });
    expect(screen.getByText('Pro')).toBeTruthy();
    expect(screen.queryByText('Simple')).toBeNull();
    expect(screen.getByTestId('mode-pro-icon').props.color).toBe(
      'neutral-title-1',
    );
    fireEvent.press(screen.getByTestId('perps-mode-simple'));
    expect(onSelectMode).not.toHaveBeenCalled();
  });

  it('reports press intent for the enabled target', () => {
    const onPressInMode = jest.fn();
    const onPressOutMode = jest.fn();
    const screen = render(
      <PerpsModeSwitch
        activeMode="simple"
        onPressInMode={onPressInMode}
        onPressOutMode={onPressOutMode}
        onSelectMode={jest.fn()}
      />,
    );

    fireEvent(screen.getByTestId('perps-mode-pro'), 'pressIn');
    fireEvent(screen.getByTestId('perps-mode-pro'), 'pressOut');
    expect(onPressInMode).toHaveBeenCalledWith('pro');
    expect(onPressOutMode).toHaveBeenCalledWith('pro');
  });

  it('shows the New badge only while Pro is inactive', () => {
    const screen = render(
      <PerpsModeSwitch
        activeMode="simple"
        onSelectMode={jest.fn()}
        showProNewBadge
      />,
    );
    expect(screen.getByTestId('perps-pro-new-badge').props.pointerEvents).toBe(
      'none',
    );
    screen.rerender(
      <PerpsModeSwitch
        activeMode="pro"
        onSelectMode={jest.fn()}
        showProNewBadge
      />,
    );
    expect(screen.queryByTestId('perps-pro-new-badge')).toBeNull();
  });
});
