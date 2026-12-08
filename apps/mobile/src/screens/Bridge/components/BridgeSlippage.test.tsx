import React from 'react';
import { render, screen } from '@testing-library/react-native';

import { BridgeSlippage } from './BridgeSlippage';

const LOW_SLIPPAGE_TIP =
  'page.swap.low-slippage-may-cause-failed-transactions-due-to-high-volatility';

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    styles: {},
    colors2024: {},
  }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  Trans: () => null,
}));
jest.mock('@rneui/base', () => ({
  Input: require('react-native').TextInput,
}));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/components2024/CustomSkeleton', () => ({
  CustomSkeleton: () => null,
}));
jest.mock('@/assets2024/icons/bridge/IconBluePolygon.svg', () => () => null);
jest.mock('./WarningText', () => ({
  WarningText: ({ children }: React.PropsWithChildren) => {
    const { Text } = require('react-native');
    return <Text>{children}</Text>;
  },
}));

function renderSlippage(
  props: Partial<React.ComponentProps<typeof BridgeSlippage>>,
) {
  const onOptionsOpenChange = jest.fn();
  render(
    <BridgeSlippage
      value="0.3"
      displaySlippage="0.3"
      onChange={jest.fn()}
      autoSlippage={false}
      isCustomSlippage
      setAutoSlippage={jest.fn()}
      setIsCustomSlippage={jest.fn()}
      type="swap"
      onOptionsOpenChange={onOptionsOpenChange}
      {...props}
    />,
  );
  return { onOptionsOpenChange };
}

describe('BridgeSlippage low slippage tip', () => {
  it('keeps the default 0.1% swap threshold without an override', () => {
    const { onOptionsOpenChange } = renderSlippage({});

    expect(screen.queryByText(LOW_SLIPPAGE_TIP)).toBeNull();
    expect(onOptionsOpenChange).not.toHaveBeenCalled();
  });

  it('shows the tip when swap slippage is below the overridden threshold', () => {
    const { onOptionsOpenChange } = renderSlippage({
      lowSlippageThreshold: 0.5,
    });

    expect(screen.getByText(LOW_SLIPPAGE_TIP)).toBeTruthy();
    expect(onOptionsOpenChange).toHaveBeenCalledWith(true);
  });

  it('does not show the tip at the overridden threshold', () => {
    renderSlippage({ value: '0.5', lowSlippageThreshold: 0.5 });

    expect(screen.queryByText(LOW_SLIPPAGE_TIP)).toBeNull();
  });

  it('ignores the override for bridge', () => {
    renderSlippage({ type: 'bridge', lowSlippageThreshold: 0.5 });

    expect(screen.queryByText(LOW_SLIPPAGE_TIP)).toBeNull();
  });
});
