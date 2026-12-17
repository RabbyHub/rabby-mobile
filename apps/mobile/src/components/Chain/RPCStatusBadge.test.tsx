import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';

import type { CHAINS_ENUM } from '@/types/chain';
import { RPCStatusBadge } from './RPCStatusBadge';

const mockUseCustomRPCStatus = jest.fn();
const mockUseThemeColors = jest.fn(() => ({}));

jest.mock('@/hooks/useCustomRPC', () => ({
  useCustomRPCStatus: (...args: unknown[]) => mockUseCustomRPCStatus(...args),
}));
jest.mock('@/hooks/theme', () => ({
  useThemeColors: () => mockUseThemeColors(),
}));
jest.mock('@/utils/styles', () => ({
  createGetStyles: (getStyle: (colors: Record<string, string>) => object) =>
    getStyle,
}));

beforeEach(() => {
  mockUseCustomRPCStatus.mockReset();
  mockUseThemeColors.mockClear();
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
    expect(mockUseThemeColors).not.toHaveBeenCalled();
  });

  it('reads the status leaf directly when a badge is present', () => {
    mockUseCustomRPCStatus.mockReturnValue('error');

    render(
      <RPCStatusBadge chainEnum={'ETH' as CHAINS_ENUM}>
        <Text>Chain logo</Text>
      </RPCStatusBadge>,
    );

    expect(mockUseCustomRPCStatus).toHaveBeenCalledWith('ETH');
    expect(mockUseThemeColors).toHaveBeenCalledTimes(1);
  });
});
