// Niyet Tuvali: giriş → boş tuval → niyet → önizleme → "Saklayayım mı?" → pin / taşı / boyutlandır / düzenle / sil.
import { TUR_ADI, SUTUN, MAX_H, duzBicim } from "./sema.js";
import { ilkBosYer, yerlestir, sinirla } from "./yerlesim.js";
import { govdeCiz, canliGuncelle } from "./kutular.js";
import {
  oturumuOku, oturumAc, oturumuKapat, tuvaliYukle, tuvaliKaydet, kullaniciAdiGecerli, kullaniciAdiNormal,
} from "./depo.js";

const $ = (s) => document.querySelector(s);
const API = "/api/kutu";
const ISTEK_ZAMAN_ASIMI = 15000;
const ORNEKLER = [
  "15 Ocak 09:00 final sınavıma geri sayım koy",
  "Bugünkü yapılacaklarım: ödevi bitir, markete git, spor",
  "İstanbul hava durumu",
  "Tokyo saati",
  "GitHub, YouTube ve Classroom bağlantıları",
  "Bu haftaki çalışma saatlerim grafik: Pzt=2, Sal=3, Çar=1, Per=4, Cum=2",
];

const durum = {
  kullanici: null,
  kutular: [],
  onizleme: null, // {kutu, x, y, w, h, mod: "yeni"|"duzenle", hedefId?, gerekce, kaynak}
  duzenlenenId: null,
  istekte: false,
};

/* ---------------- Yardımcılar ---------------- */

function mesaj(metin, tur = "", eylem = null) {
  const d = $("#durum");
  d.className = `durum ${tur}`;
  d.replaceChildren(document.createTextNode(metin));
  if (eylem) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "metin-dugme";
    b.textContent = eylem.ad;
    b.dataset.cy = "durum-eylem";
    b.addEventListener("click", () => { eylem.yap(); });
    d.append(" ", b);
  }
}

function olcu() {
  const tuval = $("#tuval");
  const stil = getComputedStyle(tuval);
  const bosluk = parseFloat(stil.getPropertyValue("--bosluk")) || 14;
  const genislik = tuval.clientWidth;
  const hucre = (genislik - (SUTUN - 1) * bosluk) / SUTUN;
  return { hucre, bosluk, adim: hucre + bosluk };
}

function konumla(e, { x, y, w, h }, o = olcu()) {
  e.dataset.w = w;
  e.dataset.h = h;
  e.style.left = `${x * o.adim}px`;
  e.style.top = `${y * o.adim}px`;
  e.style.width = `${w * o.hucre + (w - 1) * o.bosluk}px`;
  e.style.height = `${h * o.hucre + (h - 1) * o.bosluk}px`;
}

function kaydet() {
  try {
    tuvaliKaydet(durum.kullanici, durum.kutular);
    return true;
  } catch (e) {
    mesaj(`Tuval kaydedilemedi (${e.name === "QuotaExceededError" ? "depolama dolu" : "tarayıcı depolamaya izin vermiyor"}). Değişiklik bu sekmede kalır.`, "uyari");
    return false;
  }
}

const yeniId = () => (crypto.randomUUID ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(16).slice(2)}`);

/* ---------------- Giriş (Z1) ---------------- */

function girisGoster() {
  $("#uygulama").hidden = true;
  $("#giris").hidden = false;
  $("#kullanici").value = "";
  $("#giris-hata").textContent = "";
  $("#kullanici").focus();
}

function uygulamaGoster(kullanici) {
  durum.kullanici = kullanici;
  durum.onizleme = null;
  durum.duzenlenenId = null;
  const { kutular, atilan } = tuvaliYukle(kullanici);
  durum.kutular = kutular;
  $("#kim").textContent = kullanici;
  $("#giris").hidden = true;
  $("#uygulama").hidden = false;
  duzenlemeyiBitir();
  ciz();
  if (atilan === -1) mesaj("Kayıtlı tuval okunamadı (bozuk veri); boş tuvalle başlıyorsun.", "uyari");
  else if (atilan > 0) mesaj(`${atilan} bozuk kutu kayıttan atlandı.`, "uyari");
  else mesaj(kutular.length ? `${kutular.length} kutu yüklendi.` : "");
  $("#niyet").focus();
}

$("#giris-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const ad = kullaniciAdiNormal($("#kullanici").value);
  if (!kullaniciAdiGecerli(ad)) {
    $("#giris-hata").textContent = "Kullanıcı adı 2–24 karakter olmalı; harf, rakam, nokta, tire ve alt çizgi kullanılabilir.";
    return;
  }
  try {
    oturumAc(ad);
  } catch {
    $("#giris-hata").textContent = "Tarayıcı yerel depolamaya izin vermiyor; gizli sekmeyi kapatıp tekrar dene.";
    return;
  }
  uygulamaGoster(ad);
});

$("#cikis").addEventListener("click", () => {
  oturumuKapat();
  durum.kullanici = null;
  durum.kutular = [];
  $("#tuval").replaceChildren();
  girisGoster();
});

/* ---------------- Çizim ---------------- */

function kutuElemani(kutu, { onizleme = false } = {}) {
  const e = document.createElement("article");
  e.className = "kutu";
  e.dataset.cy = onizleme ? "onizleme" : "kutu";
  e.dataset.id = kutu.id || "";
  e.dataset.kutuTur = kutu.type;
  e.dataset.props = JSON.stringify(kutu.props);
  e.setAttribute("aria-label", `${TUR_ADI[kutu.type]}: ${kutu.title}`);

  const ust = document.createElement("header");
  ust.className = "kutu-ust";
  const baslik = document.createElement("span");
  baslik.className = "kutu-baslik";
  baslik.textContent = kutu.title;
  baslik.dataset.cy = "kutu-baslik";
  const tur = document.createElement("span");
  tur.className = "kutu-tur";
  tur.textContent = TUR_ADI[kutu.type];
  ust.append(baslik, tur);

  if (!onizleme) {
    const arac = document.createElement("div");
    arac.className = "kutu-arac";
    const dugme = (ikon, ad, cy, yap, sinif = "") => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = ikon;
      b.title = ad;
      b.setAttribute("aria-label", `${ad}: ${kutu.title}`);
      b.dataset.cy = cy;
      if (sinif) b.className = sinif;
      b.addEventListener("click", (ev) => { ev.stopPropagation(); yap(); });
      b.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      return b;
    };
    arac.append(
      dugme("✎", "İyileştir", "duzenle", () => duzenlemeyeBasla(kutu.id)),
      dugme("−", "Küçült", "kucult", () => boyutDegistir(kutu.id, -1)),
      dugme("+", "Büyüt", "buyut", () => boyutDegistir(kutu.id, +1)),
      dugme("🗑", "Sil", "sil", () => sil(kutu.id), "sil"),
    );
    ust.append(arac);
  }
  e.append(ust);

  let govde;
  try {
    govde = govdeCiz(kutu, {
      degisti: (props, { odak } = {}) => {
        const k = durum.kutular.find((x) => x.id === kutu.id);
        if (!k) return;
        k.props = props;
        kaydet();
        ciz();
        if (odak) document.querySelector(`[data-id="${k.id}"] [data-cy=${odak}]`)?.focus();
      },
    });
  } catch (hata) {
    govde = document.createElement("div");
    govde.className = "govde kutu-hata";
    govde.textContent = "Bu kutu çizilemedi; silip yeniden oluşturabilirsin.";
    console.error(hata);
  }
  e.append(govde);

  if (!onizleme) {
    const tutamak = document.createElement("div");
    tutamak.className = "tutamak";
    tutamak.title = "Sürükleyerek boyutlandır";
    tutamak.dataset.cy = "tutamak";
    e.append(tutamak);
    surukleBagla(e, ust, tutamak, kutu.id);
  }
  return e;
}

function onayCubugu(o) {
  const cubuk = document.createElement("div");
  cubuk.className = "onay";
  const soru = document.createElement("span");
  soru.className = "onay-soru";
  soru.textContent = o.mod === "duzenle" ? "Bu değişikliği saklayayım mı?" : "Saklayayım mı?";
  const evet = document.createElement("button");
  evet.type = "button";
  evet.className = "birincil";
  evet.textContent = "Evet";
  evet.dataset.cy = "evet";
  evet.addEventListener("click", onayla);
  const hayir = document.createElement("button");
  hayir.type = "button";
  hayir.className = "ikincil";
  hayir.textContent = "Hayır";
  hayir.dataset.cy = "hayir";
  hayir.addEventListener("click", reddet);
  cubuk.append(soru, evet, hayir);
  if (o.gerekce) {
    const g = document.createElement("span");
    g.className = "gerekce";
    g.textContent = `${o.kaynak === "yerel" ? "Yerel kural" : "Yapay zekâ"}: ${o.gerekce}`;
    cubuk.append(g);
  }
  return cubuk;
}

function ciz() {
  const tuval = $("#tuval");
  const o = olcu();
  const parcalar = [];
  for (const k of durum.kutular) {
    if (durum.onizleme?.mod === "duzenle" && durum.onizleme.hedefId === k.id) continue;
    const e = kutuElemani(k);
    if (k.id === durum.duzenlenenId) e.classList.add("secili");
    if (k.id === durum.sonEklenen) e.classList.add("yeni");
    konumla(e, k, o);
    parcalar.push(e);
  }
  if (durum.onizleme) {
    const p = durum.onizleme;
    const e = kutuElemani(p.kutu, { onizleme: true });
    e.classList.add("onizleme", "yeni");
    e.append(onayCubugu(p));
    // Onay çubuğu sığsın diye önizleme en az 2 satır yüksekliğinde gösterilir.
    konumla(e, { x: p.x, y: p.y, w: Math.max(p.w, 2), h: Math.max(p.h, 2) }, o);
    parcalar.push(e);
  }
  tuval.replaceChildren(...parcalar);
  durum.sonEklenen = null;

  const enAlt = Math.max(0, ...durum.kutular.map((k) => k.y + k.h), durum.onizleme ? durum.onizleme.y + Math.max(2, durum.onizleme.h) : 0);
  tuval.style.height = `${(enAlt + 2) * o.adim}px`;
  $("#bos").hidden = durum.kutular.length > 0 || !!durum.onizleme;
  canliGuncelle(tuval);
}

/* ---------------- Niyet → önizleme (Z3, Z4, Z6) ---------------- */

async function kutuIste(niyet) {
  const hedef = durum.duzenlenenId ? durum.kutular.find((k) => k.id === durum.duzenlenenId) : null;
  const govde = {
    niyet,
    simdi: new Date().toISOString(),
    saatDilimi: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Istanbul",
  };
  if (hedef) {
    govde.mevcut = duzBicim(hedef);
    govde.oncekiKutu = hedef;
  }
  let yanit;
  try {
    yanit = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(govde),
      signal: AbortSignal.timeout(ISTEK_ZAMAN_ASIMI),
    });
  } catch (e) {
    const zaman = e?.name === "TimeoutError" || e?.name === "AbortError";
    return { ok: false, hata: zaman ? "Sunucu 15 sn içinde yanıt vermedi. Biraz sonra tekrar dene." : "Sunucuya ulaşılamadı. İnternet bağlantını kontrol et." };
  }
  let veri = null;
  try { veri = await yanit.json(); } catch { /* aşağıda */ }
  if (!veri || typeof veri !== "object") return { ok: false, hata: `Sunucudan anlaşılmayan bir yanıt geldi (HTTP ${yanit.status}).` };
  if (!veri.ok) return { ok: false, hata: String(veri.hata || "Bilinmeyen hata").slice(0, 300) };
  if (!veri.kutu || !TUR_ADI[veri.kutu.type]) return { ok: false, hata: "Sunucudan geçersiz bir kutu tanımı geldi." };
  return { ...veri, hedef };
}

async function niyetGonder(niyet) {
  niyet = niyet.trim();
  if (!niyet || durum.istekte) return;
  durum.istekte = true;
  const gonder = $("#gonder");
  gonder.disabled = true;
  mesaj(durum.duzenlenenId ? "Kutu iyileştiriliyor" : "Kutu hazırlanıyor", "yukleniyor");
  try {
    const s = await kutuIste(niyet);
    if (!s.ok) {
      mesaj(s.hata, "hata");
      return;
    }
    const kutu = s.kutu;
    if (s.hedef) {
      const { w, h } = sinirla({ x: s.hedef.x, y: 0, w: kutu.w, h: kutu.h });
      const x = Math.min(s.hedef.x, SUTUN - w);
      durum.onizleme = { kutu, x, y: s.hedef.y, w, h, mod: "duzenle", hedefId: s.hedef.id, gerekce: s.gerekce, kaynak: s.kaynak };
    } else {
      const yer = ilkBosYer(durum.kutular, kutu.w, kutu.h);
      durum.onizleme = { kutu, ...yer, mod: "yeni", gerekce: s.gerekce, kaynak: s.kaynak };
    }
    $("#niyet").value = "";
    ciz();
    mesaj(s.uyari || "Önizleme hazır. Saklamak ister misin?", s.uyari ? "uyari" : "");
    document.querySelector("[data-cy=onizleme]")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  } catch (e) {
    console.error(e);
    mesaj("Beklenmeyen bir hata oldu; sayfa çalışmaya devam ediyor. Tekrar dene.", "hata");
  } finally {
    durum.istekte = false;
    gonder.disabled = false;
  }
}

function onayla() {
  const p = durum.onizleme;
  if (!p) return;
  if (p.mod === "duzenle") {
    const hedef = durum.kutular.find((k) => k.id === p.hedefId);
    if (hedef) {
      Object.assign(hedef, { type: p.kutu.type, title: p.kutu.title, props: p.kutu.props });
      durum.kutular = yerlestir(durum.kutular, hedef.id, { x: p.x, y: p.y, w: p.w, h: p.h });
      durum.sonEklenen = hedef.id;
    }
    duzenlemeyiBitir();
    mesaj("Kutu güncellendi.", "basari");
  } else {
    const yeni = { id: yeniId(), type: p.kutu.type, title: p.kutu.title, props: p.kutu.props, x: p.x, y: p.y, w: p.w, h: p.h };
    durum.kutular = yerlestir([...durum.kutular, yeni], yeni.id, yeni);
    durum.sonEklenen = yeni.id;
    mesaj(`“${yeni.title}” tuvale sabitlendi.`, "basari");
  }
  durum.onizleme = null;
  kaydet();
  ciz();
  $("#niyet").focus();
}

function reddet() {
  const p = durum.onizleme;
  durum.onizleme = null;
  if (p?.mod === "duzenle") duzenlemeyiBitir();
  ciz();
  mesaj(p?.mod === "duzenle" ? "Değişiklik atıldı; kutu eski hâlinde." : "Öneri atıldı.");
  $("#niyet").focus();
}

$("#komut-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  niyetGonder($("#niyet").value);
});

/* ---------------- Düzenle, sil, boyut (Z5, Z6) ---------------- */

function duzenlemeyeBasla(id) {
  const k = durum.kutular.find((x) => x.id === id);
  if (!k) return;
  if (durum.onizleme) reddet();
  durum.duzenlenenId = id;
  $("#duzenlenen-ad").textContent = k.title;
  $("#duzenleme-etiketi").hidden = false;
  const ipucu = { countdown: "ilerleme çubuğu ekle", todo: "“su iç” maddesini ekle", note: "daha kısa yaz", clock: "Tokyo'yu da ekle",
    link: "LinkedIn'i de ekle", weather: "Ankara yap", chart: "Cumartesi=5 ekle" }[k.type];
  $("#niyet").placeholder = `“${k.title}” kutusunda neyi değiştireyim? örn. ${ipucu}`;
  $("#niyet").focus();
  ciz();
}

function duzenlemeyiBitir() {
  durum.duzenlenenId = null;
  $("#duzenleme-etiketi").hidden = true;
  $("#niyet").placeholder = "Ne görmek istersin? örn. “Final sınavıma geri sayım koy”";
}

$("#duzenleme-iptal").addEventListener("click", () => {
  if (durum.onizleme?.mod === "duzenle") reddet();
  duzenlemeyiBitir();
  ciz();
});

function sil(id) {
  const i = durum.kutular.findIndex((k) => k.id === id);
  if (i < 0) return;
  const [silinen] = durum.kutular.splice(i, 1);
  if (durum.duzenlenenId === id) duzenlemeyiBitir();
  kaydet();
  ciz();
  mesaj(`“${silinen.title}” silindi.`, "", {
    ad: "Geri al",
    yap: () => {
      durum.kutular = yerlestir([...durum.kutular, silinen], silinen.id, silinen);
      kaydet();
      ciz();
      mesaj("Geri alındı.", "basari");
    },
  });
}

function boyutDegistir(id, yon) {
  const k = durum.kutular.find((x) => x.id === id);
  if (!k) return;
  // Büyütürken önce genişlik, sınıra gelince yükseklik; küçültürken tersi.
  let { w, h } = k;
  if (yon > 0) {
    if (w < SUTUN && (w <= h || h >= MAX_H)) w += 1; else if (h < MAX_H) h += 1;
  } else if (h > 1 && h >= w) h -= 1; else if (w > 1) w -= 1; else if (h > 1) h -= 1;
  if (w === k.w && h === k.h) return;
  durum.kutular = yerlestir(durum.kutular, id, { x: Math.min(k.x, SUTUN - w), y: k.y, w, h });
  kaydet();
  ciz();
}

/* ---------------- Sürükle-bırak (Z5) ---------------- */

function surukleBagla(e, ust, tutamak, id) {
  const basla = (ev, tur) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const k = durum.kutular.find((x) => x.id === id);
    if (!k) return;
    const o = olcu();
    const tuval = $("#tuval");
    const bas = { px: ev.clientX, py: ev.clientY, left: k.x * o.adim, top: k.y * o.adim, wPx: e.offsetWidth, hPx: e.offsetHeight };
    const hayalet = document.createElement("div");
    hayalet.className = "hayalet";
    tuval.append(hayalet);
    tuval.classList.add("surukleniyor");
    e.classList.add(tur === "tasi" ? "tasiniyor" : "boyutlaniyor");
    let hedef = { x: k.x, y: k.y, w: k.w, h: k.h };
    konumla(hayalet, hedef, o);
    e.setPointerCapture?.(ev.pointerId);

    const hareket = (m) => {
      const dx = m.clientX - bas.px;
      const dy = m.clientY - bas.py;
      if (tur === "tasi") {
        const left = Math.max(0, Math.min(bas.left + dx, (SUTUN - k.w) * o.adim));
        const top = Math.max(0, bas.top + dy);
        e.style.left = `${left}px`;
        e.style.top = `${top}px`;
        hedef = sinirla({ x: left / o.adim, y: top / o.adim, w: k.w, h: k.h });
      } else {
        const wPx = Math.max(o.hucre * 0.6, bas.wPx + dx);
        const hPx = Math.max(o.hucre * 0.6, bas.hPx + dy);
        e.style.width = `${wPx}px`;
        e.style.height = `${hPx}px`;
        hedef = sinirla({ x: k.x, y: k.y, w: (wPx + o.bosluk) / o.adim, h: (hPx + o.bosluk) / o.adim });
        hedef.x = k.x;
        hedef.w = Math.min(hedef.w, SUTUN - k.x);
      }
      konumla(hayalet, hedef, o);
    };
    const bitir = () => {
      e.removeEventListener("pointermove", hareket);
      e.removeEventListener("pointerup", bitir);
      e.removeEventListener("pointercancel", bitir);
      hayalet.remove();
      tuval.classList.remove("surukleniyor");
      e.classList.remove("tasiniyor", "boyutlaniyor");
      const degisti = hedef.x !== k.x || hedef.y !== k.y || hedef.w !== k.w || hedef.h !== k.h;
      if (degisti) {
        durum.kutular = yerlestir(durum.kutular, id, hedef);
        kaydet();
      }
      ciz();
    };
    e.addEventListener("pointermove", hareket);
    e.addEventListener("pointerup", bitir);
    e.addEventListener("pointercancel", bitir);
  };
  ust.addEventListener("pointerdown", (ev) => basla(ev, "tasi"));
  tutamak.addEventListener("pointerdown", (ev) => basla(ev, "boyut"));
}

/* ---------------- Sesli giriş (isteğe bağlı) ---------------- */

const Tanima = window.SpeechRecognition || window.webkitSpeechRecognition;
if (Tanima) {
  const mik = $("#mikrofon");
  mik.hidden = false;
  let tanima = null;
  mik.addEventListener("click", () => {
    if (tanima) { tanima.stop(); return; }
    tanima = new Tanima();
    tanima.lang = "tr-TR";
    tanima.interimResults = true;
    tanima.onresult = (ev) => {
      const metin = [...ev.results].map((r) => r[0].transcript).join(" ");
      $("#niyet").value = metin;
      if (ev.results[ev.results.length - 1].isFinal) niyetGonder(metin);
    };
    tanima.onerror = (ev) => mesaj(ev.error === "not-allowed" ? "Mikrofon izni verilmedi; yazarak devam edebilirsin." : "Ses anlaşılamadı; yazarak dene.", "uyari");
    tanima.onend = () => { mik.classList.remove("dinliyor"); tanima = null; };
    mik.classList.add("dinliyor");
    mesaj("Dinliyorum…");
    tanima.start();
  });
}

/* ---------------- Başlangıç ---------------- */

for (const o of ORNEKLER) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = o;
  b.dataset.cy = "ornek";
  b.addEventListener("click", () => { $("#niyet").value = o; niyetGonder(o); });
  $("#ornekler").append(b);
}

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && durum.onizleme) reddet();
});
window.addEventListener("resize", () => { if (durum.kullanici) ciz(); });
setInterval(() => { if (durum.kullanici) canliGuncelle($("#tuval")); }, 1000);

// Z9: yakalanmayan hatalar sayfayı boş bırakmasın.
window.addEventListener("error", (ev) => {
  console.error(ev.error || ev.message);
  if (durum.kullanici) mesaj("Bir şeyler ters gitti ama tuvalin güvende. Tekrar dene.", "hata");
});
window.addEventListener("unhandledrejection", (ev) => {
  console.error(ev.reason);
  if (durum.kullanici) mesaj("Bir istek başarısız oldu; tekrar dene.", "hata");
});

const oturum = oturumuOku();
if (oturum) uygulamaGoster(oturum); else girisGoster();
