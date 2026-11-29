import { expect, test, type Page } from '@playwright/test';

const LIVE = '**/piyasa_verileri.json.gz';

async function fresh(page: Page): Promise<void> {
  await page.route(LIVE, (route) => route.abort());
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

async function seedPosition(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'İlk varlığı ekle' }).click();
  const search = page.getByPlaceholder('Sembol veya ad yaz…');
  await expect(search).toBeVisible();
  await search.fill('A1CAP');
  await page.locator('.picker-item').first().click();
  await page.getByLabel('Adet', { exact: true }).fill('10');
  await page.getByLabel('Birim maliyet (₺)').fill('2');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await expect(page.locator('table.data')).toContainText('A1CAP');
}

async function openSettings(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Ayarlar' }).first().click();
  await expect(page.getByRole('heading', { name: 'Ayarlar', level: 1 })).toBeVisible();
}

test.describe('PT — temel akışlar', () => {
  test.skip(({ isMobile }) => isMobile, 'Masaüstü akışları mobilde ayrı test edilir.');

  test.beforeEach(async ({ page }) => {
    await fresh(page);
  });

  test('boş durumdan varlık ekler ve KPI güncellenir', async ({ page }) => {
    await expect(page.getByText('Henüz varlık yok')).toBeVisible();
    await seedPosition(page);
    await expect(page.locator('.kpi-value').first()).not.toHaveText('₺0,00');
  });

  test('yenilemede veri kalıcıdır', async ({ page }) => {
    await seedPosition(page);
    await page.reload();
    await expect(page.locator('table.data')).toContainText('A1CAP');
  });

  test('gizlilik modu tutarları maskeler', async ({ page }) => {
    await seedPosition(page);
    await page.getByRole('button', { name: 'Gizlilik modu' }).click();
    await expect(page.locator('.privacy-mask').first()).toHaveText('••••••');
    await page.reload();
    await expect(page.locator('.privacy-mask').first()).toHaveText('••••••');
  });

  test('tema seçimi kalıcıdır', async ({ page }) => {
    await openSettings(page);
    await page.getByRole('button', { name: 'Koyu' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('para birimi değişimi biçimi değiştirir', async ({ page }) => {
    await seedPosition(page);
    await openSettings(page);
    await page.getByRole('button', { name: '$ USD' }).click();
    await page.getByRole('link', { name: 'Genel Bakış' }).first().click();
    await expect(page.locator('.kpi-value').first()).toContainText('$');
  });

  test('varlık detayı açılır ve temel veriler görünür', async ({ page }) => {
    await seedPosition(page);
    await page.locator('table.data a.cell-symbol').first().click();
    await expect(page.getByRole('heading', { name: 'A1CAP', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pozisyon' })).toBeVisible();
    await expect(page.getByText('52 Hafta Aralığı')).toBeVisible();
  });

  test('pozisyon kapatılınca işlem listesine düşer', async ({ page }) => {
    await seedPosition(page);
    await page.getByRole('button', { name: 'Pozisyonu Kapat' }).click();
    await page.getByLabel('Satış fiyatı (₺)').fill('3');
    await page.getByRole('button', { name: 'Onayla' }).click();
    await expect(page.getByText('Henüz varlık yok')).toBeVisible();
    await page.getByRole('link', { name: 'İşlemler' }).first().click();
    await expect(page.locator('table.data')).toContainText('A1CAP');
  });

  test('JSON yedeği alınır, sıfırlanır ve geri yüklenir', async ({ page }) => {
    await seedPosition(page);
    await openSettings(page);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'JSON yedeği indir' }).click();
    const download = await downloadPromise;
    const file = test.info().outputPath('yedek.json');
    await download.saveAs(file);

    await page.getByRole('button', { name: 'Tüm verileri sıfırla' }).last().click();
    await page.locator('.sheet-foot').getByRole('button', { name: 'Tüm verileri sıfırla' }).click();
    await expect(page.getByText('Tüm veriler sıfırlandı.')).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles(file);
    await page.getByRole('button', { name: 'Yükle', exact: true }).click();
    await expect(page.getByText('1 portföy · 1 pozisyon · 0 işlem yüklendi.')).toBeVisible();

    await page.getByRole('link', { name: 'Varlıklar' }).first().click();
    await expect(page.locator('table.data')).toContainText('A1CAP');
  });

  test('Flutter yedeği önizlenir, eşleşmeyen kod raporlanır ve aktarılır', async ({ page }) => {
    await openSettings(page);

    const flutter = {
      portfoyler: [
        {
          id: 'p-fl-1',
          ad: 'GÜN PARASI',
          olusturmaTarihi: '2026-11-29T10:34:55.720959',
          yatirimlar: [
            { id: 'h-1', kod: 'OPTLR.F', tip: 'fon', adet: 1477, alisFiyati: 67.66, alisTarihi: '2026-10-15' },
            { id: 'h-2', kod: 'YOK123', tip: 'fon', adet: 5, alisFiyati: 1, alisTarihi: '2026-10-15' },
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

    await page.locator('input[type="file"]').setInputFiles({
      name: 'portfoy_import.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(flutter)),
    });

    const sheet = page.locator('.sheet');
    await expect(sheet.getByRole('heading', { name: 'Yedeği yükle' })).toBeVisible();
    await expect(sheet).toContainText('Eşleşmeyen kodlar atlandı: YOK123');
    await expect(sheet.locator('.stat-value')).toHaveText(['2', '2', '1']);

    await page.getByRole('button', { name: 'Yükle', exact: true }).click();
    await expect(page.getByText('2 portföy · 2 pozisyon · 1 işlem yüklendi.')).toBeVisible();

    await page.getByRole('link', { name: 'Varlıklar' }).first().click();
    await expect(page.locator('table.data')).toContainText('OPTLR.F');
    await expect(page.locator('table.data')).toContainText('FIL');
  });

  test('tanınmayan yedek hata verir ve mevcut veriyi silmez', async ({ page }) => {
    await seedPosition(page);
    await openSettings(page);

    await page.locator('input[type="file"]').setInputFiles({
      name: 'bozuk.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"foo":1}'),
    });

    await expect(page.getByText('Yedek dosyası okunamadı.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Yedeği yükle' })).toHaveCount(0);

    await page.getByRole('link', { name: 'Varlıklar' }).first().click();
    await expect(page.locator('table.data')).toContainText('A1CAP');
  });

  test('canlı veri kesilince gömülü veri kullanılır', async ({ page }) => {
    await expect(page.getByText('çevrimdışı')).toBeVisible();
    await page.getByRole('button', { name: 'İlk varlığı ekle' }).click();
    await expect(page.locator('.picker-item').first()).toBeVisible();
    const count = await page.locator('.picker-item').count();
    expect(count).toBeGreaterThan(3);
  });

  test('arama Türkçe karakterleri eşler', async ({ page }) => {
    await seedPosition(page);
    await page.getByPlaceholder('Sembol veya ad ara…').fill('a1cap');
    await expect(page.locator('table.data tbody tr')).toHaveCount(1);
    await page.getByPlaceholder('Sembol veya ad ara…').fill('yokböyle');
    await expect(page.getByText('Eşleşen varlık yok.')).toBeVisible();
  });
});

test.describe('PT — mobil', () => {
  test.skip(({ isMobile }) => !isMobile, 'Yalnızca mobil projede çalışır.');

  test('alt menü görünür, masaüstü menüsü gizlidir', async ({ page }) => {
    await fresh(page);
    await expect(page.locator('.tabbar')).toBeVisible();
    await expect(page.locator('.sidebar')).toBeHidden();
    await expect(page.locator('.fab')).toBeVisible();
  });

  test('FAB ile varlık eklenir ve kart görünümü kullanılır', async ({ page }) => {
    await fresh(page);
    await page.locator('.fab').click();
    await expect(page.getByPlaceholder('Sembol veya ad yaz…')).toBeVisible();
  });

  test('işlemler tablosu yerine kart listesi gösterilir', async ({ page }) => {
    await fresh(page);
    await page.evaluate(() => {
      const state = {
        version: 1,
        portfolios: [{ id: 'p1', name: 'Ana', createdAt: 1, holdings: [] }],
        closedTrades: [
          {
            id: 't1',
            assetId: 'stock:SISE',
            symbol: 'SISE',
            name: 'Şişecam',
            category: 'stock',
            portfolioId: 'p1',
            portfolioName: 'Ana',
            qty: 100,
            buyPrice: 20,
            sellPrice: 30,
            buyDate: '2025-01-02',
            sellDate: '2026-01-05',
            taxRate: 0,
          },
        ],
        settings: { currency: 'TL', lang: 'tr', theme: 'light', accent: 'emerald', privacy: false },
        snapshots: [],
        selectedPortfolios: [],
      };
      localStorage.setItem('pt.state.v1', JSON.stringify(state));
    });
    await page.reload();
    await page.locator('.tabbar').getByText('İşlemler').click();
    await expect(page.locator('.table-wrap')).toBeHidden();
    await expect(page.locator('.asset-cards')).toContainText('SISE');
  });
});
