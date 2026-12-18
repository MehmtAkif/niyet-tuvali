# Niyet Tuvali · AI-native web tuvali

> YZM301 Yazılım Gerçekleme · Bonus Ödev (Kısım 2) · Mehmet Akif Demirci · 241478037

Giriş yapınca **bomboş bir tuval** açılır. Ne görmek istediğini yazarsın (ya da söylersin): *"15 Ocak sabah 9'daki final sınavıma geri sayım koy"*. Yapay zekâ bu niyeti bir **kutuya** çevirir, tuvalde önizlemesini gösterir ve sorar: **"Saklayayım mı?"** Evet dersen kutu tuvale sabitlenir. Kutuları sürükler, büyütür, küçültür, *"ilerleme çubuğu ekle"* gibi yeni bir istekle iyileştirir ya da silersin. Boş sayfa zamanla sana özel bir panoya dönüşür.

| | |
|---|---|
| **Canlı** | **https://niyet-tuvali-orpin.vercel.app** |
| **Demo videosu** | **https://youtu.be/IspzxDyU5YI** (72 sn, canlı sitede gerçek LLM ile) |
| **LLM** | OpenRouter · `google/gemini-3.1-flash-lite` · `temperature: 0` · JSON şeması (strict) |
| **Sorgu başına maliyet** | ≈ **$0.0005** (golden set ortalaması; 1000 sorgu ≈ 0.52 $) |

![Dolu tuval](docs/ekranlar/4-dolu-tuval.png)

| Boş tuval | Önizleme: "Saklayayım mı?" | İyileştirme: "Tokyo'yu da ekle" |
|---|---|---|
| ![Boş tuval](docs/ekranlar/2-bos-tuval.png) | ![Önizleme](docs/ekranlar/3-onizleme.png) | ![Düzenleme](docs/ekranlar/5-duzenleme.png) |

## Zorunlu özellikler

| # | Özellik | Nasıl? | Test |
|---|---|---|---|
| Z1 | Giriş | Kullanıcı adıyla yerel oturum. Her kullanıcı adının tuvali ayrı bir `localStorage` anahtarında durur; çıkış yapıp başka adla girince başka tuval açılır. | e2e Z1 |
| Z2 | Boş tuval | İlk girişte hiç kutu yok; yalnız örnek istekler gösterilir. | e2e Z1+Z2, ekran testi |
| Z3 | Niyetten kutu | Yazı ya da ses (Web Speech API, `tr-TR`) → `/api/kutu` → LLM bir **kutu tanımı (JSON)** seçer. | e2e Z3, golden |
| Z4 | "Saklayayım mı?" | Kutu önce kesik çizgili önizleme olarak gelir. **Evet** → sabitlenir, **Hayır** (veya Esc) → kaybolur. | e2e Z3+Z4 |
| Z5 | Pin, taşı, boyutlandır | 6 sütunlu ızgara. Başlıktan sürükle, sağ alt tutamaktan boyutlandır ya da − / + düğmeleri. Çakışan kutular aşağı itilir. | e2e Z5, 500 adımlık rastgele çakışma testi |
| Z6 | Düzenle ve sil | ✎ ile kutu seçilir, yeni istek mevcut kutuyla birlikte LLM'e gider. Değişiklik yine önizleme ve onayla gelir. 🗑 siler; **Geri al** ile geri gelir. | e2e Z6 |
| Z7 | Kalıcılık | Konum, boyut, içerik ve yapılacak işaretleri `localStorage`'da. Yenileme ve yeniden giriş sonrası aynı yerde durur. | e2e Z7 |
| Z8 | Canlı yayın | Vercel: statik sayfa + tek serverless fonksiyon (`api/kutu.js`). | — |
| Z9 | Güvenli hata yönetimi | Zaman aşımı (sunucu 8 sn, tarayıcı 15 sn), HTTP hatası, bozuk JSON, şema dışı çıktı → önce **yerel kural tabanlı yedek** denenir, o da olmazsa anlaşılır Türkçe mesaj çıkar. Bozuk kayıt, depolama hatası ve yakalanmamış hatalar sayfayı çökertmez. | e2e Z9, `tests/llm.test.js` |

## Mimari

```mermaid
flowchart LR
  K[Kullanıcı<br/>yazı / ses] --> UI[index.html + src/app.js<br/>ızgara, önizleme, onay]
  UI -- "POST /api/kutu<br/>{niyet, mevcut?, simdi, saatDilimi}" --> F[api/kutu.js<br/>Vercel fonksiyonu]
  F --> L[api/_llm.js]
  L -- "json_schema strict<br/>temperature 0" --> OR[(OpenRouter<br/>gemini-3.1-flash-lite)]
  L -- "LLM yoksa / bozuksa" --> Y[src/yerel.js<br/>kural tabanlı yedek]
  L --> S[src/sema.js<br/>doğrula + normalize et]
  S -- "kutu tanımı (JSON)" --> UI
  UI --> B[src/kutular.js<br/>hazır bileşenler]
  UI <--> D[(localStorage<br/>kullanıcı başına tuval)]
  B -. hava .-> OM[(Open-Meteo)]
```

**Neden HTML değil JSON?** LLM serbest HTML/JS üretmez. Yalnız şu katalogdan bir tür seçer ve alanlarını doldurur: `note`, `todo`, `countdown`, `clock`, `link`, `weather`, `chart` (ya da uygun değilse `none` + gerekçe). Bu, Ödev 9'daki *"decision, not generate"* ilkesinin aynısı.

- `src/sema.js` her çıktıyı doğrular. Bilinmeyen tür, geçersiz tarih ya da saat dilimi, `javascript:` bağlantısı, eşit olmayan grafik dizileri reddedilir. Boyutlar ızgaraya sığdırılır.
- Kutular `textContent` ile çizilir; modelin yazdığı hiçbir metin HTML olarak çalışmaz (e2e'de XSS testi var).
- API anahtarı yalnız Vercel ortam değişkeninde (`OPENROUTER_API_KEY`) durur; tarayıcıya hiç gitmez, repoda yok (`.env` → `.gitignore`).
- Hava durumu anahtarsız [Open-Meteo](https://open-meteo.com) ile alınır.

### Dosyalar

```
index.html            sayfa (giriş + tuval + komut çubuğu)
src/app.js            akış: giriş, önizleme/onay, düzenle, sil, sürükle-bırak, ses
src/sema.js           kutu kataloğu, LLM JSON şeması, doğrulama
src/yerlesim.js       ızgara: ilk boş yer, çakışmada aşağı itme (saf fonksiyonlar)
src/kutular.js        7 hazır bileşen (güvenli DOM)
src/yerel.js          LLM yokken çalışan kural tabanlı çözümleyici
src/depo.js           oturum + localStorage kalıcılığı
api/kutu.js           Vercel serverless uç noktası
api/_llm.js           OpenRouter çağrısı, zaman aşımı, yedeğe düşme
eval/golden.json      10 niyet + beklenen kutu
tools/sunucu.mjs      yerel geliştirme sunucusu (Vercel fonksiyonunu da çalıştırır)
tools/golden_canli.mjs  golden seti canlı LLM'e sorar, rapor + kayıt üretir
```

## Kurulum

```bash
git clone https://github.com/MehmtAkif/niyet-tuvali.git
cd niyet-tuvali
npm install
cp .env.example .env          # OPENROUTER_API_KEY=... yaz (isteğe bağlı)
npm run sunucu                # http://localhost:8097
```

Anahtar yoksa ya da `node tools/sunucu.mjs --cevrimdisi` ile açarsan uygulama yine çalışır; niyetler yerel kural tabanlı çözümleyiciyle kutuya çevrilir.

**Vercel'e yayınlama:** Repoyu Vercel'de *Import* et (framework: *Other*, build komutu yok). *Settings → Environment Variables*'a `OPENROUTER_API_KEY` ekle ve yeniden yayınla.

## Testler (18 Aralık dersi: AI çıktısını test etmek)

```bash
npm test               # 53 birim testi (ağsız, ~0.2 sn)
npm run test:e2e       # 12 Playwright testi: Z1–Z9 + ekran görüntüsü karşılaştırması
npm run golden:canli   # golden seti canlı LLM'e sorar (≈ $0.01)
```

**Determinizm.** `temperature: 0`, sabit model (`google/gemini-3.1-flash-lite`), sabit sistem talimatı, `strict` JSON şeması, `provider.require_parameters`. Golden testinde zaman da sabit (`simdi: 2026-12-19T10:00+03:00`). Bu yüzden aynı niyet her seferinde aynı istek gövdesini üretir; bunu bir test doğruluyor.

**Golden set** ([`eval/golden.json`](eval/golden.json)): 10 niyet, 7 türün hepsi. Her biri için beklenen kutu tanımı var.
- Beklenen tanımların hepsi şemadan geçiyor.
- Yerel yedek çözümleyici 10/10 doğru türü buluyor.
- Canlı LLM yanıtları [`eval/golden_kayit.json`](eval/golden_kayit.json)'a kaydedilip testte **ağsız yeniden oynatılıyor**. Böylece CI'da anahtar ve para gerekmeden `type` doğruluğu kontrol ediliyor.

Son canlı çalıştırma ([`eval/golden_rapor.md`](eval/golden_rapor.md)):

| Ölçüt | Sonuç |
|---|---|
| `type` doğruluğu | **10/10** |
| Şema doğrulamasından geçen | **10/10** |
| Ana alan eşleşmesi (tarih, maddeler, şehir, saat dilimi…) | **%100** |
| 2 turda aynı kutu tanımı (`reason` metni hariç) | 9/10 |
| Ortalama / p95 süre | ~1.3 sn / ~1.9 sn |
| Sorgu başına maliyet | ≈ $0.0005 |

> Not: `temperature: 0` ile bile sağlayıcı tarafında küçük farklar oluyor (çoğunlukla serbest metin olan `reason` alanında). Kutunun kendisi 10 örneğin 9'unda iki turda birebir aynıydı. Bu yüzden testler ham metni değil, **tür doğruluğunu ve şemayı** ölçüyor.

**Ekran görüntüsü testi** ([`tests/e2e/ekran.spec.js`](tests/e2e/ekran.spec.js)): saat `page.clock` ile sabitlenir, hava servisi taklit edilir, tuval sabit bir kayıtla açılır. Ardından `toHaveScreenshot` ile boş ve dolu tuval referans görüntüyle (`tests/e2e/__ekranlar__/`) karşılaştırılır (en fazla %1 piksel farkı).

**Uçtan uca testler** ([`tests/e2e/tuval.spec.js`](tests/e2e/tuval.spec.js)): Z1–Z7 ve Z9'u gerçek Chrome'da gerçek fare sürüklemesiyle sınar. API 500, ağ kopması, bozuk yanıt, model zaman aşımı, bozuk `localStorage` ve XSS denemesi de bunlara dahil.

| Paket | Sonuç |
|---|---|
| `npm test` | 53/53 ✅ |
| `npm run test:e2e` | 12/12 ✅ |

## Sınırlar

- Oturum bu tarayıcıya bağlı (ödevde izin verilen "kullanıcı adı ile yerel oturum"). Şifre yok; aynı tarayıcıyı kullanan biri başka bir kullanıcı adının tuvalini açabilir. Gerçek ürün için Supabase Auth + veritabanı bir sonraki adım.
- Tuval masaüstü için tasarlandı; dar ekranda 6 sütun küçülerek korunur.
- Kutu kataloğu 7 türle sınırlı. Bu bilinçli bir tercih: yeni bir tür eklemek için `sema.js`'e alan, `kutular.js`'e bileşen ve golden sete örnek eklemek yetiyor.

## Yapay zekâ kullanımı

Kod, testler ve bu README Claude (Claude Code) ile birlikte yazıldı. Tasarım kararları, testlerin ve videonun kontrolü bana ait.
