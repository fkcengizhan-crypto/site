import { describe, expect, it } from 'vitest';
import {
  clearState,
  defaultState,
  loadState,
  normalizeState,
  recordSnapshot,
  saveState,
  STORAGE_KEY,
  type StorageLike,
} from '../../src/data/data_store';
import { backupPayload, tradesToCsv } from '../../src/data/backup';
import { parseBackup } from '../../src/data/portfolio_import';
import type { ClosedTrade } from '../../src/models';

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
    expect(state.settings.theme).toBe('light');
    expect(state.settings.accent).toBe('emerald');
    expect(state.settings.privacy).toBe(false);
    expect(state.selectedPortfolios).toEqual([]);
  });

  it('varsayılan tema açık', () => {
    expect(defaultState().settings.theme).toBe('light');
  });

  it('portföylerin toplama dahil bayrağını korur', () => {
    const state = normalizeState({
      portfolios: [
        { id: 'p1', name: 'A', holdings: [] },
        { id: 'p2', name: 'B', holdings: [], includeInTotal: false },
      ],
    });
    expect(state.portfolios[0].includeInTotal).toBe(true);
    expect(state.portfolios[1].includeInTotal).toBe(false);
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

  it('eski tek seçimli yedeği çoklu seçime taşır', () => {
    const state = normalizeState({
      portfolios: [{ id: 'p1', name: 'A', holdings: [] }],
      selectedPortfolio: 'p1',
    });
    expect(state.selectedPortfolios).toEqual(['p1']);
  });

  it('çoklu portföy seçimini korur ve bilinmeyenleri atar', () => {
    const state = normalizeState({
      portfolios: [
        { id: 'p1', name: 'A', holdings: [] },
        { id: 'p2', name: 'B', holdings: [] },
      ],
      selectedPortfolios: ['p1', 'p2', 'yok'],
    });
    expect(state.selectedPortfolios).toEqual(['p1', 'p2']);
  });

  it('tüm portföyler seçimini boş diziye indirger', () => {
    const state = normalizeState({
      portfolios: [{ id: 'p1', name: 'A', holdings: [] }],
      selectedPortfolios: ['_all', 'p1'],
    });
    expect(state.selectedPortfolios).toEqual([]);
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
    state.portfolios.push({ id: 'p1', name: 'Ana', holdings: [], createdAt: 1, includeInTotal: true });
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
    expect(parseBackup(text).state.closedTrades).toHaveLength(1);
  });

  it('sarmalanmamış durumu da okur', () => {
    const text = JSON.stringify({ ...defaultState(), closedTrades: [trade] });
    expect(parseBackup(text).state.closedTrades).toHaveLength(1);
  });

  it('tanınmayan dosyayı sessizce boş duruma çevirmez', () => {
    expect(() => parseBackup('{"foo":1}')).toThrow(/Tanınmayan/);
  });
});

describe('Flutter yedeği', () => {
  const flutter = {
    portfoyler: [
      {
        id: 'p-fl-1',
        ad: 'GÜN PARASI',
        olusturmaTarihi: '2026-11-29T10:34:55.720959',
        yatirimlar: [
          {
            id: 'h-1',
            kod: 'OPTLR.F',
            tip: 'fon',
            adet: 1477,
            alisFiyati: 67.66,
            alisTarihi: '2026-10-15',
          },
          {
            id: 'h-2',
            kod: 'YOK123',
            tip: 'fon',
            adet: 5,
            alisFiyati: 1,
            alisTarihi: '2026-10-15',
          },
        ],
      },
      {
        id: 'p-fl-2',
        ad: 'FON İBRAHİM',
        olusturmaTarihi: '2026-11-29T10:34:55.720959',
        yatirimlar: [
          { id: 'h-3', kod: 'FIL', tip: 'fon', adet: 1595, alisFiyati: 0.99, alisTarihi: '2024-01-01' },
        ],
      },
    ],
    kapatilanIslemler: [
      {
        id: 't-fl-1',
        kod: 'FIL',
        tip: 'fon',
        adet: 1595,
        alisFiyati: 0.9954973333333333,
        satisFiyati: 1.1085909999999999,
        alisTarihi: '2024-01-01',
        satisTarihi: '2024-01-01',
        portfoyAdi: 'FON İBRAHİM',
        karZarar: 180.38,
        karZararOrani: 11.36,
      },
    ],
  };

  const resolve = (category: string, code: string) => {
    if (category !== 'fund') return null;
    if (code === 'FIL') return { id: 'fund:FIL', name: 'Fiba Portföy Para Piyasası Fonu' };
    if (code === 'OPTLR.F') return { id: 'fund:OPTLR.F', name: 'BIST TLREF Endeksi Fonu' };
    return null;
  };

  it('portföyleri, pozisyonları ve işlemleri aktarır', () => {
    const result = parseBackup(JSON.stringify(flutter), resolve);
    expect(result.summary.source).toBe('flutter');
    expect(result.summary.portfolios).toBe(2);
    expect(result.summary.holdings).toBe(2);
    expect(result.summary.trades).toBe(1);
    expect(result.summary.skipped).toEqual(['YOK123']);

    const [first, second] = result.state.portfolios;
    expect(first.name).toBe('GÜN PARASI');
    expect(first.id).toBe('fl_p-fl-1');
    expect(first.holdings[0]).toMatchObject({
      assetId: 'fund:OPTLR.F',
      qty: 1477,
      cost: 67.66,
      date: '2026-10-15',
    });
    expect(second.holdings[0].assetId).toBe('fund:FIL');

    const trade = result.state.closedTrades[0];
    expect(trade).toMatchObject({
      symbol: 'FIL',
      category: 'fund',
      portfolioName: 'FON İBRAHİM',
      portfolioId: 'fl_p-fl-2',
      qty: 1595,
      buyPrice: 0.9954973333333333,
      sellPrice: 1.1085909999999999,
      buyDate: '2024-01-01',
    });
  });

  it('fiyat listesinde olmayan işlem kodunu yine de aktarır', () => {
    const payload = {
      ...flutter,
      kapatilanIslemler: [{ ...flutter.kapatilanIslemler[0], id: 't-fl-2', kod: 'YOK999' }],
    };
    const result = parseBackup(JSON.stringify(payload), resolve);
    expect(result.state.closedTrades).toHaveLength(1);
    expect(result.state.closedTrades[0].assetId).toBe('fund:YOK999');
    expect(result.summary.skipped).toEqual(['YOK123']);
  });

  it('fon tipini ve tarihi vergi oranına çevirir', () => {
    const result = parseBackup(JSON.stringify(flutter), resolve);
    expect(result.state.closedTrades[0].taxRate).toBe(0);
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
