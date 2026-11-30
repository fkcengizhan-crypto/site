import type { AppState, Category, ClosedTrade, Holding, Portfolio } from '../models';
import { defaultSettings, isRecord, normalizeState, num, str, uid } from './data_store';
import { taxRateFor } from '../util/math';

/** Flutter sürümünün `kod` + `tip` alanlarını web varlık kimliğine çevirir. */
export interface ResolvedAsset {
  id: string;
  name: string;
}

export type AssetResolver = (category: Category, code: string) => ResolvedAsset | null;

export type BackupSource = 'pt' | 'flutter';

export interface ImportSummary {
  source: BackupSource;
  portfolios: number;
  holdings: number;
  trades: number;
  /** Eşleşmeyen varlık kodları — pozisyon aktarılmadı. */
  skipped: string[];
}

export interface ImportResult {
  state: AppState;
  summary: ImportSummary;
}

const FLUTTER_CATEGORY: Record<string, Category> = {
  fon: 'fund',
  hisse: 'stock',
  'hisse senedi': 'stock',
  doviz: 'fx',
  'döviz': 'fx',
  altin: 'gold',
  'altın': 'gold',
  kripto: 'crypto',
  'kripto para': 'crypto',
  tahvil: 'bond',
  'tahvil/bono': 'bond',
  nakit: 'cash',
  diger: 'other',
  'diğer': 'other',
};

const CATEGORY_PREFIX: Record<Category, string> = {
  stock: 'stock',
  fund: 'fund',
  cash: 'cash',
  bond: 'market',
  fx: 'market',
  gold: 'market',
  crypto: 'market',
  other: 'market',
};

export function assetPrefix(category: Category): string {
  return CATEGORY_PREFIX[category];
}

function flutterCategory(tip: unknown): Category {
  const key = str(tip).trim().toLocaleLowerCase('tr');
  return FLUTTER_CATEGORY[key] ?? 'other';
}

/** Flutter'ın ISO yerel saat damgası; ayrıştırılamazsa şimdi. */
function flutterTime(value: unknown): number {
  const text = str(value).trim();
  if (!text) return Date.now();
  const ms = Date.parse(text);
  return Number.isFinite(ms) ? ms : Date.now();
}

/**
 * Flutter uygulamasının `portfoyler` / `kapatilanIslemler` yedeğini web durumuna çevirir.
 * Çözülemeyen kodlar `skipped` listesine düşer; sessizce kaybolmaz.
 */
export function parseFlutterBackup(
  input: Record<string, unknown>,
  resolve?: AssetResolver,
): ImportResult {
  const rawPortfolios = Array.isArray(input.portfoyler) ? input.portfoyler : [];
  const rawTrades = Array.isArray(input.kapatilanIslemler) ? input.kapatilanIslemler : [];
  const skipped = new Set<string>();
  const portfolios: Portfolio[] = [];
  const portfolioIdsByName = new Map<string, string>();
  let holdings = 0;

  for (const raw of rawPortfolios) {
    if (!isRecord(raw)) continue;
    const name = (str(raw.ad).trim() || 'Portföy').slice(0, 80);
    const id = str(raw.id).trim() ? `fl_${str(raw.id).trim()}` : uid('p');
    const list: Holding[] = [];

    for (const item of Array.isArray(raw.yatirimlar) ? raw.yatirimlar : []) {
      if (!isRecord(item)) continue;
      const code = str(item.kod).trim();
      const qty = num(item.adet);
      const cost = num(item.alisFiyati);
      if (!code || qty == null || qty <= 0 || cost == null || cost < 0) continue;
      const category = flutterCategory(item.tip);
      const resolved = resolve ? resolve(category, code) : null;
      if (!resolved) {
        skipped.add(code);
        continue;
      }
      const holding: Holding = {
        id: str(item.id).trim() ? `fl_${str(item.id).trim()}` : uid('h'),
        assetId: resolved.id,
        qty,
        cost,
      };
      const date = str(item.alisTarihi);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date)) holding.date = date;
      list.push(holding);
      holdings += 1;
    }

    portfolios.push({
      id,
      name,
      holdings: list,
      createdAt: flutterTime(raw.olusturmaTarihi),
      includeInTotal: raw.includeInTotal !== false && raw.i !== false,
    });
    portfolioIdsByName.set(name, id);
  }

  const closedTrades: ClosedTrade[] = [];
  for (const raw of rawTrades) {
    if (!isRecord(raw)) continue;
    const symbol = str(raw.kod).trim();
    const qty = num(raw.adet);
    const buyPrice = num(raw.alisFiyati);
    const sellPrice = num(raw.satisFiyati);
    if (!symbol || qty == null || qty <= 0 || buyPrice == null || sellPrice == null) continue;
    const category = flutterCategory(raw.tip);
    const resolved = resolve ? resolve(category, symbol) : null;
    const buyDate = str(raw.alisTarihi);
    const sellDate = str(raw.satisTarihi);
    const portfolioName = str(raw.portfoyAdi).trim() || 'Portföy';
    closedTrades.push({
      id: str(raw.id).trim() ? `fl_${str(raw.id).trim()}` : uid('t'),
      assetId: resolved?.id ?? `${CATEGORY_PREFIX[category]}:${symbol}`,
      symbol,
      name: (resolved?.name ?? symbol).slice(0, 160),
      category,
      portfolioId: portfolioIdsByName.get(portfolioName) ?? '_all',
      portfolioName,
      qty,
      buyPrice,
      sellPrice,
      buyDate: /^\d{4}-\d{2}-\d{2}$/.test(buyDate) ? buyDate : '',
      sellDate: /^\d{4}-\d{2}-\d{2}$/.test(sellDate) ? sellDate : '',
      taxRate: taxRateFor(
        /^\d{4}-\d{2}-\d{2}$/.test(buyDate) ? buyDate : null,
        resolved?.name ?? symbol,
      ),
      fundType: null,
    });
  }

  const state = normalizeState({
    portfolios,
    closedTrades,
    settings: defaultSettings(),
    snapshots: [],
    selectedPortfolios: [],
  });

  return {
    state,
    summary: {
      source: 'flutter',
      portfolios: state.portfolios.length,
      holdings,
      trades: state.closedTrades.length,
      skipped: [...skipped],
    },
  };
}

/**
 * Yedek dosyasını biçimine göre çözer: kendi yedeğimiz (`state`) veya Flutter dışa aktarımı.
 * Tanınmayan dosya sessizce boş duruma dönmez — hata atar, mevcut veri korunur.
 */
export function parseBackup(text: string, resolve?: AssetResolver): ImportResult {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed)) throw new Error('Tanınmayan yedek biçimi.');

  if ('state' in parsed) {
    const state = normalizeState((parsed as { state: unknown }).state);
    return {
      state,
      summary: {
        source: 'pt',
        portfolios: state.portfolios.length,
        holdings: state.portfolios.reduce((sum, p) => sum + p.holdings.length, 0),
        trades: state.closedTrades.length,
        skipped: [],
      },
    };
  }

  if (Array.isArray(parsed.portfoyler) || Array.isArray(parsed.kapatilanIslemler)) {
    return parseFlutterBackup(parsed, resolve);
  }

  if (Array.isArray(parsed.portfolios)) {
    const state = normalizeState(parsed);
    return {
      state,
      summary: {
        source: 'pt',
        portfolios: state.portfolios.length,
        holdings: state.portfolios.reduce((sum, p) => sum + p.holdings.length, 0),
        trades: state.closedTrades.length,
        skipped: [],
      },
    };
  }

  throw new Error('Tanınmayan yedek biçimi.');
}
