// api/_llm.js: ağa çıkmadan başarı, zaman aşımı, HTTP hatası, bozuk JSON, şema dışı çıktı ve ret (Z9).
import { test } from "node:test";
import assert from "node:assert/strict";
import { kutuIste, istekGovdesi, yanitiAyikla, MAX_NIYET } from "../api/_llm.js";
import { duz, sahteFetch, jsonYanit, llmYanit } from "./yardimci.js";

const SIMDI = "2026-12-19T10:00:00+03:00";
const girdi = (niyet, ek = {}) => ({ niyet, simdi: SIMDI, saatDilimi: "Europe/Istanbul", ...ek });

test("başarılı LLM yanıtı kutuya çevrilir, maliyet ve gerekçe döner", async () => {
  const f = sahteFetch(llmYanit(duz({ type: "weather", title: "Samsun", city: "Samsun", reason: "hava isteği" }), 0.0004));
  const s = await kutuIste(girdi("Samsun hava"), { apiKey: "k", fetchFn: f });
  assert.equal(s.ok, true);
  assert.equal(s.kaynak, "llm");
  assert.equal(s.kutu.props.city, "Samsun");
  assert.equal(s.maliyet, 0.0004);
  assert.equal(s.gerekce, "hava isteği");
  assert.equal(f.cagrilar[0].headers.Authorization, "Bearer k");
});

test("istek gövdesi: sistem talimatı, kullanıcı JSON'u, düzenlemede mevcut kutu", () => {
  const g = istekGovdesi({ niyet: "x", simdi: SIMDI, saatDilimi: "Europe/Istanbul", mevcut: { type: "note" } });
  assert.equal(g.messages[0].role, "system");
  assert.deepEqual(JSON.parse(g.messages[1].content), { istek: "x", simdi: SIMDI, saat_dilimi: "Europe/Istanbul", mevcut: { type: "note" } });
  assert.equal(g.temperature, 0);
});

test("zaman aşımında yerel kurala düşer ve kullanıcıyı uyarır", async () => {
  const yavas = (secenek) => new Promise((_, reddet) => {
    secenek.signal.addEventListener("abort", () => reddet(Object.assign(new Error("iptal"), { name: "AbortError" })));
  });
  const s = await kutuIste(girdi("Tokyo saati"), { apiKey: "k", fetchFn: sahteFetch(yavas), zamanAsimiMs: 30 });
  assert.equal(s.ok, true);
  assert.equal(s.kaynak, "yerel");
  assert.match(s.uyari, /yanıt vermedi/);
});

test("HTTP 500, bozuk JSON ve şema dışı çıktı yerel kurala düşer", async () => {
  const durumlar = [
    jsonYanit({ error: "x" }, 500),
    llmYanit("bu json değil {"),
    llmYanit(duz({ type: "countdown", target: "bilmiyorum" })),
    jsonYanit({ choices: [] }),
  ];
  for (const c of durumlar) {
    const s = await kutuIste(girdi("İstanbul hava durumu"), { apiKey: "k", fetchFn: sahteFetch(c) });
    assert.equal(s.ok, true);
    assert.equal(s.kaynak, "yerel");
    assert.equal(s.kutu.type, "weather");
  }
});

test("ağ hatası + yerel kural da tanımazsa anlaşılır hata döner (fırlatmaz)", async () => {
  const s = await kutuIste(girdi("asdf qwer"), { apiKey: "k", fetchFn: async () => { throw new TypeError("fetch failed"); } });
  assert.equal(s.ok, false);
  assert.match(s.hata, /çeviremedim/);
  assert.match(s.hata, /fetch failed/);
});

test("model 'none' derse yerel kurala düşmeden gerekçe gösterilir", async () => {
  const f = sahteFetch(llmYanit(duz({ type: "none", reason: "Bu bir kutu isteği değil." })));
  const s = await kutuIste(girdi("İstanbul hava durumu"), { apiKey: "k", fetchFn: f });
  assert.deepEqual([s.ok, s.hata], [false, "Bu bir kutu isteği değil."]);
});

test("anahtar yoksa ağa hiç çıkmaz", async () => {
  const f = sahteFetch(() => { throw new Error("çağrılmamalıydı"); });
  const s = await kutuIste(girdi("Tokyo saati"), { apiKey: "", fetchFn: f });
  assert.equal(f.cagrilar.length, 0);
  assert.equal(s.kaynak, "yerel");
  assert.match(s.uyari, /anahtarı yok/);
});

test("boş, çok uzun ve bozuk girdiler", async () => {
  assert.match((await kutuIste({ niyet: "   " })).hata, /yazmalısın/);
  assert.match((await kutuIste({ niyet: "a".repeat(MAX_NIYET + 1) })).hata, /çok uzun/);
  assert.match((await kutuIste(null)).hata, /yazmalısın/);
  const s = await kutuIste({ niyet: "Tokyo saati", simdi: "dün", mevcut: { type: "virus" } }, { cevrimdisi: true });
  assert.equal(s.ok, true, "bozuk simdi/mevcut yok sayılır");
});

test("yanitiAyikla ```json çitlerini temizler", () => {
  assert.deepEqual(yanitiAyikla({ choices: [{ message: { content: '```json\n{"a":1}\n```' } }] }), { a: 1 });
  assert.throws(() => yanitiAyikla({}), /boş yanıt/);
});
