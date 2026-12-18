// Ekran görüntüsü testi ve README görselleri için sabit bir tuval kaydı (7 kutu, her türden bir tane).
export const SABIT_TUVAL = [
  { id: "k1", type: "countdown", title: "Final Sınavı", x: 0, y: 0, w: 2, h: 1,
    props: { target: "2027-01-15T06:00:00.000Z", progress: true, start: "2026-12-01T07:00:00.000Z" } },
  { id: "k2", type: "todo", title: "Bugün", x: 2, y: 0, w: 2, h: 2,
    props: { items: [
      { text: "Bonus ödev videosunu çek", done: true },
      { text: "FDE başvurusunu gönder", done: false },
      { text: "LinkedIn gönderisi", done: false },
      { text: "Spor", done: false },
    ] } },
  { id: "k3", type: "weather", title: "Samsun", x: 4, y: 0, w: 2, h: 1, props: { city: "Samsun" } },
  { id: "k4", type: "clock", title: "Dünya saatleri", x: 0, y: 1, w: 2, h: 1,
    props: { zones: [
      { label: "İstanbul", timezone: "Europe/Istanbul" },
      { label: "Dublin", timezone: "Europe/Dublin" },
      { label: "San Francisco", timezone: "America/Los_Angeles" },
    ] } },
  { id: "k5", type: "note", title: "Hatırlatma", x: 4, y: 1, w: 2, h: 1,
    props: { text: "Teslim: 24 Aralık 23:59. Linkleri gizli sekmede kontrol et." } },
  { id: "k6", type: "chart", title: "Haftalık çalışma (saat)", x: 0, y: 2, w: 3, h: 2,
    props: { labels: ["Pzt", "Sal", "Çar", "Per", "Cum"], values: [2, 3, 1, 4, 2], unit: "" } },
  { id: "k7", type: "link", title: "Projelerim", x: 3, y: 2, w: 3, h: 1,
    props: { links: [
      { label: "GitHub", url: "https://github.com/MehmtAkif" },
      { label: "Form Koçu", url: "https://github.com/MehmtAkif/repli-qa" },
      { label: "YouTube", url: "https://www.youtube.com" },
    ] } },
];
