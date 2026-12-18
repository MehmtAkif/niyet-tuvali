// Yerel geliştirme sunucusu: statik dosyalar + /api/kutu (Vercel'deki aynı handler).
// node tools/sunucu.mjs [--port=8097] [--cevrimdisi]   (.env varsa OPENROUTER_API_KEY oradan okunur)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = (ad, vars) => (process.argv.find((a) => a.startsWith(`--${ad}=`)) || "").split("=")[1] || vars;
const PORT = Number(arg("port", 8097));
if (process.argv.includes("--cevrimdisi")) process.env.TUVAL_CEVRIMDISI = "1";

const envDosya = path.join(KOK, ".env");
if (fs.existsSync(envDosya)) {
  for (const satir of fs.readFileSync(envDosya, "utf8").split(/\r?\n/)) {
    const m = satir.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const { default: handler } = await import("../api/kutu.js");

const TUR = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/api/kutu") {
    let ham = "";
    for await (const parca of req) ham += parca;
    let body = null;
    try { body = JSON.parse(ham || "null"); } catch { body = ham; }
    const vres = {
      status(k) { res.statusCode = k; return vres; },
      setHeader: (a, d) => res.setHeader(a, d),
      json(v) { res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify(v)); },
    };
    await handler({ method: req.method, body }, vres);
    return;
  }
  let dosya = path.normalize(path.join(KOK, decodeURIComponent(url.pathname)));
  if (!dosya.startsWith(KOK) || /[\\/](\.env|api|tools|tests|node_modules|cypress)([\\/]|$)/.test(dosya.slice(KOK.length))) {
    res.statusCode = 404; res.end("yok"); return;
  }
  if (fs.existsSync(dosya) && fs.statSync(dosya).isDirectory()) dosya = path.join(dosya, "index.html");
  if (!fs.existsSync(dosya)) { res.statusCode = 404; res.end("yok"); return; }
  res.setHeader("Content-Type", TUR[path.extname(dosya)] || "application/octet-stream");
  res.setHeader("Cache-Control", "no-store");
  fs.createReadStream(dosya).pipe(res);
}).listen(PORT, "127.0.0.1", () => {
  const mod = process.env.TUVAL_CEVRIMDISI === "1" ? "çevrimdışı (yalnız yerel kural)" : process.env.OPENROUTER_API_KEY ? "LLM açık" : "anahtar yok → yerel kural";
  console.log(`niyet-tuvali http://localhost:${PORT}  [${mod}]`);
});
