import type { ClosedTrade } from '../models';
import { netOf } from './math';

/** Kapanan işlem grafiğinde seçilebilen zaman aralıkları. */
export type ProfitChartRange = '1w' | '1m' | '6m' | '1y' | 'ytd' | 'all';

/** Grafikteki tek bir nokta. Günlük aralıklarda gün, aylık aralıklarda ayın ilk günü. */
export interface ProfitPoint {
  /** YYYY-MM-DD */
  date: string;
  /** Aralık başından itibaren birikimli net K/Z (TL). */
  value: number;
}

/** Seçilen aralık için hesaplanan birikimli net kâr/zarar serisi. */
export interface ProfitSeries {
  points: ProfitPoint[];
  /** Noktalar aylık mı? Etiket biçimlendirmesinde kullanılır. */
  monthly: boolean;
  /** Aralıktaki işlemlerin toplam alış maliyeti. Yüzde getiri için kullanılır. */
  totalCost: number;
  /** Aralık sonundaki birikimli net kâr/zarar. */
  total: number;
  /** Aralık toplamının maliyete oranı (yüzde). */
  percent: number | null;
}

const DAY_MS = 86_400_000;

function iso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function monthKey(date: Date): number {
  return date.getFullYear() * 12 + date.getMonth();
}

function tradeDate(trade: ClosedTrade): Date | null {
  const text = trade.sellDate || trade.buyDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const [year, month, day] = text.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Kapanan işlemleri satış tarihine (yoksa alış tarihine) göre seçilen aralığa
 * böler ve aralık başından itibaren **birikimli** net kâr/zararı üretir.
 *
 * * Haftalık: son 7 gün, günlük noktalar.
 * * Aylık: son 30 gün, günlük noktalar.
 * * 6 Aylık: son 6 takvim ayı, aylık noktalar.
 * * 1 Yıllık: son 12 takvim ayı, aylık noktalar.
 * * Yılbaşından beri: Ocak'tan bugüne, aylık noktalar.
 * * Tümü: ilk işlem ayından son işlem ayına, aylık noktalar.
 */
export function closedProfitSeries(
  trades: ClosedTrade[],
  range: ProfitChartRange,
  now: Date = new Date(),
): ProfitSeries {
  const today = startOfDay(now);
  const monthly = range !== '1w' && range !== '1m';

  let start: Date;
  let end: Date;

  switch (range) {
    case '1w':
      start = addDays(today, -6);
      end = today;
      break;
    case '1m':
      start = addDays(today, -29);
      end = today;
      break;
    case '6m':
      start = new Date(today.getFullYear(), today.getMonth() - 5, 1);
      end = new Date(today.getFullYear(), today.getMonth(), 1);
      break;
    case '1y':
      start = new Date(today.getFullYear(), today.getMonth() - 11, 1);
      end = new Date(today.getFullYear(), today.getMonth(), 1);
      break;
    case 'ytd':
      start = new Date(today.getFullYear(), 0, 1);
      end = new Date(today.getFullYear(), today.getMonth(), 1);
      break;
    default: {
      let first: Date | null = null;
      let last: Date | null = null;
      for (const trade of trades) {
        const date = tradeDate(trade);
        if (!date) continue;
        const month = new Date(date.getFullYear(), date.getMonth(), 1);
        if (!first || month < first) first = month;
        if (!last || month > last) last = month;
      }
      if (!first || !last) {
        return { points: [], monthly: true, totalCost: 0, total: 0, percent: null };
      }
      start = first;
      end = last;
      break;
    }
  }

  let totalCost = 0;
  const points: ProfitPoint[] = [];

  if (monthly) {
    const grouped = new Map<number, number>();
    for (const trade of trades) {
      const date = tradeDate(trade);
      if (!date) continue;
      const month = new Date(date.getFullYear(), date.getMonth(), 1);
      if (month < start || month > end) continue;
      const key = monthKey(month);
      grouped.set(key, (grouped.get(key) ?? 0) + netOf(trade));
      totalCost += trade.buyPrice * trade.qty;
    }

    let running = 0;
    let cursor = start;
    while (cursor <= end) {
      running += grouped.get(monthKey(cursor)) ?? 0;
      points.push({ date: iso(cursor), value: running });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }
  } else {
    const grouped = new Map<number, number>();
    for (const trade of trades) {
      const date = tradeDate(trade);
      if (!date) continue;
      if (date < start || date > end) continue;
      const key = startOfDay(date).getTime();
      grouped.set(key, (grouped.get(key) ?? 0) + netOf(trade));
      totalCost += trade.buyPrice * trade.qty;
    }

    let running = 0;
    let cursor = start;
    while (cursor <= end) {
      running += grouped.get(cursor.getTime()) ?? 0;
      points.push({ date: iso(cursor), value: running });
      cursor = addDays(cursor, 1);
    }
  }

  const total = points.length > 0 ? points[points.length - 1].value : 0;
  return {
    points,
    monthly,
    totalCost,
    total,
    percent: totalCost > 0 ? (total / totalCost) * 100 : null,
  };
}

/** Günlük birikimli net K/Z; testler ve kısa seriler için yardımcı. */
export function dailyTradeNet(trades: ClosedTrade[]): ProfitPoint[] {
  const byDay = new Map<string, number>();
  for (const trade of trades) {
    if (!trade.sellDate) continue;
    byDay.set(trade.sellDate, (byDay.get(trade.sellDate) ?? 0) + netOf(trade));
  }
  const days = [...byDay.keys()].sort();
  let cumulative = 0;
  return days.map((date) => {
    cumulative += byDay.get(date) ?? 0;
    return { date, value: cumulative };
  });
}

/** Aralık ile bugün arasındaki gün sayısı; grafik alt yazısı için. */
export function rangeDays(range: ProfitChartRange): number {
  switch (range) {
    case '1w':
      return 7;
    case '1m':
      return 30;
    case '6m':
      return 183;
    case '1y':
      return 365;
    case 'ytd':
      return Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 1).getTime()) / DAY_MS);
    default:
      return 36500;
  }
}
