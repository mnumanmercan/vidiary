# Vidieary

Video günlük uygulaması. Günde bir an, olduğun gibi — günde **tek** günlük, en fazla **3 dakika**, **tek duraklatma**, **yeniden çekim/düzenleme yok**. Bu kısıtlar bir eksiklik değil, ürünün özüdür: samimiyet ve spontanelik.

Tam ürün/mimari sözleşmesi için: [`video-gunluk-cowork-prompt-v2.md`](./video-gunluk-cowork-prompt-v2.md).

## Stack

- **Monorepo:** pnpm workspaces — `shared`, `server`, `web`
- **Frontend (`/web`):** Vite + Vue 3 (Composition API) + TypeScript + Tailwind + Vue Router + Pinia
- **Backend (`/server`):** Node + Fastify + TypeScript + Mongoose
- **Ortak (`/shared`):** zod şemaları + TS tipleri (tek doğruluk kaynağı)
- **DB:** MongoDB (üretimde Atlas) · **Video:** Cloudflare R2 · **Transkripsiyon:** OpenAI Audio API
- **Deploy:** Frontend → Netlify, Backend → AWS Lightsail (Node + ffmpeg + nginx)

## Gereksinimler

- Node.js >= 20 (önerilen: 22)
- pnpm >= 9 (`corepack enable` ya da `npm i -g pnpm`)
- ffmpeg (Faz 4'ten itibaren; transcode + ses ayıklama için)
- MongoDB (yerel ya da Atlas) — Faz 0'da zorunlu değil; server, DB olmadan da ayağa kalkar

## Kurulum

```bash
pnpm install
cp .env.example .env   # değerleri düzenle (Faz 0 için varsayılanlar yeterli)
```

## Çalıştırma (geliştirme)

```bash
pnpm dev
```

- Backend → http://localhost:3000
- Frontend → http://localhost:5173

Yalnızca biri:

```bash
pnpm --filter @vidieary/server dev
pnpm --filter @vidieary/web dev
```

### Sağlık kontrolü

```bash
curl http://localhost:3000/health
# { "status": "ok", "db": "connected|disconnected", "maxDurationSec": 180, ... }
```

> Not: MongoDB ayakta değilse server yine çalışır; `/health` `db: "disconnected"` döner. Bu, Faz 0 iskeletini Mongo kurmadan denemeyi kolaylaştırır.

## Komutlar

| Komut | Açıklama |
| --- | --- |
| `pnpm dev` | Server + web'i paralel başlatır |
| `pnpm build` | `shared` derler + `web` production build |
| `pnpm typecheck` | Tüm paketlerde tip kontrolü |
| `pnpm --filter @vidieary/server test` | Backend birim testleri (auth) |
| `pnpm lint` | ESLint |
| `pnpm format` | Prettier |

> **Faz 2 notu:** Auth uçları MongoDB gerektirir (yerel `mongod` ya da Atlas — `.env`'deki `MONGO_URI`). Token karar gereği yalnızca bellekte tutulur; sayfa yenileyince yeniden giriş gerekir (refresh akışı ileride).

## Yapı

```
.
├── shared/   # zod şemaları + TS tipleri (web ve server import eder)
├── server/   # Fastify API
├── web/      # Vue 3 SPA
├── .env.example
└── video-gunluk-cowork-prompt-v2.md   # ürün + mimari sözleşmesi
```

## Faz durumu

- [x] **Faz 0** — Proje iskeleti (monorepo, shared şemalar, Fastify + /health, web boot)
- [x] **Faz 1** — Kaydedici UX (MediaRecorder, 3dk, tek duraklatma, IndexedDB tampon, modern oynatıcı)
- [x] **Faz 2** — Auth + veri katmanı (User/DiaryEntry modelleri, argon2, JWT Bearer, giriş/kayıt + guard)
- [ ] Faz 3 — Yükleme + storage soyutlaması (R2)
- [ ] Faz 4 — Video işleme + transkripsiyon (ffmpeg, Whisper/gpt-4o-mini-transcribe)
- [ ] Faz 5 — Alışkanlık katmanı (streak, takvim)
- [ ] Faz 6 — Browser extension (MV3 launcher)
- [ ] Faz 7 — Deployment (Netlify + Lightsail + Atlas + R2)

> Üretim için backend paketleme (derlenmiş `dist` + Docker/pm2) Faz 7'de ele alınır. Faz 0–6'da backend `tsx` ile çalışır; `shared` doğrudan kaynak olarak tüketilir.
