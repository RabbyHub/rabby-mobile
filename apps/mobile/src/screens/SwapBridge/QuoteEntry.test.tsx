import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { QuoteEntry } from './QuoteEntry';
import { getQuoteRisk, getQuoteStatus, tokenPriceImpact } from './quoteDisplay';

jest.mock('@/hooks/theme', () => ({
  useTheme2024: () => ({ styles: {}, colors2024: {} }),
}));
jest.mock('@/utils/styles', () => ({ createGetStyles2024: () => () => ({}) }));
jest.mock('@/components/Typography', () => ({
  Text: require('react-native').Text,
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/assets2024/icons/bridge/IconRefreshCC.svg', () => () => null);
jest.mock('@/assets/icons/common/right-2-cc.svg', () => () => null);
jest.mock('@/assets2024/icons/common/arrow-right-cc.svg', () => () => null);
jest.mock('@/assets2024/icons/common/warning-circle-cc.svg', () => () => null);
jest.mock('@/assets2024/icons/swap/waring.svg', () => () => null);

const ready = {
  hasAmount: true,
  ready: true,
  insufficient: false,
  loading: false,
  noQuote: false,
};
const warnings = {
  showLoss: true,
  gasFeeTooHigh: true,
  isSlippageHigh: true,
  isSlippageLow: false,
};

function renderEntry(
  flags: Partial<typeof ready>,
  risk?: React.ComponentProps<typeof QuoteEntry>['risk'],
  confirmReason?: React.ComponentProps<typeof QuoteEntry>['confirmReason'],
  impact = '-7.2%',
) {
  const onOpen = jest.fn();
  const onRetry = jest.fn();
  const view = render(
    <QuoteEntry
      status={getQuoteStatus({ ...ready, ...flags })}
      title="Price detail"
      onOpen={onOpen}
      onRetry={onRetry}
      risk={risk}
      confirmReason={confirmReason}
      impact={impact}
      slippage="12"
    />,
  );
  return { ...view, onOpen, onRetry };
}

it.each([{ hasAmount: false }, { ready: false }, { insufficient: true }])(
  'hides detail actions even with a previous quote for %o',
  flags => {
    const view = renderEntry(flags, 'price');
    expect(view.queryByRole('button')).toBeNull();
    expect(view.queryByText('Price detail')).toBeNull();
  },
);

it('renders nothing while fetching a quote, even with a previous risk', () => {
  const view = renderEntry({ loading: true, noQuote: true }, 'price');
  expect(view.toJSON()).toBeNull();
});

it('opens slippage settings from the no-quote message and keeps Retry separate', () => {
  const view = renderEntry({ ready: false, noQuote: true }, 'price');
  fireEvent.press(view.getByText('page.swap.no-quote-found'));
  expect(view.onOpen).toHaveBeenCalledTimes(1);
  expect(view.onRetry).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('page.swap.retryQuote'));
  expect(view.onRetry).toHaveBeenCalledTimes(1);
  expect(view.onOpen).toHaveBeenCalledTimes(1);
});

it('replaces the warning with the blocking gas reason without losing the details action', () => {
  const view = renderEntry({}, 'price', 'notEnoughGas');
  expect(view.queryByText('Price detail')).toBeNull();
  expect(view.queryByText(/price-impact|-7.2%/)).toBeNull();
  fireEvent.press(view.getByText('page.swap.confirmDisabled.notEnoughGas'));
  expect(view.onOpen).toHaveBeenCalledTimes(1);
});

it('renders nothing without a quote or an applicable message', () => {
  const view = renderEntry({ hasAmount: false });
  expect(view.toJSON()).toBeNull();
});

it('keeps the details accessible when GasAccount is unavailable', () => {
  const view = renderEntry({}, undefined, 'gasAccountUnavailable');
  fireEvent.press(
    view.getByText('page.swap.confirmDisabled.gasAccountUnavailable'),
  );
  expect(view.onOpen).toHaveBeenCalledTimes(1);
});

it('keeps the warning entry for an unchecked risk', () => {
  const view = renderEntry({}, 'price');
  fireEvent.press(view.getByText('page.bridge.price-impact -7.2%'));
  expect(view.onOpen).toHaveBeenCalledTimes(1);
});

it('opens details from an available quote', () => {
  const view = renderEntry({});
  fireEvent.press(view.getByText('Price detail'));
  expect(view.onOpen).toHaveBeenCalledTimes(1);
  expect(view.onRetry).not.toHaveBeenCalled();
});

it('shows only the first current warning and opens the same details', () => {
  const view = renderEntry({}, getQuoteRisk(warnings));
  expect(view.getByText('page.bridge.price-impact -7.2%')).toBeTruthy();
  expect(view.queryByText('page.swap.highGasFee')).toBeNull();
  expect(view.queryByText(/highSlippage/)).toBeNull();
  fireEvent.press(view.getByRole('button'));
  expect(view.onOpen).toHaveBeenCalledTimes(1);
  expect(view.onRetry).not.toHaveBeenCalled();
  expect(getQuoteRisk({ ...warnings, showLoss: false })).toBe('gas');
  expect(
    getQuoteRisk({ ...warnings, showLoss: false, gasFeeTooHigh: false }),
  ).toBe('high');
});

it('shows the existing full-loss warning for a quoted token without a USD price', () => {
  const impact = tokenPriceImpact(
    { price: 1000 },
    { price: 0 },
    '0.00001',
    '6884698.32736306',
  );
  expect(impact).toEqual({
    showLoss: true,
    lossUsd: '$0.01',
    displayDiff: '-100.00%',
  });
  const risk = getQuoteRisk({ ...warnings, showLoss: !!impact?.showLoss });
  const view = renderEntry({}, risk, undefined, impact?.displayDiff);
  fireEvent.press(view.getByText('page.bridge.price-impact -100.00%'));
  expect(view.onOpen).toHaveBeenCalledTimes(1);
});

it('keeps the placeholder when the quote or the USD baseline is missing', () => {
  const token = { price: 1 };
  expect(
    tokenPriceImpact(token, token, 1, undefined)?.displayDiff,
  ).toBeUndefined();
  expect(tokenPriceImpact(token, token, 1, '')?.displayDiff).toBeUndefined();
  expect(
    tokenPriceImpact({ price: 0 }, token, 1, 1)?.displayDiff,
  ).toBeUndefined();
  expect(tokenPriceImpact(token, token, 0, 1)?.displayDiff).toBeUndefined();
  expect(
    tokenPriceImpact(token, token, 1, Number.NaN)?.displayDiff,
  ).toBeUndefined();
});

it('keeps the signed percentage and existing loss threshold for priced tokens', () => {
  const token = { price: 1 };
  expect(tokenPriceImpact(token, token, 1, 0.95)).toMatchObject({
    displayDiff: '-5.00%',
    showLoss: true,
  });
  expect(tokenPriceImpact(token, token, 1, 1.02)).toMatchObject({
    displayDiff: '2.00%',
    showLoss: false,
  });
});
