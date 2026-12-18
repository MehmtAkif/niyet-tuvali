// README ekran görüntülerini üretir: docs/ekranlar/{1-giris,2-bos-tuval,3-onizleme,4-dolu-tuval,5-duzenleme}.png
// Önce sunucuyu başlat: node tools/sunucu.mjs --port=8098   (LLM açık)  — ya da --cevrimdisi
// Sonra: node tools/ekran_goruntuleri.mjs [--url=http://localhost:8098]
import { chromium } from "@playwright/test";
import { SABIT_TUVAL } from "../tests/e2e/sabit_tuval.js";

const URL_ = (process.argv.find((a) => a.startsWith("--url=")) || "--url=http://localhost:8098").slice(6);
const CIKTI = new URL("../docs/ekranlar/", import.meta.url);
const yol = (ad) => decodeURIComponent(new URL(ad, CIKTI).pathname).replace(/^\/([A-Z]:)/, "$1");

const tarayici = await chromium.launch({ channel: "chrome" });
const sayfa = await tarayici.newPage({ viewport: { width: 1440, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
const cy = (ad) => sayfa.locator(`[data-cy=${ad}]`);

await sayfa.goto(URL_);
await sayfa.evaluate(() => localStorage.clear());
await sayfa.reload();
await cy("kullanici").fill("akif");
await sayfa.screenshot({ path: yol("1-giris.png") });
await cy("giris").click();
await cy("bos-tuval").waitFor();
await sayfa.screenshot({ path: yol("2-bos-tuval.png") });

await cy("niyet").fill("15 Ocak sabah 9'daki final sınavıma geri sayım koy");
await cy("gonder").click();
await cy("onizleme").waitFor({ timeout: 20000 });
await sayfa.waitForTimeout(400);
await sayfa.screenshot({ path: yol("3-onizleme.png") });
await cy("hayir").click();

await sayfa.evaluate((kayit) => {
  localStorage.setItem("niyet-tuvali:v1:tuval:akif", JSON.stringify({ surum: 1, kutular: kayit }));
}, SABIT_TUVAL);
await sayfa.reload();
await sayfa.locator("[data-kutu-tur=weather] .hava-derece").waitFor({ timeout: 15000 }).catch(() => {});
await sayfa.mouse.move(0, 0);
await sayfa.screenshot({ path: yol("4-dolu-tuval.png") });

const saat = sayfa.locator("[data-cy=kutu][data-kutu-tur=clock]");
await saat.hover();
await saat.locator("[data-cy=duzenle]").click();
await cy("niyet").fill("Tokyo'yu da ekle");
await cy("gonder").click();
await cy("onizleme").waitFor({ timeout: 20000 });
await sayfa.waitForTimeout(400);
await sayfa.screenshot({ path: yol("5-duzenleme.png") });
await cy("hayir").click();

await tarayici.close();
console.log("docs/ekranlar/ güncellendi");
