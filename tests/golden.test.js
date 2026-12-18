// Golden set (eval/golden.json): 10 niyet + beklenen kutu.
// 1) Her beklenen tanım şemadan geçer.  2) Yerel yedek çözümleyici her niyette doğru türü bulur.
// 3) Canlı LLM'den kaydedilmiş yanıtlar (eval/golden_kayit.json, tools/golden_canli.mjs üretir) ağsız yeniden oynatılır:
//    aynı istek gövdesi gönderilmeli (determinizm) ve dönen kutunun türü beklenenle aynı olmalı.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { kutuyaCevir } from "../src/sema.js";
import { yerelCozumle } from "../src/yerel.js";
import { kutuIste, istekGovdesi, VARSAYILAN_MODEL } from "../api/_llm.js";
import { duz, sahteFetch, llmYanit } from "./yardimci.js";

const golden = JSON.parse(fs.readFileSync(new URL("../eval/golden.json", import.meta.url), "utf8"));
const kayitYolu = new URL("../eval/golden_kayit.json", import.meta.url);
const kayit = fs.existsSync(kayitYolu) ? JSON.parse(fs.readFileSync(kayitYolu, "utf8")) : null;
const SIMDI = new Date(golden.simdi);

test("golden: 10 örnek, kimlikler benzersiz, 7 türün hepsi var", () => {
  assert.equal(golden.ornekler.length, 10);
  assert.equal(new Set(golden.ornekler.map((o) => o.id)).size, 10);
  assert.equal(new Set(golden.ornekler.map((o) => o.beklenen.type)).size, 7);
});

for (const o of golden.ornekler) {
  test(`golden ${o.id}: beklenen tanım şemaya uyar`, () => {
    const k = kutuyaCevir(duz(o.beklenen), null, SIMDI);
    assert.equal(k.type, o.beklenen.type);
  });

  test(`golden ${o.id}: yerel yedek doğru türü bulur — "${o.niyet}"`, () => {
    const sonuc = yerelCozumle(o.niyet, null, SIMDI);
    assert.ok(sonuc, "yerel kural bir kutu üretmeli");
    assert.equal(sonuc.type, o.beklenen.type);
    kutuyaCevir(sonuc, null, SIMDI); // şemadan geçmeli
  });
}

test("golden: istek gövdesi deterministik (temperature 0, sabit model, strict şema)", () => {
  const girdi = { niyet: golden.ornekler[0].niyet, simdi: golden.simdi, saatDilimi: golden.saatDilimi };
  const a = istekGovdesi(girdi);
  assert.deepEqual(a, istekGovdesi(girdi));
  assert.equal(a.temperature, 0);
  assert.equal(a.model, VARSAYILAN_MODEL);
  assert.equal(a.response_format.json_schema.strict, true);
});

test("golden kaydı: canlı LLM yanıtları yeniden oynatılınca tür doğruluğu %100", { skip: !kayit && "eval/golden_kayit.json yok (npm run golden:canli)" }, async () => {
  let dogru = 0;
  for (const o of golden.ornekler) {
    const r = kayit.sonuclar.find((x) => x.id === o.id);
    assert.ok(r, `${o.id} kaydı yok`);
    const fetchFn = sahteFetch(llmYanit(r.ham));
    const s = await kutuIste({ niyet: o.niyet, simdi: golden.simdi, saatDilimi: golden.saatDilimi },
      { apiKey: "test", model: kayit.model, fetchFn });
    assert.deepEqual(fetchFn.cagrilar[0].govde, istekGovdesi({ niyet: o.niyet, mevcut: null, simdi: golden.simdi, saatDilimi: golden.saatDilimi }, kayit.model));
    assert.equal(s.kaynak, "llm", `${o.id}: ${s.hata || s.uyari}`);
    if (s.kutu.type === o.beklenen.type) dogru++;
    else assert.fail(`${o.id}: beklenen ${o.beklenen.type}, gelen ${s.kutu.type}`);
  }
  assert.equal(dogru, 10);
});
