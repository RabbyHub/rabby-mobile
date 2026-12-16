import { fireEvent, render as baseRender } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { PerpsModeProgressProvider } from '../perpsModeTransition';
import { PerpsModeSwitch } from './PerpsModeSwitch';

jest.mock(
  '@/assets2024/icons/perps/PerpsModeSimple-cc.svg',
  () => 'SimpleIcon',
);

jest.mock('@/assets2024/icons/perps/PerpsModeProCC.svg', () => 'ProIcon');

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View },
    useAnimatedStyle: (getStyle: () => object) => getStyle(),
  };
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

const render = (element: React.ReactElement, progress = 0) =>
  baseRender(element, {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <PerpsModeProgressProvider
        value={{ value: progress } as SharedValue<number>}>
        {children}
      </PerpsModeProgressProvider>
    ),
  });

const getLabelOpacity = (
  screen: ReturnType<typeof render>,
  mode: 'simple' | 'pro',
) =>
  StyleSheet.flatten(
    screen.getByTestId(`perps-mode-${mode}-label`, {
      includeHiddenElements: true,
    }).props.style,
  ).opacity;

describe('PerpsModeSwitch', () => {
  it('shows the active label and only invokes the inactive mode', () => {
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
    expect(getLabelOpacity(screen, 'simple')).toBe(1);
    expect(getLabelOpacity(screen, 'pro')).toBe(0);

    fireEvent.press(screen.getByTestId('perps-mode-simple'));
    expect(onSelectMode).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('perps-mode-pro'));
    expect(onSelectMode).toHaveBeenCalledWith('pro');
  });

  it('disables both options while a mode save is in flight', () => {
    const onSelectMode = jest.fn();
    const screen = render(
      <PerpsModeSwitch activeMode="pro" disabled onSelectMode={onSelectMode} />,
      1,
    );

    expect(
      screen.getByTestId('perps-mode-simple').props.accessibilityState,
    ).toEqual({ disabled: true, selected: false });
    expect(getLabelOpacity(screen, 'simple')).toBe(0);
    expect(getLabelOpacity(screen, 'pro')).toBe(1);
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
