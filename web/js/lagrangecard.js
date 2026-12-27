// Lagrange deneyinin yazıları (DOM yok): sistem notu, enerji kapıları, deney ve halo sonuç satırları. Satır: [ad (çevrilmemiş), değer]
import * as G from './lagrange.js';
import { fmt } from './format.js';
import { t } from './i18n.js';

export function sysNote({ id, mu }) {
  if (id === 'em') return 'Dünya–Ay: μ = 0,01215. L1 ve L2 Ay\'ın iki yanında, halo yörüngeleri ve Gateway istasyonu için seçilen bekleme yörüngesi (NRHO) burada.';
  if (id === 'se') return 'Güneş–Dünya: μ = 3,04·10⁻⁶. L1\'de SOHO, L2\'de James Webb Uzay Teleskobu durur; L4 çevresinde Dünya\'nın iki Truva asteroidi (2010 TK7, 2020 XL5) salınır.';
  if (mu < G.MU_ROUTH) return 'Varsayımsal sistem (Dünya–Ay ölçeğinde): μ Routh sınırının (0,0385) altında, L4/L5 kararlı.';
  return 'Varsayımsal sistem (Dünya–Ay ölçeğinde): μ Routh sınırının (0,0385) üstünde, L4/L5 de kararsız.';
}
export const salinimYazi = (p) => t('kararlı: salınım {0}', G.fmtDays(Math.max(...p.oscDays)));
export const kararlilikYazi = (p) => (p.lin.stable ? salinimYazi(p) : t('kararsız: e-katlanma {0}', G.fmtDays(p.efoldDays)));

// ---------------------------------------------------------------- enerji kapıları
// sırayla açılan kapı sayısı (L1, L2, L3, L4–L5) → [açıklama, özet]
const KAPI = [
  ['Kapılar kapalı: araç başladığı cismin çevresinde hapsolur (öbür cisme geçemez, sistemden çıkamaz).', 'kapılar kapalı'],
  ['L1 kapısı açık: araç iki cisim arasında gidip gelebilir ama sistemden çıkamaz.', 'L1 açık'],
  ['L1 ve L2 açık: araç küçük cismin ötesinden sistemden çıkabilir.', 'L1, L2 açık'],
  ['L3 de açık: yalnız L4 ve L5 çevresindeki bölgeler yasak.', 'L3 de açık'],
  ['Tüm bölgeler açık: bu enerjide hiçbir yer yasak değil.', 'her yer açık'],
];
// g: lagrange.js gates sonucu
export function gateTexts(g, sys) {
  const kapali = ['L1', 'L2', 'L3', 'L4'].findIndex((id) => !g[id]), [uzun, kisa] = KAPI[kapali < 0 ? 4 : kapali];
  return { uzun: t(uzun) + (g.L4 && sys === 'em' ? ' ' + t('Ay\'a giden araçlar TLI\'dan sonra bu enerjidedir (Apollo: C ≈ 1,7).') : ''), kisa: t(kisa) };
}

// ---------------------------------------------------------------- sonuç satırları
// r: deney, I: noktanın bilgisi (lagrange.js pointInfo)
export function runRows(r, I) {
  if (r.araGun) return [['Ölçüm hatası (1σ)', `${G.fmtKm(r.girdi.drKm)} · ${fmt(r.girdi.dvMps, 3)} m/s`], ['Düzeltme aralığı', G.fmtDays(r.araGun)], ['Düzeltme sayısı', fmt(r.nYakis, 0)],
    ['Yılda Δv', r.dvYil == null ? '—' : G.dvYazi(r.dvYil)], ['Yılda Δv (doğrusal kuram)', G.dvYazi(r.dvKuram)], ['e-katlanma (doğrusal kuram)', G.fmtDays(I.efoldDays)],
    ['En az yakıt isteyen aralık', G.fmtDays(G.TUT_ORAN * I.efoldDays)], ['Noktaya en büyük uzaklık', G.fmtKm(r.maxKm)]];
  const rows = [['Başlangıç hatası', `${G.fmtKm(r.girdi.drKm)} · ${fmt(r.girdi.dvMps, 2)} m/s`]];
  if (I.lin.stable) rows.push(['Doğrusal kuram', salinimYazi(I)]);
  else rows.push(['e-katlanma (doğrusal kuram)', G.fmtDays(I.efoldDays)]);
  // ölçülen oran yalnız saf üstel bölgede anlamlı: L3'te e-katlanma (Dünya–Ay 24 gün) salınım periyoduna (27 gün) yakın, büyüme salınımla karışır → gösterilmez
  if (r.growthMeas && r.growthLin > 0 && Math.abs(r.growthMeas / r.growthLin - 1) < 0.25) rows.push(['e-katlanma (tümlemeden ölçülen)', G.fmtDays(1 / r.growthMeas)]);
  if (r.tLin != null) rows.push(['Noktadan ayrılış (doğrusal kuram)', G.fmtDays(r.tLin)]);
  if (r.tLeave != null) rows.push(['Noktadan ayrılış', G.fmtDays(r.tLeave)]);
  rows.push(['Noktaya en büyük uzaklık', G.fmtKm(r.maxKm)]);
  rows.push(['Jacobi sabitinin kayması', G.kaymaText(r.dC) + ' (' + t('tümleme doğruluğu') + ')']);
  return rows;
}
export const TUT_NOTU = 'Yalnız ölçüm hatası hesaba katılır. Gerçek araçları Güneş ışığının itmesi ve motor hataları da saptırır; bu yüzden James Webb gibi araçlar yılda birkaç m/s ayırır.';
const PROFIL = { NRHO: 'Artemis profili (NRHO 9:2)', L2: 'L2 halo profili', L1: 'L1 halo profili' };
const gunYazi = (h) => t('{0} gün', fmt(h.periodDays, 2)), yuzeyden = (km) => G.fmtKm(km - 1737.4) + ' ' + t('(yüzeyden)');
export function haloRows(h) {
  const rows = [
    ['Periyot', gunYazi(h)],
    ['Düzleme dik genlik (Az)', G.fmtKm(h.Az)],
    ['Ay\'a en yakın', yuzeyden(h.rpKm)],
    ['Ay\'a en uzak', yuzeyden(h.raKm)],
    ['Kararlılık indeksi ν', fmt(h.stability, h.stability < 10 ? 2 : 0)],
    ['Bir periyot sonra kapanma', h.closeKm * 1000 < 0.01 ? '< 1 cm' : fmt(h.closeKm * 1000, 2) + ' m'],
  ];
  if (h.preset) rows.push(['Ay görevinde', t(PROFIL[h.preset])]);
  return rows;
}
export const haloSummary = (h) => (h.nrho ? `NRHO 9:2 · ${gunYazi(h)}` : `L${h.L} · Az ${G.fmtKm(h.Az)} · ${gunYazi(h)}`);
