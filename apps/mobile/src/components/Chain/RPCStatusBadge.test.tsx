import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';

import type { CHAINS_ENUM } from '@/types/chain';
import { RPCStatusBadge } from './RPCStatusBadge';

const mockUseCustomRPCStatus = jest.fn();
const mockUseTheme = jest.fn();

jest.mock('@/hooks/useCustomRPC', () => ({
  useCustomRPCStatus: (...args: unknown[]) => mockUseCustomRPCStatus(...args),
}));
jest.mock('@/hooks/theme', () => ({
  useThemeColors: () => {
    mockUseTheme();
    return {};
  },
  useTheme2024: (opts?: { getStyle?: any }) => {
    mockUseTheme();
    const stylesFactory =
      typeof opts?.getStyle === 'function'
        ? opts.getStyle
        : opts?.getStyle?.getStyles;
    return {
      styles: stylesFactory
        ? stylesFactory({ colors2024: {}, classicalColors: {}, isLight: true })
        : {},
      colors2024: {},
    };
  },
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles: (getStyle: (colors: Record<string, string>) => object) =>
    getStyle,
  createGetStyles2024: (
    getStyle: (ctx: Record<string, unknown>) => object,
  ) => ({
    getStyles: getStyle,
    getReanimatedStyles: {},
  }),
}));

beforeEach(() => {
  mockUseCustomRPCStatus.mockReset();
  mockUseTheme.mockClear();
});

describe('RPCStatusBadge', () => {
  it('subscribes by chain enum and skips theme work when there is no badge', () => {
    mockUseCustomRPCStatus.mockReturnValue(undefined);

    const view = render(
      <RPCStatusBadge chainEnum={'ETH' as CHAINS_ENUM}>
        <Text>Chain logo</Text>
      </RPCStatusBadge>,
    );

    expect(view.getByText('Chain logo')).toBeTruthy();
    expect(mockUseCustomRPCStatus).toHaveBeenCalledWith('ETH');
    expect(mockUseTheme).not.toHaveBeenCalled();
  });

  it('reads the status leaf directly when a badge is present', () => {
    mockUseCustomRPCStatus.mockReturnValue('error');

    render(
      <RPCStatusBadge chainEnum={'ETH' as CHAINS_ENUM}>
        <Text>Chain logo</Text>
      </RPCStatusBadge>,
    );

    expect(mockUseCustomRPCStatus).toHaveBeenCalledWith('ETH');
    expect(mockUseTheme).toHaveBeenCalledTimes(1);
  });
});
