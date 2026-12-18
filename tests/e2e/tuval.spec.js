// Z1–Z7 ve Z9'u gerçek tarayıcıda sınar. Sunucu çevrimdışı modda: niyetler yerel kuralla çözülür (ağ/LLM yok).
import { test, expect } from "@playwright/test";

const SABIT_ZAMAN = new Date("2026-12-19T10:00:00+03:00");

async function girisYap(page, ad = "akif") {
  await page.goto("/");
  await page.getByTestId("kullanici").fill(ad);
  await page.getByTestId("giris").click();
  await expect(page.getByTestId("kim")).toHaveText(ad);
}

async function kutuOlustur(page, niyet, cevap = "evet") {
  await page.getByTestId("niyet").fill(niyet);
  await page.getByTestId("gonder").click();
  await expect(page.getByTestId("onizleme")).toBeVisible();
  await page.getByTestId(cevap).click();
  await expect(page.getByTestId("onizleme")).toHaveCount(0);
}

const kutu = (page, tur) => page.locator(`[data-cy=kutu][data-kutu-tur=${tur}]`);
const konum = (loc) => loc.evaluate((e) => ({ left: e.offsetLeft, top: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }));

test.use({ testIdAttribute: "data-cy" });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(SABIT_ZAMAN);
  // Hava kutusu dış servise gitmesin: sabit yanıt
  await page.route("https://geocoding-api.open-meteo.com/**", (r) =>
    r.fulfill({ json: { results: [{ name: "İstanbul", country: "Türkiye", latitude: 41, longitude: 29 }] } }));
  await page.route("https://api.open-meteo.com/**", (r) =>
    r.fulfill({ json: { current: { temperature_2m: 7.4, weather_code: 2, wind_speed_10m: 12 } } }));
});

test("Z1+Z2: giriş sonrası tuval boş; her kullanıcı yalnız kendi tuvalini görür", async ({ page }) => {
  await girisYap(page, "akif");
  await expect(page.getByTestId("bos-tuval")).toBeVisible();
  await expect(page.getByTestId("kutu")).toHaveCount(0);
  await kutuOlustur(page, "Tokyo saati");

  await page.getByTestId("cikis").click();
  await girisYap(page, "ayse");
  await expect(page.getByTestId("kutu")).toHaveCount(0);
  await expect(page.getByTestId("bos-tuval")).toBeVisible();

  await page.getByTestId("cikis").click();
  await girisYap(page, "akif");
  await expect(page.getByTestId("kutu")).toHaveCount(1);
});

test("Z1: geçersiz kullanıcı adı reddedilir", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("kullanici").fill("a b");
  await page.getByTestId("giris").click();
  await expect(page.locator("#giris-hata")).toContainText("2–24 karakter");
  await expect(page.locator("#uygulama")).toBeHidden();
});

test("Z3+Z4: niyetten kutu; Evet sabitler, Hayır atar", async ({ page }) => {
  await girisYap(page);
  await kutuOlustur(page, "15 Ocak 09:00 final sınavıma geri sayım koy");
  await kutuOlustur(page, "Bugünkü yapılacaklarım: ödevi bitir, markete git, spor");
  await kutuOlustur(page, "İstanbul hava durumu");
  await kutuOlustur(page, "Tokyo saati", "hayir");
  await expect(page.getByTestId("durum")).toHaveText("Öneri atıldı.");
  await expect(page.getByTestId("kutu")).toHaveCount(3);
  await expect(kutu(page, "clock")).toHaveCount(0);
  await expect(kutu(page, "countdown")).toContainText("26 gün 23:00:00");
  await expect(kutu(page, "weather")).toContainText("7°");
});

test("Z5: başlıktan sürükleyince taşınır, tutamaktan çekince büyür; çakışma olmaz", async ({ page }) => {
  await girisYap(page);
  await kutuOlustur(page, "Tokyo saati");
  await kutuOlustur(page, "Not al: annemi ara");
  const saat = kutu(page, "clock");
  const once = await konum(saat);

  const ust = await saat.locator(".kutu-ust").boundingBox();
  await page.mouse.move(ust.x + 30, ust.y + 10);
  await page.mouse.down();
  await page.mouse.move(ust.x + 30 + 400, ust.y + 10 + 300, { steps: 12 });
  await page.mouse.up();
  const tasindi = await konum(saat);
  expect(tasindi.left).toBeGreaterThan(once.left + 300);
  expect(tasindi.top).toBeGreaterThan(once.top + 200);

  const tutamak = await saat.getByTestId("tutamak").boundingBox();
  await page.mouse.move(tutamak.x + 8, tutamak.y + 8);
  await page.mouse.down();
  await page.mouse.move(tutamak.x + 8 + 150, tutamak.y + 8 + 150, { steps: 10 });
  await page.mouse.up();
  const buyudu = await konum(saat);
  expect(buyudu.w).toBeGreaterThan(tasindi.w + 100);
  expect(buyudu.h).toBeGreaterThan(tasindi.h + 100);

  // Düğmelerle küçült / büyüt
  await saat.hover();
  await saat.getByTestId("kucult").click();
  expect((await konum(saat)).h).toBeLessThan(buyudu.h);

  const kutular = await page.getByTestId("kutu").evaluateAll((es) => es.map((e) => e.getBoundingClientRect()));
  const cakisan = kutular.some((a, i) => kutular.some((b, j) => i !== j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
  expect(cakisan).toBe(false);
});

test("Z6: kutu yeni bir istekle iyileştirilir (önizleme + onay), silinir ve geri alınır", async ({ page }) => {
  await girisYap(page);
  await kutuOlustur(page, "15 Ocak 09:00 final sınavıma geri sayım koy");
  const sayac = kutu(page, "countdown");
  await expect(sayac.getByTestId("ilerleme")).toHaveCount(0);

  await sayac.hover();
  await sayac.getByTestId("duzenle").click();
  await expect(page.locator("#duzenleme-etiketi")).toBeVisible();
  await page.getByTestId("niyet").fill("ilerleme çubuğu ekle");
  await page.getByTestId("gonder").click();
  await expect(page.getByTestId("onizleme")).toContainText("Bu değişikliği saklayayım mı?");
  await expect(page.getByTestId("kutu")).toHaveCount(0); // eski hâli önizleme sırasında gizli
  await page.getByTestId("evet").click();
  await expect(kutu(page, "countdown").getByTestId("ilerleme")).toHaveCount(1);

  await kutu(page, "countdown").hover();
  await kutu(page, "countdown").getByTestId("sil").click();
  await expect(page.getByTestId("kutu")).toHaveCount(0);
  await page.getByTestId("durum-eylem").click(); // Geri al
  await expect(page.getByTestId("kutu")).toHaveCount(1);
});

test("Z6: düzenlemede Hayır denirse kutu eski hâlinde kalır", async ({ page }) => {
  await girisYap(page);
  await kutuOlustur(page, "15 Ocak 09:00 final sınavıma geri sayım koy");
  await kutu(page, "countdown").hover();
  await kutu(page, "countdown").getByTestId("duzenle").click();
  await page.getByTestId("niyet").fill("ilerleme çubuğu ekle");
  await page.getByTestId("gonder").click();
  await page.getByTestId("hayir").click();
  await expect(kutu(page, "countdown").getByTestId("ilerleme")).toHaveCount(0);
  await expect(page.locator("#duzenleme-etiketi")).toBeHidden();
});

test("Z7: yenileme ve yeniden girişten sonra kutular aynı yerde ve boyutta", async ({ page }) => {
  await girisYap(page);
  await kutuOlustur(page, "Tokyo saati");
  await kutuOlustur(page, "Bugünkü yapılacaklarım: ödevi bitir, spor");
  const saat = kutu(page, "clock");
  await saat.hover();
  await saat.getByTestId("buyut").click();
  const ust = await saat.locator(".kutu-ust").boundingBox();
  await page.mouse.move(ust.x + 20, ust.y + 10);
  await page.mouse.down();
  await page.mouse.move(ust.x + 20 + 270, ust.y + 10 + 280, { steps: 10 });
  await page.mouse.up();
  await kutu(page, "todo").locator("[data-cy=todo-madde]").first().check();

  const once = { saat: await konum(saat), todo: await konum(kutu(page, "todo")) };
  await page.reload();
  expect(await konum(kutu(page, "clock"))).toEqual(once.saat);
  expect(await konum(kutu(page, "todo"))).toEqual(once.todo);
  await expect(kutu(page, "todo").locator("[data-cy=todo-madde]").first()).toBeChecked();

  await page.getByTestId("cikis").click();
  await girisYap(page);
  expect(await konum(kutu(page, "clock"))).toEqual(once.saat);
});

test("Z9: API 500, zaman aşımı, bozuk yanıt ve ağ hatasında sayfa çökmez, anlaşılır mesaj çıkar", async ({ page }) => {
  await girisYap(page);
  const durumlar = [
    [(r) => r.fulfill({ status: 500, body: "Internal Server Error" }), /anlaşılmayan bir yanıt/],
    [(r) => r.fulfill({ json: { ok: true, kutu: { type: "<img onerror=alert(1)>" } } }), /geçersiz bir kutu/],
    [(r) => r.fulfill({ json: { ok: false, hata: "Model 8 sn içinde yanıt vermedi" } }), /yanıt vermedi/],
    [(r) => r.abort("failed"), /Sunucuya ulaşılamadı/],
  ];
  for (const [yanit, beklenen] of durumlar) {
    await page.unroute("**/api/kutu");
    await page.route("**/api/kutu", yanit);
    await page.getByTestId("niyet").fill("Tokyo saati");
    await page.getByTestId("gonder").click();
    await expect(page.getByTestId("durum")).toHaveText(beklenen);
    await expect(page.getByTestId("durum")).toHaveClass(/hata/);
    await expect(page.getByTestId("gonder")).toBeEnabled();
  }
  await page.unroute("**/api/kutu");
  await kutuOlustur(page, "Tokyo saati"); // sonra yine çalışıyor
  await expect(page.getByTestId("kutu")).toHaveCount(1);
});

test("Z9: tanınmayan niyet ve bozuk kayıt", async ({ page }) => {
  await girisYap(page);
  await page.getByTestId("niyet").fill("asdf qwer");
  await page.getByTestId("gonder").click();
  await expect(page.getByTestId("durum")).toContainText("çeviremedim");

  await page.evaluate(() => localStorage.setItem("niyet-tuvali:v1:tuval:akif", "{bozuk json"));
  await page.reload();
  await expect(page.getByTestId("durum")).toContainText("okunamadı");
  await expect(page.getByTestId("bos-tuval")).toBeVisible();
});

test("Güvenlik: model metni HTML olarak çalıştırılmaz", async ({ page }) => {
  await girisYap(page);
  await page.route("**/api/kutu", (r) => r.fulfill({
    json: { ok: true, kaynak: "llm", gerekce: "", kutu: { type: "note", title: "<b>kalın</b>", w: 2, h: 1, props: { text: "<img src=x onerror=\"window.__xss=1\">" } } },
  }));
  await page.getByTestId("niyet").fill("not");
  await page.getByTestId("gonder").click();
  await page.getByTestId("evet").click();
  await expect(kutu(page, "note")).toContainText("<img src=x");
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  await expect(kutu(page, "note").locator("img, b")).toHaveCount(0);
});
