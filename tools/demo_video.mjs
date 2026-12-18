// 1920x1080 demo videosu: ödevin istediği adımlar, canlı sitede gerçek LLM ile.
// node tools/demo_video.mjs [--url=https://niyet-tuvali-orpin.vercel.app] [--cikti=demo.webm] [--zoom=1.4]
// Videoya görünür bir imleç ve adım başlıkları eklenir (yalnız kayıt sırasında, sayfaya enjekte edilir).
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const arg = (ad, vars) => (process.argv.find((a) => a.startsWith(`--${ad}=`)) || `=${vars}`).split("=").slice(1).join("=");
const URL_ = arg("url", "https://niyet-tuvali-orpin.vercel.app");
const CIKTI = path.resolve(arg("cikti", "demo.webm"));
const ZOOM = Number(arg("zoom", "1.4"));
const KAYIT_DIZINI = path.join(path.dirname(CIKTI), ".video-tmp");

const tarayici = await chromium.launch({ channel: "chrome" });
const baglam = await tarayici.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  locale: "tr-TR",
  timezoneId: "Europe/Istanbul",
  recordVideo: { dir: KAYIT_DIZINI, size: { width: 1920, height: 1080 } },
});
await baglam.addInitScript((zoom) => {
  const kur = () => {
    document.documentElement.style.zoom = String(zoom);
    const imlec = document.createElement("div");
    imlec.id = "__imlec";
    imlec.style.cssText = "position:fixed;left:0;top:0;width:22px;height:22px;z-index:99999;pointer-events:none;" +
      "background:no-repeat url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3 2l16 9-7 2-3 7z' fill='%23111' stroke='white' stroke-width='1.5'/%3E%3C/svg%3E\");" +
      "transform:translate(-3px,-2px);transition:transform .05s";
    const baslik = document.createElement("div");
    baslik.id = "__baslik";
    baslik.style.cssText = "position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:99998;pointer-events:none;" +
      "background:rgba(29,29,44,.88);color:#fff;font:600 17px 'Segoe UI',sans-serif;padding:8px 18px;border-radius:999px;opacity:0;transition:opacity .3s;white-space:nowrap";
    document.body.append(imlec, baslik);
    document.addEventListener("pointermove", (e) => { imlec.style.left = `${e.clientX}px`; imlec.style.top = `${e.clientY}px`; }, true);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", kur); else kur();
}, ZOOM);

const sayfa = await baglam.newPage();
const t0 = Date.now();
const bekle = (ms) => sayfa.waitForTimeout(ms);
const cy = (ad) => sayfa.locator(`[data-cy=${ad}]`);
const kutu = (tur) => sayfa.locator(`[data-cy=kutu][data-kutu-tur=${tur}]`);

async function baslik(metin) {
  await sayfa.evaluate((m) => {
    const b = document.getElementById("__baslik");
    if (!b) return;
    b.textContent = m;
    b.style.opacity = m ? "1" : "0";
  }, metin);
}

let fare = { x: 960, y: 540 };
async function git(x, y, adim = 18) {
  await sayfa.mouse.move(x, y, { steps: adim });
  fare = { x, y };
}
async function ortaya(loc) {
  const b = await loc.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, b };
}
async function tikla(loc) {
  const { x, y } = await ortaya(loc);
  await git(x, y);
  await bekle(150);
  await sayfa.mouse.down();
  await sayfa.mouse.up();
}
async function surukle(x1, y1, x2, y2) {
  await git(x1, y1);
  await bekle(200);
  await sayfa.mouse.down();
  await sayfa.mouse.move(x2, y2, { steps: 40 });
  await bekle(250);
  await sayfa.mouse.up();
}
async function yaz(metin) {
  await tikla(cy("niyet"));
  await cy("niyet").pressSequentially(metin, { delay: 38 });
  await bekle(300);
}
async function niyet(metin, cevap) {
  await yaz(metin);
  await tikla(cy("gonder"));
  try {
    await cy("onizleme").waitFor({ timeout: 25000 });
  } catch (e) {
    await sayfa.screenshot({ path: CIKTI.replace(/\.webm$/, "-hata.png") });
    console.error("önizleme gelmedi:", await cy("durum").textContent());
    throw e;
  }
  await bekle(2300);
  await tikla(cy(cevap));
  await bekle(900);
}

// 1. Giriş ve boş tuval
await sayfa.goto(URL_);
await sayfa.evaluate(() => localStorage.clear());
await sayfa.reload();
await bekle(800);
await baslik("1 · Kullanıcı adıyla giriş");
await tikla(cy("kullanici"));
await cy("kullanici").pressSequentially("akif", { delay: 90 });
await bekle(400);
await tikla(cy("giris"));
await baslik("Boş tuval: hiç hazır kutu yok");
await bekle(2600);

// 2. Niyetten kutular
await baslik("2 · Niyet yaz → yapay zekâ kutu önerir → \"Saklayayım mı?\"");
await niyet("15 Ocak sabah 9'daki final sınavıma geri sayım koy", "evet");
await baslik("2 · İkinci kutu: yapılacaklar");
await niyet("Bugünkü yapılacaklarım: demo videosu, FDE başvurusu, spor", "evet");
await baslik("2 · Üçüncü kutu: canlı hava durumu");
await niyet("Samsun hava durumu", "evet");

// 3. Hayır
await baslik("3 · Beğenmezsen \"Hayır\": öneri atılır");
await niyet("Bana Tokyo saatini göster", "hayir");
await bekle(800);
await baslik("2 · Dördüncü kutu: dünya saatleri");
await niyet("İstanbul, Dublin ve San Francisco saatlerini yan yana göster", "evet");

// 4. Taşı ve boyutlandır
await baslik("4 · Başlıktan sürükle: taşı");
{
  const ust = await kutu("clock").locator(".kutu-ust").boundingBox();
  const tuval = await cy("tuval").boundingBox();
  await surukle(ust.x + 40, ust.y + ust.height / 2, tuval.x + tuval.width * 0.75, ust.y + ust.height / 2 + 30);
}
await bekle(1200);
await baslik("4 · Köşeden çek: boyutlandır");
{
  const t = await kutu("countdown").locator("[data-cy=tutamak]").boundingBox();
  const adim = (await kutu("countdown").boundingBox()).height + 14 * ZOOM;
  await surukle(t.x + 9, t.y + 9, t.x + 9, t.y + 9 + adim);
}
await bekle(1500);

// 5. İyileştir ve sil
await baslik("5 · ✎ ile iyileştir: \"ilerleme çubuğu ekle\"");
await kutu("countdown").hover();
await bekle(500);
await tikla(kutu("countdown").locator("[data-cy=duzenle]"));
await bekle(600);
await niyet("ilerleme çubuğu ekle", "evet");
await bekle(800);
await baslik("5 · 🗑 ile sil");
await git(...Object.values(await ortaya(kutu("weather"))).slice(0, 2));
await bekle(500);
await tikla(kutu("weather").locator("[data-cy=sil]"));
await bekle(2200);

// 6. Yenile
await baslik("6 · Sayfayı yenile: kutular aynı yerde ve boyutta");
await bekle(1200);
await sayfa.reload();
await bekle(600);
await baslik("6 · Sayfayı yenile: kutular aynı yerde ve boyutta");
await git(980, 1000);
await bekle(3500);
await baslik("niyet-tuvali-orpin.vercel.app · github.com/MehmtAkif/niyet-tuvali");
await bekle(3500);

const sure = (Date.now() - t0) / 1000;
const video = sayfa.video();
await baglam.close();
await tarayici.close();
fs.renameSync(await video.path(), CIKTI);
fs.rmSync(KAYIT_DIZINI, { recursive: true, force: true });
console.log(`kaydedildi: ${CIKTI} (~${sure.toFixed(0)} sn)`);
