// Golden seti canlı LLM'e sorar (temperature 0, sabit model), sonucu iki dosyaya yazar:
//   eval/golden_kayit.json  — ham yanıtlar (tests/golden.test.js bunları ağsız yeniden oynatır)
//   eval/golden_rapor.md    — tür doğruluğu, alan eşleşmesi, süre, maliyet; 2 tur çalıştırıp yanıtların aynı olup olmadığı
// Anahtar .env'den okunur, hiçbir yere yazdırılmaz.
import fs from "node:fs";
import { API_URL, VARSAYILAN_MODEL, istekGovdesi, yanitiAyikla } from "../api/_llm.js";
import { kutuyaCevir } from "../src/sema.js";

const env = new URL("../.env", import.meta.url);
if (fs.existsSync(env)) {
  for (const s of fs.readFileSync(env, "utf8").split(/\r?\n/)) {
    const m = s.match(/^([A-Z_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const anahtar = process.env.OPENROUTER_API_KEY;
if (!anahtar) {
  console.error("OPENROUTER_API_KEY yok (.env)");
  process.exit(1);
}
const model = process.env.OPENROUTER_MODEL || VARSAYILAN_MODEL;
const golden = JSON.parse(fs.readFileSync(new URL("../eval/golden.json", import.meta.url), "utf8"));
const TUR_SAYISI = 2;

async function sor(niyet) {
  const t0 = Date.now();
  const y = await fetch(API_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${anahtar}`, "Content-Type": "application/json", "X-Title": "niyet-tuvali-golden" },
    body: JSON.stringify(istekGovdesi({ niyet, mevcut: null, simdi: golden.simdi, saatDilimi: golden.saatDilimi }, model)),
    signal: AbortSignal.timeout(20000),
  });
  const g = await y.json();
  return { ham: yanitiAyikla(g), ms: Date.now() - t0, maliyet: g?.usage?.cost ?? 0 };
}

const kucuk = (s) => String(s).toLocaleLowerCase("tr-TR").trim();
const alanAdi = (u) => new URL(u).hostname.replace(/^www\./, "");

// Türe özgü ana alanların eşleşmesi (büyük/küçük harf ve sıra duyarsız); 0..1
function alanSkoru(beklenen, kutu) {
  const p = kutu.props;
  switch (beklenen.type) {
    case "countdown":
      return Date.parse(p.target) === Date.parse(beklenen.target) && p.progress === beklenen.progress ? 1 : 0;
    case "todo": {
      const a = new Set(p.items.map((m) => kucuk(m.text)));
      return beklenen.items.filter((m) => a.has(kucuk(m))).length / beklenen.items.length;
    }
    case "weather":
      return kucuk(p.city) === kucuk(beklenen.city) ? 1 : 0;
    case "clock": {
      const a = new Set(p.zones.map((z) => z.timezone));
      return beklenen.zones.filter((z) => a.has(z.timezone)).length / beklenen.zones.length;
    }
    case "link": {
      const a = new Set(p.links.map((l) => alanAdi(l.url)));
      return beklenen.links.filter((l) => a.has(alanAdi(l.url))).length / beklenen.links.length;
    }
    case "chart":
      return JSON.stringify(p.values) === JSON.stringify(beklenen.values) ? 1 : 0;
    case "note":
      return kucuk(p.text).includes(kucuk(beklenen.text).split(" ")[0]) ? 1 : 0;
    default:
      return 0;
  }
}

const turlar = [];
for (let t = 0; t < TUR_SAYISI; t++) {
  const sonuclar = [];
  for (const o of golden.ornekler) {
    try {
      const r = await sor(o.niyet);
      let kutu = null;
      let hata = null;
      try { kutu = kutuyaCevir(r.ham, null, new Date(golden.simdi)); } catch (e) { hata = e.message; }
      sonuclar.push({ id: o.id, ...r, tur: r.ham.type, dogru: r.ham.type === o.beklenen.type, sema: !hata, hata, alan: kutu ? alanSkoru(o.beklenen, kutu) : 0 });
    } catch (e) {
      sonuclar.push({ id: o.id, ham: null, ms: 0, maliyet: 0, tur: null, dogru: false, sema: false, hata: e.message, alan: 0 });
    }
    process.stdout.write(".");
  }
  turlar.push(sonuclar);
}
console.log();

const ilk = turlar[0];
const ayni = ilk.filter((r, i) => turlar.every((tr) => JSON.stringify(tr[i].ham) === JSON.stringify(r.ham))).length;
const gerekcesiz = (h) => JSON.stringify(h ? { ...h, reason: undefined } : h);
const ayniKutu = ilk.filter((r, i) => turlar.every((tr) => gerekcesiz(tr[i].ham) === gerekcesiz(r.ham))).length;
const ort = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const tumu = turlar.flat();
const sureler = tumu.map((r) => r.ms).sort((a, b) => a - b);
const ozet = {
  tarih: new Date().toISOString(),
  model,
  temperature: 0,
  tur: TUR_SAYISI,
  turDogrulugu: ilk.filter((r) => r.dogru).length,
  semaGecen: ilk.filter((r) => r.sema).length,
  alanOrt: ort(ilk.map((r) => r.alan)),
  ayniYanit: ayni,
  ayniKutu,
  ortMs: Math.round(ort(sureler)),
  p95Ms: sureler[Math.ceil(sureler.length * 0.95) - 1],
  ortMaliyet: ort(tumu.map((r) => r.maliyet)),
};

fs.writeFileSync(
  new URL("../eval/golden_kayit.json", import.meta.url),
  JSON.stringify({ ...ozet, sonuclar: ilk.map(({ id, ham, tur }) => ({ id, tur, ham })) }, null, 2) + "\n",
);

const satirlar = golden.ornekler.map((o, i) => {
  const r = ilk[i];
  const sema = r.sema ? "✅" : `❌ ${r.hata || ""}`;
  return `| ${o.id} | ${o.niyet} | ${o.beklenen.type} | ${r.tur ?? "—"} ${r.dogru ? "✅" : "❌"} | ${sema} | ${(r.alan * 100).toFixed(0)}% | ${r.ms} |`;
});
const rapor = [
  "# Golden set sonuçları (canlı LLM)",
  "",
  `Üretim: \`npm run golden:canli\` · ${ozet.tarih.slice(0, 16).replace("T", " ")} UTC · model \`${model}\` · temperature 0 · ${TUR_SAYISI} tur`,
  "",
  "| Ölçüt | Sonuç |",
  "|---|---|",
  `| \`type\` doğruluğu | **${ozet.turDogrulugu}/10** |`,
  `| Şema doğrulamasından geçen | **${ozet.semaGecen}/10** |`,
  `| Ana alan eşleşmesi (ort.) | ${(ozet.alanOrt * 100).toFixed(0)}% |`,
  `| ${TUR_SAYISI} turda aynı kutu tanımı (reason hariç) | ${ozet.ayniKutu}/10 |`,
  `| ${TUR_SAYISI} turda birebir aynı yanıt (reason dahil) | ${ozet.ayniYanit}/10 |`,
  `| Ortalama / p95 süre | ${ozet.ortMs} ms / ${ozet.p95Ms} ms |`,
  `| Sorgu başına ortalama maliyet | $${ozet.ortMaliyet.toFixed(5)} (~${(ozet.ortMaliyet * 1000).toFixed(2)} $ / 1000 sorgu) |`,
  "",
  "| # | Niyet | Beklenen | Gelen | Şema | Alan | ms |",
  "|---|---|---|---|---|---|---|",
  ...satirlar,
  "",
].join("\n");
fs.writeFileSync(new URL("../eval/golden_rapor.md", import.meta.url), rapor);
console.log(rapor);
