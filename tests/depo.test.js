import { test } from "node:test";
import assert from "node:assert/strict";
import { tuvaliYukle, tuvaliKaydet, tuvalAnahtari, oturumAc, oturumuOku, oturumuKapat, kullaniciAdiGecerli, kullaniciAdiNormal } from "../src/depo.js";
import { kutuyaCevir } from "../src/sema.js";
import { SahteDepo, duz } from "./yardimci.js";

const not = (id, x, y) => ({ id, x, y, ...kutuyaCevir(duz({ type: "note", text: id })) });

test("her kullanıcı yalnız kendi tuvalini görür", () => {
  const d = new SahteDepo();
  tuvaliKaydet("akif", [not("a", 0, 0)], d);
  tuvaliKaydet("ayse", [not("b", 0, 0), not("c", 2, 0)], d);
  assert.deepEqual(tuvaliYukle("akif", d).kutular.map((k) => k.id), ["a"]);
  assert.deepEqual(tuvaliYukle("ayse", d).kutular.map((k) => k.id), ["b", "c"]);
  assert.deepEqual(tuvaliYukle("mehmet", d), { kutular: [], atilan: 0 });
});

test("kaydet → yükle konum ve boyutu aynen korur", () => {
  const d = new SahteDepo();
  const k = { ...not("a", 3, 2), w: 3, h: 2 };
  tuvaliKaydet("akif", [k], d);
  assert.deepEqual(tuvaliYukle("akif", d).kutular, [k]);
});

test("bozuk JSON boş tuval döner (çökmez)", () => {
  const d = new SahteDepo();
  d.setItem(tuvalAnahtari("akif"), "{bozuk");
  assert.deepEqual(tuvaliYukle("akif", d), { kutular: [], atilan: -1 });
});

test("geçersiz ve çakışan kutular atlanır, sayısı bildirilir", () => {
  const d = new SahteDepo();
  d.setItem(tuvalAnahtari("akif"), JSON.stringify({ kutular: [not("a", 0, 0), { id: "x", type: "script" }, not("b", 1, 0), not("c", 2, 0)] }));
  const s = tuvaliYukle("akif", d);
  assert.deepEqual(s.kutular.map((k) => k.id), ["a", "c"]);
  assert.equal(s.atilan, 2);
});

test("oturum ve kullanıcı adı kuralları", () => {
  const d = new SahteDepo();
  assert.equal(oturumuOku(d), null);
  oturumAc("akif", d);
  assert.equal(oturumuOku(d), "akif");
  oturumuKapat(d);
  assert.equal(oturumuOku(d), null);
  d.setItem("niyet-tuvali:oturum", "<script>");
  assert.equal(oturumuOku(d), null, "geçersiz oturum adı yok sayılır");
  assert.equal(kullaniciAdiNormal("  AKİF "), "akif");
  assert.equal(kullaniciAdiGecerli("a"), false);
  assert.equal(kullaniciAdiGecerli("ali veli"), false);
  assert.equal(kullaniciAdiGecerli("mehmet.akif_55"), true);
});
