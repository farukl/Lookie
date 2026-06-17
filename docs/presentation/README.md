# Lookie Sunum Dosyaları — Kullanım Kılavuzu

Bu klasörde bitirme savunması için hazır sunum materyalleri bulunur.

## Dosyalar

| Dosya | Açıklama |
|-------|----------|
| `Lookie_Savunma_Sunumu_TR.pptx` | Hazır PowerPoint (12 slayt, Türkçe, konuşmacı notları dahil) |
| `Lookie_Savunma_Sunumu_TR.md` | Tam Türkçe sunum metni (slayt + notlar + görsel önerileri) |
| `Google_Slides_Outline_TR.txt` | Google Slides / PowerPoint'e kopyala-yapıştır outline |
| `Speaker_Cue_Cards_TR.md` | Savunma günü cue kartları (~60–90 sn/slayt) |
| `generate_pptx.py` | PPTX'i yeniden üretmek için script |

## PowerPoint (.pptx)

1. `Lookie_Savunma_Sunumu_TR.pptx` dosyasını Microsoft PowerPoint veya LibreOffice Impress ile açın.
2. **Görüntüle → Notlar** ile konuşmacı notlarını görün.
3. Her slayttaki `[GÖRSEL: ...]` yerlerine proje ekran görüntüleri ekleyin:
   - Ana sayfa: `frontend` çalışırken screenshot
   - Gantt: `sekiller/ornek_gantt_sema.JPG`
   - Mimari: draw.io veya slayt 5'teki mermaid diyagramı

### PPTX yeniden oluşturma

```bash
cd docs/presentation
python3 generate_pptx.py
```

## Google Slides

### Yöntem A — PPTX içe aktarma (önerilen)

1. [Google Drive](https://drive.google.com) → **Yeni → Dosya yükle**
2. `Lookie_Savunma_Sunumu_TR.pptx` yükleyin
3. Dosyaya sağ tık → **Birlikte aç → Google Slaytlar**
4. Gerekirse **Dosya → Google Slaytlar'a kopyala** ile düzenlenebilir kopya alın

### Yöntem B — Outline'dan slayt oluşturma

1. `Google_Slides_Outline_TR.txt` içeriğini Google Docs'a yapıştırın
2. Her `--- SLAYT N ---` satırını **Başlık 1** yapın
3. Madde işaretlerini normal metin/bullet olarak bırakın
4. Google Slides → **Dosya → İçe aktar → Slaytlar** → Docs dosyasını seçin
5. "Slaytları anahat olarak içe aktar" seçeneğini kullanın

## Savunma günü

- **Ana metin:** `Lookie_Savunma_Sunumu_TR.md` (tam notlar)
- **Hızlı bakış:** `Speaker_Cue_Cards_TR.md` (telefonda veya yazdırılmış)
- **Süre:** ~15 dk; Kart 6 (iş akışı) en uzun slayt (~2 dk)
- **Demo:** Cue kartlarındaki DEMO SCRIPT bölümüne bakın

## Görsel ekleme checklist

- [ ] Slayt 1: Ana sayfa screenshot
- [ ] Slayt 2: Problem karşılaştırma görseli
- [ ] Slayt 3: Gantt şeması
- [ ] Slayt 4–5: Mimari diyagram
- [ ] Slayt 6: İş akışı + dropzone/sonuç screenshot
- [ ] Slayt 7: ProductCard benzerlik % görüntüsü
- [ ] Slayt 8: ER diyagramı
- [ ] Slayt 9: API JSON yanıt örneği
- [ ] Slayt 12: Tam sonuç sayfası

## Önerilen sunum teması

- Arka plan: koyu veya beyaz minimal
- Vurgu rengi: `#4A90D9` (Gantt İP1 rengi — proje paletiyle uyumlu)
- Font: Arial veya Calibri (sunum salonu okunabilirliği)
