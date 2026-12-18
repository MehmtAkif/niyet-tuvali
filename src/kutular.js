// Hazır kutu bileşenleri: LLM'in seçtiği türü ve alanları güvenli biçimde çizer.
// Model çıktısı hiçbir zaman HTML olarak eklenmez; her metin textContent ile yazılır (XSS yok).

const el = (etiket, sinif, metin) => {
  const e = document.createElement(etiket);
  if (sinif) e.className = sinif;
  if (metin != null) e.textContent = metin;
  return e;
};

const iki = (n) => String(n).padStart(2, "0");

export function kalanSure(hedefIso, simdi = Date.now()) {
  const fark = Date.parse(hedefIso) - simdi;
  if (fark <= 0) return null;
  const s = Math.floor(fark / 1000);
  return { gun: Math.floor(s / 86400), saat: Math.floor((s % 86400) / 3600), dk: Math.floor((s % 3600) / 60), sn: s % 60 };
}

export function ilerlemeOrani(baslangicIso, hedefIso, simdi = Date.now()) {
  const a = Date.parse(baslangicIso);
  const b = Date.parse(hedefIso);
  if (!(b > a)) return 1;
  return Math.min(1, Math.max(0, (simdi - a) / (b - a)));
}

const HAVA_KODU = {
  0: ["Açık", "☀️"], 1: ["Az bulutlu", "🌤️"], 2: ["Parçalı bulutlu", "⛅"], 3: ["Kapalı", "☁️"],
  45: ["Sisli", "🌫️"], 48: ["Kırağılı sis", "🌫️"], 51: ["Hafif çisenti", "🌦️"], 53: ["Çisenti", "🌦️"], 55: ["Yoğun çisenti", "🌧️"],
  61: ["Hafif yağmur", "🌦️"], 63: ["Yağmur", "🌧️"], 65: ["Kuvvetli yağmur", "🌧️"], 71: ["Hafif kar", "🌨️"],
  73: ["Kar", "🌨️"], 75: ["Yoğun kar", "❄️"], 80: ["Sağanak", "🌦️"], 81: ["Sağanak", "🌧️"], 82: ["Şiddetli sağanak", "⛈️"],
  95: ["Gök gürültülü", "⛈️"], 96: ["Dolu riski", "⛈️"], 99: ["Dolu riski", "⛈️"],
};
const havaOnbellek = new Map();

async function havaGetir(sehir) {
  const anahtar = sehir.toLocaleLowerCase("tr-TR");
  const kayit = havaOnbellek.get(anahtar);
  if (kayit && Date.now() - kayit.t < 10 * 60 * 1000) return kayit.v;
  const sinyal = AbortSignal.timeout(8000);
  const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(sehir)}&count=1&language=tr`, { signal: sinyal });
  if (!g.ok) throw new Error("konum servisi");
  const yer = (await g.json())?.results?.[0];
  if (!yer) throw new Error(`"${sehir}" bulunamadı`);
  const h = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${yer.latitude}&longitude=${yer.longitude}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`, { signal: sinyal });
  if (!h.ok) throw new Error("hava servisi");
  const c = (await h.json())?.current;
  if (!c || typeof c.temperature_2m !== "number") throw new Error("hava verisi eksik");
  const v = { ad: yer.name, ulke: yer.country || "", derece: c.temperature_2m, kod: c.weather_code, ruzgar: c.wind_speed_10m };
  havaOnbellek.set(anahtar, { t: Date.now(), v });
  return v;
}

/**
 * @param {object} kutu  saklanan kutu {type, title, props}
 * @param {{degisti?: (props) => void}} [geri]  kutunun kendi durumu değişince (todo işareti) çağrılır
 * @returns {HTMLElement} kutu gövdesi
 */
export function govdeCiz(kutu, geri = {}) {
  const p = kutu.props;
  const govde = el("div", `govde govde-${kutu.type}`);
  switch (kutu.type) {
    case "note":
      govde.append(el("p", "not-metin", p.text));
      break;

    case "todo": {
      const ul = el("ul", "todo-liste");
      p.items.forEach((m, i) => {
        const li = el("li", m.done ? "bitti" : "");
        const etiket = el("label");
        const kutucuk = el("input");
        kutucuk.type = "checkbox";
        kutucuk.checked = m.done;
        kutucuk.dataset.cy = "todo-madde";
        kutucuk.addEventListener("change", () => {
          const items = p.items.map((x, j) => (j === i ? { ...x, done: kutucuk.checked } : x));
          geri.degisti?.({ ...p, items });
        });
        etiket.append(kutucuk, el("span", "", m.text));
        li.append(etiket);
        ul.append(li);
      });
      const ekle = el("form", "todo-ekle");
      const girdi = el("input");
      girdi.placeholder = p.items.length ? "+ madde ekle" : "İlk maddeni yaz, Enter'a bas";
      girdi.maxLength = 120;
      girdi.dataset.cy = "todo-ekle";
      girdi.setAttribute("aria-label", "Yeni madde");
      ekle.append(girdi);
      ekle.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const t = girdi.value.trim();
        if (!t || p.items.length >= 30) return;
        geri.degisti?.({ ...p, items: [...p.items, { text: t, done: false }] }, { odak: "todo-ekle" });
      });
      // Sürükleme tutamağı başlıkta; giriş kutusuna tıklamak sürüklemeyi başlatmasın.
      girdi.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      const bitenler = p.items.filter((m) => m.done).length;
      govde.append(ul, ekle, el("div", "alt-bilgi", p.items.length ? `${bitenler}/${p.items.length} tamam` : "Liste boş"));
      break;
    }

    case "countdown": {
      const sayac = el("div", "sayac");
      sayac.dataset.canli = "countdown";
      const tarih = new Date(p.target).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });
      govde.append(sayac, el("div", "alt-bilgi", tarih));
      if (p.progress) {
        const cubuk = el("div", "ilerleme");
        cubuk.append(el("div", "ilerleme-dolu"));
        cubuk.dataset.cy = "ilerleme";
        govde.append(cubuk);
      }
      break;
    }

    case "clock": {
      if (p.zones.length === 1) {
        const saat = el("div", "saat");
        saat.dataset.canli = "clock";
        saat.dataset.tz = p.zones[0].timezone;
        govde.append(saat, el("div", "alt-bilgi tarih-satiri"));
      } else {
        const ul = el("ul", "saat-liste");
        for (const z of p.zones) {
          const li = el("li");
          const s = el("b", "", "");
          s.dataset.canli = "clock";
          s.dataset.tz = z.timezone;
          li.append(el("span", "", z.label), s);
          ul.append(li);
        }
        govde.append(ul);
      }
      break;
    }

    case "link": {
      const ul = el("ul", "link-liste");
      for (const l of p.links) {
        const a = el("a", "", l.label);
        a.href = l.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        const li = el("li");
        li.append(a, el("span", "link-alan", new URL(l.url).hostname.replace(/^www\./, "")));
        ul.append(li);
      }
      govde.append(ul);
      break;
    }

    case "weather": {
      const icerik = el("div", "hava", "Hava durumu alınıyor…");
      govde.append(icerik);
      havaGetir(p.city).then((v) => {
        const [durum, ikon] = HAVA_KODU[v.kod] || ["—", "🌡️"];
        icerik.replaceChildren(
          el("span", "hava-ikon", ikon),
          el("span", "hava-derece", `${Math.round(v.derece)}°`),
          el("div", "hava-durum", `${durum} · ${Math.round(v.ruzgar)} km/sa rüzgâr · ${v.ad}`),
        );
      }).catch((e) => {
        icerik.replaceChildren(el("div", "kutu-hata", `Hava durumu alınamadı (${e.message}).`));
      });
      break;
    }

    case "chart": {
      const ns = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(ns, "svg");
      const n = p.values.length;
      const enBuyuk = Math.max(...p.values.map(Math.abs), 1);
      svg.setAttribute("viewBox", `0 0 ${n * 40} 120`);
      svg.setAttribute("preserveAspectRatio", "none");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", p.labels.map((e, i) => `${e}: ${p.values[i]}${p.unit}`).join(", "));
      p.values.forEach((v, i) => {
        const yuk = Math.max(2, (Math.abs(v) / enBuyuk) * 100);
        const r = document.createElementNS(ns, "rect");
        r.setAttribute("x", i * 40 + 6);
        r.setAttribute("y", 104 - yuk);
        r.setAttribute("width", 28);
        r.setAttribute("height", yuk);
        r.setAttribute("rx", 4);
        r.setAttribute("class", v < 0 ? "cubuk eksi" : "cubuk");
        svg.append(r);
      });
      const etiketler = el("div", "grafik-etiket");
      etiketler.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
      p.labels.forEach((e, i) => {
        const d = el("div");
        d.append(el("b", "", `${p.values[i]}${p.unit}`), el("span", "", e));
        etiketler.append(d);
      });
      govde.append(svg, etiketler);
      break;
    }
  }
  return govde;
}

/** Saniyede bir çağrılır: saat, geri sayım ve ilerleme çubuklarını günceller. */
export function canliGuncelle(kok, simdi = Date.now()) {
  for (const k of kok.querySelectorAll("[data-kutu-tur=countdown]")) {
    const p = JSON.parse(k.dataset.props);
    const kalan = kalanSure(p.target, simdi);
    const sayac = k.querySelector("[data-canli=countdown]");
    if (sayac) sayac.textContent = kalan ? `${kalan.gun} gün ${iki(kalan.saat)}:${iki(kalan.dk)}:${iki(kalan.sn)}` : "Süre doldu 🎉";
    const dolu = k.querySelector(".ilerleme-dolu");
    if (dolu) dolu.style.width = `${(ilerlemeOrani(p.start, p.target, simdi) * 100).toFixed(1)}%`;
  }
  const t = new Date(simdi);
  for (const s of kok.querySelectorAll("[data-canli=clock]")) {
    s.textContent = t.toLocaleTimeString("tr-TR", { timeZone: s.dataset.tz, hour: "2-digit", minute: "2-digit", second: s.closest(".saat-liste") ? undefined : "2-digit" });
  }
  for (const k of kok.querySelectorAll("[data-kutu-tur=clock]")) {
    const p = JSON.parse(k.dataset.props);
    const satir = k.querySelector(".tarih-satiri");
    if (satir) satir.textContent = `${t.toLocaleDateString("tr-TR", { timeZone: p.zones[0].timezone, weekday: "long", day: "numeric", month: "long" })} · ${p.zones[0].label}`;
  }
}
