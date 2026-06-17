# Lookie — Savunma Konuşmacı Cue Kartları (Türkçe)

> **Kullanım:** Her kart ~60–90 sn. Slayt numarasına göre hızlı bakış.  
> **İpucu:** Kartları telefonda veya kağıtta tutun; slayttaki madde işaretlerini okumayın — bunları anlatın.

---

## KART 1 — Açılış (Slayt 1) · ~45 sn

**Ne söyle:**
- "Bitirme projem **Lookie** — görsel moda arama motoru."
- "Kullanıcı kıyafet fotoğrafı yükler → H&M, ASOS, Trendyol'dan benzer ürünler."
- "Bu CV + bilgi erişimi problemi; scraping'den Docker'a uçtan uca sistem."
- "7 iş paketinde geliştirdim."

**Vurgula:** Proje adı + uçtan uca kapsam (sadece model değil, tam sistem)

**Geçiş:** "Önce problemi anlatayım…"

---

## KART 2 — Problem (Slayt 2) · ~75 sn

**Ne söyle:**
- "Metin araması modada yetersiz — kullanıcı rengi/kesimi tarif edemez."
- "Kataloglar parçalı; Instagram'da gördüğünü 5 sitede aramak verimsiz."
- "Gerçek zorluk: sadece benzer görsel değil — veri + arama + sıralama + öğrenme pipeline'ı."

**Vurgula:** Kullanıcı senaryosu (Instagram ceket örneği)

**Geçiş:** "Bu problemi çözmek için şu hedefleri belirledim…"

---

## KART 3 — Hedefler (Slayt 3) · ~60 sn

**Ne söyle:**
- "7 İP: veri toplama → CLIP+FAISS → API → hibrit sıralama → frontend → test/deploy."
- "Nicel hedef: Recall@1/5/10 ile evaluate_accuracy.js."
- "Nitel hedef: çalışan demo + Docker ile tekrarlanabilir dağıtım."

**Vurgula:** Gantt'taki 7 faz (ekranda göster)

**Geçiş:** "Bu hedeflere ulaşmak için şu teknolojileri seçtim…"

---

## KART 4 — Teknolojiler (Slayt 4) · ~75 sn

**Ne söyle:**
- "React+Vite frontend — hafif, hızlı."
- "Node Express backend — HTTP, auth, sıralama."
- "Python CLIP+FAISS — ML olgun ekosistem; subprocess bridge, ayrı servis yok."
- "MongoDB — scrape belgeleri esnek şema."
- "Docker Compose — tek komutla deploy."

**Vurgula:** Neden polyglot? (her dil güçlü olduğu yerde)

**Geçiş:** "Bu teknolojiler şu mimaride birleşiyor…"

---

## KART 5 — Mimari (Slayt 5) · ~90 sn

**Ne söyle:**
- "3 katman: Sunum / Uygulama / Veri+ML."
- "Scraper: SiteProfile kayıt defteri — yeni site = yeni parser, çekirdek değişmez."
- "AI servis: embed → FAISS → bridge.py JSON stdout."
- "Backend: 4 aşamalı pipeline — FAISS, rerank, öğrenme, event."
- "Katmanlar birbirine gevşek bağlı — scraper ML'i çağırmaz."

**Vurgula:** Modülerlik + bağımsız test edilebilirlik

**Geçiş:** "Canlı akışta ne oluyor, adım adım…"

---

## KART 6 — İş Akışı (Slayt 6) · ~2 dk ⭐ ANA SLAYT

**Ne söyle:**
1. "Offline: scraper MongoDB + görseller doldurur."
2. "Offline: embed_dataset + FAISS build."
3. "Kullanıcı foto yükler → frontend sıkıştırır."
4. "Multer doğrular, temp dosya → Python bridge."
5. "FAISS top-K → MongoDB zenginleştirme."
6. "Hibrit rerank: %55 FAISS + kategori + fiyat + çeşitlilik."
7. "Öğrenme katmanı CTR boost — cold-start'ta kategori baz."
8. "Temp dosya silinir; sonuçlar UI'a döner."

**Vurgula:** Hibrit skor formülü (jüri teknik sorarsa hazır ol)

**Demo fırsatı:** Bu slayttan sonra canlı demo yapılabilir

**Geçiş:** "Sistemin öne çıkan özellikleri…"

---

## KART 7 — Özellikler (Slayt 7) · ~90 sn

**Ne söyle:**
- "15+ perakendeci profili."
- "Fine-tuning: son ViT bloğu, klasör adı = prompt."
- "Hibrit rerank + cinsiyet filtresi."
- "Geri bildirim öğrenmesi — sinir ağı eğitimi DEĞİL, istatistiksel CTR."
- "JWT, istek listesi, admin dashboard."

**Vurgula:** "CLIP demo değil, mühendislik sistemi"

**Geçiş:** "Veriler MongoDB'de şöyle modelleniyor…"

---

## KART 8 — Veritabanı (Slayt 8) · ~60 sn

**Ne söyle:**
- "3 koleksiyon: scrapedproducts, users, searchfeedback."
- "Scraper yazar, backend okur — embedding ref çoğaltma yok."
- "users: bcrypt hash, toPublicJSON güvenliği."
- "searchfeedback: restart sonrası event store hydrate."

**Vurgula:** Esnek şema + indeks stratejisi

**Geçiş:** "Bu verilere REST API üzerinden erişiliyor…"

---

## KART 9 — API (Slayt 9) · ~60 sn

**Ne söyle:**
- "Çekirdek: POST /api/search/image — multipart, opsiyonel JWT."
- "Auth: register/login/me — sıkı rate limit."
- "Feedback: click/impression — spam reddi HTTP 202."
- "Admin: /api/dashboard/overview."
- "Tutarlı yanıt zarfı: success, message, data."

**Vurgula:** Rate limit gerekçesi (search = Python maliyeti)

**Geçiş:** "Güvenlik katmanlarına geçeyim…"

---

## KART 10 — Güvenlik (Slayt 10) · ~60 sn

**Ne söyle:**
- "JWT + bcrypt — industry standard."
- "Upload: MIME+uzantı, 10MB, web root dışı temp, finally'de silme."
- "Rate limit: brute-force + search abuse koruması."
- "Production: CORS whitelist, JWT_SECRET zorunlu."
- "Login: genel hata mesajı — email enumeration yok."

**Vurgula:** Upload güvenliği (kullanıcı dosyası kabul ediyoruz)

**Geçiş:** "Geliştirmede karşılaştığım zorluklar…"

---

## KART 11 — Zorluklar (Slayt 11) · ~75 sn

**Ne söyle:**
- "Scraping kırılgan → SiteProfile deseni çözdü."
- "Node-Python bridge → JSON stdout, 502 hata yönetimi."
- "CLIP genel model → fine-tuning opsiyonel."
- "FAISS tek başına yetmedi → hibrit rerank."
- "Cold-start → kategori baz CTR fallback."
- "Her zorluk bir faz doğurdu — iteratif iyileştirme."

**Vurgula:** Problem → çözüm eşleşmesi (jüri mühendislik yaklaşımını görsün)

**Geçiş:** "Son olarak gelecek planlar ve sonuç…"

---

## KART 12 — Kapanış (Slayt 12) · ~90 sn

**Ne söyle:**
- "Gelecek: IVF indeks, kalıcı inference worker, mobil, çok modlu arama."
- "Lookie uçtan uca pipeline — scraping'den UI'a."
- "Modüler faz mimarisi, hibrit sıralama, Docker deploy."
- "Web mühendisliği + bilgisayarlı görü + bilgi erişimi birleşimi."
- "**Teşekkürler. Sorularınızı yanıtlamaya hazırım.**"

**Vurgula:** Akademik katkı + mühendislik olgunluğu

**Demo teklifi:** "İsterseniz canlı demo yapabilirim."

---

## HIZLI REFERANS — Jüri Soruları (30 sn cevaplar)

| Soru | Kısa cevap |
|------|------------|
| Neden CLIP? | Zero-shot, metin-görsel hizalama, fine-tune edilebilir |
| Neden FAISS Flat? | ~100K katalog, exact cosine, basit |
| Başarı metriği? | Recall@K, CTR, kategori eşleşme |
| Neden MongoDB? | Esnek scrape şeması |
| Subprocess neden? | Basit deploy; worker pool gelecek iş |
| Fine-tuning şart mı? | Hayır, opsiyonel; moda domain'inde iyileştirir |
| Öğrenme = ML eğitimi? | Hayır, istatistiksel CTR reweighting |
| Güvenlik eksikleri? | HTTPS proxy'de; OAuth/refresh token gelecek |

---

## DEMO SCRIPT (opsiyonel · ~2 dk)

1. `localhost:8080` aç — Lookie ana sayfa
2. Erkek/kadın filtresi göster
3. Ceket/pantolon fotoğrafı sürükle
4. "Benzer ürünleri bul" — gecikme ms'yi işaret et
5. Benzerlik %, çeşitlilik chip'lerini göster
6. Bir ürüne 👍 — geri bildirim kaydı
7. "Bu sonuç arkada 4 aşamalı pipeline'dan geçti" de

---

## ZAMAN KONTROL

- **10. dk:** Slayt 7–8 civarında olmalısınız
- **13. dk:** Slayt 11 (zorluklar)
- **15. dk:** Slayt 12 + sorular
- **Fazla uzarsan kısalt:** Slayt 8–9'u birleştir, API tablosunu söyleme okuma
