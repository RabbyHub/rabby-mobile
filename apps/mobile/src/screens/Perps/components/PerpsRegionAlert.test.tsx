import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';
import { PerpsWarningAlert } from '@/screens/PerpsShared/components/PerpsWarningAlert';

import {
  PERPS_REGION_ALERT_DEFAULT_BOTTOM_SPACING,
  PERPS_REGION_ALERT_HEADER_SPACING,
  PerpsRegionAlert,
} from './PerpsRegionAlert';

jest.mock('@/assets2024/icons/perps/PerpsRegionWarning.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) =>
    ReactModule.createElement(View, { ...props, testID: 'warning-icon' });
});

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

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
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('PerpsRegionAlert', () => {
  it('uses the same warning style for the low-volume message without truncation', () => {
    const view = render(<PerpsWarningAlert warning="region" />);
    const regionStyle = screen.getByTestId('perps-region-alert').props.style;
    view.rerender(<PerpsWarningAlert warning="lowVolume" />);
    expect(screen.queryByTestId('perps-region-alert')).toBeNull();
    expect(screen.getByTestId('perps-low-volume-alert').props.style).toEqual(
      regionStyle,
    );
    expect(
      screen.getByText('page.perps.lowTradingVolume').props.numberOfLines,
    ).toBeUndefined();
  });

  it('keeps the existing bottom spacing by default', () => {
    render(<PerpsRegionAlert />);

    expect(
      StyleSheet.flatten(screen.getByTestId('perps-region-alert').props.style),
    ).toMatchObject({
      marginBottom: PERPS_REGION_ALERT_DEFAULT_BOTTOM_SPACING,
    });
  });

  it('allows Pro to opt into compact bottom spacing', () => {
    render(<PerpsRegionAlert bottomSpacing={4} />);

    expect(
      StyleSheet.flatten(screen.getByTestId('perps-region-alert').props.style),
    ).toMatchObject({ marginBottom: 4 });
  });

  it('keeps top spacing opt-in and supports the shared Perps mode gap', () => {
    const view = render(<PerpsRegionAlert />);
    expect(
      StyleSheet.flatten(screen.getByTestId('perps-region-alert').props.style),
    ).toMatchObject({ marginTop: 0 });

    view.rerender(
      <PerpsRegionAlert topSpacing={PERPS_REGION_ALERT_HEADER_SPACING} />,
    );
    expect(
      StyleSheet.flatten(screen.getByTestId('perps-region-alert').props.style),
    ).toMatchObject({ marginTop: 8 });
  });

  it('constrains long text inside the padded background without truncation', () => {
    render(<PerpsRegionAlert />);

    expect(
      StyleSheet.flatten(screen.getByTestId('perps-region-alert').props.style),
    ).toMatchObject({
      alignItems: 'flex-start',
      flexDirection: 'row',
      gap: 2,
      marginHorizontal: 16,
      padding: 12,
      borderRadius: 6,
    });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-region-alert-icon').props.style,
      ),
    ).toMatchObject({
      flexShrink: 0,
      height: 18,
      width: 18,
    });

    const message = screen.getByText('page.perps.regionNotSupport');
    expect(StyleSheet.flatten(message.props.style)).toMatchObject({
      flexShrink: 1,
      fontSize: 14,
      fontWeight: '400',
      lineHeight: 18,
      minWidth: 0,
    });
    expect(message.props.numberOfLines).toBeUndefined();
  });

  it('lets a host align the side inset with its own content', () => {
    render(<PerpsRegionAlert horizontalMargin={12} />);

    expect(
      StyleSheet.flatten(screen.getByTestId('perps-region-alert').props.style),
    ).toMatchObject({ marginHorizontal: 12 });
  });

  it('reports the colored background layout to its page owner', () => {
    const onLayout = jest.fn();
    render(<PerpsRegionAlert onLayout={onLayout} />);
    const event = {
      nativeEvent: { layout: { height: 52, width: 361, x: 16, y: 56 } },
    };

    fireEvent(screen.getByTestId('perps-region-alert'), 'layout', event);

    expect(onLayout).toHaveBeenCalledWith(event);
  });
});
