import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';

const mockSetHomeActiveSingle = jest.fn();
const mockSetHomeActiveAll = jest.fn();
const mockResetNavigationTo = jest.fn();
const mockSetTabIndex = jest.fn();
const mockGetReadyNavigationInstance = jest.fn();

jest.mock('@/store/homeActiveAddress', () => ({
  setHomeActiveSingle: (...args: unknown[]) => mockSetHomeActiveSingle(...args),
  setHomeActiveAll: (...args: unknown[]) => mockSetHomeActiveAll(...args),
}));
jest.mock('@/hooks/navigation', () => ({
  resetNavigationTo: (...args: unknown[]) => mockResetNavigationTo(...args),
  apisHomeTabIndex: {
    setTabIndex: (...args: unknown[]) => mockSetTabIndex(...args),
  },
}));
jest.mock('@/utils/navigation', () => ({
  getReadyNavigationInstance: () => mockGetReadyNavigationInstance(),
}));

import { navigateToHomeWithAccount } from './homeNavigation';

describe('navigateToHomeWithAccount', () => {
  const readyNav = { reset: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetReadyNavigationInstance.mockReturnValue(readyNav);
  });

  it('switches Home active address to single account and resets to Home tab 0', () => {
    const account = {
      address: '0x1111111111111111111111111111111111111111',
      type: KEYRING_TYPE.HdKeyring,
      brandName: 'HDKeyring',
    };

    navigateToHomeWithAccount(account);

    expect(mockSetHomeActiveSingle).toHaveBeenCalledWith(account);
    expect(mockSetHomeActiveAll).not.toHaveBeenCalled();
    expect(mockResetNavigationTo).toHaveBeenCalledWith(readyNav, 'Home');
    expect(mockSetTabIndex).toHaveBeenCalledWith(0);
  });

  it('switches Home active address to all accounts when no single account is provided', () => {
    const customNav = { reset: jest.fn() } as any;

    navigateToHomeWithAccount(null, { navigation: customNav, tabIndex: 1 });

    expect(mockSetHomeActiveAll).toHaveBeenCalledTimes(1);
    expect(mockSetHomeActiveSingle).not.toHaveBeenCalled();
    expect(mockResetNavigationTo).toHaveBeenCalledWith(customNav, 'Home');
    expect(mockSetTabIndex).toHaveBeenCalledWith(1);
  });
});
