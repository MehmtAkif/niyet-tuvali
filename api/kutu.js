// Vercel serverless: POST /api/kutu  {niyet, mevcut?, oncekiKutu?, simdi?, saatDilimi?}
// Anahtar yalnız sunucuda (OPENROUTER_API_KEY ortam değişkeni); tarayıcıya hiçbir zaman gitmez.
import { kutuIste } from "./_llm.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, hata: "Yalnız POST kabul edilir." });
    return;
  }
  let girdi;
  try {
    girdi = req.body; // Vercel bozuk JSON'da bu erişimde hata fırlatır
  } catch {
    girdi = null;
  }
  if (typeof girdi === "string") {
    try { girdi = JSON.parse(girdi); } catch { girdi = null; }
  }
  if (!girdi || typeof girdi !== "object") {
    res.status(400).json({ ok: false, hata: "İstek gövdesi JSON olmalı." });
    return;
  }
  try {
    const sonuc = await kutuIste(girdi, {
      apiKey: process.env.OPENROUTER_API_KEY || "",
      model: process.env.OPENROUTER_MODEL || undefined,
      zamanAsimiMs: Number(process.env.LLM_TIMEOUT_MS) || 8000,
      cevrimdisi: process.env.TUVAL_CEVRIMDISI === "1",
    });
    res.status(200).json(sonuc);
  } catch (e) {
    console.error("kutu hatası", e);
    res.status(500).json({ ok: false, hata: "Sunucuda beklenmeyen bir hata oldu; tekrar dene." });
  }
}
