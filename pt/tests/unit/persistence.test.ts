import { describe, expect, it } from 'vitest';
import {
  backupPayload,
  clearState,
  defaultState,
  loadState,
  normalizeState,
  parseBackup,
  recordSnapshot,
  saveState,
  STORAGE_KEY,
  tradesToCsv,
  type StorageLike,
} from '../../src/lib/persistence';
import type { ClosedTrade } from '../../src/lib/types';

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const trade: ClosedTrade = {
  id: 't1',
  assetId: 'stock:TEST',
  symbol: 'TEST',
  name: 'Test A.Ş.',
  category: 'stock',
  portfolioId: 'p1',
  portfolioName: 'Ana',
  qty: 10,
  buyPrice: 100,
  sellPrice: 120,
  buyDate: '2026-01-01',
  sellDate: '2026-02-01',
  taxRate: 0,
};

describe('durum normalizasyonu', () => {
  it('varsayılan durum geçerlidir', () => {
    const state = defaultState();
    expect(state.version).toBe(1);
    expect(state.portfolios).toEqual([]);
    expect(state.settings.currency).toBe('TL');
    expect(normalizeState(state)).toEqual(state);
  });

  it('bozuk portföy ve pozisyonları atar', () => {
    const state = normalizeState({
      portfolios: [
        {
          id: 'p1',
          name: 'Ana',
          createdAt: 1,
          holdings: [
            { id: 'h1', assetId: 'stock:A', qty: 5, cost: 10 },
            { id: 'h2', assetId: 'stock:B', qty: -1, cost: 10 },
            { id: 'h3', assetId: '', qty: 5, cost: 10 },
            { id: 'h4', assetId: 'stock:C', qty: 5, cost: Number.NaN },
          ],
        },
        { id: '', name: 'boş' },
        'çöp',
      ],
      closedTrades: [trade, { ...trade, id: 'bad', qty: 0 }],
      settings: { currency: 'GBP', lang: 'de', theme: 'neon', accent: 'pink', privacy: 'yes' },
      selectedPortfolio: 'missing',
    });
    expect(state.portfolios).toHaveLength(1);
    expect(state.portfolios[0].holdings).toHaveLength(1);
    expect(state.closedTrades).toHaveLength(1);
    expect(state.settings.currency).toBe('TL');
    expect(state.settings.lang).toBe('tr');
    expect(state.settings.theme).toBe('system');
    expect(state.settings.accent).toBe('emerald');
    expect(state.settings.privacy).toBe(false);
    expect(state.selectedPortfolio).toBe('_all');
  });

  it('yinelenen portföy kimliklerini yeniler', () => {
    const state = normalizeState({
      portfolios: [
        { id: 'dup', name: 'A', holdings: [] },
        { id: 'dup', name: 'B', holdings: [] },
      ],
    });
    expect(state.portfolios[0].id).not.toBe(state.portfolios[1].id);
  });

  it('seçili portföyü korur', () => {
    const state = normalizeState({
      portfolios: [{ id: 'p1', name: 'A', holdings: [] }],
      selectedPortfolio: 'p1',
    });
    expect(state.selectedPortfolio).toBe('p1');
  });

  it('nesne olmayan girdide hata verir', () => {
    expect(() => normalizeState(null)).toThrow();
    expect(() => normalizeState('metin')).toThrow();
  });
});

describe('depolama', () => {
  it('kaydedip geri yükler', () => {
    const storage = memoryStorage();
    const state = defaultState();
    state.portfolios.push({ id: 'p1', name: 'Ana', holdings: [], createdAt: 1 });
    expect(saveState(storage, state)).toBe(true);
    expect(storage.data.has(STORAGE_KEY)).toBe(true);
    expect(loadState(storage).portfolios).toHaveLength(1);
  });

  it('bozuk kayıtta varsayılana döner', () => {
    const storage = memoryStorage();
    storage.data.set(STORAGE_KEY, '{bozuk');
    expect(loadState(storage).portfolios).toEqual([]);
  });

  it('depolama yoksa varsayılan döner', () => {
    expect(loadState(null).portfolios).toEqual([]);
    expect(saveState(null, defaultState())).toBe(false);
  });

  it('temizleme anahtarı siler', () => {
    const storage = memoryStorage();
    storage.data.set(STORAGE_KEY, '{}');
    clearState(storage);
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
  });
});

describe('yedekleme', () => {
  it('yedek yükü uygulama imzası taşır', () => {
    const payload = backupPayload(defaultState(), new Date('2026-11-29T10:00:00Z'));
    expect(payload.app).toBe('pt');
    expect(payload.version).toBe(1);
    expect(payload.exportedAt).toBe('2026-11-29T10:00:00.000Z');
  });

  it('yedekten geri yükler', () => {
    const state = defaultState();
    state.closedTrades.push(trade);
    const text = JSON.stringify(backupPayload(state));
    expect(parseBackup(text).closedTrades).toHaveLength(1);
  });

  it('sarmalanmamış durumu da okur', () => {
    const text = JSON.stringify({ ...defaultState(), closedTrades: [trade] });
    expect(parseBackup(text).closedTrades).toHaveLength(1);
  });
});

describe('anlık görüntüler', () => {
  it('aynı günü tek kayda indirir', () => {
    const first = recordSnapshot([], 1000, '2026-11-28');
    const second = recordSnapshot(first, 1200, '2026-11-28');
    expect(second).toHaveLength(1);
    expect(second[0].v).toBe(1200);
  });

  it('tarihe göre sıralar ve 400 kayıtla sınırlar', () => {
    let snapshots = recordSnapshot([], 1, '2026-01-02');
    snapshots = recordSnapshot(snapshots, 2, '2026-01-01');
    expect(snapshots.map((s) => s.d)).toEqual(['2026-01-01', '2026-01-02']);
    for (let i = 0; i < 410; i++) {
      const day = new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10);
      snapshots = recordSnapshot(snapshots, i, day);
    }
    expect(snapshots).toHaveLength(400);
  });

  it('geçersiz değeri yok sayar', () => {
    expect(recordSnapshot([], Number.NaN, '2026-01-01')).toEqual([]);
    expect(recordSnapshot([], -5, '2026-01-01')).toEqual([]);
  });
});

describe('CSV', () => {
  it('başlık ve satır üretir', () => {
    const csv = tradesToCsv([trade]);
    const lines = csv.split('\r\n');
    expect(lines[0]).toContain('Sembol');
    expect(lines[1]).toContain('TEST');
    expect(lines[1]).toContain('200,00');
  });

  it('noktalı virgül ve tırnağı kaçırır', () => {
    const csv = tradesToCsv([{ ...trade, name: 'A; "B"' }]);
    expect(csv).toContain('"A; ""B"""');
  });
});
