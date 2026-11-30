import type { ClosedTrade } from '../models';
import { grossOf, taxOf } from './math';

/** Kapanan işlemlerden türetilen özet istatistikler. */
export interface TradeStats {
  count: number;
  wins: number;
  losses: number;
  flats: number;
  gross: number;
  tax: number;
  net: number;
  /** İşlemlerin toplam alış maliyeti. */
  cost: number;
  best: number;
  worst: number;
  /** Kazanan işlemlerin tüm işlemlere oranı (yüzde). */
  winRate: number;
  /** İşlem başına ortalama net kâr/zarar. */
  averageNet: number;
  /** Net kâr/zararın toplam alış maliyetine oranı (yüzde). */
  netPct: number | null;
}

export function tradeStats(trades: ClosedTrade[]): TradeStats {
  let gross = 0;
  let tax = 0;
  let net = 0;
  let cost = 0;
  let best = 0;
  let worst = 0;
  let wins = 0;
  let losses = 0;
  let flats = 0;

  for (const trade of trades) {
    const g = grossOf(trade);
    const t = taxOf(trade);
    const n = g - t;
    gross += g;
    tax += t;
    net += n;
    cost += trade.qty * trade.buyPrice;
    if (n > 0.0001) wins++;
    else if (n < -0.0001) losses++;
    else flats++;
    if (n > best) best = n;
    if (n < worst) worst = n;
  }

  const count = trades.length;
  return {
    count,
    wins,
    losses,
    flats,
    gross,
    tax,
    net,
    cost,
    best,
    worst,
    winRate: count > 0 ? (wins / count) * 100 : 0,
    averageNet: count > 0 ? net / count : 0,
    netPct: cost > 0 ? (net / cost) * 100 : null,
  };
}
