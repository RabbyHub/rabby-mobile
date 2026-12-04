import type { ReactNode } from 'react';
import type { MarketHoursObservation } from '@/screens/Stocks/MarketSessionsSheet';

export type StockHoursProps = {
  observation?: MarketHoursObservation;
  controls?: (openReplay: () => void) => ReactNode;
  sheetControls?: (showLive: () => void) => ReactNode;
};
