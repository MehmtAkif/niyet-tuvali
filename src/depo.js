// Kalıcılık (Z7) ve oturum (Z1): her kullanıcı adının tuvali localStorage'da ayrı anahtarda durur.
import { kayitliKutuGecerli } from "./sema.js";
import { cakismaYok } from "./yerlesim.js";

const ON_EK = "niyet-tuvali";
const OTURUM = `${ON_EK}:oturum`;
export const tuvalAnahtari = (kullanici) => `${ON_EK}:v1:tuval:${kullanici}`;

export function kullaniciAdiGecerli(ad) {
  return typeof ad === "string" && /^[a-z0-9çğıöşü._-]{2,24}$/.test(ad);
}
export const kullaniciAdiNormal = (ad) => String(ad || "").trim().toLocaleLowerCase("tr-TR");

export function oturumuOku(depo = localStorage) {
  const ad = depo.getItem(OTURUM);
  return kullaniciAdiGecerli(ad) ? ad : null;
}
export function oturumAc(ad, depo = localStorage) { depo.setItem(OTURUM, ad); }
export function oturumuKapat(depo = localStorage) { depo.removeItem(OTURUM); }

/** Kaydı okur; bozuk JSON'u ya da geçersiz kutuları atar ve kaç tanesinin atıldığını bildirir. */
export function tuvaliYukle(kullanici, depo = localStorage) {
  const ham = depo.getItem(tuvalAnahtari(kullanici));
  if (!ham) return { kutular: [], atilan: 0 };
  let veri;
  try { veri = JSON.parse(ham); } catch { return { kutular: [], atilan: -1 }; }
  const liste = Array.isArray(veri?.kutular) ? veri.kutular : [];
  const gecerli = liste.filter(kayitliKutuGecerli);
  // Elle bozulmuş kayıtta çakışan kutular varsa sonrakileri at (ızgara tutarlı kalsın).
  const temiz = [];
  for (const k of gecerli) if (cakismaYok([...temiz, k])) temiz.push(k);
  return { kutular: temiz, atilan: liste.length - temiz.length };
}

export function tuvaliKaydet(kullanici, kutular, depo = localStorage) {
  depo.setItem(tuvalAnahtari(kullanici), JSON.stringify({ surum: 1, kutular }));
}
