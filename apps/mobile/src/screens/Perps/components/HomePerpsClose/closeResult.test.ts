import { buildHomePerpsCloseResult } from './closeResult';

// Opened on 50: 2 at 100 with 4x. The mark has moved since.
const long = {
  entryPx: '100',
  leverage: { type: 'cross', value: 4 },
  marginUsed: '52.5',
  szi: '2',
  unrealizedPnl: '10',
} as const;

it('prices a full close at its fill, not at the mark', () => {
  const result = buildHomePerpsCloseResult(long, { price: '110', size: '2' });
  expect(result).toEqual({
    isPartial: false,
    pnl: 20,
    pnlPercent: 40,
    returned: 70,
  });
});

it('reports only the filled part of a position, over its share of margin', () => {
  const result = buildHomePerpsCloseResult(long, { price: '90', size: '0.5' });
  expect(result).toEqual({
    isPartial: true,
    pnl: -5,
    pnlPercent: -40,
    returned: 7.5,
  });
});

it('takes the PnL out of an isolated margin, which floats with it', () => {
  const isolated = {
    ...long,
    leverage: { type: 'isolated', value: 4 },
    marginUsed: '60',
  } as const;
  const result = buildHomePerpsCloseResult(isolated, {
    price: '110',
    size: '2',
  });
  expect(result).toMatchObject({ pnlPercent: 40, returned: 70 });
});

it('gains on a short when the price falls', () => {
  const short = { ...long, szi: '-2' };
  const pnlAt = (price: string) =>
    buildHomePerpsCloseResult(short, { price, size: '2' }).pnl;
  expect(pnlAt('90')).toBe(20);
  expect(pnlAt('110')).toBe(-20);
});
