import { test } from "node:test";
import assert from "node:assert/strict";
import { kutuyaCevir, duzBicim, kayitliKutuGecerli, SemaHatasi, LLM_SEMASI, TURLER } from "../src/sema.js";
import { duz } from "./yardimci.js";

const SIMDI = new Date("2026-12-19T07:00:00Z");

test("her tür için geçerli tanım kutuya çevrilir", () => {
  const ornekler = [
    duz({ type: "note", title: "Not", text: "merhaba" }),
    duz({ type: "todo", title: "İşler", items: ["a", "b"] }),
    duz({ type: "countdown", title: "Final", target: "2027-01-15T09:00:00+03:00", progress: true }),
    duz({ type: "clock", title: "Saat", zones: [{ label: "Tokyo", timezone: "Asia/Tokyo" }] }),
    duz({ type: "link", title: "Linkler", links: [{ label: "GitHub", url: "https://github.com" }] }),
    duz({ type: "weather", title: "Hava", city: "Samsun" }),
    duz({ type: "chart", title: "Grafik", labels: ["a", "b"], values: [1, 2], unit: "sa" }),
  ];
  assert.deepEqual(ornekler.map((o) => kutuyaCevir(o, null, SIMDI).type), TURLER);
});

test("bilinmeyen tür ve 'none' reddedilir, none gerekçesi kullanıcıya gider", () => {
  assert.throws(() => kutuyaCevir(duz({ type: "html" })), SemaHatasi);
  assert.throws(() => kutuyaCevir(duz({ type: "none", reason: "Şiir bir kutu türü değil" })), /Şiir bir kutu türü değil/);
  assert.throws(() => kutuyaCevir(null), SemaHatasi);
  assert.throws(() => kutuyaCevir([]), SemaHatasi);
});

test("eksik ya da bozuk alanlar reddedilir", () => {
  assert.throws(() => kutuyaCevir(duz({ type: "note", text: "  " })), /metin/);
  assert.throws(() => kutuyaCevir(duz({ type: "countdown", target: "yarın gibi" })), /tarih/);
  assert.throws(() => kutuyaCevir(duz({ type: "clock", zones: [{ label: "X", timezone: "Mars/Olympus" }] })), /Saat dilimi/);
  assert.throws(() => kutuyaCevir(duz({ type: "weather", city: "" })), /şehir/);
  assert.throws(() => kutuyaCevir(duz({ type: "chart", labels: ["a"], values: [1, 2] })), /eşit/);
  assert.throws(() => kutuyaCevir(duz({ type: "chart", labels: ["a"], values: ["x"] })), /eşit/);
});

test("link: yalnız http(s); javascript: ve data: adresleri atılır (XSS)", () => {
  assert.throws(() => kutuyaCevir(duz({ type: "link", links: [{ label: "kötü", url: "javascript:alert(1)" }] })), /geçerli bir adres/);
  const k = kutuyaCevir(duz({ type: "link", links: [
    { label: "iyi", url: "https://ornek.com" }, { label: "veri", url: "data:text/html,<script>" },
  ] }));
  assert.deepEqual(k.props.links, [{ label: "iyi", url: "https://ornek.com" }]);
});

test("boyutlar ızgaraya sığdırılır, başlık kısaltılır, boş todo geçerlidir", () => {
  const k = kutuyaCevir(duz({ type: "note", title: "x".repeat(200), text: "a", w: 99, h: -3 }));
  assert.equal(k.w, 6);
  assert.equal(k.h, 1);
  assert.equal(k.title.length, 60);
  assert.deepEqual(kutuyaCevir(duz({ type: "todo", items: [] })).props.items, []);
  assert.equal(kutuyaCevir(duz({ type: "note", text: "a", w: "abc" })).w, 2, "sayı olmayan w → varsayılan");
});

test("düzenlemede todo işaretleri ve geri sayım başlangıcı korunur", () => {
  const onceki = { type: "todo", props: { items: [{ text: "a", done: true }, { text: "b", done: false }] } };
  const k = kutuyaCevir(duz({ type: "todo", items: ["a", "b", "c"] }), onceki);
  assert.deepEqual(k.props.items.map((m) => m.done), [true, false, false]);
  const cd = { type: "countdown", props: { start: "2026-12-01T00:00:00.000Z" } };
  assert.equal(kutuyaCevir(duz({ type: "countdown", target: "2027-01-01T00:00:00Z" }), cd).props.start, "2026-12-01T00:00:00.000Z");
});

test("duzBicim → kutuyaCevir gidiş-dönüşü kutuyu değiştirmez", () => {
  const k = kutuyaCevir(duz({ type: "chart", title: "G", labels: ["a", "b"], values: [3, -1], unit: "TL", w: 3, h: 2 }));
  const geri = kutuyaCevir(duzBicim(k), k);
  assert.deepEqual(geri, k);
});

test("kayıtlı kutu doğrulaması bozuk konumları ve türleri yakalar", () => {
  const iyi = { id: "1", x: 0, y: 0, ...kutuyaCevir(duz({ type: "note", text: "a" })) };
  assert.equal(kayitliKutuGecerli(iyi), true);
  assert.equal(kayitliKutuGecerli({ ...iyi, x: 5 }), false, "taşıyor (5 + 2 > 6)");
  assert.equal(kayitliKutuGecerli({ ...iyi, y: 1.5 }), false);
  assert.equal(kayitliKutuGecerli({ ...iyi, type: "script" }), false);
  assert.equal(kayitliKutuGecerli({ ...iyi, props: { text: "" } }), false);
  assert.equal(kayitliKutuGecerli({ ...iyi, id: 7 }), false);
});

test("LLM şeması strict: her alan zorunlu, ek alan yok", () => {
  assert.equal(LLM_SEMASI.additionalProperties, false);
  assert.deepEqual([...LLM_SEMASI.required].sort(), Object.keys(LLM_SEMASI.properties).sort());
  assert.deepEqual(LLM_SEMASI.properties.type.enum, [...TURLER, "none"]);
});
