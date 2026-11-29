# PT — Portföy Takip (Web)

BIST hisseleri, yatırım fonları, döviz, altın ve kripto varlıklarını tek ekranda takip eden,
tamamen tarayıcıda çalışan bir portföy uygulaması. Sunucu yok, hesap yok, veri tarayıcıdan çıkmaz.

> Flutter masaüstü/mobil sürümünün web karşılığı. Arayüz kuralları depo kökündeki
> `arayüzz.md` dosyasından gelir.

## Ne var

- **Genel Bakış** — toplam değer, kâr/zarar, günlük değişim, varlık dağılımı, en çok hareket edenler,
  portföy değeri grafiği (günlük anlık görüntülerden).
- **Varlıklar** — arama (Türkçe karakter duyarsız), kategori filtreleri, sıralanabilir tablo,
  mobilde kart görünümü, portföy seçimi/oluşturma, düzenleme, kapatma, silme.
- **İşlemler** — kapanan pozisyonlar, net kâr, kazanma oranı, kümülatif net K/Z grafiği,
  dönem filtresi, CSV dışa aktarma.
- **Varlık detayı** — fiyat, günlük değişim, 52 hafta aralığı, getiri tablosu, temel rasyolar,
  pozisyon kırılımı, geçmiş işlemler.
- **Ayarlar** — tema (sistem/açık/koyu), vurgu rengi, para birimi (₺/$/€), dil (TR/EN),
  gizlilik modu, JSON yedek al/geri yükle, CSV, sıfırlama.
- **PWA** — kurulabilir, çevrimdışı kabuk, gömülü veri yedeği.

## Veri

| Kaynak | Adres | Kullanım |
| --- | --- | --- |
| Canlı fiyatlar | `piyasa_verileri.json.gz` | 15 dakika önbellekle, gzip açılarak |
| Yedek fiyatlar | `public/data/snapshot.json` | Ağ yoksa / CORS hatasında |
| Temel veriler | `public/data/stocks.json` | F/K, PD/DD, ROE, 52 hafta aralığı |

Canlı veri `raw.githubusercontent.com` üzerinden çekilir (CORS açık). Yedek dosyayı tazelemek için:

```bash
npm run snapshot
```

## Geliştirme

```bash
npm install
npm run dev        # http://localhost:5173
```

| Komut | Ne yapar |
| --- | --- |
| `npm run check` | `svelte-check` — tip ve şablon denetimi |
| `npm run test` | Vitest birim testleri (58 test) |
| `npm run test:e2e` | Playwright uçtan uca testler (kurulu Chrome ile) |
| `npm run build` | `dist/` üretir |
| `npm run preview` | Derlenmiş çıktıyı 4173'te sunar |

Uçtan uca testler `channel: 'chrome'` kullanır; ayrı tarayıcı indirmez. İlk çalıştırmada
`npx playwright install` **gerekmez**.

## Yayın

GitHub Pages'e `main` dalına yapılan her `pt/**` değişikliğinde otomatik dağıtılır:

1. `npm ci` → `check` → `test` → `build` (`VITE_BASE=/site/`)
2. `pt/dist` artefaktı Pages'e yüklenir.

Adres: <https://fkcengizhan-crypto.github.io/site/>

Depo ayarlarında **Settings → Pages → Source: GitHub Actions** seçili olmalı.

## Teknik notlar

- **Svelte 5 runes** (`$state`, `$derived`, `$props`) + TypeScript + Vite 8.
- **Hash yönlendirme** (`#/assets`, `#/asset/stock%3AA1CAP`) — statik sunucuda 404 yok.
- **Durum** `localStorage` içinde `pt.state.v1` anahtarında; şema `normalizeState` ile doğrulanır,
  bozuk kayıt varsayılana döner.
- **Para biçimi** `Intl.NumberFormat('tr-TR')` — `₺1.234,56`. Para birimi değişimi kurları
  canlı veriden alır (`Dolar`, `Euro`), yalnızca simge değiştirmez.
- **Fon stopajı** alış tarihine göre: 23.12.2020 öncesi %10, 23.12.2020–01.05.2024 arası
  (özel fon türleri hariç) %0, 01.05.2024 sonrası %17,5. Hisse senedinde %0.
- **Grafikler** elle yazılmış SVG bileşenleri — harici grafik kütüphanesi yok.
- **Erişilebilirlik** — klavye ile gezilebilir menü, `aria-*` etiketleri, `role="switch"`,
  odak halkaları, `prefers-reduced-motion` desteği.

## Klasör yapısı

```
pt/
├─ public/
│  ├─ data/          # gömülü yedek veri
│  ├─ icons/         # PWA ikonları
│  ├─ manifest.webmanifest
│  └─ sw.js
├─ scripts/snapshot.mjs
├─ src/
│  ├─ components/    # Modal, Money, LineChart, Donut, AssetPicker…
│  ├─ lib/           # market, math, persistence, i18n, router, store
│  ├─ screens/       # Dashboard, Assets, Trades, AssetDetail, Settings
│  ├─ App.svelte
│  └─ app.css
└─ tests/
   ├─ unit/          # Vitest
   └─ e2e/           # Playwright
```

## Sorumluluk reddi

Bu uygulama yatırım tavsiyesi vermez. Fiyatlar gecikmeli ve üçüncü taraf kaynaklardan gelir;
karar vermeden önce aracı kurumunuzun ekranını doğrulayın. Tüm portföy verisi yalnızca sizin
tarayıcınızda tutulur — tarayıcı verisini temizlemek kayıtları da siler, JSON yedeği alın.
