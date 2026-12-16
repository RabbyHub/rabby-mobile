import { KEYRING_TYPE } from '@rabby-wallet/keyring-utils';

const mockSetHomeActiveSingle = jest.fn();
const mockSetHomeActiveAll = jest.fn();
const mockResetNavigationTo = jest.fn();
const mockResetTabIndex = jest.fn();
const mockGetReadyNavigationInstance = jest.fn();

jest.mock('@/store/homeActiveAddress', () => ({
  setHomeActiveSingle: (...args: unknown[]) => mockSetHomeActiveSingle(...args),
  setHomeActiveAll: (...args: unknown[]) => mockSetHomeActiveAll(...args),
}));
jest.mock('@/hooks/navigation', () => ({
  HomeTabName: {
    overview: 'overview',
    token: 'token',
    defi: 'defi',
    nft: 'nft',
  },
  resetNavigationTo: (...args: unknown[]) => mockResetNavigationTo(...args),
  apisHomeTabIndex: {
    resetTabIndex: (...args: unknown[]) => mockResetTabIndex(...args),
  },
}));
jest.mock('@/utils/navigation', () => ({
  getReadyNavigationInstance: () => mockGetReadyNavigationInstance(),
}));

import { HomeTabName } from '@/hooks/navigation';
import { navigateToHomeWithAccount } from './homeNavigation';

describe('navigateToHomeWithAccount', () => {
  const readyNav = { reset: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetReadyNavigationInstance.mockReturnValue(readyNav);
  });

  it('switches Home active address to single account and lands on Home Tab 2 (token)', () => {
    const account = {
      address: '0x1111111111111111111111111111111111111111',
      type: KEYRING_TYPE.HdKeyring,
      brandName: 'HDKeyring',
    };

    navigateToHomeWithAccount(account);

    expect(mockSetHomeActiveSingle).toHaveBeenCalledWith(account);
    expect(mockSetHomeActiveAll).not.toHaveBeenCalled();
    expect(mockResetNavigationTo).toHaveBeenCalledWith(readyNav, 'Home', {
      initialTabName: HomeTabName.token,
    });
    expect(mockResetTabIndex).not.toHaveBeenCalled();
  });

  it('switches Home active address to all accounts and lands on Home Tab 1 (overview) when no single account is provided', () => {
    const customNav = { reset: jest.fn() } as any;

    navigateToHomeWithAccount(null, { navigation: customNav });

    expect(mockSetHomeActiveAll).toHaveBeenCalledTimes(1);
    expect(mockSetHomeActiveSingle).not.toHaveBeenCalled();
    expect(mockResetNavigationTo).toHaveBeenCalledWith(customNav, 'Home', {
      initialTabName: HomeTabName.overview,
    });
  });

  it('resets tab index directly when no ready navigation instance is available', () => {
    mockGetReadyNavigationInstance.mockReturnValue(null);
    const account = {
      address: '0x2222222222222222222222222222222222222222',
      type: KEYRING_TYPE.SimpleKeyring,
      brandName: 'Simple Key Pair',
    };

    navigateToHomeWithAccount(account);

    expect(mockSetHomeActiveSingle).toHaveBeenCalledWith(account);
    expect(mockResetNavigationTo).not.toHaveBeenCalled();
    expect(mockResetTabIndex).toHaveBeenCalledWith(1, HomeTabName.token);
  });
});
