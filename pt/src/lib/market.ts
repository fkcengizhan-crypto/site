import { CATEGORY_ORDER } from './math';
import type {
  Asset,
  Category,
  Fundamentals,
  MarketSnapshot,
  RawFund,
  RawMarket,
  RawStock,
  SectorSummary,
} from './types';

export const LIVE_URL =
  'https://raw.githubusercontent.com/fkcengizhan-crypto/piyasa_verileri/main/piyasa_verileri.json.gz';

const CACHE_KEY = 'pt.market.v1';
const TTL = 15 * 60 * 1000;
const FETCH_TIMEOUT = 12_000;

interface RawPayload {
  v?: number;
  updated?: string;
  stocks?: RawStock[];
  funds?: RawFund[];
  market?: RawMarket[];
}

interface CachedMarket {
  at: number;
  updated: string;
  payload: RawPayload;
}

let sectorsPromise: Promise<SectorSummary[]> | null = null;
let fundamentalsPromise: Promise<Record<string, Fundamentals>> | null = null;

export function decodeGzip(buffer: ArrayBuffer): Promise<string> {
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

const TR_FOLD: Record<string, string> = {
  ç: 'c',
  ğ: 'g',
  ı: 'i',
  ö: 'o',
  ş: 's',
  ü: 'u',
  â: 'a',
  î: 'i',
  û: 'u',
};

/** Türkçe arama için aksan/ı-İ duyarsız katlama. */
export function fold(value: string): string {
  return value
    .replace(/\u00a0/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[çğıöşüâîû]/g, (char) => TR_FOLD[char] ?? char)
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function cleanStocks(items: unknown): RawStock[] {
  if (!Array.isArray(items)) return [];
  const out: RawStock[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const k = typeof row.k === 'string' ? row.k.trim() : '';
    const p = num(row.p);
    if (!k || p == null || p <= 0) continue;
    out.push({
      k,
      p,
      n: typeof row.n === 'string' ? row.n : undefined,
      ch: num(row.ch),
    });
  }
  return out;
}

function cleanFunds(items: unknown): RawFund[] {
  if (!Array.isArray(items)) return [];
  const out: RawFund[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const k = typeof row.k === 'string' ? row.k.trim() : '';
    const p = num(row.p);
    if (!k || p == null || p <= 0) continue;
    out.push({
      k,
      p,
      n: typeof row.n === 'string' ? row.n : undefined,
      t: typeof row.t === 'string' ? row.t : undefined,
      ch: num(row.ch),
    });
  }
  return out;
}

function cleanMarket(items: unknown): RawMarket[] {
  if (!Array.isArray(items)) return [];
  const out: RawMarket[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const k = typeof row.k === 'string' ? row.k.trim() : '';
    const p = num(row.p);
    if (!k || p == null || p <= 0) continue;
    out.push({ k, p, ch: num(row.ch) });
  }
  return out;
}

export function parsePayload(
  payload: RawPayload,
  source: MarketSnapshot['source'],
  sectors: SectorSummary[] = [],
): MarketSnapshot {
  const stocks = cleanStocks(payload.stocks);
  const funds = cleanFunds(payload.funds);
  const market = cleanMarket(payload.market);
  if (stocks.length === 0 && funds.length === 0 && market.length === 0) {
    throw new Error('Veri dosyası boş.');
  }
  return {
    updated: typeof payload.updated === 'string' ? payload.updated : '',
    fetchedAt: Date.now(),
    source,
    stocks,
    funds,
    market,
    sectors,
  };
}

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export function loadSectors(): Promise<SectorSummary[]> {
  if (!sectorsPromise) {
    sectorsPromise = fetchJson<SectorSummary[]>(`${import.meta.env.BASE_URL}data/sectors.json`).catch(
      () => [],
    );
  }
  return sectorsPromise;
}

export function loadFundamentals(): Promise<Record<string, Fundamentals>> {
  if (!fundamentalsPromise) {
    fundamentalsPromise = fetchJson<Array<Record<string, unknown>>>(
      `${import.meta.env.BASE_URL}data/stocks.json`,
    )
      .then((rows) => {
        const map: Record<string, Fundamentals> = {};
        for (const row of rows) {
          const key = typeof row.k === 'string' ? row.k.toUpperCase() : '';
          if (!key) continue;
          map[key] = row as unknown as Fundamentals;
        }
        return map;
      })
      .catch(() => ({}));
  }
  return fundamentalsPromise;
}

function readCache(): CachedMarket | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedMarket;
    if (!parsed || typeof parsed.at !== 'number' || !parsed.payload) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(payload: RawPayload, updated: string): void {
  try {
    const text = JSON.stringify({ at: Date.now(), updated, payload } satisfies CachedMarket);
    if (text.length > 2_500_000) return;
    localStorage.setItem(CACHE_KEY, text);
  } catch {
    // Kota doluysa sessizce geç: canlı veri yine de kullanılır.
  }
}

export async function loadMarket(force = false): Promise<MarketSnapshot> {
  const sectors = await loadSectors();

  if (!force) {
    const cached = readCache();
    if (cached && Date.now() - cached.at < TTL) {
      try {
        return parsePayload(cached.payload, 'cache', sectors);
      } catch {
        // Bozuk önbellek: canlıya düş.
      }
    }
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
    let res: Response;
    try {
      res = await fetch(LIVE_URL, { signal: controller.signal, cache: 'no-store' });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await decodeGzip(await res.arrayBuffer());
    const payload = JSON.parse(text) as RawPayload;
    const snapshot = parsePayload(payload, 'live', sectors);
    writeCache(payload, snapshot.updated);
    return snapshot;
  } catch {
    const cached = readCache();
    if (cached) {
      try {
        return parsePayload(cached.payload, 'cache', sectors);
      } catch {
        // aşağıdaki gömülü veriye düş
      }
    }
    const bundled = await fetchJson<RawPayload>(`${import.meta.env.BASE_URL}data/snapshot.json`);
    return parsePayload(bundled, 'bundled', sectors);
  }
}

const USD_QUOTED = new Set(['BTCUSD', 'Ons Altın']);

export function categoryOfMarketKey(key: string): Category {
  switch (key) {
    case 'Dolar':
    case 'Euro':
      return 'fx';
    case 'BTCUSD':
      return 'crypto';
    case 'Tahvil':
      return 'bond';
    case 'BIST 100':
    case 'Brent Petrol':
      return 'other';
    default:
      return 'gold';
  }
}

const MARKET_LABEL: Record<string, string> = {
  'Gr Altın': 'Gram Altın',
  'Çey.Altın': 'Çeyrek Altın',
  'Ons Altın': 'Ons Altın (USD)',
};

export function buildAssets(
  snapshot: MarketSnapshot,
  fundamentals: Record<string, Fundamentals>,
): Asset[] {
  const assets: Asset[] = [];
  const usd = snapshot.market.find((m) => m.k === 'Dolar')?.p ?? 0;

  assets.push({
    id: 'cash:TL',
    symbol: 'TL',
    name: 'Türk Lirası',
    category: 'cash',
    price: 1,
    change: 0,
    quote: 'TL',
  });

  // Vadeli/vadesiz mevduat: fiyatı sabit 1 TL, getirisi elle maliyetle girilir.
  assets.push({
    id: 'cash:Deposit',
    symbol: 'MEVDUAT',
    name: 'Mevduat (TL)',
    category: 'deposit',
    price: 1,
    change: 0,
    quote: 'TL',
  });

  for (const row of snapshot.market) {
    const isUsd = USD_QUOTED.has(row.k);
    if (isUsd && usd <= 0) continue;
    assets.push({
      id: `market:${row.k}`,
      symbol: row.k,
      name: MARKET_LABEL[row.k] ?? row.k,
      category: categoryOfMarketKey(row.k),
      price: isUsd ? row.p * usd : row.p,
      change: row.ch ?? null,
      quote: isUsd ? 'USD' : 'TL',
      nativePrice: isUsd ? row.p : undefined,
    });
  }

  for (const row of snapshot.stocks) {
    const f = fundamentals[row.k.toUpperCase()];
    assets.push({
      id: `stock:${row.k}`,
      symbol: row.k,
      name: row.n ?? row.k,
      category: 'stock',
      price: row.p,
      change: row.ch ?? null,
      sector: f?.sec ?? null,
      sub: f?.sub ?? null,
      quote: 'TL',
      fundamentals: f,
    });
  }

  for (const row of snapshot.funds) {
    assets.push({
      id: `fund:${row.k}`,
      symbol: row.k,
      name: row.n ?? row.k,
      category: 'fund',
      price: row.p,
      change: row.ch ?? null,
      quote: 'TL',
      fundType: row.t ?? null,
    });
  }

  assets.sort((a, b) => {
    const c = CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category);
    return c !== 0 ? c : a.symbol.localeCompare(b.symbol, 'tr');
  });

  return assets;
}

export function searchAssets(
  assets: Asset[],
  query: string,
  category: Category | 'all' = 'all',
  limit = 200,
): Asset[] {
  const q = fold(query);
  const out: Asset[] = [];
  for (const asset of assets) {
    if (category !== 'all' && asset.category !== category) continue;
    if (q && !fold(asset.symbol).includes(q) && !fold(asset.name).includes(q)) continue;
    out.push(asset);
    if (out.length >= limit) break;
  }
  return out;
}
