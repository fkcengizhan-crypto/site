import { describe, expect, it } from 'vitest';
import {
  CATEGORY_ORDER,
  allocation,
  computeTotals,
  holdingView,
  isFundAsset,
  netOf,
  taxOf,
  taxRateFor,
  viewsFor,
} from '../../src/util/math';
import { tradeStats } from '../../src/util/closed_stats';
import { closedProfitSeries, dailyTradeNet } from '../../src/util/monthly_profit';
import type { AppState, Asset, ClosedTrade, Portfolio } from '../../src/models';

const stock: Asset = {
  id: 'stock:TEST',
  symbol: 'TEST',
  name: 'Test A.Ş.',
  category: 'stock',
  price: 120,
  change: 20,
  quote: 'TL',
};

const fund: Asset = {
  id: 'fund:AAA',
  symbol: 'AAA',
  name: 'Test Fonu',
  category: 'fund',
  price: 2,
  change: 0,
  quote: 'TL',
  fundType: 'Değişken Fon',
};

const portfolio: Portfolio = {
  includeInTotal: true,
  id: 'p1',
  name: 'Ana',
  createdAt: 0,
  holdings: [
    { id: 'h1', assetId: stock.id, qty: 10, cost: 100 },
    { id: 'h2', assetId: fund.id, qty: 100, cost: 1 },
  ],
};

const state: AppState = {
  version: 1,
  portfolios: [portfolio],
  closedTrades: [],
  settings: {
    currency: 'TL',
    lang: 'tr',
    theme: 'system',
    accent: 'emerald',
    privacy: false,
  },
  snapshots: [],
  selectedPortfolios: [],
  watchlist: [],
};

describe('pozisyon matematiği', () => {
  it('değer, maliyet ve K/Z hesaplar', () => {
    const view = holdingView(portfolio.holdings[0], stock, portfolio);
    expect(view.value).toBe(1200);
    expect(view.cost).toBe(1000);
    expect(view.pl).toBe(200);
    expect(view.plPct).toBeCloseTo(20);
  });

  it('günlük değişimi fiyat değişiminden türetir', () => {
    const view = holdingView(portfolio.holdings[0], stock, portfolio);
    expect(view.daily).toBeCloseTo(200);
    expect(view.dailyPct).toBeCloseTo(20);
  });

  it('değişim yoksa günlük K/Z sıfırdır', () => {
    const view = holdingView(portfolio.holdings[1], { ...fund, change: null }, portfolio);
    expect(view.daily).toBe(0);
    expect(view.dailyPct).toBe(0);
  });

  it('portföy toplamları ve ağırlıkları hesaplar', () => {
    const views = viewsFor(state, [stock, fund]);
    expect(views).toHaveLength(2);
    expect(views[0].weight).toBeCloseTo(1200 / 1400);
    const totals = computeTotals(views);
    expect(totals.value).toBe(1400);
    expect(totals.cost).toBe(1100);
    expect(totals.pl).toBe(300);
    expect(totals.count).toBe(2);
  });

  it('eksik varlığı sessizce atlar', () => {
    const views = viewsFor(state, [stock]);
    expect(views).toHaveLength(1);
  });

  it('dağılımı kategoriye göre toplar', () => {
    const slices = allocation(viewsFor(state, [stock, fund]));
    expect(slices).toHaveLength(2);
    expect(slices.find((s) => s.category === 'stock')?.pct).toBeCloseTo((1200 / 1400) * 100);
  });
});

describe('kategori sırası', () => {
  it('TL ve Tahvil başta, Mevduat yok', () => {
    expect(CATEGORY_ORDER.slice(0, 4)).toEqual(['cash', 'bond', 'fx', 'gold']);
    expect(CATEGORY_ORDER).not.toContain('deposit');
  });
});

describe('tarihsel işlem serisi', () => {
  const base: ClosedTrade = {
    id: 'a',
    assetId: 'stock:TEST',
    symbol: 'TEST',
    name: 'Test',
    category: 'stock',
    portfolioId: 'p1',
    portfolioName: 'Ana',
    qty: 10,
    buyPrice: 10,
    sellPrice: 12,
    buyDate: '2026-01-01',
    sellDate: '2026-01-02',
    taxRate: 0,
  };

  it('aynı günü tek noktada toplar ve biriktirir', () => {
    const points = dailyTradeNet([
      base,
      { ...base, id: 'b', sellPrice: 8 },
      { ...base, id: 'c', sellDate: '2026-01-03', sellPrice: 15 },
    ]);
    expect(points).toEqual([
      { date: '2026-01-02', value: 0 },
      { date: '2026-01-03', value: 50 },
    ]);
  });

  it('satış tarihi olmayan işlemi atlar', () => {
    expect(dailyTradeNet([{ ...base, sellDate: '' }])).toEqual([]);
  });
});

describe('fon stopajı', () => {
  it('tarih eşiklerini uygular', () => {
    expect(taxRateFor(null)).toBe(0.15);
    expect(taxRateFor('2020-12-22')).toBe(0.1);
    expect(taxRateFor('2020-12-23')).toBe(0);
    expect(taxRateFor('2024-04-30')).toBe(0);
    expect(taxRateFor('2024-05-01')).toBe(0.175);
    expect(taxRateFor('2026-01-01')).toBe(0.175);
  });

  it('özel fon türlerinde eski oranı korur', () => {
    expect(taxRateFor('2023-06-01', 'Değişken Fon')).toBe(0.1);
    expect(taxRateFor('2023-06-01', 'Borçlanma Araçları Fonu')).toBe(0);
  });

  it('fon varlığını sembolden ve addan tanır', () => {
    expect(isFundAsset(fund)).toBe(true);
    expect(isFundAsset({ ...stock, symbol: 'XYZ.F' })).toBe(true);
    expect(isFundAsset(stock)).toBe(false);
  });

  it('brüt, stopaj ve neti hesaplar', () => {
    const trade: ClosedTrade = {
      id: 't1',
      assetId: fund.id,
      symbol: 'AAA',
      name: 'Test Fonu',
      category: 'fund',
      portfolioId: 'p1',
      portfolioName: 'Ana',
      qty: 100,
      buyPrice: 1,
      sellPrice: 2,
      buyDate: '2026-01-02',
      sellDate: '2026-02-02',
      taxRate: 0.175,
    };
    expect(taxOf(trade)).toBeCloseTo(17.5);
    expect(netOf(trade)).toBeCloseTo(82.5);
  });

  it('zararda stopaj kesmez', () => {
    const trade: ClosedTrade = {
      id: 't2',
      assetId: 'x',
      symbol: 'X',
      name: 'X',
      category: 'stock',
      portfolioId: 'p1',
      portfolioName: 'Ana',
      qty: 10,
      buyPrice: 10,
      sellPrice: 5,
      buyDate: '2026-01-02',
      sellDate: '2026-02-02',
      taxRate: 0.175,
    };
    expect(taxOf(trade)).toBe(0);
    expect(netOf(trade)).toBe(-50);
  });

  it('işlem istatistiklerini toplar', () => {
    const base: ClosedTrade = {
      id: 'a',
      assetId: 'x',
      symbol: 'X',
      name: 'X',
      category: 'stock',
      portfolioId: 'p1',
      portfolioName: 'Ana',
      qty: 1,
      buyPrice: 10,
      sellPrice: 20,
      buyDate: '2026-01-01',
      sellDate: '2026-01-02',
      taxRate: 0,
    };
    const stats = tradeStats([base, { ...base, id: 'b', sellPrice: 5 }]);
    expect(stats.count).toBe(2);
    expect(stats.wins).toBe(1);
    expect(stats.losses).toBe(1);
    expect(stats.winRate).toBe(50);
    expect(stats.net).toBe(5);
    expect(stats.best).toBe(10);
    expect(stats.worst).toBe(-5);
  });
});

describe('kapanan işlem kâr serisi', () => {
  const base: ClosedTrade = {
    id: 'a',
    assetId: 'x',
    symbol: 'X',
    name: 'X',
    category: 'stock',
    portfolioId: 'p1',
    portfolioName: 'Ana',
    qty: 1,
    buyPrice: 10,
    sellPrice: 20,
    buyDate: '2026-01-01',
    sellDate: '2026-01-15',
    taxRate: 0,
  };

  it('tüm aralıkta aylık birikimli net üretir', () => {
    const trades = [
      base,
      { ...base, id: 'b', buyPrice: 10, sellPrice: 5, buyDate: '2026-03-01', sellDate: '2026-03-10' },
    ];
    const series = closedProfitSeries(trades, 'all', new Date(2026, 5, 1));
    expect(series.monthly).toBe(true);
    expect(series.points.map((point) => point.date)).toEqual([
      '2026-01-01',
      '2026-02-01',
      '2026-03-01',
    ]);
    expect(series.points.map((point) => point.value)).toEqual([10, 10, 5]);
    expect(series.total).toBe(5);
    expect(series.totalCost).toBe(20);
    expect(series.percent).toBeCloseTo(25);
  });

  it('haftalık aralıkta günlük noktalar üretir', () => {
    const series = closedProfitSeries([base], '1w', new Date(2026, 0, 10));
    expect(series.monthly).toBe(false);
    expect(series.points).toHaveLength(7);
    expect(series.points[series.points.length - 1].date).toBe('2026-01-10');
    expect(series.total).toBe(0);
  });

  it('boş listede boş seri döner', () => {
    expect(closedProfitSeries([], 'all')).toEqual({
      points: [],
      monthly: true,
      totalCost: 0,
      total: 0,
      percent: null,
    });
  });
});
