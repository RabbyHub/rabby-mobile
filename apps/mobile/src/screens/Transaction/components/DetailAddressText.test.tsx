import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { DetailAddressText } from './DetailAddressText';

jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('@/hooks/theme', () => ({
  useThemeTurbo: () => ({ styles: {} }),
}));
jest.mock('@/utils/styles', () => ({
  createGetStylesTurbo: (fn: unknown) => fn,
}));

// Uniswap Permit2. Split into two 21-char halves by '\n', its digit-heavy
// first half wrapped in iOS's rounded font and the second half was dropped.
const ADDRESS = '0x000000000022d473030f116ddee9f6b43ac78ba3';

describe('DetailAddressText', () => {
  it('renders the whole address unsplit, capped at two lines, shrinking to fit', () => {
    render(<DetailAddressText address={ADDRESS} />);

    const text = screen.getByText(ADDRESS);
    expect(text.props.numberOfLines).toBe(2);
    expect(text.props.adjustsFontSizeToFit).toBe(true);
  });

  it('does not cap or shrink text that is not an EVM address', () => {
    render(<DetailAddressText address="0x07964f" />);

    const text = screen.getByText('0x07964f');
    expect(text.props.numberOfLines).toBeUndefined();
    expect(text.props.adjustsFontSizeToFit).toBeUndefined();
  });
});
