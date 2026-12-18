# Golden set sonuçları (canlı LLM)

Üretim: `npm run golden:canli` · 2026-12-18 23:09 UTC · model `google/gemini-3.1-flash-lite` · temperature 0 · 2 tur

| Ölçüt | Sonuç |
|---|---|
| `type` doğruluğu | **10/10** |
| Şema doğrulamasından geçen | **10/10** |
| Ana alan eşleşmesi (ort.) | 100% |
| 2 turda aynı kutu tanımı (reason hariç) | 9/10 |
| 2 turda birebir aynı yanıt (reason dahil) | 6/10 |
| Ortalama / p95 süre | 1297 ms / 1850 ms |
| Sorgu başına ortalama maliyet | $0.00052 (~0.52 $ / 1000 sorgu) |

| # | Niyet | Beklenen | Gelen | Şema | Alan | ms |
|---|---|---|---|---|---|---|
| g01 | Final sınavıma geri sayım koy, 15 Ocak 2027 09:00 | countdown | countdown ✅ | ✅ | 100% | 1716 |
| g02 | Bugünkü yapılacaklarım: ödevi bitir, markete git, spor | todo | todo ✅ | ✅ | 100% | 1538 |
| g03 | İstanbul hava durumu | weather | weather ✅ | ✅ | 100% | 1200 |
| g04 | Tokyo saati | clock | clock ✅ | ✅ | 100% | 880 |
| g05 | GitHub, YouTube ve Classroom bağlantıları | link | link ✅ | ✅ | 100% | 1193 |
| g06 | Bu haftaki çalışma saatlerim grafik: Pzt=2, Sal=3, Çar=1, Per=4, Cum=2 | chart | chart ✅ | ✅ | 100% | 1328 |
| g07 | Not al: annemi akşam ara | note | note ✅ | ✅ | 100% | 1520 |
| g08 | Alışveriş listesi: süt, ekmek, yumurta | todo | todo ✅ | ✅ | 100% | 1239 |
| g09 | Londra ve New York saatlerini yan yana göster | clock | clock ✅ | ✅ | 100% | 1154 |
| g10 | Yılbaşına kaç gün kaldı, ilerleme çubuğuyla göster | countdown | countdown ✅ | ✅ | 100% | 1940 |
