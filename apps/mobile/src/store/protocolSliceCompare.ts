import type { IProtocolItem } from '@/types/assets';

const isJsonDeepEqual = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) {
    return true;
  }
  if (
    a === null ||
    b === null ||
    typeof a !== 'object' ||
    typeof b !== 'object'
  ) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i += 1) {
      if (!isJsonDeepEqual(a[i], b[i])) {
        return false;
      }
    }
    return true;
  }
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  if (keysA.length !== keysB.length) {
    return false;
  }
  for (let i = 0; i < keysA.length; i += 1) {
    const key = keysA[i];
    if (
      key === undefined ||
      !Object.prototype.hasOwnProperty.call(objB, key) ||
      !isJsonDeepEqual(objA[key], objB[key])
    ) {
      return false;
    }
  }
  return true;
};

const compareProtocols = (a: IProtocolItem, b: IProtocolItem) =>
  a.id.localeCompare(b.id) || (a.chain || '').localeCompare(b.chain || '');

const comparePortfolios = (
  a: IProtocolItem['_portfolios'][number],
  b: IProtocolItem['_portfolios'][number],
) =>
  a.id.localeCompare(b.id) ||
  (a.name || '').localeCompare(b.name || '') ||
  a.netWorth - b.netWorth;

export const areProtocolSlicesEquivalent = (
  previous: IProtocolItem[],
  next: IProtocolItem[],
) => {
  if (previous.length !== next.length) {
    return false;
  }
  const sortedPrev = [...previous].sort(compareProtocols);
  const sortedNext = [...next].sort(compareProtocols);
  for (let i = 0; i < sortedPrev.length; i += 1) {
    const prevItem = sortedPrev[i];
    const nextItem = sortedNext[i];
    if (
      !prevItem ||
      !nextItem ||
      prevItem.id !== nextItem.id ||
      prevItem.chain !== nextItem.chain ||
      prevItem.name !== nextItem.name ||
      prevItem.logo !== nextItem.logo ||
      prevItem.site_url !== nextItem.site_url ||
      prevItem.netWorth !== nextItem.netWorth ||
      prevItem._portfolios.length !== nextItem._portfolios.length
    ) {
      return false;
    }
    const sortedPrevPortfolios = [...prevItem._portfolios].sort(
      comparePortfolios,
    );
    const sortedNextPortfolios = [...nextItem._portfolios].sort(
      comparePortfolios,
    );
    for (let j = 0; j < sortedPrevPortfolios.length; j += 1) {
      const prevPortfolio = sortedPrevPortfolios[j];
      const nextPortfolio = sortedNextPortfolios[j];
      if (
        !prevPortfolio ||
        !nextPortfolio ||
        prevPortfolio.id !== nextPortfolio.id ||
        prevPortfolio.name !== nextPortfolio.name ||
        prevPortfolio.netWorth !== nextPortfolio.netWorth ||
        prevPortfolio._sumTokenRealUsdValue !==
          nextPortfolio._sumTokenRealUsdValue ||
        !isJsonDeepEqual(
          prevPortfolio._originPortfolio,
          nextPortfolio._originPortfolio,
        )
      ) {
        return false;
      }
    }
  }
  return true;
};
