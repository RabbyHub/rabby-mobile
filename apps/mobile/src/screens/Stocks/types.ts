export type Session = 'pre' | 'regular' | 'post' | 'overnight' | 'closed';
export type Range = '1d' | '1w' | '1m' | '6m' | '1y';
export type Stamped = { server_time: number };
export type Notice = {
  type: 'holiday' | 'early_close' | 'dst' | 'circuit_breaker' | 'other';
  name: string | null;
  event_date: string;
  event_at: number | null;
  reopen_at: number | null;
  dst_shift: 'earlier' | 'later' | null;
};
export type MarketState = {
  session: Session;
  session_start_at: number;
  session_end_at: number;
  next_regular_open_at: number | null;
  closed_reason: {
    type: 'weekend' | 'holiday' | 'circuit_breaker' | 'other';
    name: string | null;
  } | null;
};
export type Market = MarketState & Stamped & { notices: Notice[] };
export type Sessions = Stamped & {
  current: MarketState;
  notices: Notice[];
  range_start_at: number;
  range_end_at: number;
  segments: {
    session: Exclude<Session, 'closed'>;
    start_at: number;
    end_at: number;
  }[];
  special_days: {
    type: Exclude<Notice['type'], 'dst'>;
    date: string;
    name: string | null;
    start_at: number;
    end_at: number | null;
    reopen_at: number | null;
  }[];
};
export type Quote = {
  price: string | null;
  change: string | null;
  change_pct: number | null;
  market_cap: number | null;
  updated_at: number | null;
  ext: {
    session: 'pre' | 'post' | 'overnight';
    price: string | null;
    change: string | null;
    change_pct: number | null;
    updated_at: number | null;
  } | null;
};
export type Contract = {
  pair_id: string;
  pair_name: string;
  max_leverage: number;
};
type ShareClass = {
  symbol: string;
  display_name?: string | null;
  class_name: string | null;
};
export type Company = ShareClass & {
  name: string;
  logo_url?: string | null;
  siblings: ShareClass[];
  tags: string[];
  perps: Contract | null;
};
type ChartSession = {
  interval: number;
  trade_date: string | null;
  session_open_at: number | null;
  session_close_at: number | null;
  prev_close: string | null;
  is_live: boolean;
};
export type Stock = Company &
  Quote & { sparkline: ChartSession & { points: string[] } };
export type StockListData = Stamped & {
  session: Session;
  tags: { key: string; name: string; count: number }[];
  items: Stock[];
};
export type Quotes = Stamped & {
  session: Session;
  quotes: Record<string, Quote>;
};
export type Detail = Stamped &
  Company &
  Quote & {
    session: Session;
    description?: string | null;
    price_at_close: boolean;
    prev_close: string | null;
  };
export type Kline = Stamped &
  ChartSession & { symbol: string; range: Range; points: [number, string][] };

export type StockDirectoryItem = Company & {
  market_cap: number | null;
  capTime: number;
};
export type StockDirectory = Stamped & {
  tags: StockListData['tags'];
  items: StockDirectoryItem[];
};
export type StockListItem = Stock | StockDirectoryItem;
