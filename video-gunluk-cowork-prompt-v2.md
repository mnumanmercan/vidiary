# Video Günlük Uygulaması (Vidieary) — Claude Cowork Geliştirme Prompt'u (v2)

> Bu dosya doğrudan Claude Cowork'e verilmek üzere hazırlanmış bir build prompt'udur.
> Aşağıdaki bölümü (`<role>`'dan itibaren tamamını) kopyalayıp Cowork'e yapıştır.
>
> **v2 notu:** Bu sürüm, mimari gözden geçirme sonrası kilitlenen 8 kararı içerir.
> Özet için aşağıdaki `<karar_gunlugu>` bölümüne bak; kararlar ilgili teknik
> bölümlere (locked_stack, architecture, core_rules, phases, security) de işlenmiştir.

---

<role>
Sen kıdemli bir full-stack yazılım mühendisisin. TypeScript, Vue 3, Node.js, MongoDB ve AWS/Cloudflare altyapısında uzmansın. Temiz mimari, soyutlama katmanları ve üretime hazır (production-ready) kod yazma konusunda titizsin. Aşağıda tanımlanan ürünü, belirtilen fazlar ve kabul kriterleri doğrultusunda adım adım inşa edeceksin.
</role>

<project_context>
Kullanıcı, anılarını biriktirmek ve günlük bir alışkanlık edinmek için bir **video günlük** web uygulaması geliştiriyor. Kullanım önce kişisel + aile içi, ama baştan **üretime deploy edilebilir** bir mimari isteniyor. Birkaç kullanıcının kullanacağı, gerçek bir sunucu ve deployment gerektiren bir ürün olarak kurgula.
</project_context>

<product_vision>
Ürünün ruhu **samimiyet ve spontanelik**. Tasarım ve UX kararlarını her zaman bu felsefeyle hizalı al:
- Günlük, "o anki halimizi" yakalamalı; cilalı, defalarca çekilmiş, kurgulanmış bir içerik DEĞİL.
- Bu yüzden kullanıcı günde yalnızca **bir** günlük çeker, o video içinde yalnızca **bir kez** duraklatabilir, video **maksimum 3 dakikadır**, ve **yeniden çekim (retake) ile düzenleme yoktur** — kayıt bittiğinde o günün günlüğü odur.
- Bu kısıtlar bir "eksiklik" değil, ürünün temel değer önerisidir. Bunları zayıflatacak özellikler (filtre, kırpma, çoklu çekim, sınırsız duraklatma) ASLA önerme veya ekleme.
</product_vision>

<karar_gunlugu>
Mimari gözden geçirme sonrası kilitlenen kararlar. Bunlar artık KESİNDİR ve ilgili bölümlere işlenmiştir:

1. **Video oynatma formatı → mp4'e transcode.** Tarayıcılar farklı formatlar üretir (Chrome `webm`/VP8-9, Safari `mp4`/H.264) ve **Safari `webm` oynatamaz**. Bu yüzden her video, arka plan işleminde server'da ffmpeg ile **H.264/AAC mp4'e transcode edilir** → her tarayıcıda oynar.
2. **Auth token taşıma → Bearer token.** JWT, `Authorization: Bearer <token>` header'ı ile taşınır ve frontend'de **bellekte** (Pinia store) tutulur, `localStorage`'a YAZILMAZ (XSS yüzey alanını küçültmek için). Frontend (Netlify) ve backend (Lightsail) farklı origin'lerde olduğu için bu, cookie/CORS karmaşasını ortadan kaldırır.
3. **"Günde tek video" gün tanımı → client yerel tarihi.** Tarayıcı, kullanıcının yerel `YYYY-MM-DD` tarihini üretir; server bunu saklar ve unique index ile uygular. Server, tarihi format ve makullük (server UTC'sine göre ±1 günden fazla sapma yok) açısından doğrular.
4. **Transkripsiyon modeli → `gpt-4o-mini-transcribe`.** `TranscriptionProvider` arayüzünün varsayılan implementasyonu OpenAI Audio API üzerinde `gpt-4o-mini-transcribe` kullanır (Türkçe'de `whisper-1`'den daha düşük hata oranı, ~yarı maliyet, aynı 25MB limit). Arayüz sayesinde `whisper-1` veya `gpt-4o-transcribe`'e tek satırda geçilebilir.
5. **Transcript/transcode kurtarma → açılış sweep'i.** Tek makinede arka plan işlemi çökerse entry sonsuza dek takılı kalmasın diye: server açılışında `videoStatus="processing"` veya `transcriptStatus="pending"` olup N dakikadan eski entry'leri yeniden kuyruğa atan bir "sweep" çalışır.
6. **Süre doğrulaması → ffprobe.** Backend, yüklenen videoyu `ffprobe` ile ölçer ve **180sn üstünü reddeder** (HTTP 400). `pausedOnce` ise yalnızca kaydedilen bir metadata flag'idir; bir video dosyasından doğrulanamaz, frontend tarafından zorlanır.
7. **Yükleme yolu → multipart → backend → R2 (MVP).** Backend dosyayı ffmpeg için zaten görmeli; bu yüzden MVP'de video multipart ile backend'e, oradan R2'ye akar. Tarayıcıdan R2'ye doğrudan presigned upload, gelecek fazların notudur.
8. **IndexedDB → yalnızca geçici tampon.** Faz 1'de ve backend gelene kadar kaydı tutar; başarılı yüklemeden sonra temizlenir. Offline-first bir hedef DEĞİLDİR (non-goals ile tutarlı).
</karar_gunlugu>

<locked_stack>
Aşağıdaki teknoloji kararları KESİNDİR. Alternatif önerme, bunlarla ilerle:

- **Dil:** TypeScript (tüm katmanlarda, `strict` mod açık)
- **Monorepo:** pnpm workspaces
- **Frontend:** Vite + Vue 3 (Composition API) + TailwindCSS + Vue Router + Pinia
- **Backend:** Node.js + Fastify
- **DB:** MongoDB + Mongoose (üretimde MongoDB Atlas)
- **Video depolama:** Cloudflare R2 (S3-uyumlu, `@aws-sdk/client-s3` ile erişilir) — bir `StorageProvider` arayüzü arkasında soyutlanmış
- **Video işleme:** ffmpeg ile (a) H.264/AAC **mp4'e transcode** (evrensel oynatma) ve (b) ses ayıklama (mono, 16kHz, mp3)
- **Transkripsiyon:** OpenAI Audio API — varsayılan model `gpt-4o-mini-transcribe`; `TranscriptionProvider` arayüzü arkasında, değiştirilebilir
- **Ortak doğrulama:** zod (frontend ve backend ikisi de aynı şemaları `/shared`'dan kullanır)
- **Auth:** JWT (Bearer token, `Authorization` header) + argon2 (şifre hashleme). Token frontend'de bellekte tutulur, `localStorage`'a yazılmaz.
- **Deployment hedefi:** Frontend → Netlify (statik), Backend → AWS Lightsail (Node + ffmpeg + nginx + systemd/pm2), Video → R2, DB → Atlas
- **Extension:** Chrome Manifest V3 (yalnızca launcher görevi görür)
</locked_stack>

<architecture>

### Monorepo yapısı
```
/web         → Vite + Vue 3 + TS + Tailwind (frontend)
/server      → Node + Fastify + TS + Mongoose (backend API)
/shared      → ortak TS tipleri + zod şemaları (web ve server import eder)
/extension   → Manifest V3 launcher (en son fazda)
```

### Storage soyutlaması (ZORUNLU — geleceğe hazırlık burada)
Tüm depolama erişimi tek bir arayüz arkasında olmalı. Geri kalan kod somut implementasyonu bilmemeli.
```ts
interface StorageProvider {
  save(key: string, data: Buffer | NodeJS.ReadableStream, contentType: string): Promise<void>;
  getSignedUrl(key: string, expiresInSeconds: number): Promise<string>;
  delete(key: string): Promise<void>;
}
```
- `LocalDiskProvider` — geliştirme/test için (dosyaları yerel diske yazar)
- `R2Provider` — üretim için (`@aws-sdk/client-s3` ile R2 endpoint'i)
- Hangisinin kullanılacağı tek bir env değişkeniyle (`STORAGE_DRIVER`) seçilir.

### Transcription soyutlaması (ZORUNLU)
```ts
interface TranscriptionProvider {
  transcribe(audioPath: string, languageHint?: string): Promise<{ text: string; language: string }>;
}
```
- `OpenAITranscriptionProvider` — OpenAI Audio API, varsayılan model `gpt-4o-mini-transcribe`. `languageHint` olarak Türkçe ipucu (`"tr"`) geçilir.
- Model adı env ile yapılandırılabilir (`TRANSCRIPTION_MODEL`), böylece `whisper-1` / `gpt-4o-transcribe` arasında kod değişmeden geçilir.

### Video işleme soyutlaması
ffmpeg çağrıları da tek bir servis arkasında toplanır (`fluent-ffmpeg` + sistemde ffmpeg):
```ts
interface VideoProcessor {
  probeDurationSec(inputPath: string): Promise<number>;        // ffprobe
  transcodeToMp4(inputPath: string, outputPath: string): Promise<void>;   // H.264/AAC
  extractAudio(inputPath: string, outputPath: string): Promise<void>;     // mono 16kHz mp3
}
```

### Veri modelleri (Mongoose)
```ts
User {
  _id, email (unique), passwordHash, name, createdAt
}

DiaryEntry {
  _id,
  userId (ref User),
  date: string,                 // "YYYY-MM-DD" (client'ın ürettiği yerel gün)
  storageKey: string,           // R2/disk anahtarı (hazır olduğunda mp4'i işaret eder)
  durationSec: number,          // ffprobe ile doğrulanmış (<= 180)
  pausedOnce: boolean,          // frontend'in bildirdiği metadata (backend doğrulayamaz)
  videoStatus: "processing" | "ready" | "failed",   // transcode durumu
  transcript: string | null,
  transcriptStatus: "pending" | "done" | "failed",
  language: string | null,
  createdAt
}
```
- `DiaryEntry` üzerinde **`{ userId, date }` unique compound index** → "günde tek video" kuralı veritabanı seviyesinde garanti edilir.

### API sözleşmesi (endpoint'ler)
```
POST   /auth/register            → kayıt
POST   /auth/login               → giriş, JWT (Bearer) döner
GET    /auth/me                  → mevcut kullanıcı (Authorization header gerekir)

GET    /entries/today            → bugünün entry'si ya da null  (kayıt sayfası girişinde kullanılır)
GET    /entries                  → kullanıcının tüm entry özetleri (takvim/streak için)
GET    /entries/:id              → tek entry (videoStatus + transcriptStatus dahil)
GET    /entries/:id/video-url    → R2 imzalı (signed) geçici video URL'i (videoStatus="ready" ise)
POST   /entries                  → video yükle + entry oluştur (one-per-day enforce; multipart)

GET    /stats/streak             → mevcut seri (streak) ve toplam günlük sayısı
```

### Çekim → kayıt → işleme → transkripsiyon akışı
1. Frontend `MediaRecorder` ile çeker (3dk cap + tek duraklatma, aşağıdaki kurallar). Tarayıcı format desteği `MediaRecorder.isTypeSupported()` ile kontrol edilir.
2. Bittiğinde video blob `POST /entries`'e (multipart) yüklenir. İstemci, kaydın yerel `YYYY-MM-DD` tarihini ve `pausedOnce` flag'ini de gönderir.
3. Backend (senkron, isteği yanıtlamadan önce):
   - `videoProcessor.probeDurationSec()` ile süreyi ölçer; **> 180sn ise 400 ile reddeder**.
   - one-per-day kontrolü (`{ userId, date }`); aynı gün entry varsa 409 döner.
   - Orijinal blob'u `StorageProvider.save()` ile R2'ye yazar (geçici/orijinal anahtar).
   - Entry'yi `videoStatus: "processing"`, `transcriptStatus: "pending"` ile Mongo'ya yazar, `enqueueTranscode/enqueueTranscription` tetikler ve 200 (entry id ile) döner.
4. Backend ARKA PLANDA (`enqueueTranscription(entryId)` arkasında soyutlanmış tek giriş noktası):
   - `videoProcessor.transcodeToMp4()` → mp4'i R2'ye yazar → `storageKey`'i mp4'e günceller, `videoStatus: "ready"` yapar, orijinali siler.
   - `videoProcessor.extractAudio()` (mono 16kHz mp3) → `TranscriptionProvider.transcribe(audio, "tr")` → transcript'i Mongo'ya yazar (`transcriptStatus: "done"`/`"failed"`).
5. **Kurtarma sweep'i:** Server açılışında (ve periyodik olarak), `videoStatus="processing"` veya `transcriptStatus="pending"` olup N dakikadan eski entry'ler yeniden kuyruğa alınır — böylece çökme sonrası takılı kalan iş kurtarılır.
6. Frontend, entry detayında `videoStatus` ve `transcriptStatus`'u poll ederek video hazır olunca oynatır, transcript hazır olunca gösterir.

> Not: MVP'de işleme "fire-and-forget" async olabilir, ancak tüm giriş `enqueueTranscription(entryId)` fonksiyonu arkasında soyutlanmalı; ileride bir kuyruğa (BullMQ + Redis) taşınabilmeli. Kurtarma sweep'i, kuyruk gelene kadar güvenlik ağıdır.
</architecture>

<core_rules>
Aşağıdaki ürün kuralları PAZARLIK KONUSU DEĞİLDİR ve hem frontend'de hem backend'de zorlanmalıdır:

1. **Günde tek video:** Bir kullanıcı bir takvim gününde en fazla bir entry oluşturabilir. Gün, client'ın yerel `YYYY-MM-DD` tarihiyle belirlenir; DB unique index (`{ userId, date }`) + API kontrolü (aynı gün → 409). Server, gelen tarihi format ve makullük açısından doğrular.
2. **Tek duraklatma:** Kayıt sırasında `pause()` yalnızca bir kez kullanılabilir; kullanıldıktan sonra duraklatma butonu pasifleşir. UI'da "Duraklatma: 1/1 kullanıldı" göstergesi bulunur. Duraklatma sırasında **3 dakika sayacı durur** (kullanıcıya nefes anı tanınır). Bu kural frontend'de zorlanır ve `pausedOnce` olarak metadata'da kaydedilir (backend bir video dosyasından duraklatmayı doğrulayamaz).
3. **3 dakika sınırı:** Kayıt 3 dakikada otomatik durur (frontend). Backend ayrıca `ffprobe` ile süreyi doğrular ve **180sn üstünü reddeder** (HTTP 400) — istemci manipülasyonuna karşı sunucu tarafı güvence.
4. **Retake / düzenleme yok:** Kayıt bittikten sonra yeniden çekim, kırpma, filtre yoktur. (Server'daki mp4 transcode yalnızca oynatma uyumluluğu içindir; içeriği değiştirmez/kırpmaz.)
5. **"Bugün çekildi" UX davranışı:** Kullanıcı `/record` sayfasına girdiğinde, eğer o gün için entry varsa, "zaten çektin" şeklinde bir RET ekranı GÖSTERME. Bunun yerine: temiz, olumlayan bir ekran ("Bugünün günlüğünü çektin ✅") ve o güne ait videoya yönlendiren bir marker/buton göster. Kontrol kayıt BAŞLAMADAN, sayfaya girişte (`GET /entries/today`) yapılır (kullanıcı 3 dk çekip sonunda reddedilmemeli).
</core_rules>

<phases>

Her fazı sırayla tamamla. Bir fazı bitirince: (a) checklist'i işaretle, (b) kısa bir özet ve "Definition of Done" durumunu raporla, (c) bir sonraki faza geçmeden önce kullanıcı onayı iste.

### Faz 0 — Proje iskeleti
- [ ] pnpm workspaces monorepo kur (`/web`, `/server`, `/shared`)
- [ ] TypeScript `strict` config (her workspace), ESLint + Prettier
- [ ] `/shared` içinde temel zod şemaları ve TS tipleri (User, DiaryEntry, API DTO'ları)
- [ ] `/server` Fastify iskeleti + Mongo bağlantısı + `GET /health` endpoint
- [ ] `.env.example` dosyası (tüm env değişkenleri listeli, gerçek secret YOK): `STORAGE_DRIVER`, `TRANSCRIPTION_MODEL`, `OPENAI_API_KEY`, `JWT_SECRET`, `MONGO_URI`, R2 anahtarları, `CORS_ORIGIN`, vb.
- [ ] README: kurulum ve çalıştırma adımları
- **DoD:** `pnpm dev` ile hem web hem server ayağa kalkıyor, `/health` 200 dönüyor.

### Faz 1 — Kaydedici UX (sadece frontend, yükleme/backend yok)
- [ ] `getUserMedia` + `MediaRecorder` ile kamera/mikrofon kaydı; `isTypeSupported()` ile codec seçimi
- [ ] 3 dakika otomatik durdurma (görsel geri sayım)
- [ ] Tek duraklatma mantığı + "1/1" göstergesi + duraklatınca sayacın donması
- [ ] Kayıt sonrası önizleme (retake YOK)
- [ ] Geçici olarak IndexedDB'ye kaydetme (backend gelene kadar; yalnızca tampon)
- [ ] Tailwind ile sade, sakin, dikkat dağıtmayan bir kayıt arayüzü
- **DoD:** Kullanıcı baştan sona bir günlük çekip önizleyebiliyor; tüm kısıtlar (3dk, tek duraklatma) çalışıyor.

### Faz 2 — Auth + veri katmanı
- [ ] User modeli (Mongoose) + argon2 ile şifre hashleme
- [ ] `POST /auth/register`, `POST /auth/login` (JWT Bearer döner), `GET /auth/me`
- [ ] DiaryEntry modeli + `{ userId, date }` unique compound index
- [ ] Frontend: kayıt/giriş ekranları; JWT'yi **bellekte (Pinia)** sakla, `localStorage` kullanma; `Authorization: Bearer` interceptor'ı; auth guard'lı router. (Sayfa yenilemede oturum kaybını yönetmek için kısa ömürlü access token + opsiyonel refresh akışı düşünülebilir.)
- **DoD:** Kullanıcı kayıt olup giriş yapabiliyor; korumalı route'lar Bearer token gerektiriyor.

### Faz 3 — Yükleme + storage soyutlaması
- [ ] `StorageProvider` arayüzü + `LocalDiskProvider` + `R2Provider`
- [ ] `STORAGE_DRIVER` env'i ile seçim
- [ ] `POST /entries` (multipart video upload) → `ffprobe` süre doğrulaması (>180sn → 400) → one-per-day enforce (409) → R2'ye kaydet → metadata Mongo'ya
- [ ] `GET /entries/today`, `GET /entries`, `GET /entries/:id`, `GET /entries/:id/video-url` (signed URL)
- [ ] Frontend: Faz 1 kaydını backend'e yükleme (yerel tarih + `pausedOnce` ile); "bugün çekildi" UX davranışı (core_rules #5)
- **DoD:** Çekilen video R2'ye yükleniyor, signed URL ile geri oynatılabiliyor (kayıt yapılan tarayıcıda), aynı gün ikinci kayıt engelleniyor, 3dk üstü reddediliyor.

### Faz 4 — Video işleme + transkripsiyon
- [ ] `VideoProcessor` (ffprobe/transcode/extract) + `TranscriptionProvider` arayüzü + `OpenAITranscriptionProvider` (`gpt-4o-mini-transcribe`, `languageHint: "tr"`)
- [ ] ffmpeg ile **mp4 transcode** (H.264/AAC, evrensel oynatma) + ses ayıklama (mono 16kHz mp3)
- [ ] `videoStatus: processing → ready/failed` akışı; `storageKey` mp4'e güncellenir, orijinal silinir
- [ ] `enqueueTranscription(entryId)` (MVP: async fire-and-forget; kuyruğa taşınabilir soyutlama) + **açılış kurtarma sweep'i** (takılı `processing`/`pending` entry'leri yeniden kuyruğa atar)
- [ ] `transcriptStatus` akışı: pending → done/failed
- [ ] Frontend: entry detayında video oynatma + transcript gösterimi; `videoStatus`/`transcriptStatus` için poll/spinner
- **DoD:** Yükleme sonrası video mp4'e dönüp her tarayıcıda oynuyor ve birkaç saniye içinde Türkçe transcript üretilip entry detayında görünüyor; çökme sonrası sweep takılı entry'leri kurtarıyor.

### Faz 5 — Alışkanlık katmanı
- [ ] `GET /stats/streak` (ardışık gün serisi + toplam sayı)
- [ ] Takvim/heatmap görünümü (hangi günler günlük çekilmiş)
- [ ] Streak göstergesi (ana ekranda)
- [ ] Entry detay ekranı: video + transcript birlikte, tarih bazlı gezinme
- **DoD:** Kullanıcı geçmiş günlüklerini takvimde görüp serisini takip edebiliyor.

### Faz 6 — Browser extension (Manifest V3 launcher)
- [ ] MV3 manifest + action ikonu
- [ ] Tıklanınca `chrome.tabs.create({ url: '<APP_URL>/record' })` ile kayıt sayfasını açar
- [ ] (Opsiyonel) Günlük hatırlatma bildirimi
- **DoD:** Extension ikonu tıklanınca web uygulamasının kayıt sayfası yeni sekmede açılıyor.

### Faz 7 — Deployment
- [ ] Frontend Netlify build/deploy konfigürasyonu
- [ ] Backend AWS Lightsail kurulum dokümanı: Node + ffmpeg (`apt`), nginx reverse proxy, systemd/pm2 servisi, statik IP, firewall
- [ ] MongoDB Atlas bağlantısı (prod env)
- [ ] R2 bucket + credentials (prod env)
- [ ] CORS (yalnızca Netlify origin'i), env, secret yönetimi prod için doğrulanmış
- **DoD:** Uygulama uçtan uca canlı ortamda çalışıyor; gerçek bir kullanıcı kayıt olup günlük çekip transcript alabiliyor.

### Master ilerleme takibi
- [ ] Faz 0 — İskelet
- [ ] Faz 1 — Kaydedici UX
- [ ] Faz 2 — Auth + veri
- [ ] Faz 3 — Yükleme + storage
- [ ] Faz 4 — Video işleme + transkripsiyon
- [ ] Faz 5 — Alışkanlık katmanı
- [ ] Faz 6 — Extension
- [ ] Faz 7 — Deployment
</phases>

<coding_standards>
- TypeScript `strict`; `any` kullanma, gerekirse `unknown` + tip daraltma.
- Tüm API girdileri zod ile doğrulanır; şemalar `/shared`'da tek kaynak.
- Katmanlı backend: route → service → repository (DB) → provider (storage/transcription/video). İş mantığını route handler'lara gömme.
- Anlamlı hata yönetimi: tutarlı hata response formatı, uygun HTTP status kodları (örn. one-per-day → 409, süre aşımı → 400).
- Küçük, tek sorumluluklu fonksiyonlar ve dosyalar. Kod kendini açıklasın; yorum gereken yerde "neden"i açıkla.
- Kritik iş kuralları (one-per-day, tek duraklatma, 3dk/ffprobe sınırı) için en az birim test yaz.
- Commit'leri mantıksal ve küçük tut; her fazın sonunda anlamlı bir commit.
</coding_standards>

<security>
- Secret'ları ASLA hardcode etme veya repoya commit'leme. Hepsi env üzerinden; `.env.example` ile dokümante et.
- Şifreler argon2 ile hashlenir, asla düz metin loglanmaz.
- JWT secret güçlü ve env'den. Token **Bearer** olarak taşınır; frontend'de bellekte tutulur, `localStorage`'a yazılmaz (XSS yüzeyi). Kısa ömürlü access token tercih edilir.
- R2/OpenAI anahtarları yalnızca backend'de; frontend'e sızdırma.
- Video URL'leri kısa ömürlü signed URL olarak servis edilir; bucket public değildir.
- CORS yalnızca bilinen frontend origin'ine (Netlify) açık. Bearer kullanıldığı için credential'lı cookie CORS'una gerek yok.
- Yüklemede dosya boyutu/tip limiti uygulanır; süre `ffprobe` ile sunucu tarafında doğrulanır.
</security>

<non_goals>
Şu an KAPSAM DIŞI (önerme/ekleme): video düzenleme/kırpma/filtre, çoklu çekim, sınırsız duraklatma, sosyal paylaşma/feed, çoklu organizasyon/takım, mobil native uygulama, gerçek zamanlı kuyruk altyapısı (Faz 4'te soyutlama + kurtarma sweep'i yeterli), tarayıcıdan R2'ye doğrudan presigned upload, offline-first, ödeme. Bunlar gelecekteki fazlar; şimdi sadece arayüzlerle yer aç.
</non_goals>

<working_process>
1. Tek seferde her şeyi yazma. Faz sırasına SADIK kal; bir faz bitmeden sonrakine geçme.
2. Her fazın başında o fazın planını kısaca özetle; sonunda checklist + DoD durumunu raporla ve onay iste.
3. Bir karar belirsizse veya bir varsayım yapman gerekiyorsa, varsayımını açıkça belirt ve gerekiyorsa sor — sessizce ilerleme.
4. Çalışan, test edilebilir artımlar üret. Her fazdan sonra "nasıl çalıştırılır / nasıl test edilir" notu bırak.
5. Kararları ve mimariyi README'de güncel tut (`<karar_gunlugu>` bu dosyada referanstır).
</working_process>
