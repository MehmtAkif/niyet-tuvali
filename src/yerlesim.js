// Izgara yerleşimi: saf fonksiyonlar (DOM yok), node --test ile sınanır.
// Kutular {id, x, y, w, h} ızgara hücresi biriminde; x + w <= SUTUN, çakışma yok.
import { SUTUN, MAX_H } from "./sema.js";

export const cakisir = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function sinirla({ x, y, w, h }) {
  const W = Math.min(SUTUN, Math.max(1, Math.round(w)));
  const H = Math.min(MAX_H, Math.max(1, Math.round(h)));
  return {
    x: Math.min(SUTUN - W, Math.max(0, Math.round(x))),
    y: Math.max(0, Math.round(y)),
    w: W,
    h: H,
  };
}

/** w x h boyutundaki yeni bir kutu için yukarıdan aşağı, soldan sağa ilk boş yer. */
export function ilkBosYer(kutular, w, h) {
  const { w: W, h: H } = sinirla({ x: 0, y: 0, w, h });
  for (let y = 0; ; y++) {
    for (let x = 0; x + W <= SUTUN; x++) {
      const aday = { x, y, w: W, h: H };
      if (!kutular.some((k) => cakisir(aday, k))) return aday;
    }
  }
}

/**
 * `id` kutusunu `hedef` konum/boyuta koyar; çakışan kutuları aşağı iter (zincirleme).
 * Girdi dizisini değiştirmez, yeni dizi döner.
 */
export function yerlestir(kutular, id, hedef) {
  const yeni = kutular.map((k) => ({ ...k }));
  const tasinan = yeni.find((k) => k.id === id);
  if (!tasinan) return yeni;
  Object.assign(tasinan, sinirla({ ...tasinan, ...hedef }));

  // Taşınan sabit; diğerlerini yukarıdan aşağı sırayla, çakışma kalmayana dek aşağı kaydır.
  const yerlesik = [tasinan];
  const digerleri = yeni.filter((k) => k !== tasinan).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const k of digerleri) {
    while (yerlesik.some((s) => cakisir(s, k))) k.y += 1;
    yerlesik.push(k);
  }
  return yeni;
}

/** Piksel konumunu ızgara hücresine çevirir (sürükle/boyutlandır sırasında). */
export function hucreye(px, hucrePx, bosluk = 0) {
  return Math.round(px / (hucrePx + bosluk));
}

export const cakismaYok = (kutular) =>
  kutular.every((a, i) => kutular.every((b, j) => i === j || !cakisir(a, b)));
