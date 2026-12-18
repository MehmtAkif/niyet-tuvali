// Niyet → kutu tanımı. LLM (OpenRouter) önce; olmazsa yerel kural; o da olmazsa anlaşılır hata.
// fetch dışarıdan verilebilir: testler ağa çıkmadan başarı, zaman aşımı, bozuk JSON ve şema hatasını sınar.
import { LLM_SEMASI, TURLER, kutuyaCevir, SemaHatasi } from "../src/sema.js";
import { yerelCozumle } from "../src/yerel.js";

export const API_URL = "https://openrouter.ai/api/v1/chat/completions";
export const VARSAYILAN_MODEL = "google/gemini-3.1-flash-lite";
export const MAX_NIYET = 400;

export const SISTEM = `Sen bir "niyet → kutu" seçicisisin. Kullanıcının boş bir web tuvali var; isteğini, aşağıdaki
hazır kutu türlerinden BİRİNE çevirip yalnızca JSON döndürürsün. HTML, kod ya da açıklama yazmazsın.

Kutu türleri ve doldurulacak alanlar (diğer alanlar null):
- note: not, hatırlatma, alıntı → text
- todo: yapılacaklar / alışveriş / kontrol listesi → items (kısa maddeler; kullanıcı madde vermediyse boş dizi)
- countdown: bir tarihe geri sayım → target (ISO 8601, kullanıcının saat dilimi ofsetiyle), progress (ilerleme çubuğu istenirse true)
- clock: bir ya da birkaç şehrin saati → zones [{label: Türkçe şehir adı, timezone: IANA adı, örn. Europe/Istanbul}] (en çok 4)
- link: sık kullanılan bağlantılar → links [{label, url}] (yalnızca https adresleri; tahmin ettiğin resmi ana sayfalar olabilir)
- weather: bir şehrin hava durumu → city (şehir adı)
- chart: sayısal veri → labels ve values (aynı uzunlukta), unit (varsa)

Kurallar:
- title: Türkçe, kısa (en çok 40 karakter).
- w (1-6 sütun) ve h (1-4 satır): içeriğe uygun küçük bir boyut öner.
- Göreli tarihleri ("yarın", "cuma", "15 ocakta") verilen "simdi" ve "saat_dilimi"ne göre çöz; saat yoksa 09:00.
- "mevcut" alanı varsa kullanıcı o kutuyu düzenlemek istiyor: istenen değişikliği uygula, geri kalanını koru ve
  kutunun TAM yeni tanımını döndür. Açıkça istenmedikçe türü değiştirme.
- İstek hiçbir türe uymuyorsa ya da zararlı/ilgisizse type="none" ver ve reason'a nedenini kısa Türkçe yaz.
- reason: seçimin gerekçesi, en çok 100 karakter.`;

export function istekGovdesi({ niyet, mevcut, simdi, saatDilimi }, model = VARSAYILAN_MODEL) {
  const kullanici = { istek: niyet, simdi, saat_dilimi: saatDilimi };
  if (mevcut) kullanici.mevcut = mevcut;
  const govde = {
    model,
    messages: [
      { role: "system", content: SISTEM },
      { role: "user", content: JSON.stringify(kullanici) },
    ],
    response_format: { type: "json_schema", json_schema: { name: "kutu", strict: true, schema: LLM_SEMASI } },
    provider: { require_parameters: true },
    temperature: 0,
    max_tokens: 600,
    usage: { include: true },
  };
  return govde;
}

export function yanitiAyikla(govde) {
  const icerik = govde?.choices?.[0]?.message?.content;
  if (typeof icerik !== "string" || !icerik.trim()) throw new SemaHatasi("Model boş yanıt verdi.");
  const temiz = icerik.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "");
  try {
    return JSON.parse(temiz);
  } catch {
    throw new SemaHatasi("Model geçerli JSON döndürmedi.");
  }
}

async function llmCagir(girdi, { apiKey, model, fetchFn, zamanAsimiMs }) {
  const kontrol = new AbortController();
  const zamanlayici = setTimeout(() => kontrol.abort(), zamanAsimiMs);
  try {
    const yanit = await fetchFn(API_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "X-Title": "niyet-tuvali" },
      body: JSON.stringify(istekGovdesi(girdi, model)),
      signal: kontrol.signal,
    });
    if (!yanit.ok) throw new Error(`OpenRouter HTTP ${yanit.status}`);
    const govde = await yanit.json();
    return { ham: yanitiAyikla(govde), maliyet: govde?.usage?.cost ?? null };
  } catch (e) {
    if (e?.name === "AbortError") throw new Error(`Model ${Math.round(zamanAsimiMs / 1000)} sn içinde yanıt vermedi`);
    throw e;
  } finally {
    clearTimeout(zamanlayici);
  }
}

/**
 * @returns {Promise<{ok:true, kutu, kaynak:"llm"|"yerel", gerekce, uyari?, ms, maliyet} | {ok:false, hata, ms}>}
 */
export async function kutuIste(girdi, secenek = {}) {
  const t0 = Date.now();
  const sure = () => Date.now() - t0;
  const niyet = String(girdi?.niyet ?? "").trim();
  if (!niyet) return { ok: false, hata: "Ne görmek istediğini yazmalısın.", ms: sure() };
  if (niyet.length > MAX_NIYET) return { ok: false, hata: `İstek çok uzun (en çok ${MAX_NIYET} karakter).`, ms: sure() };

  const mevcut = girdi.mevcut && TURLER.includes(girdi.mevcut.type) ? girdi.mevcut : null;
  const simdi = girdi.simdi && !Number.isNaN(Date.parse(girdi.simdi)) ? girdi.simdi : new Date().toISOString();
  const saatDilimi = typeof girdi.saatDilimi === "string" && girdi.saatDilimi ? girdi.saatDilimi : "Europe/Istanbul";
  const temiz = { niyet, mevcut, simdi, saatDilimi };
  const oncekiKutu = girdi.oncekiKutu ?? null;

  const {
    apiKey = "", model = VARSAYILAN_MODEL, fetchFn = globalThis.fetch, zamanAsimiMs = 8000, cevrimdisi = false,
  } = secenek;

  let llmHatasi = null;
  if (cevrimdisi || !apiKey) {
    llmHatasi = cevrimdisi ? "çevrimdışı mod" : "sunucuda API anahtarı yok";
  } else {
    try {
      const { ham, maliyet } = await llmCagir(temiz, { apiKey, model, fetchFn, zamanAsimiMs });
      // Model "none" dediyse bu bilinçli bir ret: yerel kurala düşmeden kullanıcıya nedenini göster.
      if (ham?.type === "none") {
        const neden = String(ham.reason || "").trim() || "Bu istek tuvaldeki kutu türlerinden birine uymuyor.";
        return { ok: false, hata: neden, ms: sure(), maliyet, model };
      }
      const kutu = kutuyaCevir(ham, oncekiKutu, new Date(simdi));
      return { ok: true, kutu, kaynak: "llm", gerekce: String(ham.reason || "").slice(0, 120), ms: sure(), maliyet, model };
    } catch (e) {
      llmHatasi = e?.message || String(e);
    }
  }

  const yerel = yerelCozumle(niyet, mevcut, new Date(simdi));
  if (yerel) {
    try {
      const kutu = kutuyaCevir(yerel, oncekiKutu, new Date(simdi));
      return { ok: true, kutu, kaynak: "yerel", gerekce: "Kural tabanlı yedek çözümleyici", uyari: `Yapay zekâ kullanılamadı (${llmHatasi}); yerel kural kullanıldı.`, ms: sure(), maliyet: 0 };
    } catch { /* aşağıdaki hataya düş */ }
  }
  return { ok: false, hata: `Bu isteği bir kutuya çeviremedim. Yapay zekâ: ${llmHatasi}. Daha açık yazmayı dene (ör. "15 Ocak 09:00 finale geri sayım").`, ms: sure() };
}
