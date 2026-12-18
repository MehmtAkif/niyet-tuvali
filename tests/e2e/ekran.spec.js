// Ekran görüntüsü (snapshot) testi: sabit zaman + sabit tuval kaydı + sahte hava servisi → piksel karşılaştırması.
// İlk çalıştırmada (veya --update-snapshots ile) tests/e2e/__ekranlar__/ altına referans görüntü yazılır.
import { test, expect } from "@playwright/test";
import { SABIT_TUVAL } from "./sabit_tuval.js";

test.use({ testIdAttribute: "data-cy" });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-19T10:00:00+03:00"));
  await page.route("https://geocoding-api.open-meteo.com/**", (r) =>
    r.fulfill({ json: { results: [{ name: "Samsun", country: "Türkiye", latitude: 41.3, longitude: 36.3 }] } }));
  await page.route("https://api.open-meteo.com/**", (r) =>
    r.fulfill({ json: { current: { temperature_2m: 6.2, weather_code: 0, wind_speed_10m: 9 } } }));
});

test("boş tuval görüntüsü değişmedi", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("kullanici").fill("akif");
  await page.getByTestId("giris").click();
  await expect(page.getByTestId("bos-tuval")).toBeVisible();
  await expect(page).toHaveScreenshot("bos-tuval.png");
});

test("dolu tuval görüntüsü değişmedi", async ({ page }) => {
  await page.addInitScript((kayit) => {
    localStorage.setItem("niyet-tuvali:oturum", "akif");
    localStorage.setItem("niyet-tuvali:v1:tuval:akif", JSON.stringify({ surum: 1, kutular: kayit }));
  }, SABIT_TUVAL);
  await page.goto("/");
  await expect(page.getByTestId("kutu")).toHaveCount(SABIT_TUVAL.length);
  await expect(page.locator("[data-kutu-tur=weather]")).toContainText("6°");
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot("dolu-tuval.png", { mask: [page.getByTestId("durum")] });
});
