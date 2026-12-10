import type { ComponentType } from 'react';
import type { StockHoursProps } from './contracts';

export const withStockHours = (Screen: ComponentType<StockHoursProps>) =>
  Screen;
