import type {
  PortfolioItem,
  PortfolioItemDetail,
  PortfolioItemToken,
  WithdrawAction,
} from '@rabby-wallet/rabby-api/dist/types';
import type { IProtocolItem } from '@/types/assets';

const sortIfMultiple = <T>(items: T[], compare: (a: T, b: T) => number) =>
  items.length <= 1 ? items : [...items].sort(compare);

const compareProtocols = (a: IProtocolItem, b: IProtocolItem) =>
  a.id.localeCompare(b.id) || (a.chain || '').localeCompare(b.chain || '');

const comparePortfolios = (
  a: IProtocolItem['_portfolios'][number],
  b: IProtocolItem['_portfolios'][number],
) => a.id.localeCompare(b.id) || (a.name || '').localeCompare(b.name || '');

const areStringArraysEqual = (a?: string[], b?: string[]) => {
  if (a === b) {
    return true;
  }
  const listA = a || [];
  const listB = b || [];
  if (listA.length !== listB.length) {
    return false;
  }
  for (let i = 0; i < listA.length; i += 1) {
    if (listA[i] !== listB[i]) {
      return false;
    }
  }
  return true;
};

const areTokensEquivalent = (
  a?: PortfolioItemToken,
  b?: PortfolioItemToken,
) => {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  return (
    a.id === b.id &&
    a.chain === b.chain &&
    a.amount === b.amount &&
    a.price === b.price &&
    a.symbol === b.symbol &&
    a.display_symbol === b.display_symbol &&
    a.optimized_symbol === b.optimized_symbol &&
    a.logo_url === b.logo_url
  );
};

const areTokenListsEquivalent = (
  a?: PortfolioItemToken[],
  b?: PortfolioItemToken[],
) => {
  if (a === b) {
    return true;
  }
  const listA = a || [];
  const listB = b || [];
  if (listA.length !== listB.length) {
    return false;
  }
  for (let i = 0; i < listA.length; i += 1) {
    if (!areTokensEquivalent(listA[i], listB[i])) {
      return false;
    }
  }
  return true;
};

const areWithdrawActionsEqual = (
  a?: WithdrawAction[],
  b?: WithdrawAction[],
) => {
  if (a === b) {
    return true;
  }
  const listA = a || [];
  const listB = b || [];
  if (listA.length !== listB.length) {
    return false;
  }
  for (let i = 0; i < listA.length; i += 1) {
    const actionA = listA[i];
    const actionB = listB[i];
    if (
      !actionA ||
      !actionB ||
      actionA.type !== actionB.type ||
      actionA.contract_id !== actionB.contract_id ||
      actionA.func !== actionB.func
    ) {
      return false;
    }
  }
  return true;
};

const arePortfolioDetailsEquivalent = (
  a?: PortfolioItemDetail,
  b?: PortfolioItemDetail,
) => {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  return (
    a.name === b.name &&
    a.side === b.side &&
    a.leverage === b.leverage &&
    a.pnl_usd_value === b.pnl_usd_value &&
    a.health_rate === b.health_rate &&
    a.unlock_at === b.unlock_at &&
    a.amount === b.amount &&
    a.description === b.description &&
    areTokensEquivalent(a.base_token, b.base_token) &&
    areTokensEquivalent(a.quote_token, b.quote_token) &&
    areTokensEquivalent(a.position_token, b.position_token) &&
    areTokensEquivalent(a.margin_token, b.margin_token) &&
    areTokenListsEquivalent(a.supply_token_list, b.supply_token_list) &&
    areTokenListsEquivalent(a.borrow_token_list, b.borrow_token_list) &&
    areTokenListsEquivalent(a.reward_token_list, b.reward_token_list)
  );
};

const areOriginPortfoliosEquivalent = (
  a?: PortfolioItem,
  b?: PortfolioItem,
) => {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  return (
    areStringArraysEqual(a.detail_types, b.detail_types) &&
    areWithdrawActionsEqual(a.withdraw_actions, b.withdraw_actions) &&
    arePortfolioDetailsEquivalent(a.detail, b.detail)
  );
};

export const areProtocolSlicesEquivalent = (
  previous: IProtocolItem[],
  next: IProtocolItem[],
) => {
  if (previous === next) {
    return true;
  }
  if (previous.length !== next.length) {
    return false;
  }
  const sortedPrev = sortIfMultiple(previous, compareProtocols);
  const sortedNext = sortIfMultiple(next, compareProtocols);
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
    const sortedPrevPortfolios = sortIfMultiple(
      prevItem._portfolios,
      comparePortfolios,
    );
    const sortedNextPortfolios = sortIfMultiple(
      nextItem._portfolios,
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
        !areOriginPortfoliosEquivalent(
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
