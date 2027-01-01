import type { Account } from '@/types/account';
import { openHistoryAtPendingTx } from './openHistoryAtPendingTx';

const mockDispatch = jest.fn();
const mockGoBack = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockSwitchAccount = jest.fn();
let mockRootState: unknown;

jest.mock('@/constant/layout', () => ({
  RootNames: {
    StackTransaction: 'StackTransaction',
    History: 'History',
    MultiAddressHistory: 'MultiAddressHistory',
  },
}));
jest.mock('@react-navigation/native', () => ({
  CommonActions: {
    setParams: (params: object) => ({
      type: 'SET_PARAMS',
      payload: { params },
    }),
  },
}));
jest.mock('@/hooks/accountsSwitcher', () => ({
  switchSceneCurrentAccount: (...args: unknown[]) => mockSwitchAccount(...args),
}));
jest.mock('@/utils/navigation', () => ({
  navigationRef: {
    getRootState: () => mockRootState,
    dispatch: (...args: unknown[]) => mockDispatch(...args),
    goBack: () => mockGoBack(),
  },
  naviPush: (...args: unknown[]) => mockPush(...args),
  naviReplace: (...args: unknown[]) => mockReplace(...args),
}));

const target = { address: '0xAb', chainId: 1, nonce: 101 };
const account = { address: '0xAb' } as Account;
const stackOf = (name: string, params?: object) => ({
  name: 'StackTransaction',
  state: { index: 0, routes: [{ key: `${name}-key`, name, params }] },
});
const rootState = (below: unknown) => ({
  index: 2,
  routes: [{ name: 'StackRoot' }, below, stackOf('HistoryLocalDetail')],
});
const newHistory = [
  'StackTransaction',
  {
    screen: 'History',
    params: {
      isForMultipleAddress: false,
      currentAddress: '0xab',
      locatePendingTx: target,
    },
  },
];

beforeEach(() => {
  jest.clearAllMocks();
});

it.each(['History', 'MultiAddressHistory'])(
  'goes back to the %s list the detail was opened from',
  async name => {
    mockRootState = rootState(stackOf(name));
    await openHistoryAtPendingTx({ target, account });

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'SET_PARAMS',
      payload: { params: { locatePendingTx: target } },
      source: `${name}-key`,
    });
    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockSwitchAccount).not.toHaveBeenCalled();
  },
);

it.each([
  ['another page', stackOf('Send')],
  ['the history of one token', stackOf('History', { isInTokenDetail: true })],
  ['another navigator', { name: 'StackRoot' }],
])('replaces a detail opened from %s with the history', async (_, below) => {
  mockRootState = rootState(below);
  await openHistoryAtPendingTx({ target, account });

  expect(mockSwitchAccount).toHaveBeenCalledWith('History', account);
  expect(mockReplace).toHaveBeenCalledWith(...newHistory);
  expect(mockGoBack).not.toHaveBeenCalled();
});

it('closes a modal and opens the history on top of its page', async () => {
  const closeModal = jest.fn();
  mockRootState = rootState(stackOf('History'));
  await openHistoryAtPendingTx({ target, account, closeModal });

  expect(closeModal).toHaveBeenCalledTimes(1);
  expect(mockPush).toHaveBeenCalledWith(...newHistory);
  expect(mockReplace).not.toHaveBeenCalled();
});
