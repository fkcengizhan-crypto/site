export type Category =
  | 'cash'
  | 'bond'
  | 'fx'
  | 'gold'
  | 'crypto'
  | 'stock'
  | 'fund'
  | 'other';

export type Currency = 'TL' | 'USD' | 'EUR';
export type Lang = 'tr' | 'en';
export type ThemeMode = 'system' | 'light' | 'dark';
export type Accent = 'emerald' | 'navy' | 'violet' | 'amber';

export interface Holding {
  id: string;
  assetId: string;
  qty: number;
  /** Birim başına ortalama maliyet (TL). */
  cost: number;
  /** ISO tarih (YYYY-MM-DD). */
  date?: string;
  note?: string;
}

export interface Portfolio {
  id: string;
  name: string;
  holdings: Holding[];
  createdAt: number;
  /** Kapalıysa "Tüm portföyler" toplamına, grafiğe ve dağılıma katılmaz. */
  includeInTotal: boolean;
}

export interface ClosedTrade {
  id: string;
  assetId: string;
  symbol: string;
  name: string;
  category: Category;
  portfolioId: string;
  portfolioName: string;
  qty: number;
  buyPrice: number;
  sellPrice: number;
  buyDate: string;
  sellDate: string;
  /** Kapanışta uygulanan stopaj oranı (0.175 = %17,5). Hisse için 0. */
  taxRate: number;
  fundType?: string | null;
}

export interface Settings {
  currency: Currency;
  lang: Lang;
  theme: ThemeMode;
  accent: Accent;
  privacy: boolean;
}

export interface ValueSnapshot {
  /** YYYY-MM-DD */
  d: string;
  /** TL cinsinden toplam portföy değeri. */
  v: number;
}

export interface AppState {
  version: 1;
  portfolios: Portfolio[];
  closedTrades: ClosedTrade[];
  settings: Settings;
  snapshots: ValueSnapshot[];
  /** Seçili portföy kimlikleri; boş dizi "tüm portföyler" demektir. */
  selectedPortfolios: string[];
  /** İzleme listesindeki varlık kimlikleri (`stock:THYAO`, `fund:FIL`). */
  watchlist: string[];
}

export interface RawStock {
  k: string;
  p: number;
  n?: string;
  ch?: number | null;
}

export interface RawFund {
  k: string;
  p: number;
  n?: string;
  t?: string;
  ch?: number | null;
}

export interface RawMarket {
  k: string;
  p: number;
  ch?: number | null;
}

export interface Fundamentals {
  sec?: string | null;
  sub?: string | null;
  vol?: number | null;
  mcap?: number | null;
  hi52?: number | null;
  lo52?: number | null;
  fk?: number | null;
  pddd?: number | null;
  evf?: number | null;
  tem?: number | null;
  beta?: number | null;
  roe?: number | null;
  roa?: number | null;
  roic?: number | null;
  brut?: number | null;
  net?: number | null;
  favm?: number | null;
  cur?: number | null;
  quick?: number | null;
  de?: number | null;
  ndebt?: number | null;
  altman?: number | null;
  piot?: number | null;
  gbuy?: number | null;
  kbuy?: number | null;
  fbuy?: number | null;
  fcfbuy?: number | null;
  g5y?: number | null;
  k5y?: number | null;
  r1h?: number | null;
  r1a?: number | null;
  r3a?: number | null;
  r6a?: number | null;
  r1y?: number | null;
  r3y?: number | null;
  r5y?: number | null;
  ybb?: number | null;
  tech?: string | null;
  tma?: string | null;
  tdi?: string | null;
  vola?: number | null;
  relvol?: number | null;
  avgvol?: number | null;
  free?: number | null;
  emp?: number | null;
  rep?: string | null;
  fcf?: number | null;
}

export interface Asset {
  id: string;
  symbol: string;
  name: string;
  category: Category;
  /** TL cinsinden güncel fiyat. */
  price: number;
  change: number | null;
  sector?: string | null;
  sub?: string | null;
  quote: 'TL' | 'USD';
  nativePrice?: number;
  fundType?: string | null;
  fundamentals?: Fundamentals;
}

export interface SectorSummary {
  n: string;
  count?: number | null;
  fk?: number | null;
  pddd?: number | null;
  evf?: number | null;
  roe?: number | null;
  roa?: number | null;
  net?: number | null;
  favm?: number | null;
  gbuy?: number | null;
  kbuy?: number | null;
  ndebt?: number | null;
  tem?: number | null;
}

export interface MarketSnapshot {
  updated: string;
  fetchedAt: number;
  source: 'live' | 'cache' | 'bundled';
  stocks: RawStock[];
  funds: RawFund[];
  market: RawMarket[];
  sectors: SectorSummary[];
}

export type Route =
  | { name: 'portfolio' }
  | { name: 'portfolioDetail'; id: string }
  | { name: 'assets' }
  | { name: 'profit' }
  | { name: 'closed' }
  | { name: 'settings' }
  | { name: 'asset'; id: string }
  | { name: 'top' };

export type Period = '1d' | '1w' | '1m' | '3m' | '6m' | '1y' | 'all';
