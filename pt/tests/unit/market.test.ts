import { describe, expect, it } from 'vitest';
import { buildAssets, decodeGzip, fold, parsePayload, searchAssets } from '../../src/data/market_repository';
import type { Fundamentals, MarketSnapshot } from '../../src/models';

const marketRows = [
  { k: 'BIST 100', p: 10000, ch: 1 },
  { k: 'Dolar', p: 50, ch: 0.5 },
  { k: 'Euro', p: 55, ch: -0.2 },
  { k: 'BTCUSD', p: 2, ch: 3 },
  { k: 'Tahvil', p: 30, ch: 0.1 },
  { k: 'Gr Altın', p: 3000, ch: 0.4 },
  { k: 'Ons Altın', p: 100, ch: -0.3 },
];

const fundamentals: Record<string, Fundamentals> = {
  TEST: { sec: 'Teknoloji', sub: 'Yazılım', fk: 12.5 },
};

function snapshot(): MarketSnapshot {
  return parsePayload(
    {
      updated: '29.11.2026 10:00',
      stocks: [
        { k: 'TEST', p: 120, ch: 2.5, n: 'Test A.Ş.' },
        { k: 'BOZUK', p: 0, ch: 1 },
        { k: '', p: 5 },
      ],
      funds: [{ k: 'AAA', p: 2, n: 'Test Fonu', t: 'Değişken Fon', ch: 0.1 }],
      market: marketRows,
    },
    'live',
  );
}

describe('gzip çözme', () => {
  it('sıkıştırılmış JSON metnini geri okur', async () => {
    const text = JSON.stringify({ v: 1, updated: 'x', stocks: [], funds: [], market: [] });
    const compressed = new Blob([new TextEncoder().encode(text)])
      .stream()
      .pipeThrough(new CompressionStream('gzip'));
    const buffer = await new Response(compressed).arrayBuffer();
    await expect(decodeGzip(buffer)).resolves.toBe(text);
  });
});

describe('veri temizleme', () => {
  it('geçersiz satırları atar', () => {
    const snap = snapshot();
    expect(snap.stocks).toHaveLength(1);
    expect(snap.funds).toHaveLength(1);
    expect(snap.updated).toBe('29.11.2026 10:00');
    expect(snap.source).toBe('live');
  });

  it('tamamen boş veride hata verir', () => {
    expect(() => parsePayload({ stocks: [], funds: [], market: [] }, 'live')).toThrow();
  });
});

describe('varlık üretimi', () => {
  it('piyasa, hisse ve fonları birleştirir', () => {
    const assets = buildAssets(snapshot(), fundamentals);
    const ids = assets.map((a) => a.id);
    expect(ids).toContain('cash:TL');
    expect(ids).toContain('stock:TEST');
    expect(ids).toContain('fund:AAA');
    expect(ids).toContain('market:Dolar');
    expect(ids).toContain('market:BTCUSD');
    expect(assets.find((a) => a.id === 'stock:TEST')?.sector).toBe('Teknoloji');
  });

  it('dolar kotasyonlu varlıkları TL’ye çevirir', () => {
    const assets = buildAssets(snapshot(), fundamentals);
    const btc = assets.find((a) => a.id === 'market:BTCUSD');
    expect(btc?.price).toBe(100);
    expect(btc?.nativePrice).toBe(2);
    expect(btc?.quote).toBe('USD');
    const ons = assets.find((a) => a.id === 'market:Ons Altın');
    expect(ons?.price).toBe(5000);
    const gram = assets.find((a) => a.id === 'market:Gr Altın');
    expect(gram?.price).toBe(3000);
  });

  it('kategorileri doğru atar', () => {
    const assets = buildAssets(snapshot(), fundamentals);
    const byId = new Map(assets.map((a) => [a.id, a]));
    expect(byId.get('market:Dolar')?.category).toBe('fx');
    expect(byId.get('market:BTCUSD')?.category).toBe('crypto');
    expect(byId.get('market:Tahvil')?.category).toBe('bond');
    expect(byId.get('market:Gr Altın')?.category).toBe('gold');
    expect(byId.get('market:BIST 100')?.category).toBe('other');
    expect(byId.get('cash:TL')?.category).toBe('cash');
  });
});

describe('arama', () => {
  it('Türkçe karakterleri katlar', () => {
    expect(fold('Şişe Cam')).toBe('sise cam');
    expect(fold('İŞ BANKASI')).toBe('is bankasi');
    expect(fold('Ağaoğlu')).toBe('agaoglu');
  });

  it('sembol ve ada göre arar', () => {
    const assets = buildAssets(snapshot(), fundamentals);
    expect(searchAssets(assets, 'test').map((a) => a.id)).toContain('stock:TEST');
    expect(searchAssets(assets, 'test aş').map((a) => a.id)).toContain('stock:TEST');
    expect(searchAssets(assets, 'yok').length).toBe(0);
  });

  it('kategori filtresi uygular', () => {
    const assets = buildAssets(snapshot(), fundamentals);
    const funds = searchAssets(assets, '', 'fund');
    expect(funds.length).toBeGreaterThan(0);
    expect(funds.every((a) => a.category === 'fund')).toBe(true);
  });

  it('limit uygular', () => {
    const assets = buildAssets(snapshot(), fundamentals);
    expect(searchAssets(assets, '', 'all', 2)).toHaveLength(2);
  });
});
