#!/usr/bin/env python3
"""Generate Lookie graduation defense PowerPoint (Turkish)."""

from pathlib import Path

from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.enum.text import PP_ALIGN

OUTPUT = Path(__file__).parent / "Lookie_Savunma_Sunumu_TR.pptx"

SLIDES = [
    {
        "title": "Lookie: Yapay Zeka Destekli Görsel Moda Arama Motoru",
        "bullets": [
            "Bitirme Projesi — Bilgisayar Mühendisliği",
            "Faruk Laçin",
            "Kıyafet fotoğrafı yükle → çoklu perakendeciden görsel olarak benzer ürünleri bul",
            "Veri toplama · ML gömme · sıralama motoru · web arayüzü",
            "7 entegre iş paketi (İP 1–7) ile modüler mimari",
        ],
        "notes": (
            "Günaydın/iyi günler. Bitirme projem Lookie, görsel moda arama motorudur. "
            "Kullanıcı bir kıyafet fotoğrafı yükler; sistem H&M, ASOS, Trendyol ve Shopify "
            "markalarından görsel olarak benzer ürünleri bulur. Bu, bilgisayarlı görü ve "
            "bilgi erişimi problemidir. Proje web scraping, derin öğrenme, vektör arama, "
            "akıllı yeniden sıralama ve Docker ile dağıtımı kapsar."
        ),
    },
    {
        "title": "Problem Tanımı: Neden Görsel Moda Araması?",
        "bullets": [
            "Metin tabanlı arama, stil/kesim/desen/rengi tanımlayamayan kullanıcılarda yetersiz kalır",
            "Moda katalogları birçok perakendeci arasında parçalıdır",
            "Kullanıcılar anahtar kelime yerine fotoğrafla arama yapar",
            "Kullanılabilir sistem: katalog verisi + ölçeklenebilir görsel benzerlik + vektör mesafesinin ötesinde sıralama",
            "Boşluk: scraping → CLIP → hibrit sıralama → geri bildirim öğrenmesi entegrasyonu",
        ],
        "notes": (
            "Geleneksel e-ticaret araması metne dayanır. Modada bu hızla yetersiz kalır. "
            "Kullanıcı Instagram'da bir ceket görür ama kesimi veya rengi adlandıramaz. "
            "Kataloglar da dağınıktır. Lookie, tek bir demo model değil; uçtan uca açık "
            "bir pipeline sunar."
        ),
    },
    {
        "title": "Proje Hedefleri",
        "bullets": [
            "Otomatik web scraping ile çok kaynaklı moda ürün kataloğu",
            "Moda verisi üzerinde isteğe bağlı fine-tuning destekli CLIP gömmeleri",
            "FAISS ile binlerce ürün görselinde hızlı benzerlik araması",
            "Çok aşamalı sıralama: FAISS → sezgisel/gelişmiş rerank → öğrenme katmanı",
            "Sürükle-bırak, cinsiyet filtresi ve sıralama destekli React arayüzü",
            "JWT kimlik doğrulama, arama geçmişi, kayıtlı ürünler, tıklama geri bildirimi",
            "Docker Compose ile tekrarlanabilir dağıtım",
            "Recall@1/5/10 metrikleri ile değerlendirme",
        ],
        "notes": (
            "Hedefler yedi iş paketiyle hizalandı. Veri toplama, CLIP+FAISS, REST API, "
            "hibrit sıralama, kullanıcı deneyimi ve metrikler. Başarı hem çalışan demo "
            "hem de evaluate_accuracy.js ile nicel ölçümle değerlendirildi."
        ),
    },
    {
        "title": "Kullanılan Teknolojiler ve Seçim Gerekçeleri",
        "bullets": [
            "Frontend: React 19 + Vite — bileşen modeli, hızlı geliştirme",
            "Backend: Node.js + Express 5 — async I/O, Python subprocess köprüsü",
            "ML: Python, CLIP (open_clip), FAISS — SOTA gömmeler, hızlı ANN",
            "Veritabanı: MongoDB + Mongoose — esnek şema, scraping uyumu",
            "Scraper: TypeScript + Cheerio + Axios — tip güvenli site parser'ları",
            "Kimlik: JWT + bcryptjs — durumsuz API kimlik doğrulama",
            "Dağıtım: Docker Compose + nginx — çok servisli tekrarlanabilir stack",
        ],
        "notes": (
            "Polyglot micro-pipeline mimarisi. ML Python'da kalır; Node HTTP ve sıralamayı "
            "yönetir. bridge.py ile child_process entegrasyonu ayrı ML servisi gerektirmez. "
            "MongoDB perakendeciye göre değişen alanları destekler. FAISS IndexFlatIP "
            "100K'ya kadar katalog için exact cosine similarity sağlar."
        ),
    },
    {
        "title": "Sistem Mimarisi",
        "bullets": [
            "Üç katman: Sunum · Uygulama · Veri/ML",
            "İP1 Scraper (TS): fetch → parse → görsel indir → MongoDB",
            "İP2 AI Service (Python): embed → FAISS indeks → CLI köprü",
            "İP3–8 Backend (Node): arama, rerank, auth, feedback, metrikler",
            "Frontend (React): yükleme UI, sonuç grid'i, geri bildirim",
            "Artefaktlar: embeddings.npy, faiss.index, image_ids.json",
            "İsteğe bağlı Redis profili: kalıcı event store",
        ],
        "notes": (
            "Mimari faz bazında modüler. Scraper SiteProfile kayıt defteri kullanır; "
            "yeni perakendeci eklemek çekirdek kodu değiştirmez. Python HTTP sunmaz; "
            "frontend vektör indeksine doğrudan erişmez. imageSearchService dört aşamalı "
            "pipeline çalıştırır."
        ),
    },
    {
        "title": "Uygulama İş Akışı",
        "bullets": [
            "1. Offline: Scraper ürün toplar → görseller kaydedilir → MongoDB dolar",
            "2. Offline: embed_dataset.py → vector_index.py build",
            "3. Kullanıcı JPG/PNG (max 10 MB) yükler",
            "4. Frontend sıkıştırır → POST /api/search/image",
            "5. Backend temp dosya → Python bridge → FAISS top-K",
            "6. MongoDB ile zenginleştirme (başlık, fiyat, URL)",
            "7. Gelişmiş rerank + cinsiyet filtresi",
            "8. CTR/oturum tercihi ile öğrenme katmanı",
            "9. Sonuçlar + gecikme metrikleri UI'a döner",
            "10. 👍/👎 → /api/feedback/click → gelecek sıralama iyileşmesi",
        ],
        "notes": (
            "Tipik arama isteğini adım adım anlatın. Multer MIME+uzantı doğrular. "
            "Hibrit skor: %55 FAISS, %20 kategori, %10 görsel sezgi, %10 fiyat, %5 çeşitlilik. "
            "Cold-start: yeni ürünler kategori baz CTR'ye düşer. Temp dosyalar finally'de silinir."
        ),
    },
    {
        "title": "Temel Özellikler",
        "bullets": [
            "CLIP ViT-B/32 gömmeleri, FAISS cosine similarity",
            "İsteğe bağlı moda fine-tuning (son ViT bloğu + projection)",
            "15+ site profili (H&M, ASOS, Trendyol, Shopify markaları)",
            "Erkek / kadın / tümü cinsiyet filtresi",
            "Hibrit rerank: kategori zekâsı, çeşitlilik, fiyat normalizasyonu",
            "Geri bildirim öğrenmesi: impression/click, spam reddi, oturum kişiselleştirme",
            "JWT auth, arama geçmişi, istek listesi, kategori tercihleri",
            "Admin dashboard: global CTR, sistem sağlığı",
            "İstemci optimizasyonları: sıkıştırma, debounce, önbellek",
            "evaluate_accuracy.js — Recall@1/5/10",
        ],
        "notes": (
            "Lookie'yi basit CLIP demosundan ayıran özellikler. Fine-tuning klasör adlarından "
            "prompt üretir. Öğrenme katmanı sinir ağı eğitimi değil; istatistiksel CTR "
            "ağırlıklandırmasıdır. UI benzerlik %, çeşitlilik ve gecikme gösterir."
        ),
    },
    {
        "title": "Veritabanı Tasarımı (MongoDB — lookieDB)",
        "bullets": [
            "scrapedproducts: productId, title, price, category, gender, sourceUrl, embedding ref",
            "users: email, passwordHash, preferredCategories, searchHistory[], savedProducts[]",
            "searchfeedback: sessionId, type (impression|click), position, rankingMode",
            "Scraper yazar; backend okur; AI servis embedding referansı ekler",
            "İndeksler: productId, email, sessionId — yüksek frekanslı sorgular",
            "toPublicJSON() — passwordHash API'de asla sızmaz",
        ],
        "notes": (
            "MongoDB perakendeciye göre değişen belgeler için seçildi. Embedding referansı "
            "ürün metadata'sını çoğaltmaz. searchfeedback event store'u yeniden başlatmada "
            "hydrate eder. searchHistory 20 kayıtla sınırlıdır."
        ),
    },
    {
        "title": "REST API Yapısı",
        "bullets": [
            "POST /api/search/image — görsel arama (multipart, opsiyonel JWT)",
            "POST /api/auth/register · login · GET /api/auth/me",
            "GET /api/user/profile · POST save-product · GET saved-products",
            "POST /api/feedback/click · impression",
            "GET /api/metrics/global · GET /api/dashboard/overview (admin)",
            "GET /api/static/images/* — yerel ürün görselleri",
            "Yanıt zarfı: { success, message, data }",
            "Rate limit: global 300, auth 20, search 60 / 15 dk",
        ],
        "notes": (
            "Çekirdek endpoint POST /api/search/image. Giriş yapmış kullanıcı user:{id} "
            "oturumu alır. Düşük kaliteli tıklamalar HTTP 202 ile reddedilir. "
            "Production'da CORS whitelist ile korunur."
        ),
    },
    {
        "title": "Güvenlik Önlemleri",
        "bullets": [
            "JWT (HS256) + bcrypt (10 round) parola hash",
            "Rol tabanlı erişim: user vs admin",
            "express-rate-limit — katmanlı limitler",
            "Production CORS whitelist (CORS_ORIGINS)",
            "Upload: MIME+uzantı, 10 MB, benzersiz temp ad, işlem sonrası silme",
            "E-posta doğrulama, min 8 karakter parola, topK max 50",
            "Login hatası genel mesaj — e-posta numaralandırma yok",
            "Production'da JWT_SECRET zorunlu; .env VCS dışında",
        ],
        "notes": (
            "Upload güvenliği kritik: dosyalar web root dışında /tmp/uploads'ta. "
            "Her arama Python subprocess maliyeti taşır; search limiter bunu korur. "
            "HTTPS reverse proxy katmanında varsayılır."
        ),
    },
    {
        "title": "Geliştirme Sırasında Karşılaşılan Zorluklar",
        "bullets": [
            "Çoklu site scraping kırılganlığı → SiteProfile kayıt defteri deseni",
            "Node ↔ Python entegrasyonu → subprocess, JSON stdout, 502 hata yönetimi",
            "Pretrained CLIP moda boşluğu → isteğe bağlı fine-tuning",
            "Ham FAISS yetersizliği → çok aşamalı rerank + cinsiyet filtresi",
            "Cold-start → kategori baz CTR + sönümlendirilmiş boost",
            "Cinsiyet filtresi aday havuzu → faissCandidateCount ile over-fetch",
            "Performans vs doğruluk → env bayrakları ile A/B mod geçişi",
            "Artımlı embedding → kararlı FAISS satır pozisyonları",
        ],
        "notes": (
            "Her zorluk faz mimarisini şekillendirdi. ScrapingBee JS render gerektiren "
            "siteler için kullanılır. evaluate_accuracy.js sıralama iyileştirmelerini "
            "doğruladı."
        ),
    },
    {
        "title": "Gelecek İyileştirmeler ve Sonuç",
        "bullets": [
            "FAISS IVF/PQ — milyon ölçekli katalog",
            "Kalıcı Python inference worker — subprocess gecikmesini azalt",
            "Mobil uygulama (React Native) — kamera öncelikli arama",
            "Çok modlu arama: görsel + metin sorgusu",
            "OAuth2, refresh token, e-posta doğrulama",
            "Otomatik scraper sağlık izleme",
            "SONUÇ: Uçtan uca görsel moda arama pipeline'ı",
            "Modüler faz tasarımı · hibrit sıralama · Docker dağıtımı",
            "Web mühendisliği + bilgisayarlı görü + bilgi erişimi entegrasyonu",
        ],
        "notes": (
            "Lookie sadece CLIP sarmalayıcı değil; veri alımından UI'a tam mühendislik "
            "sistemidir. En etkili iyileştirme kalıcı inference worker olur. "
            "Teşekkürler — sorularınızı yanıtlamaya hazırım. Canlı demo mümkün."
        ),
    },
]


def add_slide(prs, slide_data, is_title=False):
    if is_title:
        layout = prs.slide_layouts[0]
    else:
        layout = prs.slide_layouts[1]

    slide = prs.slides.add_slide(layout)
    slide.shapes.title.text = slide_data["title"]

    if is_title:
        if slide.placeholders:
            for ph in slide.placeholders:
                if ph.placeholder_format.idx == 1:
                    tf = ph.text_frame
                    tf.clear()
                    for i, bullet in enumerate(slide_data["bullets"]):
                        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
                        p.text = bullet
                        p.level = 0
                        p.font.size = Pt(18)
                    break
    else:
        body = slide.placeholders[1]
        tf = body.text_frame
        tf.clear()
        for i, bullet in enumerate(slide_data["bullets"]):
            p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
            p.text = bullet
            p.level = 0
            p.font.size = Pt(16)

    notes_slide = slide.notes_slide
    notes_slide.notes_text_frame.text = slide_data["notes"]
    return slide


def main():
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)

    for i, slide_data in enumerate(SLIDES):
        add_slide(prs, slide_data, is_title=(i == 0))

    prs.save(OUTPUT)
    print(f"Created: {OUTPUT}")


if __name__ == "__main__":
    main()
