# Portföy Takip Uygulaması için Arayüz Önerileri

Portföy takibi varsayımıyla (hisse, kripto, fon vb.) hazırlanmıştır. GitHub Pages'te barındırılacak, yalnızca arayüz odaklı bir rehberdir.

## 1. Olmazsa olmaz ekranlar

- **Dashboard (özet):** Toplam değer, günlük/toplam kâr-zarar (tutar ve %), varlık dağılımı grafiği ve en çok kazandıran/kaybettiren listesi.
- **Varlıklar tablosu:** Sembol, adet, ortalama maliyet, güncel fiyat, değer, K/Z, ağırlık (%). Sıralama, filtreleme ve arama olmalı.
- **İşlem geçmişi:** Alım/satım kayıtları, tarih filtresi, ekleme/düzenleme/silme.
- **Varlık detay sayfası:** Fiyat grafiği, pozisyon bilgisi ve o varlığa ait işlemler.
- **Ayarlar:** Tema, para birimi, veri dışa/içe aktarma.

## 2. Olmazsa olmaz bileşenler

- **KPI kartları:** Büyük rakam, küçük değişim göstergesi (yeşil/kırmızı ok ve %).
- **Grafikler:** Portföy değeri zaman çizgisi (1G / 1H / 1A / 1Y / Tümü seçicili), dağılım için donut grafik, performans için çubuk grafik. Hafif kütüphane olarak Chart.js, ApexCharts veya uPlot uygundur.
- **Veri tablosu:** Sticky başlık, mobilde yatay kaydırma veya kart görünümüne dönüşme.
- **Modal / drawer:** İşlem ekleme formu için. Mobilde alttan açılan sheet daha rahat kullanılır.
- **Boş durum (empty state):** Veri yokken "İlk varlığını ekle" gibi yönlendirici ekran.
- **Yüklenme iskeletleri (skeleton) ve hata mesajları**
- **Toast bildirimleri:** "İşlem eklendi" gibi geri bildirimler için.
- **Gizlilik modu:** Tek tıkla bakiyeleri `••••` yapan göz ikonu. Portföy uygulamalarında çok beğenilen bir özelliktir.

## 3. Modern görünüm ve his

- **Karanlık/açık tema:** `prefers-color-scheme` ile otomatik algılama, manuel geçiş ve tercihin kaydedilmesi.
- **Tasarım token'ları:** Renk, boşluk ve yarıçap için CSS değişkenleri kullan.
- **Tipografi:** Inter, Geist veya DM Sans. Rakamlarda `font-variant-numeric: tabular-nums` kullan ki sütunlar hizalı dursun.
- **Renk dili:** Kâr için yeşil, zarar için kırmızı. Renk körlüğü için ok ikonu ve +/− işaretini de ekle.
- **Kart tabanlı yerleşim:** Yumuşak köşeler (12–16px), ince kenarlık, hafif gölge.
- **Mikro etkileşimler:** Sayıların animasyonla değişmesi, hover durumları, 150–250 ms geçişler. `prefers-reduced-motion` desteği unutulmasın.
- **İkonlar:** Lucide veya Phosphor (SVG).

## 4. Responsive ve mobil öncelikli yapı

- Masaüstünde sol sidebar, mobilde alt tab bar.
- Grid yapısı: masaüstünde 12 kolon, tablette 2, mobilde 1 kolon.
- Dokunmatik hedefler en az 44px olsun.
- PWA yapılabilir: manifest ve service worker ile "ana ekrana ekle" ve çevrimdışı açılış sağlar. Mobilde uygulama hissi verir.

## 5. GitHub Pages'e uygunluk

GitHub Pages statik barındırma olduğu için şunlara dikkat et:

- **Hash routing** (`/#/portfoy`) kullan veya 404.html yönlendirme hilesi uygula. Aksi halde sayfa yenilenince 404 alırsın.
- **Göreli yollar / base path:** Repo adı alt dizin olur (`kullanici.github.io/repo-adi/`). Vite kullanıyorsan `base: '/repo-adi/'` ayarla.
- **Veri saklama:** Backend olmadığı için `localStorage` veya IndexedDB kullan. JSON dışa/içe aktarma ekle, aksi halde tarayıcı verisi silinince her şey kaybolur.
- **Fiyat verisi:** Tarayıcıdan doğrudan CORS'a açık ücretsiz API'ler (CoinGecko, bazı döviz API'leri) çağrılabilir. API anahtarını arayüze gömme, herkes görebilir. Önbellekleme ve rate-limit uyarısı arayüzde gösterilsin.
- **Teknoloji:** Seçenekler Vite + React/Vue/Svelte, ya da sade HTML + CSS + JS. Küçük bir proje için Vite + Svelte veya Vanilla + Tailwind hafif ve hızlı olur. Deploy için GitHub Actions ile otomatik build kurabilirsin.

## 6. Erişilebilirlik ve performans

- Yeterli renk kontrastı, klavye ile gezinme, `aria-label`'lar ve grafikler için metin alternatifi.
- Grafik kütüphanesini lazy-load et, görselleri optimize et, ilk açılış 2 saniyenin altında olsun.
- Sayı/para formatı için `Intl.NumberFormat('tr-TR')` kullan (₺1.234,56).

## 7. Fark yaratan bonus özellikler

- Hedef portföy ağırlığı ve gerçek dağılım karşılaştırması
- İzleme listesi (watchlist)
- Çoklu portföy sekmesi
- Para birimi değiştirici (₺ / $ / €)
- CSV içe aktarma
- Paylaşılabilir "ekran görüntüsü" modu (rakamlar gizli)
