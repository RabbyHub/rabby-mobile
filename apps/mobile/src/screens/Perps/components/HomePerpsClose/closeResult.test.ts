import { buildHomePerpsCloseResult } from './closeResult';

const long = { entryPx: '100', marginUsed: '50', szi: '2' };

it('prices a full close at its fill, not at the mark', () => {
  const result = buildHomePerpsCloseResult(long, { price: '110', size: '2' });
  expect(result).toEqual({
    isPartial: false,
    pnl: 20,
    pnlPercent: 40,
    value: 220,
  });
});

it('reports only the filled part of a position, over its share of margin', () => {
  const result = buildHomePerpsCloseResult(long, { price: '90', size: '0.5' });
  expect(result).toEqual({
    isPartial: true,
    pnl: -5,
    pnlPercent: -40,
    value: 45,
  });
});

it('gains on a short when the price falls', () => {
  const short = { ...long, szi: '-2' };
  const pnlAt = (price: string) =>
    buildHomePerpsCloseResult(short, { price, size: '2' }).pnl;
  expect(pnlAt('90')).toBe(20);
  expect(pnlAt('110')).toBe(-20);
});
