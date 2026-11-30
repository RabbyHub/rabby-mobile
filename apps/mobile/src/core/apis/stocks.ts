import { openapi } from '@/core/request';
import type {
  Detail,
  Kline,
  Market,
  Quotes,
  Range,
  Sessions,
  StockListData,
} from '@/screens/Stocks/types';
async function get<T>(resource: string, params?: Record<string, string>) {
  const { data } = await openapi.request.get<T>('/v1/stock/' + resource, {
    params,
    timeout: 10000,
  });
  return data;
}
export const stockApi = {
  list: () => get<StockListData>('list'),
  market: () => get<Market>('market'),
  quotes: () => get<Quotes>('quotes'),
  sessions: () => get<Sessions>('sessions'),
  detail: (symbol: string) => get<Detail>('detail', { symbol }),
  kline: (symbol: string, range: Range) =>
    get<Kline>('kline', { symbol, range }),
};
