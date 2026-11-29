# site

Kişisel web yayını. Şu an tek proje var:

| Yol | Proje | Adres |
| --- | --- | --- |
| [`pt/`](./pt) | **PT — Portföy Takip** (Svelte 5 + Vite) | <https://fkcengizhan-crypto.github.io/site/> |

## Yayın akışı

`main` dalına `pt/**` altında yapılan her push, `.github/workflows/deploy.yml`
iş akışını tetikler: bağımlılıklar kurulur, tip denetimi ve testler geçer,
`pt/dist` derlenir ve GitHub Pages'e yayınlanır.

Yerel çalıştırma:

```bash
cd pt
npm install
npm run dev
```

Depo ayarlarında **Settings → Pages → Source** değeri **GitHub Actions** olmalı.
