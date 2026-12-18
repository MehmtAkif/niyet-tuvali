// Uçtan uca testler: yerel sunucu çevrimdışı modda (LLM yok, yerel kural) → deterministik ve ücretsiz.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: "disabled" } },
  snapshotPathTemplate: "tests/e2e/__ekranlar__/{arg}{ext}",
  use: {
    baseURL: "http://localhost:8097",
    channel: "chrome",
    viewport: { width: 1280, height: 800 },
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  },
  webServer: {
    command: "node tools/sunucu.mjs --port=8097 --cevrimdisi",
    url: "http://localhost:8097",
    reuseExistingServer: true,
  },
});
