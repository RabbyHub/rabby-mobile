import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockCreateGlobalBottomSheetModalTurbo = jest.fn();
const mockRemoveGlobalBottomSheetModalTurbo = jest.fn();

jest.mock('@/assets2024/icons/common/arrow-right-cc.svg', () => () => null);

jest.mock('@/components/Chain/ChainIconImage', () => () => null);

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));

jest.mock('@/components/GlobalBottomSheetModal', () => ({
  createGlobalBottomSheetModalTurbo: (...args: unknown[]) =>
    mockCreateGlobalBottomSheetModalTurbo(...args),
  removeGlobalBottomSheetModalTurbo: (...args: unknown[]) =>
    mockRemoveGlobalBottomSheetModalTurbo(...args),
}));

jest.mock('@/components/GlobalBottomSheetModal/types', () => ({
  MODAL_NAMES: {
    SELECT_CHAIN_WITH_SUMMARY: 'SELECT_CHAIN_WITH_SUMMARY',
  },
}));

jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: () => ({
    styles: {},
    colorsTurbo: {},
  }),
}));

jest.mock('@/hooks/useFindChain', () => ({
  useFindChain: () => ({ name: 'Ethereum' }),
}));

jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: () => () => ({}),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

const { ChainInfo } = require('./ChainInfo') as typeof import('./ChainInfo');

describe('Bridge ChainInfo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateGlobalBottomSheetModalTurbo.mockReturnValue('bridge-chain-modal');
  });

  it('does not emit a change when the current chain is selected again', () => {
    const onChange = jest.fn();

    render(
      <ChainInfo
        type="from"
        chainEnum={'ETH' as any}
        account={{} as any}
        onChange={onChange}
      />,
    );

    fireEvent.press(screen.getByText('Ethereum'));
    const modalProps = mockCreateGlobalBottomSheetModalTurbo.mock.calls[0][0];

    act(() => {
      modalProps.onChange('ETH');
    });

    expect(mockRemoveGlobalBottomSheetModalTurbo).toHaveBeenCalledWith(
      'bridge-chain-modal',
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('emits a change when a different chain is selected', () => {
    const onChange = jest.fn();

    render(
      <ChainInfo
        type="from"
        chainEnum={'ETH' as any}
        account={{} as any}
        onChange={onChange}
      />,
    );

    fireEvent.press(screen.getByText('Ethereum'));
    const modalProps = mockCreateGlobalBottomSheetModalTurbo.mock.calls[0][0];

    act(() => {
      modalProps.onChange('ARBITRUM');
    });

    expect(onChange).toHaveBeenCalledWith('ARBITRUM');
  });
});
