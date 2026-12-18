// Yerel (kural tabanlı) çözümleyici: LLM yanıt vermezse ya da bozuk yanıt verirse yaygın Türkçe niyetleri
// yine bir kutuya çevirir. Çıktısı LLM ile aynı düz biçimdedir (sema.js LLM_SEMASI); tanımazsa null döner.

const AYLAR = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"];

const SEHIR_TZ = {
  "istanbul": "Europe/Istanbul", "ankara": "Europe/Istanbul", "izmir": "Europe/Istanbul", "samsun": "Europe/Istanbul",
  "londra": "Europe/London", "london": "Europe/London", "berlin": "Europe/Berlin", "paris": "Europe/Paris",
  "amsterdam": "Europe/Amsterdam", "dublin": "Europe/Dublin", "moskova": "Europe/Moscow", "dubai": "Asia/Dubai",
  "tokyo": "Asia/Tokyo", "pekin": "Asia/Shanghai", "seul": "Asia/Seoul", "new york": "America/New_York",
  "san francisco": "America/Los_Angeles", "los angeles": "America/Los_Angeles", "sidney": "Australia/Sydney",
};

const BILINEN_SITE = {
  github: ["GitHub", "https://github.com"], youtube: ["YouTube", "https://www.youtube.com"],
  classroom: ["Classroom", "https://classroom.google.com"], linkedin: ["LinkedIn", "https://www.linkedin.com"],
  gmail: ["Gmail", "https://mail.google.com"], drive: ["Drive", "https://drive.google.com"],
  vercel: ["Vercel", "https://vercel.com"], wikipedia: ["Wikipedia", "https://tr.wikipedia.org"],
};

const kucuk = (s) => s.toLocaleLowerCase("tr-TR");

function bos(tur, title, w, h) {
  return { type: tur, title, w, h, text: null, items: null, target: null, progress: null, zones: null,
    links: null, city: null, labels: null, values: null, unit: null, reason: "yerel kural" };
}

/** "15 ocak 2027 09:00", "15.01.2027", "2027-01-15", "yarın", "3 gün sonra" → Date | null */
export function tarihBul(metin, simdi = new Date()) {
  const m = kucuk(metin);
  const saatM = m.match(/\b(\d{1,2})[:.](\d{2})\b(?!\.\d)/);
  const saat = saatM ? [Number(saatM[1]), Number(saatM[2])] : [9, 0];
  const kur = (y, ay, g) => {
    const d = new Date(y, ay, g, saat[0], saat[1], 0, 0);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  let r;
  if ((r = m.match(/\b(\d{4})-(\d{2})-(\d{2})/))) return kur(+r[1], +r[2] - 1, +r[3]);
  if ((r = m.match(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/))) return kur(+r[3], +r[2] - 1, +r[1]);
  if ((r = m.match(new RegExp(`\\b(\\d{1,2})\\s+(${AYLAR.join("|")})(?:\\s+(\\d{4}))?`)))) {
    const ay = AYLAR.indexOf(r[2]);
    let yil = r[3] ? +r[3] : simdi.getFullYear();
    let d = kur(yil, ay, +r[1]);
    if (!r[3] && d && d < simdi) d = kur(yil + 1, ay, +r[1]);
    return d;
  }
  if (/yılbaşı/.test(m)) return new Date(simdi.getFullYear() + 1, 0, 1, 0, 0, 0, 0);
  if ((r = m.match(/\b(\d{1,3})\s+gün\s+sonra/))) {
    const d = new Date(simdi); d.setDate(d.getDate() + +r[1]); d.setHours(saat[0], saat[1], 0, 0); return d;
  }
  if (/\byarın\b/.test(m)) {
    const d = new Date(simdi); d.setDate(d.getDate() + 1); d.setHours(saat[0], saat[1], 0, 0); return d;
  }
  return null;
}

function sehirBul(m) {
  const adlar = Object.keys(SEHIR_TZ).sort((a, b) => b.length - a.length);
  for (const ad of adlar) if (m.includes(ad)) return ad;
  // "Trabzon hava durumu" gibi listede olmayan şehirler: ilk büyük harfli kelime
  return null;
}

const buyukHarf = (s) => s.charAt(0).toLocaleUpperCase("tr-TR") + s.slice(1);

function maddeler(metin) {
  const iki = metin.split(/[:：]/);
  const govde = iki.length > 1 ? iki.slice(1).join(":") : "";
  return govde.split(/,|;|\n| ve /).map((s) => s.trim()).filter((s) => s.length > 1);
}

/**
 * @param {string} niyet  kullanıcının isteği
 * @param {object|null} mevcut  düzenlenen kutunun düz biçimi (sema.duzBicim) ya da null
 * @returns {object|null} düz kutu tanımı
 */
export function yerelCozumle(niyet, mevcut = null, simdi = new Date()) {
  const metin = String(niyet || "").trim();
  if (!metin) return null;
  const m = kucuk(metin);

  if (mevcut) {
    if (mevcut.type === "countdown" && /ilerleme/.test(m)) return { ...mevcut, progress: true, reason: "yerel kural" };
    if (mevcut.type === "todo" && /\bekle\b/.test(m)) {
      const yeni = maddeler(metin);
      if (yeni.length) return { ...mevcut, items: [...(mevcut.items || []), ...yeni], reason: "yerel kural" };
    }
    return null;
  }

  if (/geri sayım|kaç gün kal|countdown/.test(m)) {
    const d = tarihBul(metin, simdi);
    if (!d) return null;
    const ad = metin.replace(/.*?(?:için|:)\s*/i, "").replace(/geri sayım.*$/i, "").trim();
    const k = bos("countdown", /final/i.test(m) ? "Final" : /yılbaşı/.test(m) ? "Yılbaşı" : ad && ad.length < 40 ? buyukHarf(ad) : "Geri sayım", 2, 1);
    k.target = d.toISOString();
    k.progress = /ilerleme/.test(m);
    return k;
  }
  if (/hava/.test(m)) {
    const sehir = sehirBul(m) || (metin.match(/([A-ZÇĞİÖŞÜ][a-zçğıöşü]+)/) || [])[1];
    if (!sehir) return null;
    const k = bos("weather", `${buyukHarf(sehir)} hava durumu`, 2, 1);
    k.city = buyukHarf(sehir);
    return k;
  }
  if (/\bsaat/.test(m) && !/geri sayım|grafik/.test(m)) {
    const sehir = sehirBul(m) || "istanbul";
    const sehirler = Object.keys(SEHIR_TZ).filter((ad) => m.includes(ad));
    const liste = sehirler.length ? sehirler : [sehir];
    const k = bos("clock", liste.length > 1 ? "Dünya saatleri" : `${buyukHarf(sehir)} saati`, liste.length > 1 ? 2 : 1, 1);
    k.zones = liste.slice(0, 4).map((ad) => ({ label: buyukHarf(ad), timezone: SEHIR_TZ[ad] }));
    return k;
  }
  if (/yapılacak|todo|görev listesi|alışveriş listesi/.test(m)) {
    const liste = maddeler(metin);
    const k = bos("todo", /alışveriş/.test(m) ? "Alışveriş listesi" : "Yapılacaklar", 2, 2);
    k.items = liste;
    return k;
  }
  if (/bağlantı|link|kısayol/.test(m)) {
    const urller = metin.match(/https?:\/\/[^\s,]+/g) || [];
    const linkler = urller.map((u) => ({ label: new URL(u).hostname.replace(/^www\./, ""), url: u }));
    for (const [anahtar, [etiket, url]] of Object.entries(BILINEN_SITE)) {
      if (m.includes(anahtar)) linkler.push({ label: etiket, url });
    }
    if (!linkler.length) return null;
    const k = bos("link", "Bağlantılar", 2, 1);
    k.links = linkler;
    return k;
  }
  if (/grafik|chart/.test(m)) {
    const ciftler = [...metin.matchAll(/([A-Za-zÇĞİÖŞÜçğıöşü][\wÇĞİÖŞÜçğıöşü ]{0,18}?)\s*[:=]\s*(-?\d+(?:[.,]\d+)?)/g)];
    if (!ciftler.length) return null;
    const k = bos("chart", "Grafik", 3, 2);
    k.labels = ciftler.map((c) => c[1].trim());
    k.values = ciftler.map((c) => Number(c[2].replace(",", ".")));
    return k;
  }
  if (/^not\b|not al|not:|hatırlat/.test(m)) {
    const govde = metin.replace(/^(not al|not)\s*:?\s*/i, "").trim();
    if (!govde) return null;
    const k = bos("note", "Not", 2, 2);
    k.text = govde;
    return k;
  }
  return null;
}
