import { test } from "node:test";
import assert from "node:assert/strict";
import { ilkBosYer, yerlestir, sinirla, cakisir, cakismaYok } from "../src/yerlesim.js";

const k = (id, x, y, w, h) => ({ id, x, y, w, h });

test("ilkBosYer boş tuvalde sol üst köşeyi verir", () => {
  assert.deepEqual(ilkBosYer([], 2, 1), { x: 0, y: 0, w: 2, h: 1 });
});

test("ilkBosYer dolu satırı atlar, aradaki boşluğu kullanır", () => {
  const kutular = [k("a", 0, 0, 2, 1), k("b", 4, 0, 2, 1)];
  assert.deepEqual(ilkBosYer(kutular, 2, 1), { x: 2, y: 0, w: 2, h: 1 });
  assert.deepEqual(ilkBosYer(kutular, 3, 1), { x: 0, y: 1, w: 3, h: 1 });
});

test("sinirla ızgara dışına taşmayı engeller", () => {
  assert.deepEqual(sinirla({ x: 5, y: -2, w: 3, h: 9 }), { x: 3, y: 0, w: 3, h: 4 });
  assert.deepEqual(sinirla({ x: 1.4, y: 2.6, w: 0, h: 1 }), { x: 1, y: 3, w: 1, h: 1 });
});

test("yerlestir çakışan kutuyu aşağı iter, girdiyi değiştirmez", () => {
  const once = [k("a", 0, 0, 2, 2), k("b", 2, 0, 2, 1)];
  const sonra = yerlestir(once, "b", { x: 0, y: 1 });
  assert.deepEqual(once[1], k("b", 2, 0, 2, 1), "girdi aynı kaldı");
  const b = sonra.find((x) => x.id === "b");
  const a = sonra.find((x) => x.id === "a");
  assert.deepEqual([b.x, b.y], [0, 1]);
  assert.equal(a.y, 2, "a, b'nin altına itildi");
  assert.ok(cakismaYok(sonra));
});

test("yerlestir boyut büyütmede de zincirleme iter", () => {
  const once = [k("a", 0, 0, 2, 1), k("b", 0, 1, 2, 1), k("c", 0, 2, 2, 1)];
  const sonra = yerlestir(once, "a", { w: 2, h: 2 });
  assert.deepEqual(sonra.map((x) => x.y), [0, 2, 3]);
  assert.ok(cakismaYok(sonra));
});

test("rastgele 500 taşıma/boyutlandırmadan sonra hiç çakışma kalmaz", () => {
  let tohum = 42;
  const r = (n) => { tohum = (tohum * 1103515245 + 12345) % 2 ** 31; return tohum % n; };
  let kutular = [];
  for (let i = 0; i < 8; i++) kutular.push({ id: String(i), ...ilkBosYer(kutular, 1 + r(3), 1 + r(2)) });
  for (let i = 0; i < 500; i++) {
    kutular = yerlestir(kutular, String(r(8)), { x: r(7), y: r(6), w: 1 + r(6), h: 1 + r(4) });
    assert.ok(cakismaYok(kutular), `adım ${i}`);
    assert.ok(kutular.every((x) => x.x >= 0 && x.x + x.w <= 6 && x.y >= 0));
  }
});

test("cakisir kenar teması çakışma sayılmaz", () => {
  assert.equal(cakisir(k("a", 0, 0, 2, 1), k("b", 2, 0, 2, 1)), false);
  assert.equal(cakisir(k("a", 0, 0, 2, 2), k("b", 1, 1, 2, 2)), true);
});
