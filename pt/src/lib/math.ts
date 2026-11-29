import type {
  AppState,
  Asset,
  Category,
  ClosedTrade,
  Holding,
  Portfolio,
} from './types';

/** Varlık listelerinin varsayılan sırası: TL → Tahvil → Döviz → Altın → Kripto → Hisse → Fon. */
export const CATEGORY_ORDER: Category[] = [
  'cash',
  'bond',
  'fx',
  'gold',
  'crypto',
  'stock',
  'fund',
  'other',
];

export const CATEGORY_COLOR: Record<Category, string> = {
  cash: '#22c55e',
  bond: '#14b8a6',
  fx: '#0ea5e9',
  gold: '#f59e0b',
  crypto: '#f97316',
  stock: '#3b82f6',
  fund: '#8b5cf6',
  other: '#64748b',
};

export interface AssetView {
  holding: Holding;
  asset: Asset;
  portfolioId: string;
  portfolioName: string;
  qty: number;
  cost: number;
  value: number;
  pl: number;
  plPct: number;
  daily: number;
  dailyPct: number;
  weight: number;
}

export interface Totals {
  value: number;
  cost: number;
  pl: number;
  plPct: number;
  daily: number;
  dailyPct: number;
  count: number;
}

export interface TradeStats {
  count: number;
  net: number;
  gross: number;
  tax: number;
  wins: number;
  losses: number;
  winRate: number;
  avgNet: number;
  best: number;
  worst: number;
}

export function assetMap(assets: Asset[]): Map<string, Asset> {
  return new Map(assets.map((a) => [a.id, a]));
}

export function isFundAsset(asset: Asset | undefined): boolean {
  if (!asset) return false;
  return (
    asset.category === 'fund' ||
    asset.symbol.trim().toUpperCase().endsWith('.F') ||
    /\bFON(U)?\b/i.test(asset.name)
  );
}

const SPECIAL_FUND_HINTS = [
  'değişken',
  'degisken',
  'karma',
  'serbest',
  'döviz',
  'doviz',
  'dolar',
  'euro',
  'usd',
  'eur',
];

export function isSpecialFund(label: string | null | undefined): boolean {
  if (!label) return false;
  const folded = label.toLocaleLowerCase('tr');
  return SPECIAL_FUND_HINTS.some((hint) => folded.includes(hint));
}

/**
 * Alış tarihine göre yürürlükteki stopaj oranı.
 * ISO tarihler sözlüksel olarak sıralanabildiği için string karşılaştırma
 * saat dilimi kayması üretmez.
 */
export function taxRateFor(buyDate: string | null | undefined, label?: string | null): number {
  if (!buyDate) return 0.15;
  if (buyDate < '2020-12-23') return 0.1;
  if (buyDate < '2024-05-01') return isSpecialFund(label) ? 0.1 : 0;
  return 0.175;
}

export function taxLabel(rate: number): string {
  const pct = rate * 100;
  const text = Number.isInteger(pct) ? String(pct) : pct.toFixed(1).replace('.', ',');
  return `%${text}`;
}

export function holdingView(
  holding: Holding,
  asset: Asset,
  portfolio: Pick<Portfolio, 'id' | 'name'>,
): AssetView {
  const qty = Number.isFinite(holding.qty) ? holding.qty : 0;
  const cost = qty * (Number.isFinite(holding.cost) ? holding.cost : 0);
  const value = qty * asset.price;
  const pl = value - cost;
  const plPct = cost > 0 ? (pl / cost) * 100 : 0;
  const change = asset.change;
  const daily =
    change != null && Number.isFinite(change) && change > -100
      ? value - value / (1 + change / 100)
      : 0;
  const dailyPct = value - daily > 0 ? (daily / (value - daily)) * 100 : 0;
  return {
    holding,
    asset,
    portfolioId: portfolio.id,
    portfolioName: portfolio.name,
    qty,
    cost,
    value,
    pl,
    plPct,
    daily,
    dailyPct,
    weight: 0,
  };
}

export function viewsForPortfolio(
  portfolio: Portfolio,
  assets: Map<string, Asset>,
): AssetView[] {
  const views: AssetView[] = [];
  for (const holding of portfolio.holdings) {
    const asset = assets.get(holding.assetId);
    if (!asset) continue;
    views.push(holdingView(holding, asset, portfolio));
  }
  return views;
}

/** Boş dizi veya `'_all'` tüm portföyleri birleştirir; aksi halde seçilenler. */
export function viewsFor(
  state: AppState,
  assets: Asset[],
  portfolioIds: string[] = [],
): AssetView[] {
  const map = assetMap(assets);
  const wanted = portfolioIds.filter((id) => id !== '_all');
  const portfolios =
    wanted.length === 0
      ? state.portfolios
      : state.portfolios.filter((p) => wanted.includes(p.id));
  const views: AssetView[] = [];
  for (const portfolio of portfolios) {
    views.push(...viewsForPortfolio(portfolio, map));
  }
  const total = views.reduce((sum, v) => sum + v.value, 0);
  for (const view of views) {
    view.weight = total > 0 ? view.value / total : 0;
  }
  return views;
}

export function computeTotals(views: AssetView[]): Totals {
  let value = 0;
  let cost = 0;
  let daily = 0;
  for (const v of views) {
    value += v.value;
    cost += v.cost;
    daily += v.daily;
  }
  const pl = value - cost;
  const before = value - daily;
  return {
    value,
    cost,
    pl,
    plPct: cost > 0 ? (pl / cost) * 100 : 0,
    daily,
    dailyPct: before > 0 ? (daily / before) * 100 : 0,
    count: views.length,
  };
}

export interface AllocationSlice {
  category: Category;
  value: number;
  pct: number;
}

export function allocation(views: AssetView[]): AllocationSlice[] {
  const total = views.reduce((sum, v) => sum + v.value, 0);
  const byCategory = new Map<Category, number>();
  for (const view of views) {
    byCategory.set(
      view.asset.category,
      (byCategory.get(view.asset.category) ?? 0) + view.value,
    );
  }
  return CATEGORY_ORDER.filter((c) => (byCategory.get(c) ?? 0) > 0)
    .map((category) => {
      const value = byCategory.get(category) ?? 0;
      return { category, value, pct: total > 0 ? (value / total) * 100 : 0 };
    })
    .sort((a, b) => b.value - a.value);
}

export function topMovers(views: AssetView[], count = 4): AssetView[] {
  return [...views]
    .filter((v) => v.value > 0 && Number.isFinite(v.plPct))
    .sort((a, b) => b.plPct - a.plPct)
    .slice(0, count);
}

export function grossOf(trade: ClosedTrade): number {
  return (trade.sellPrice - trade.buyPrice) * trade.qty;
}

export function taxOf(trade: ClosedTrade): number {
  const gross = grossOf(trade);
  if (gross <= 0) return 0;
  return gross * (Number.isFinite(trade.taxRate) ? trade.taxRate : 0);
}

export function netOf(trade: ClosedTrade): number {
  return grossOf(trade) - taxOf(trade);
}

export interface HistoryPoint {
  /** YYYY-MM-DD */
  d: string;
  /** Birikimli net K/Z (TL). */
  v: number;
}

/**
 * Kapanan işlemleri satış gününe göre toplar ve birikimli net K/Z üretir.
 * Aynı günün işlemleri tek noktada birleşir; grafik binlerce nokta yerine
 * günlük bir seri çizer.
 */
export function dailyTradeNet(trades: ClosedTrade[]): HistoryPoint[] {
  const byDay = new Map<string, number>();
  for (const trade of trades) {
    if (!trade.sellDate) continue;
    byDay.set(trade.sellDate, (byDay.get(trade.sellDate) ?? 0) + netOf(trade));
  }
  const days = [...byDay.keys()].sort();
  let cumulative = 0;
  return days.map((d) => {
    cumulative += byDay.get(d) ?? 0;
    return { d, v: cumulative };
  });
}

export function tradeStats(trades: ClosedTrade[]): TradeStats {
  let gross = 0;
  let tax = 0;
  let net = 0;
  let wins = 0;
  let losses = 0;
  let best = 0;
  let worst = 0;
  for (const trade of trades) {
    const g = grossOf(trade);
    const t = taxOf(trade);
    const n = g - t;
    gross += g;
    tax += t;
    net += n;
    if (n > 0) wins++;
    else if (n < 0) losses++;
    if (n > best) best = n;
    if (n < worst) worst = n;
  }
  const count = trades.length;
  return {
    count,
    net,
    gross,
    tax,
    wins,
    losses,
    winRate: count > 0 ? (wins / count) * 100 : 0,
    avgNet: count > 0 ? net / count : 0,
    best,
    worst,
  };
}

export function pnlClass(value: number): 'pos' | 'neg' | 'flat' {
  if (value > 0.0000001) return 'pos';
  if (value < -0.0000001) return 'neg';
  return 'flat';
}

export function sumBy<T>(items: T[], pick: (item: T) => number): number {
  return items.reduce((sum, item) => sum + pick(item), 0);
}

/** Eski isim; `computeTotals` ile aynı. */
export const totals = computeTotals;
