import React from 'react';
import { render } from '@testing-library/react-native';
import { AddressCard } from './AddressCard';

const mockGetTotalBalance = jest.fn();
let mockBalanceValue: { totalBalance: number } | undefined;

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({
    styles: {
      container: {},
      content: {},
      textContainer: {},
      addressText: {},
      balanceText: {},
      balanceLoadingContainer: {},
      balanceLoading: { color: '#999' },
    },
  }),
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (fn: unknown) => fn,
}));

jest.mock('@/components', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/components2024/WalletIcon/WalletIcon', () => ({
  WalletIcon: () => null,
}));

jest.mock('@/store/balance', () => ({
  __esModule: true,
  default: {
    useAddressValue: () => mockBalanceValue,
    getTotalBalance: (...args: unknown[]) => mockGetTotalBalance(...args),
  },
}));

describe('AddressCard', () => {
  const address = '0x0000000000000000000000000000000000000001';

  beforeEach(() => {
    jest.clearAllMocks();
    mockBalanceValue = undefined;
  });

  it('auto-fetches balance by default when showBalance is true and no balance is cached', () => {
    render(<AddressCard address={address} brandName="HD" showBalance />);

    expect(mockGetTotalBalance).toHaveBeenCalledTimes(1);
    expect(mockGetTotalBalance).toHaveBeenCalledWith(address, true, {
      scene: 'AddressCard',
      requester: 'AddressCard.Balance',
      endpoint: 'openapi.getTotalBalanceV2',
    });
  });

  it('skips per-card balance fetching when disableAutoFetchBalance is true and renders store balance once available', () => {
    const view = render(
      <AddressCard
        address={address}
        brandName="HD"
        showBalance
        disableAutoFetchBalance
      />,
    );

    expect(mockGetTotalBalance).not.toHaveBeenCalled();

    mockBalanceValue = { totalBalance: 123.45 };
    view.rerender(
      <AddressCard
        address={address}
        brandName="HD"
        showBalance
        disableAutoFetchBalance
      />,
    );

    expect(mockGetTotalBalance).not.toHaveBeenCalled();
    expect(view.getByText('$123.45')).toBeTruthy();
  });
});
