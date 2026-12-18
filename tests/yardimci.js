// Testlerde ortak: LLM_SEMASI biçiminde tam (null dolu) bir düz kutu üretir.
export function duz(alanlar) {
  return {
    type: "note", title: "", w: 2, h: 1, text: null, items: null, target: null, progress: null, zones: null,
    links: null, city: null, labels: null, values: null, unit: null, reason: "", ...alanlar,
  };
}

export class SahteDepo {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}

export function sahteFetch(cevap) {
  const cagrilar = [];
  const f = async (url, secenek) => {
    cagrilar.push({ url, govde: JSON.parse(secenek.body), headers: secenek.headers });
    return typeof cevap === "function" ? cevap(secenek) : cevap;
  };
  f.cagrilar = cagrilar;
  return f;
}

export const jsonYanit = (govde, durum = 200) => ({ ok: durum < 400, status: durum, json: async () => govde });
export const llmYanit = (icerik, maliyet = 0.0005) =>
  jsonYanit({ choices: [{ message: { content: typeof icerik === "string" ? icerik : JSON.stringify(icerik) } }], usage: { cost: maliyet } });
