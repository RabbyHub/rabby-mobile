import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';

import { FontNames } from '@/core/utils/fonts';

jest.mock('@/assets2024/icons/perps/PerpsHeaderAccountCaret.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) =>
    ReactModule.createElement(View, {
      ...props,
      testID: 'header-account-caret',
    });
});

jest.mock('@/components/Icons/CaretArrowIconCC', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    CaretArrowIconCC: (props: object) =>
      ReactModule.createElement(View, {
        ...props,
        testID: 'wallet-account-caret',
      }),
  };
});

jest.mock('@/components2024/WalletIcon/WalletIcon', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return {
    WalletIcon: (props: object) =>
      ReactModule.createElement(View, {
        ...props,
        testID: 'wallet-account-icon',
      }),
  };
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

jest.mock('@/assets2024/icons/common/right-cc.svg', () => {
  const ReactModule = require('react');
  const { View } = require('react-native');
  return (props: object) =>
    ReactModule.createElement(View, { ...props, testID: 'right-arrow-icon' });
});

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const mockGetAliasName = jest.fn((..._args: unknown[]) => '');

jest.mock('@/core/apis/contact', () => ({
  getAliasName: (...args: unknown[]) => mockGetAliasName(...args),
}));

jest.mock('@/utils/styles', () => ({
  createGetStyles2024: (getStyle: unknown) => getStyle,
}));

import { PerpsAccountTrigger } from './PerpsAccountTrigger';

describe('PerpsAccountTrigger', () => {
  beforeEach(() => {
    mockGetAliasName.mockClear();
  });

  it('hides icon-only account text while preserving account identity and the popup action', () => {
    const onPress = jest.fn();
    render(
      <PerpsAccountTrigger
        address="0x1234567890123456789012345678901234567890"
        brandName="metamask"
        expanded
        label="Wallet alias"
        onPress={onPress}
        variant="wallet-icon"
      />,
    );
    expect(screen.queryByText('Wallet alias')).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    const trigger = screen.getByRole('button', { name: 'Wallet alias' });
    expect(trigger.props.accessibilityState).toEqual({ expanded: true });
    expect(StyleSheet.flatten(trigger.props.style)).toMatchObject({
      flexShrink: 0,
      height: 44,
      minWidth: 54,
    });
    expect(trigger.props.hitSlop).toBeUndefined();
    // 复用统一 AccountHeaderPill compact 胶囊样式，且透传 aliasName 避免重复查询联系人备注
    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-account-trigger-pill', {
          includeHiddenElements: true,
        }).props.style,
      ),
    ).toMatchObject({
      backgroundColor: 'neutral-bg-5',
      borderColor: 'neutral-line',
      borderRadius: 9999,
      borderWidth: 1,
    });
    expect(mockGetAliasName).not.toHaveBeenCalled();
    expect(
      screen.getByTestId('wallet-account-icon', {
        includeHiddenElements: true,
      }).props,
    ).toMatchObject({
      address: '0x1234567890123456789012345678901234567890',
      height: 18,
      type: 'metamask',
      width: 18,
    });
    expect(
      StyleSheet.flatten(
        screen.getByTestId('wallet-account-caret', {
          includeHiddenElements: true,
        }).props.style,
      ),
    ).toMatchObject({
      transform: [{ rotate: '180deg' }],
    });
    fireEvent.press(trigger);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('uses the shared Pro-sized visual contract and remains interactive', () => {
    const onPress = jest.fn();
    render(
      <PerpsAccountTrigger
        expanded={false}
        label="0x123...789"
        onPress={onPress}
      />,
    );

    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-account-trigger').props.style,
      ),
    ).toMatchObject({
      backgroundColor: 'neutral-bg-1',
      borderRadius: 6,
      gap: 2,
      height: 26,
      maxWidth: 108,
      paddingHorizontal: 6,
    });
    expect(
      StyleSheet.flatten(screen.getByText('0x123...789').props.style),
    ).toMatchObject({
      fontFamily: FontNames.sf_pro,
      fontSize: 14,
      fontWeight: '400',
      includeFontPadding: false,
      lineHeight: 18,
    });
    expect(screen.getByTestId('header-account-caret').props.color).toBe(
      'neutral-foot',
    );
    fireEvent.press(screen.getByTestId('perps-account-trigger'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('matches the standard wallet selector without changing the compact variant', () => {
    render(
      <PerpsAccountTrigger
        address="0x1234567890123456789012345678901234567890"
        brandName="metamask"
        expanded
        label="Wallet alias"
        onPress={jest.fn()}
        variant="wallet"
      />,
    );

    expect(
      StyleSheet.flatten(
        screen.getByTestId('perps-account-trigger').props.style,
      ),
    ).toMatchObject({
      backgroundColor: 'neutral-bg-5',
      borderRadius: 8,
      flexShrink: 1,
      gap: 4,
      height: 32,
      maxWidth: 180,
      paddingHorizontal: 8,
      paddingVertical: 6,
    });
    const walletLabelStyle = StyleSheet.flatten(
      screen.getByText('Wallet alias').props.style,
    );
    expect(walletLabelStyle).toMatchObject({
      fontFamily: 'SF Pro Rounded',
      fontSize: 14,
      fontWeight: '500',
      lineHeight: 18,
    });
    expect(walletLabelStyle).not.toHaveProperty('includeFontPadding');
    expect(screen.getByTestId('wallet-account-icon').props).toMatchObject({
      address: '0x1234567890123456789012345678901234567890',
      height: 18,
      type: 'metamask',
      width: 18,
    });
    expect(screen.getByTestId('wallet-account-caret').props).toMatchObject({
      height: 14,
      lineColor: 'neutral-title-1',
      width: 14,
    });
  });
});
