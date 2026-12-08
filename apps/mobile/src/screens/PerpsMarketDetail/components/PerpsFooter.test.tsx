import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

jest.mock('@/components2024/Button', () => ({
  Button: ({ title, ...props }: { title: string }) => {
    const ReactModule = require('react');
    const { Pressable, Text } = require('react-native');
    return ReactModule.createElement(
      Pressable,
      { ...props, accessibilityRole: 'button', accessibilityLabel: title },
      ReactModule.createElement(Text, null, title),
    );
  },
}));

jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: ({ getStyle }: { getStyle: (input: object) => object }) => {
    const colorsTurbo = new Proxy({}, { get: (_target, key) => String(key) });
    return { colorsTurbo, styles: getStyle({ colorsTurbo, isLight: true }) };
  },
}));

jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (getStyle: unknown) => getStyle,
}));

jest.mock('@/screens/Perps/components/PerpsSkeletonLoader', () => ({
  PerpsSkeletonGradient: () => null,
}));

jest.mock('@rneui/themed', () => ({
  Skeleton: () =>
    require('react').createElement(require('react-native').View, {
      testID: 'footer-button-skeleton',
    }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key.split('.').pop() }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));

import { PerpsFooter } from './PerpsFooter';

describe('PerpsFooter', () => {
  it('removes the entire opening footer in restricted regions and restores it when allowed', () => {
    const onLongPress = jest.fn();
    const onShortPress = jest.fn();
    const props = { hasPosition: false, onLongPress, onShortPress };
    const view = render(<PerpsFooter {...props} hasPermission={false} />);

    expect(view.toJSON()).toBeNull();
    expect(onLongPress).not.toHaveBeenCalled();
    expect(onShortPress).not.toHaveBeenCalled();

    view.rerender(<PerpsFooter {...props} hasPermission />);
    fireEvent.press(screen.getByRole('button', { name: 'long' }));
    fireEvent.press(screen.getByRole('button', { name: 'short' }));
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(onShortPress).toHaveBeenCalledTimes(1);

    view.rerender(<PerpsFooter {...props} hasPermission={false} />);
    expect(view.toJSON()).toBeNull();
  });

  it('keeps closing a position available in restricted regions', () => {
    const onClosePress = jest.fn();
    render(
      <PerpsFooter
        hasPosition
        hasPermission={false}
        onClosePress={onClosePress}
      />,
    );

    expect(screen.queryByText('add')).toBeNull();
    expect(screen.queryByText('long')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'close' }));
    expect(onClosePress).toHaveBeenCalledTimes(1);
  });

  it('renders button skeletons until the position state is resolved', () => {
    const { rerender } = render(
      <PerpsFooter hasPermission hasPosition={false} loading />,
    );

    expect(screen.getAllByTestId('footer-button-skeleton')).toHaveLength(2);
    expect(screen.queryByText('long')).toBeNull();
    expect(screen.queryByText('short')).toBeNull();

    rerender(<PerpsFooter hasPermission hasPosition loading={false} />);
    expect(screen.queryByTestId('footer-button-skeleton')).toBeNull();
    expect(screen.getByText('add')).toBeTruthy();
    expect(screen.getByText('close')).toBeTruthy();
  });

  it('waits for restricted position loading before hiding the footer', () => {
    const view = render(
      <PerpsFooter hasPermission={false} hasPosition={false} loading />,
    );
    expect(screen.getAllByTestId('footer-button-skeleton')).toHaveLength(1);

    view.rerender(
      <PerpsFooter hasPermission={false} hasPosition={false} loading={false} />,
    );
    expect(view.toJSON()).toBeNull();
  });
});
