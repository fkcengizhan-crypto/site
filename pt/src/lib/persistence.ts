import type {
  Accent,
  AppState,
  Category,
  ClosedTrade,
  Currency,
  Holding,
  Lang,
  Portfolio,
  Settings,
  ThemeMode,
  ValueSnapshot,
} from './types';
import { taxRateFor } from './math';

export const STORAGE_KEY = 'pt.state.v1';
export const APP_ID = 'pt';
export const APP_VERSION = 1;

const CATEGORIES: Category[] = [
  'cash',
  'deposit',
  'fx',
  'gold',
  'crypto',
  'stock',
  'fund',
  'bond',
  'other',
];
const CURRENCIES: Currency[] = ['TL', 'USD', 'EUR'];
const LANGS: Lang[] = ['tr', 'en'];
const THEMES: ThemeMode[] = ['system', 'light', 'dark'];
const ACCENTS: Accent[] = ['emerald', 'navy', 'violet', 'amber'];

export function defaultSettings(): Settings {
  return {
    currency: 'TL',
    lang: 'tr',
    theme: 'light',
    accent: 'emerald',
    privacy: false,
  };
}

export function defaultState(): AppState {
  return {
    version: 1,
    portfolios: [],
    closedTrades: [],
    settings: defaultSettings(),
    snapshots: [],
    selectedPortfolios: [],
    watchlist: [],
  };
}

export function uid(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function cleanHolding(raw: unknown): Holding | null {
  if (!isRecord(raw)) return null;
  const assetId = str(raw.assetId).trim();
  const qty = num(raw.qty);
  const cost = num(raw.cost);
  if (!assetId || qty == null || qty <= 0 || cost == null || cost < 0) return null;
  const holding: Holding = {
    id: str(raw.id) || uid('h'),
    assetId,
    qty,
    cost,
  };
  const date = str(raw.date);
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) holding.date = date;
  const note = str(raw.note);
  if (note) holding.note = note.slice(0, 500);
  return holding;
}

function cleanPortfolio(raw: unknown): Portfolio | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id).trim();
  if (!id) return null;
  const holdings = Array.isArray(raw.holdings)
    ? raw.holdings.map(cleanHolding).filter((h): h is Holding => h != null)
    : [];
  return {
    id,
    name: (str(raw.name).trim() || 'Portföy').slice(0, 80),
    holdings,
    createdAt: num(raw.createdAt) ?? Date.now(),
    includeInTotal: raw.includeInTotal !== false,
  };
}

function cleanTrade(raw: unknown): ClosedTrade | null {
  if (!isRecord(raw)) return null;
  const assetId = str(raw.assetId).trim();
  const symbol = str(raw.symbol).trim();
  const qty = num(raw.qty);
  const buyPrice = num(raw.buyPrice);
  const sellPrice = num(raw.sellPrice);
  if (!assetId || !symbol || qty == null || qty <= 0) return null;
  if (buyPrice == null || buyPrice < 0 || sellPrice == null || sellPrice < 0) return null;
  const buyDate = str(raw.buyDate);
  const sellDate = str(raw.sellDate);
  return {
    id: str(raw.id) || uid('t'),
    assetId,
    symbol,
    name: str(raw.name, symbol).slice(0, 160),
    category: pick(raw.category, CATEGORIES, 'other'),
    portfolioId: str(raw.portfolioId, '_all'),
    portfolioName: str(raw.portfolioName, 'Portföy'),
    qty,
    buyPrice,
    sellPrice,
    buyDate: /^\d{4}-\d{2}-\d{2}$/.test(buyDate) ? buyDate : '',
    sellDate: /^\d{4}-\d{2}-\d{2}$/.test(sellDate) ? sellDate : '',
    taxRate: num(raw.taxRate) ?? 0,
    fundType: typeof raw.fundType === 'string' ? raw.fundType : null,
  };
}

function cleanSnapshot(raw: unknown): ValueSnapshot | null {
  if (!isRecord(raw)) return null;
  const d = str(raw.d);
  const v = num(raw.v);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || v == null || v < 0) return null;
  return { d, v };
}

/**
 * Dışarıdan gelen (localStorage, JSON yedeği) her durumu doğrular.
 * Geçersiz kayıtlar sessizce atılır; bozuk dosya tüm uygulamayı düşürmez.
 */
export function normalizeState(input: unknown): AppState {
  if (!isRecord(input)) throw new Error('Geçersiz durum: nesne bekleniyordu.');
  const base = defaultState();
  const portfolios = Array.isArray(input.portfolios)
    ? input.portfolios.map(cleanPortfolio).filter((p): p is Portfolio => p != null)
    : [];
  const ids = new Set<string>();
  for (const portfolio of portfolios) {
    if (ids.has(portfolio.id)) portfolio.id = uid('p');
    ids.add(portfolio.id);
  }
  const closedTrades = Array.isArray(input.closedTrades)
    ? input.closedTrades.map(cleanTrade).filter((t): t is ClosedTrade => t != null)
    : [];
  const snapshots = Array.isArray(input.snapshots)
    ? input.snapshots
        .map(cleanSnapshot)
        .filter((s): s is ValueSnapshot => s != null)
        .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
    : [];
  const rawSettings = isRecord(input.settings) ? input.settings : {};
  const settings: Settings = {
    currency: pick(rawSettings.currency, CURRENCIES, base.settings.currency),
    lang: pick(rawSettings.lang, LANGS, base.settings.lang),
    theme: pick(rawSettings.theme, THEMES, base.settings.theme),
    accent: pick(rawSettings.accent, ACCENTS, base.settings.accent),
    privacy: rawSettings.privacy === true,
  };
  // Eski yedekler tek `selectedPortfolio` tutar; ikisi de kabul edilir.
  const rawSelected = Array.isArray(input.selectedPortfolios)
    ? input.selectedPortfolios.filter((value): value is string => typeof value === 'string')
    : typeof input.selectedPortfolio === 'string'
      ? [input.selectedPortfolio]
      : [];
  const selected = [...new Set(rawSelected)].filter((id) => id === '_all' || ids.has(id));
  const selectedPortfolios = selected.includes('_all') ? [] : selected;
  const watchlist = Array.isArray(input.watchlist)
    ? [...new Set(input.watchlist.filter((id): id is string => typeof id === 'string' && id.length > 0))].slice(0, 1000)
    : [];
  return {
    version: 1,
    portfolios,
    closedTrades,
    settings,
    snapshots: snapshots.slice(-400),
    selectedPortfolios,
    watchlist,
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function loadState(storage: StorageLike | null): AppState {
  if (!storage) return defaultState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

export function saveState(storage: StorageLike | null, state: AppState): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearState(storage: StorageLike | null): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // depolama kapalıysa yapacak bir şey yok
  }
}

export interface BackupFile {
  app: typeof APP_ID;
  version: number;
  exportedAt: string;
  state: AppState;
}

export function backupPayload(state: AppState, now = new Date()): BackupFile {
  return {
    app: APP_ID,
    version: APP_VERSION,
    exportedAt: now.toISOString(),
    state: normalizeState(state),
  };
}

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
  mevduat: 'deposit',
  diger: 'other',
  'diğer': 'other',
};

const CATEGORY_PREFIX: Record<Category, string> = {
  stock: 'stock',
  fund: 'fund',
  cash: 'cash',
  deposit: 'deposit',
  fx: 'market',
  gold: 'market',
  crypto: 'market',
  bond: 'market',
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
export function parseFlutterBackup(input: Record<string, unknown>, resolve?: AssetResolver): ImportResult {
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
      taxRate: taxRateFor(/^\d{4}-\d{2}-\d{2}$/.test(buyDate) ? buyDate : null, resolved?.name ?? symbol),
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

/** Aynı gün için tek anlık görüntü; son 400 gün tutulur. */
export function recordSnapshot(
  snapshots: ValueSnapshot[],
  value: number,
  day: string,
): ValueSnapshot[] {
  if (!Number.isFinite(value) || value < 0) return snapshots;
  const next = snapshots.filter((s) => s.d !== day);
  next.push({ d: day, v: Math.round(value * 100) / 100 });
  next.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  return next.slice(-400);
}

export function newPortfolio(name: string): Portfolio {
  return {
    id: uid('p'),
    name: name.trim() || 'Portföy',
    holdings: [],
    createdAt: Date.now(),
    includeInTotal: true,
  };
}

export function csvEscape(value: string | number): string {
  const text = String(value);
  return /[",;\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function tradesToCsv(trades: ClosedTrade[]): string {
  const head = [
    'Sembol',
    'Ad',
    'Kategori',
    'Portföy',
    'Adet',
    'Alış',
    'Satış',
    'Alış Tarihi',
    'Satış Tarihi',
    'Stopaj %',
    'Brüt K/Z',
    'Net K/Z',
  ];
  const rows = trades.map((t) => {
    const gross = (t.sellPrice - t.buyPrice) * t.qty;
    const net = gross > 0 ? gross * (1 - t.taxRate) : gross;
    return [
      t.symbol,
      t.name,
      t.category,
      t.portfolioName,
      t.qty,
      t.buyPrice,
      t.sellPrice,
      t.buyDate,
      t.sellDate,
      (t.taxRate * 100).toFixed(2).replace('.', ','),
      gross.toFixed(2).replace('.', ','),
      net.toFixed(2).replace('.', ','),
    ];
  });
  return [head, ...rows].map((row) => row.map(csvEscape).join(';')).join('\r\n');
}
