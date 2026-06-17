# Lookie — Bitirme Projesi Savunma Sunumu (Türkçe)

**Proje:** Görsel moda arama platformu (fotoğraf → benzer ürünler)  
**Stack:** React · Node.js/Express · Python (CLIP + FAISS) · MongoDB · Docker  
**Süre:** ~15 dakika (~75 saniye/slayt)

---

## Slayt 1 — Başlık ve Proje Özeti

### Slayt başlığı
**Lookie: Yapay Zeka Destekli Görsel Moda Arama Motoru**

### Madde işaretleri
- Bitirme Projesi — Bilgisayar Mühendisliği
- **Faruk Laçin**
- Kıyafet fotoğrafı yükle → çoklu perakendeciden görsel olarak benzer ürünleri bul
- Tam yığın sistem: veri toplama, ML gömme pipeline'ı, sıralama motoru, web arayüzü
- 7 entegre iş paketi (İP 1–7) ile modüler mimari

### Konuşmacı notları
> Günaydın/iyi günler. Bitirme projem **Lookie**, görsel moda arama motorudur. Temel fikir basit ama teknik olarak zorlu: kullanıcı bir kıyafet fotoğrafı yükler, sistem H&M, ASOS, Trendyol ve Shopify tabanlı markalardan görsel olarak benzer ürünleri bulur.
>
> Bu, anahtar kelime aramasından farklı olarak **bilgisayarlı görü + bilgi erişimi** problemidir. Sistem web scraping, derin öğrenme gömmeleri, vektör arama, akıllı yeniden sıralama ve Docker ile dağıtılabilir web uygulamasını kapsar.
>
> Projeyi uçtan uca yedi fazda geliştirdim: veri toplamadan model optimizasyonuna ve yayınlamaya kadar.

### Görsel önerileri
- Ana sayfa ekran görüntüsü (`frontend/src/pages/Home.jsx`) — hero + dropzone
- Proje adı + örnek sorgu görseli → sonuç grid mockup'ı
- Gantt şeması küçük resmi (`sekiller/ornek_gantt_sema.JPG`)

---

## Slayt 2 — Problem Tanımı

### Slayt başlığı
**Problem Tanımı: Neden Görsel Moda Araması?**

### Madde işaretleri
- Metin tabanlı arama, stil/kesim/desen/rengi tanımlayamayan kullanıcılarda yetersiz kalır
- Moda e-ticaret katalogları birçok perakendeci arasında parçalıdır
- Kullanıcılar çoğunlukla **fotoğrafla** arama yapar — anahtar kelimeyle değil
- Kullanılabilir sistem: katalog verisi + ölçeklenebilir görsel benzerlik + vektör mesafesinin ötesinde sıralama
- Boşluk: scraping → CLIP gömmeleri → hibrit sıralama → geri bildirim öğrenmesi entegrasyonu yok

### Konuşmacı notları
> Geleneksel e-ticaret araması metin sorgularına dayanır. Modada bu hızla yetersiz kalır. Kullanıcı Instagram'da bir ceket görür ve "buna benzer bir şey" ister; kesimi, kumaşını veya tonunu adlandıramaz.
>
> Kataloglar da **dağınıktır** — aynı görsel stil H&M, ASOS, Trendyol ve bağımsız markalarda bulunur. Her siteyi tek tek gezmek verimsizdir.
>
> Araştırma ve mühendislik zorluğu sadece "benzer görsel bulmak" değil. **Tam bir pipeline** gerekiyor: yapılandırılmış ürün verisi toplamak, domain-aware model ile gömme üretmek, ölçekte verimli aramak, alaka ve çeşitlilik için yeniden sıralamak, kullanıcı geri bildirimiyle zamanla iyileştirmek.
>
> Lookie bu boşluğu tek başına bir demo model yerine uçtan uca modüler mimariyle doldurur.

### Görsel önerileri
- Önce/sonra diyagramı: başarısız metin araması vs. fotoğraf yükleme ile eşleşmeler
- Kullanıcı fotoğrafı | en iyi 3 benzer ürün kartı
- Parçalı perakendeci logoları → tek Lookie arayüzü

---

## Slayt 3 — Proje Hedefleri

### Slayt başlığı
**Proje Hedefleri**

### Madde işaretleri
- Otomatik web scraping ile **çok kaynaklı moda ürün kataloğu** oluşturmak
- Moda verisi üzerinde isteğe bağlı domain fine-tuning destekli **CLIP gömmeleri**
- FAISS ile binlerce ürün görselinde **hızlı benzerlik araması**
- **Çok aşamalı sıralama pipeline'ı** (FAISS → sezgisel/gelişmiş rerank → öğrenme)
- Sürükle-bırak, cinsiyet filtresi ve sıralama destekli **React arayüzü**
- JWT auth, arama geçmişi, kayıtlı ürünler, tıklama geri bildirimi
- **Docker Compose** ile tekrarlanabilir dağıtım
- **Recall@1/5/10** metrikleri ile değerlendirme

### Konuşmacı notları
> Hedefler proje zaman çizelgesindeki yedi iş paketiyle hizalandı.
>
> **Hedef 1 — Veri:** Birden fazla perakendeciden ürün metadata'sı ve görsellerini MongoDB'ye scrape etmek.
>
> **Hedef 2 — ML:** CLIP gömmeleri üretmek, isteğe bağlı fine-tuning, cosine similarity için FAISS indeksi.
>
> **Hedef 3 — Backend:** Python ML çıkarımını Node–Python köprüsüyle orkestre eden REST API; event loop'u bloklamadan.
>
> **Hedef 4 — Zeka:** Ham FAISS skorlarının ötesine kategori tutarlılığı, fiyat normalizasyonu, çeşitlilik kontrolü ve CTR tabanlı öğrenme ile gitmek.
>
> **Hedef 5 — UX ve ops:** Kullanılabilir frontend, kimlik doğrulama, metrik dashboard'u, Docker dağıtımı.
>
> Başarı hem fonksiyonel (çalışan demo) hem de nicel (`evaluate_accuracy.js` ile recall) ölçülür.

### Görsel önerileri
- Gantt şeması (`sekiller/ornek_gantt_sema.JPG`) — 7 İP bloğu
- Hedef → kod modülü eşleme tablosu

---

## Slayt 4 — Kullanılan Teknolojiler

### Slayt başlığı
**Teknoloji Yığını ve Tasarım Kararları**

### Madde işaretleri

| Katman | Teknoloji | Seçim gerekçesi |
|--------|-----------|-----------------|
| Frontend | React 19 + Vite | Bileşen modeli, hızlı HMR |
| Backend | Node.js + Express 5 | Async I/O, Python subprocess köprüsü |
| ML | Python, CLIP, FAISS | SOTA gömmeler, hızlı ANN |
| Veritabanı | MongoDB + Mongoose | Esnek şema |
| Scraper | TypeScript + Cheerio | Tip güvenli site parser'ları |
| Auth | JWT + bcryptjs | Durumsuz API auth |
| Dağıtım | Docker Compose + nginx | Tekrarlanabilir stack |

### Konuşmacı notları
> Teknoloji seçimleri monolit yerine **polyglot micro-pipeline** desenini izler.
>
> Frontend hafif tutuldu: native fetch, istemci tarafı görsel sıkıştırma, localStorage önbelleği.
>
> Node HTTP, auth ve sıralamayı yönetir. ML **Python'da** kalır çünkü PyTorch, open_clip ve FAISS olgun. `child_process.execFile` ile `bridge.py` çağrılır — ayrı ML mikroservisi gerekmez.
>
> MongoDB scrape edilen belgelerin perakendeciye göre değişmesine uygun. FAISS IndexFlatIP L2-normalize vektörlerle exact cosine similarity verir — 100K'ya kadar katalog için uygun.

### Görsel önerileri
- Katmanlı mimari diyagramı
- `visualSearchBridge.js` → `bridge.py` kod referansı

---

## Slayt 5 — Sistem Mimarisi

### Slayt başlığı
**Sistem Mimarisi**

### Madde işaretleri
- **Üç katman:** Sunum · Uygulama · Veri/ML
- **İP1 Scraper (TS):** fetch → parse → görsel indir → MongoDB upsert
- **İP2 AI Service (Python):** embed → FAISS indeks → CLI köprü
- **İP3–8 Backend (Node):** arama, rerank, auth, feedback, metrikler
- **Frontend (React):** yükleme UI, sonuç grid'i, geri bildirim
- **Artefaktlar:** embeddings.npy, faiss.index, image_ids.json
- **İsteğe bağlı Redis:** kalıcı event store

### Konuşmacı notları
> Mimari kasıtlı olarak **faz bazında modüler**. Her katman bağımsız test edilebilir.
>
> Scraper kayıt defteri tabanlı pipeline. Yeni perakendeci = yeni `SiteProfile`. H&M, ASOS, Trendyol ve 15+ Shopify mağazası desteklenir.
>
> AI servisi `data/images/{category}/{productId}.ext` okur, CLIP gömmeleri üretir, FAISS indeksi oluşturur. `bridge.py` JSON stdout ile Node'a yanıt verir.
>
> Backend orkestratör: `imageSearchService.js` dört aşamalı pipeline — FAISS → rerank → öğrenme → event kaydı.

### Görsel önerileri
- Mimari akış diyagramı (mermaid veya draw.io)
- Klasör ağacı: frontend/, backend/src/, ai-service/, scraper/

---

## Slayt 6 — Uygulama İş Akışı

### Slayt başlığı
**Uçtan Uca Uygulama İş Akışı**

### Madde işaretleri
1. **Offline:** Scraper ürün toplar → görseller kaydedilir → MongoDB dolar
2. **Offline:** `embed_dataset.py` → `vector_index.py build`
3. Kullanıcı JPG/PNG (max 10 MB) yükler
4. Frontend sıkıştırır → `POST /api/search/image`
5. Backend temp dosya → Python bridge → FAISS top-K
6. MongoDB zenginleştirme (başlık, fiyat, URL)
7. Gelişmiş rerank + cinsiyet filtresi
8. CTR/oturum tercihi öğrenme katmanı
9. Sonuçlar + gecikme metrikleri UI'a döner
10. 👍/👎 → `/api/feedback/click`

### Konuşmacı notları
> Tipik arama isteğini adım adım anlatın.
>
> Offline scraper kategori sayfalarını pagine eder, Cheerio ile parse eder, görselleri indirir. AI servisi batch embed yapar — zaten gömülmüş ürünleri atlar.
>
> Online: `useImageSearch` sıkıştırır, 1.2 sn debounce uygular. Multer MIME+uzantı doğrular, `/tmp/uploads`'a yazar.
>
> Hibrit skor: %55 FAISS, %20 kategori, %10 görsel sezgi, %10 fiyat, %5 çeşitlilik. Top 10'da alt kategori başına max 2 ürün.
>
> Öğrenme katmanı sinir ağı eğitimi değil; istatistiksel CTR ağırlıklandırması. Cold-start: kategori baz CTR. Temp dosyalar `finally`'de silinir.

### Görsel önerileri
- Sıra diyagramı: Kullanıcı → Frontend → API → Python → FAISS → MongoDB
- Dropzone + sonuç grid ekran görüntüsü

---

## Slayt 7 — Temel Özellikler

### Slayt başlığı
**Özellik Özeti**

### Madde işaretleri
- CLIP ViT-B/32 + FAISS cosine similarity
- İsteğe bağlı CLIP fine-tuning (`finetune_clip.py`)
- 15+ site profili
- Erkek / kadın / tümü cinsiyet filtresi
- Hibrit rerank: kategori, çeşitlilik, fiyat
- Geri bildirim öğrenmesi: impression/click, spam reddi
- JWT auth, arama geçmişi, istek listesi
- Admin dashboard (`/api/dashboard/overview`)
- İstemci optimizasyonları + `evaluate_accuracy.js`

### Konuşmacı notları
> Lookie'yi basit CLIP demosundan ayıran özellikler.
>
> Fine-tuning: son ViT bloğu, klasör adları prompt olur (`jeans` → "a photo of jeans clothing").
>
> Faz 5 hibrit model: kategori normalizasyonu, çeşitlilik kontrolü.
>
> Faz 6: pozisyon-debias, zaman-decay CTR. Oturum kategori tercihleri kişiselleştirme.
>
> UI: benzerlik %, çeşitlilik skoru, gecikme ms, fiyat sıralaması, perakendeci linkleri.

### Görsel önerileri
- Cinsiyet filtresi, insight chip'leri, sıralama butonları ekran görüntüsü
- ProductCard — skor rozeti ve geri bildirim butonları

---

## Slayt 8 — Veritabanı Tasarımı

### Slayt başlığı
**Veritabanı Tasarımı (MongoDB — lookieDB)**

### Madde işaretleri

**scrapedproducts**
- productId (unique), title, price, category, gender, sourceUrl, embedding ref

**users**
- email, passwordHash, preferredCategories, searchHistory[], savedProducts[]

**searchfeedback**
- sessionId, type, clickedProductId, position, rankingMode

### Konuşmacı notları
> MongoDB perakendeciye göre değişen belgeler için seçildi.
>
> Scraper yazar; backend okur. AI servis embedding referansı ekler — metadata çoğaltılmaz.
>
> users: bcrypt hash, toPublicJSON() passwordHash sızdırmaz. searchHistory max 20.
>
> searchfeedback: event store restart'ta hydrate eder.

### Görsel önerileri
- ER diyagramı (3 koleksiyon)
- MongoDB Compass örnek belge ekran görüntüsü

---

## Slayt 9 — REST API Yapısı

### Slayt başlığı
**REST API Yapısı**

### Madde işaretleri
- POST /api/search/image — görsel arama
- POST /api/auth/register · login · GET /api/auth/me
- GET/POST /api/user/* — profil, istek listesi
- POST /api/feedback/click · impression
- GET /api/metrics/global · GET /api/dashboard/overview (admin)
- Yanıt zarfı: `{ success, message, data }`
- Rate limit: global 300, auth 20, search 60 / 15 dk

### Konuşmacı notları
> Çekirdek endpoint POST /api/search/image. Giriş yapmış kullanıcı `user:{id}` oturumu alır.
>
> Auth route'ları daha sıkı rate limit. Admin route'ları requireAdmin middleware.
>
> Feedback anonim kullanıcılar için açık; düşük kaliteli tıklamalar HTTP 202.

### Görsel önerileri
- API haritası (Search · Auth · User · Feedback · Admin)
- Postman JSON yanıt örneği

---

## Slayt 10 — Güvenlik Önlemleri

### Slayt başlığı
**Güvenlik Önlemleri**

### Madde işaretleri
- JWT + bcrypt (10 round)
- Rol tabanlı erişim (user/admin)
- express-rate-limit — katmanlı
- Production CORS whitelist
- Upload: MIME+uzantı, 10 MB, temp silme
- Girdi doğrulama, genel login hata mesajı
- JWT_SECRET production zorunlu

### Konuşmacı notları
> Upload güvenliği kritik — keyfi kullanıcı görselleri kabul edilir.
>
> Dosyalar web root dışında; controller her durumda siler.
>
> Search limiter: her istek Python subprocess maliyeti taşır.

### Görsel önerileri
- Güvenlik katmanları diyagramı
- imageSearchUpload.js + auth.js referansı

---

## Slayt 11 — Karşılaşılan Zorluklar

### Slayt başlığı
**Geliştirme Sırasında Karşılaşılan Zorluklar**

### Madde işaretleri
- Çoklu site scraping → SiteProfile kayıt defteri
- Node ↔ Python → subprocess, JSON, HTTP 502
- CLIP moda boşluğu → fine-tuning
- Ham FAISS → hibrit rerank + cinsiyet filtresi
- Cold-start → kategori baz CTR
- Cinsiyet filtresi → faissCandidateCount over-fetch
- Performans vs doğruluk → env bayrakları
- Artımlı embedding → kararlı FAISS pozisyonları

### Konuşmacı notları
> En zor mühendislik problemlerini şeffaf anlatın.
>
> Scraping: H&M ve ASOS farklı parser; bazı siteler JS render gerektirir.
>
> Bridge: ML out-of-process; stdout sadece JSON.
>
> Sıralama kalitesi FAISS tek başına yetersizdi — evaluate_accuracy.js ile doğrulandı.

### Görsel önerileri
- Ham FAISS vs gelişmiş rerank karşılaştırması
- Gecikme breakdown grafiği (aiMs, rerankMs, learnMs)

---

## Slayt 12 — Gelecek ve Sonuç

### Slayt başlığı
**Gelecek İyileştirmeler ve Sonuç**

### Madde işaretleri

**Gelecek**
- FAISS IVF/PQ — milyon ölçek
- Kalıcı Python inference worker
- Mobil uygulama, çok modlu arama
- OAuth2, scraper izleme

**Sonuç**
- Uçtan uca görsel moda arama pipeline'ı
- Modüler faz tasarımı · hibrit sıralama · Docker
- Web mühendisliği + CV + IR entegrasyonu

### Konuşmacı notları
> Lookie sadece CLIP sarmalayıcı değil — veri alımından UI'a tam sistem.
>
> En etkili iyileştirme: kalıcı inference worker (200–500 ms subprocess overhead kaldırılır).
>
> Akademik açıdan tam yazılım yaşam döngüsü: gereksinim, tasarım, ML, API, güvenlik, değerlendirme, DevOps.
>
> Teşekkürler — sorularınızı yanıtlamaya hazırım.

### Görsel önerileri
- Yol haritası: v1.0 → v1.1 → v2.0
- Tam sonuç sayfası ekran görüntüsü

---

## Sunum Zamanlaması (~15 dk)

| Slayt | Konu | Süre |
|-------|------|------|
| 1 | Başlık | 0:45 |
| 2 | Problem | 1:15 |
| 3 | Hedefler | 1:00 |
| 4 | Teknolojiler | 1:15 |
| 5 | Mimari | 1:30 |
| 6 | İş akışı | 2:00 |
| 7 | Özellikler | 1:30 |
| 8 | Veritabanı | 1:00 |
| 9 | API | 1:00 |
| 10 | Güvenlik | 1:00 |
| 11 | Zorluklar | 1:15 |
| 12 | Sonuç | 1:30 |

## Olası Jüri Soruları

1. **Neden CLIP, ResNet değil?** → Zero-shot genelleme, metin-görsel hizalama, fine-tune edilebilir.
2. **Neden FAISS Flat?** → Katalog ~10K–100K, exact cosine, basitlik.
3. **Başarıyı nasıl ölçüyorsunuz?** → Recall@K, CTR, kategori eşleşme oranı.
4. **Neden MongoDB?** → Esnek scrape belgeleri, hızlı iterasyon.
5. **Subprocess vs gRPC?** → Mezuniyet kapsamı için daha basit dağıtım; worker pool gelecek iş.
