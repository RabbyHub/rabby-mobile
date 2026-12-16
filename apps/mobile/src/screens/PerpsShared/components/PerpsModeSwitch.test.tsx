import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { PerpsModeSwitch } from './PerpsModeSwitch';

jest.mock(
  '@/assets2024/icons/perps/PerpsModeSimple-cc.svg',
  () => 'SimpleIcon',
);
jest.mock('@/assets2024/icons/perps/PerpsModePro-cc.svg', () => 'ProIcon');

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
  it('marks the active label selected and only invokes the inactive mode', () => {
    const onSelectMode = jest.fn();
    const screen = render(
      <PerpsModeSwitch activeMode="simple" onSelectMode={onSelectMode} />,
    );

    expect(
      screen.getByTestId('perps-mode-simple').props.accessibilityState,
    ).toEqual({
      disabled: true,
      selected: true,
    });
    expect(
      screen.getByTestId('perps-mode-pro').props.accessibilityState,
    ).toEqual({
      disabled: false,
      selected: false,
    });
    expect(screen.getByText('Simple')).toBeTruthy();
    expect(screen.queryByText('Pro')).toBeNull();

    fireEvent.press(screen.getByTestId('perps-mode-simple'));
    expect(onSelectMode).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('perps-mode-pro'));
    expect(onSelectMode).toHaveBeenCalledTimes(1);
    expect(onSelectMode).toHaveBeenCalledWith('pro');
  });

  it('disables both labels while a mode save is in flight', () => {
    const onSelectMode = jest.fn();
    const screen = render(
      <PerpsModeSwitch activeMode="pro" disabled onSelectMode={onSelectMode} />,
    );

    expect(
      screen.getByTestId('perps-mode-simple').props.accessibilityState,
    ).toEqual({
      disabled: true,
      selected: false,
    });
    expect(
      screen.getByTestId('perps-mode-pro').props.accessibilityState,
    ).toEqual({
      disabled: true,
      selected: true,
    });
    expect(screen.getByText('Pro')).toBeTruthy();
    expect(screen.queryByText('Simple')).toBeNull();

    fireEvent.press(screen.getByTestId('perps-mode-simple'));
    expect(onSelectMode).not.toHaveBeenCalled();
  });

  it('reports press intent only for the enabled target before selection', () => {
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

  it('renders the Figma New badge without changing the Pro press target', () => {
    const onSelectMode = jest.fn();
    const screen = render(
      <PerpsModeSwitch
        activeMode="simple"
        onSelectMode={onSelectMode}
        showProNewBadge
      />,
    );

    expect(screen.getByTestId('perps-pro-new-badge').props.pointerEvents).toBe(
      'none',
    );
    fireEvent.press(screen.getByText('New'));
    expect(onSelectMode).toHaveBeenCalledTimes(1);
    expect(onSelectMode).toHaveBeenCalledWith('pro');
  });
});
