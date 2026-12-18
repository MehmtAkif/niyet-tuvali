// Kutu (widget) sözleşmesi: LLM serbest HTML üretmez, bu katalogdaki bir türü seçip alanlarını doldurur.
// Aynı dosya tarayıcıda (önizleme öncesi) ve sunucuda (api/kutu.js) kullanılır; ikisi de aynı kuralla doğrular.

export const TURLER = ["note", "todo", "countdown", "clock", "link", "weather", "chart"];
export const TUR_ADI = {
  note: "Not", todo: "Yapılacaklar", countdown: "Geri sayım", clock: "Saat",
  link: "Bağlantılar", weather: "Hava durumu", chart: "Grafik",
};
export const SUTUN = 6; // tuval 6 sütunlu ızgara
export const MAX_H = 4;
export const VARSAYILAN_BOYUT = {
  note: [2, 2], todo: [2, 2], countdown: [2, 1], clock: [1, 1], link: [2, 1], weather: [2, 1], chart: [3, 2],
};

// LLM'e verilen düz JSON şeması (OpenRouter structured output, strict). Tür dışı alanlar null gelir.
const metinVeyaNull = { type: ["string", "null"] };
export const LLM_SEMASI = {
  type: "object",
  properties: {
    type: { type: "string", enum: [...TURLER, "none"] },
    title: { type: "string" },
    w: { type: "integer" },
    h: { type: "integer" },
    text: metinVeyaNull,
    items: { type: ["array", "null"], items: { type: "string" } },
    target: metinVeyaNull,
    progress: { type: ["boolean", "null"] },
    zones: {
      type: ["array", "null"],
      items: {
        type: "object",
        properties: { label: { type: "string" }, timezone: { type: "string" } },
        required: ["label", "timezone"],
        additionalProperties: false,
      },
    },
    links: {
      type: ["array", "null"],
      items: {
        type: "object",
        properties: { label: { type: "string" }, url: { type: "string" } },
        required: ["label", "url"],
        additionalProperties: false,
      },
    },
    city: metinVeyaNull,
    labels: { type: ["array", "null"], items: { type: "string" } },
    values: { type: ["array", "null"], items: { type: "number" } },
    unit: metinVeyaNull,
    reason: { type: "string" },
  },
  required: ["type", "title", "w", "h", "text", "items", "target", "progress", "zones", "links",
    "city", "labels", "values", "unit", "reason"],
  additionalProperties: false,
};

export class SemaHatasi extends Error {
  constructor(mesaj) { super(mesaj); this.name = "SemaHatasi"; }
}

const metin = (v) => (typeof v === "string" ? v.trim() : "");
const tamSayi = (v, alt, ust, vars) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return vars;
  return Math.min(ust, Math.max(alt, Math.round(n)));
};

export function gecerliSaatDilimi(tz) {
  try {
    new Intl.DateTimeFormat("tr-TR", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function gecerliUrl(u) {
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * LLM'in düz çıktısını (ya da yerel çözümleyicinin çıktısını) tuvalde saklanan kutu tanımına çevirir.
 * Geçersizse SemaHatasi fırlatır; mesaj kullanıcıya gösterilebilecek Türkçe bir cümledir.
 * @param {object} ham  LLM_SEMASI biçiminde nesne
 * @param {object} [onceki]  düzenlenen kutu (start tarihi, todo işaretleri gibi durumu korumak için)
 * @param {Date} [simdi]
 */
export function kutuyaCevir(ham, onceki = null, simdi = new Date()) {
  if (!ham || typeof ham !== "object" || Array.isArray(ham)) throw new SemaHatasi("Yanıt bir kutu tanımı değil.");
  const tur = ham.type;
  if (tur === "none") {
    const neden = metin(ham.reason) || "Bu isteği tuvaldeki kutu türlerinden birine çeviremedim.";
    throw new SemaHatasi(neden);
  }
  if (!TURLER.includes(tur)) throw new SemaHatasi(`Bilinmeyen kutu türü: ${String(tur).slice(0, 30)}`);

  const [vw, vh] = VARSAYILAN_BOYUT[tur];
  const kutu = {
    type: tur,
    title: (metin(ham.title) || TUR_ADI[tur]).slice(0, 60),
    w: tamSayi(ham.w, 1, SUTUN, vw),
    h: tamSayi(ham.h, 1, MAX_H, vh),
    props: {},
  };

  switch (tur) {
    case "note": {
      const t = metin(ham.text);
      if (!t) throw new SemaHatasi("Not kutusu için metin yok.");
      kutu.props.text = t.slice(0, 1000);
      break;
    }
    case "todo": {
      // Boş liste geçerli: kullanıcı maddeleri kutunun içinden ekler.
      const maddeler = Array.isArray(ham.items) ? ham.items.map(metin).filter(Boolean) : [];
      const eskiDurum = new Map((onceki?.type === "todo" ? onceki.props.items : []).map((m) => [m.text, m.done]));
      kutu.props.items = maddeler.slice(0, 30).map((t) => ({ text: t.slice(0, 120), done: eskiDurum.get(t) === true }));
      break;
    }
    case "countdown": {
      const hedef = new Date(metin(ham.target));
      if (!metin(ham.target) || Number.isNaN(hedef.getTime())) throw new SemaHatasi("Geri sayım için geçerli bir tarih yok.");
      kutu.props.target = hedef.toISOString();
      kutu.props.progress = ham.progress === true;
      kutu.props.start = onceki?.type === "countdown" && onceki.props.start ? onceki.props.start : simdi.toISOString();
      break;
    }
    case "clock": {
      const dilimler = (Array.isArray(ham.zones) && ham.zones.length ? ham.zones : [{ label: "İstanbul", timezone: "Europe/Istanbul" }])
        .map((z) => ({ label: metin(z?.label).slice(0, 24), timezone: metin(z?.timezone) }));
      const gecersiz = dilimler.find((z) => !gecerliSaatDilimi(z.timezone));
      if (gecersiz) throw new SemaHatasi(`Saat dilimi tanınmadı: ${gecersiz.timezone.slice(0, 40)}`);
      kutu.props.zones = dilimler.slice(0, 4).map((z) => ({ label: z.label || z.timezone.split("/").pop().replace(/_/g, " "), timezone: z.timezone }));
      break;
    }
    case "link": {
      const linkler = (Array.isArray(ham.links) ? ham.links : [])
        .map((l) => ({ label: metin(l?.label).slice(0, 40), url: metin(l?.url) }))
        .filter((l) => l.label && gecerliUrl(l.url));
      if (linkler.length === 0) throw new SemaHatasi("Bağlantılar kutusu için geçerli bir adres yok.");
      kutu.props.links = linkler.slice(0, 8);
      break;
    }
    case "weather": {
      const sehir = metin(ham.city);
      if (!sehir) throw new SemaHatasi("Hava durumu için şehir adı yok.");
      kutu.props.city = sehir.slice(0, 60);
      break;
    }
    case "chart": {
      const etiketler = Array.isArray(ham.labels) ? ham.labels.map(metin) : [];
      const degerler = Array.isArray(ham.values) ? ham.values.map(Number) : [];
      if (etiketler.length === 0 || etiketler.length !== degerler.length || degerler.some((d) => !Number.isFinite(d))) {
        throw new SemaHatasi("Grafik için eşit sayıda etiket ve sayı gerekli.");
      }
      kutu.props.labels = etiketler.slice(0, 12).map((e) => e.slice(0, 20));
      kutu.props.values = degerler.slice(0, 12);
      kutu.props.unit = metin(ham.unit).slice(0, 10);
      break;
    }
  }
  return kutu;
}

/** Saklanan kutuyu LLM'e "mevcut kutu" olarak verilecek düz biçime çevirir (düzenleme isteği için). */
export function duzBicim(kutu) {
  const p = kutu.props || {};
  return {
    type: kutu.type, title: kutu.title, w: kutu.w, h: kutu.h,
    text: p.text ?? null,
    items: p.items ? p.items.map((m) => m.text) : null,
    target: p.target ?? null,
    progress: p.progress ?? null,
    zones: p.zones ?? null,
    links: p.links ?? null,
    city: p.city ?? null,
    labels: p.labels ?? null,
    values: p.values ?? null,
    unit: p.unit ?? null,
    reason: "",
  };
}

/** localStorage'dan okunan kaydı doğrular; bozuk kutuları atar (sayfa çökmesin, Z9). */
export function kayitliKutuGecerli(k) {
  if (!k || typeof k !== "object" || typeof k.id !== "string" || !TURLER.includes(k.type)) return false;
  if (![k.x, k.y, k.w, k.h].every(Number.isInteger)) return false;
  if (k.x < 0 || k.y < 0 || k.w < 1 || k.h < 1 || k.x + k.w > SUTUN || k.h > MAX_H) return false;
  try {
    kutuyaCevir(duzBicim(k), k);
    return true;
  } catch {
    return false;
  }
}
