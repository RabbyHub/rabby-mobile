import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import type { ITokenItem } from '@/store/tokens';
import { PerpsPayWithPopup } from './PerpsPayWithPopup';
import type { PerpsWalletFundingTokenRow } from './usePerpsWalletDepositTokens';

const mockShowTipsPopup = jest.fn();
const mockShowToast = jest.fn();
const mockGetPerpsBridgeIsSupportToken = jest.fn();

jest.mock('@/assets2024/icons/perps/IconInfoCC.svg', () => 'RcIconInfoCC');
jest.mock(
  '@/assets2024/icons/perps/PerpsHeaderBack.svg',
  () => 'RcPerpsChevronRight',
);
jest.mock(
  '@/assets2024/icons/perps/PerpsProHistoryEmpty.svg',
  () => 'RcPerpsEmptyLight',
);
jest.mock(
  '@/assets2024/icons/perps/PerpsProHistoryEmptyDark.svg',
  () => 'RcPerpsEmptyDark',
);
jest.mock(
  '@/assets2024/icons/perps/PerpsProTpSlTooltipTail.svg',
  () => 'RcTooltipTail',
);

jest.mock('@/components', () => ({
  AssetAvatar: 'AssetAvatar',
}));

jest.mock('@/components/Typography', () => {
  const { Text, TextInput } = require('react-native');
  return { Text, TextInput };
});

jest.mock('@/components/AutoLockView', () => {
  const { View } = require('react-native');
  return ({ children, ...props }: any) => <View {...props}>{children}</View>;
});

jest.mock('@/components/customized/BottomSheet', () => {
  const ReactMod = require('react');
  const { View } = require('react-native');
  return {
    AppBottomSheetModal: ReactMod.forwardRef(({ children }: any, ref: any) => {
      ReactMod.useImperativeHandle(ref, () => ({
        present: jest.fn(),
        dismiss: jest.fn(),
        close: jest.fn(),
      }));
      return <View>{children}</View>;
    }),
  };
});

jest.mock('@gorhom/bottom-sheet', () => {
  const { ScrollView } = require('react-native');
  return {
    BottomSheetScrollView: ScrollView,
  };
});

jest.mock('@/components2024/GlobalBottomSheetModal/utils-help', () => ({
  makeBottomSheetProps: () => ({}),
}));

jest.mock('@/core/request', () => ({
  openapi: {
    getPerpsBridgeIsSupportToken: (...args: any[]) =>
      mockGetPerpsBridgeIsSupportToken(...args),
  },
}));

jest.mock('@/hooks/perps/showToast', () => ({
  showToast: (...args: any[]) => mockShowToast(...args),
}));

jest.mock('@/hooks/useTipsPopup', () => ({
  useShowTipsPopup: () => mockShowTipsPopup,
}));

jest.mock('@/hooks/theme', () => ({
  useTheme2024: ({ getStyle }: any) => {
    const colors2024 = new Proxy(
      {},
      {
        get: (_target, prop) => String(prop),
      },
    );
    const stylesFn =
      typeof getStyle === 'function' ? getStyle : getStyle?.getStyles;
    return {
      isLight: true,
      colors2024,
      styles: stylesFn
        ? stylesFn({
            colors2024,
            isLight: true,
            safeAreaInsets: { top: 0, bottom: 0, left: 0, right: 0 },
          })
        : {},
    };
  },
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
  initReactI18next: {
    type: '3rdParty',
    init: jest.fn(),
  },
}));

const makeRow = (
  overrides: Partial<ITokenItem>,
  usdValue: number,
): PerpsWalletFundingTokenRow => {
  const token = {
    id: '0xaf88d065e77c8cc2239327c5edb3a432268e5831',
    chain: 'arb',
    symbol: 'USDC',
    display_symbol: 'USDC',
    amount: usdValue,
    price: 1,
    decimals: 6,
    ...overrides,
  } as ITokenItem;
  return {
    tokenId: `${token.chain}:${token.id}` as any,
    token,
    usdValue,
  };
};

describe('PerpsPayWithPopup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetPerpsBridgeIsSupportToken.mockResolvedValue({ success: true });
  });

  it('selects a direct wallet token immediately on single tap without a Confirm button', () => {
    const onConfirm = jest.fn();
    const arbUsdc = makeRow(
      {
        chain: 'arb',
        id: '0xaf88d065e77c8cc2239327c5edb3a432268e5831',
        symbol: 'USDC',
      },
      25,
    );

    const screen = render(
      <PerpsPayWithPopup
        visible
        perpsBalance={0}
        walletTokenRows={[arbUsdc]}
        selectedSource={{ type: 'perps' }}
        onClose={jest.fn()}
        onConfirm={onConfirm}
        onPressDepositToWallet={jest.fn()}
      />,
    );

    expect(screen.queryByText('global.Confirm')).toBeNull();

    fireEvent.press(screen.getByText('$25.00'));
    expect(onConfirm).toHaveBeenCalledWith({
      type: 'wallet',
      token: arbUsdc.token,
    });
  });

  it('dims tokens under $5, prevents selection, and shows the minimum deposit tooltip on press', () => {
    const onConfirm = jest.fn();
    const lowBalanceRow = makeRow(
      {
        chain: 'base',
        id: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
        symbol: 'USDC',
      },
      4.99,
    );

    const screen = render(
      <PerpsPayWithPopup
        visible
        perpsBalance={0}
        walletTokenRows={[lowBalanceRow]}
        selectedSource={{ type: 'perps' }}
        onClose={jest.fn()}
        onConfirm={onConfirm}
        onPressDepositToWallet={jest.fn()}
      />,
    );

    expect(
      screen.queryByText(
        'page.perpsDetail.PerpsPayWithPopup.minimumDepositError',
      ),
    ).toBeNull();

    fireEvent.press(screen.getByText('$4.99'));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        'page.perpsDetail.PerpsPayWithPopup.minimumDepositError',
      ),
    ).toBeTruthy();
  });

  it('checks bridge support before confirming a non-direct token and opens activation fee tip popup', async () => {
    const onConfirm = jest.fn();
    const bscUsdt = makeRow(
      {
        chain: 'bsc',
        id: '0x55d398326f99059ff775485246999027b3197955',
        symbol: 'USDT',
        display_symbol: 'USDT',
      },
      86.2,
    );

    const screen = render(
      <PerpsPayWithPopup
        visible
        perpsBalance={0}
        isNewAccount
        walletTokenRows={[bscUsdt]}
        selectedSource={{ type: 'perps' }}
        onClose={jest.fn()}
        onConfirm={onConfirm}
        onPressDepositToWallet={jest.fn()}
      />,
    );

    fireEvent.press(
      screen.getByText('page.perpsDetail.PerpsPayWithPopup.activationFeeShort'),
    );
    expect(mockShowTipsPopup).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'page.perpsDetail.PerpsPayWithPopup.activationFeeTipTitle',
        desc: 'page.perpsDetail.PerpsPayWithPopup.activationFeeTipDesc',
        buttonType: 'hyperliquid',
      }),
    );

    await act(async () => {
      fireEvent.press(screen.getByText('USDT'));
    });

    expect(mockGetPerpsBridgeIsSupportToken).toHaveBeenCalledWith({
      token_id: bscUsdt.token.id,
      chain_id: bscUsdt.token.chain,
    });
    expect(onConfirm).toHaveBeenCalledWith({
      type: 'wallet',
      token: bscUsdt.token,
    });
  });

  it('renders empty state and forwards Deposit press to wallet receive flow', () => {
    const onPressDepositToWallet = jest.fn();
    const screen = render(
      <PerpsPayWithPopup
        visible
        perpsBalance={0}
        walletTokenRows={[]}
        selectedSource={{ type: 'perps' }}
        onClose={jest.fn()}
        onConfirm={jest.fn()}
        onPressDepositToWallet={onPressDepositToWallet}
      />,
    );

    fireEvent.press(
      screen.getByText('page.perpsDetail.PerpsPayWithPopup.depositEntry'),
    );
    expect(onPressDepositToWallet).toHaveBeenCalledTimes(1);
  });
});
