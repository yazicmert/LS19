// roketin ölçülerden 3B çizimi (GCAT: aracın boyu ve çapı, kademelerin boyu, çapı ve çokluğu). Gerçek bir model değil: dönel gövdeler.
// Ana gövde 1. kademeden yukarı istiflenir; çap değişen yerde ara kademe konisi; en üstte burun kaportası (aracın boyundan kalan uzunluk,
// en az 1,2 çap; kaporta çapı aracın çapı ya da üst kademeninki, büyük olan). Çokluğu olan 0. kademe yan iticidir, gövdenin çevresine dizilir.
// Kademe boylarının toplamı aracın boyunu aşıyorsa (GCAT'in iki tablosu çelişir; ör. Jielong-3 38 m'ye karşı 31 m) kademeler araca sığacak oranda
// kısaltılır (shrink < 1; sayfa bunu yazar): çizimin boyu yanındaki "Boy" değeriyle aynı kalsın. spec.nose: üst kademenin burnu kendisindedir
// (Starship), ayrı kaporta yok. spec.fairingD: aracın çapı yalnız 1. kademenin olduğunda (Proton 7,4 m) kaporta çapı.
// Birim metre, eksen +Y, taban y = 0. THREE dışarıdan verilir (bileşen three'yi tembel yükler).
import { latheGeo, nosed } from './lathe.js';
import { RK_COLORS } from './rocketParts.js';
export { stageInternals, buildInternals, RK_COLORS, PART_COLOR } from './rocketParts.js';

// çapı değişen iki parça arasındaki koninin boyu (5 cm'den küçük fark: koni yok)
const cone = (d0, d1, k, max) => (Math.abs(d0 - d1) > 0.05 ? Math.min(Math.abs(d0 - d1) * k, max) : 0);
// yan iticiler: gövdenin çevresine eşit aralıkla
function boosterRing(spec, core, D, shrink) {
  const zero = spec.stages.filter((s) => s.no === '0'), b = zero.find((s) => s.mult > 1) || zero[0]; if (!b) return [];
  const n = Math.max(b.mult || 1, 1), d = b.diameter || D * 0.5, l = (b.length || spec.length * 0.35) * shrink, r = (core[0].diameter || D) / 2 + d / 2 + 0.05;
  return Array.from({ length: n }, (_, k) => ({ a: (k / n) * Math.PI * 2 + (n === 2 ? 0 : Math.PI / 4), r, d, l }));
}
export function rocketLayout(spec) {
  const D = spec.diameter || 3, core = spec.stages.filter((s) => /^[1-9]$/.test(s.no)).sort((a, b) => +a.no - +b.no), dias = core.map((s) => s.diameter || D);
  const top = dias[dias.length - 1], fd = spec.nose ? top : Math.max(spec.fairingD || D, top), fi = fd > top ? cone(fd, top, 0.6, 1.5) : 0;   // fd, fi: kaportanın çapı ve altındaki koni
  // boyu bilinmeyen kademe kalan boyu paylaşır; toplam aracın boyunu aşıyorsa hepsi aynı oranda kısalır
  const known = core.reduce((n, s) => n + (s.length || 0), 0), missing = core.filter((s) => !s.length).length, fill = missing ? Math.max((spec.length - known - 1.5 * D) / missing, D) : 0;
  const cones = dias.map((d, k) => (k ? cone(dias[k - 1], d, 0.8, 2.5) : 0)), sum = known + missing * fill;
  const room = (spec.length || Infinity) - cones.reduce((a, b) => a + b, 0) - (spec.nose ? 0 : fi + 1.2 * fd), shrink = sum > room && room > 0.5 * sum ? room / sum : 1;
  const segs = []; let y = 0;
  const push = (s) => { segs.push({ ...s, y }); y += s.l; };
  core.forEach((s, k) => {
    if (cones[k]) push({ kind: 'inter', l: cones[k], d0: dias[k - 1], d1: dias[k] });
    push({ kind: 'stage', no: s.no, l: (s.length || fill) * shrink, d: dias[k] });
  });
  if (spec.nose) segs[segs.length - 1].nose = true;
  else {
    const rest = (spec.length || y + 2 * fd) - y;
    if (fi) push({ kind: 'inter', l: fi, d0: top, d1: fd });
    push({ kind: 'fairing', l: Math.max(rest - fi, 1.2 * fd), d: fd });
  }
  return { segs, boosters: boosterRing(spec, core, D, shrink), height: y, shrink, engines: core[0].neng || 1 };
}

// burunlu gövde: s.nose üst kademesinde silindirin üstünde sivrilen burun (boyun üstteki %30'u)
const NOSE = 0.7, FAIRING = 0.42, BOOSTER = 0.86;                        // silindir payı: burunlu kademe, kaporta, yan itici
export const stageBody = (s) => (s.nose ? s.l * NOSE : s.l);             // tankların sığdığı silindir boyu
const BOOSTER_COLOR = 0xdedcd5;
const shellMat = (THREE, color, roughness = 0.55, metalness = 0.05) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
const tube = (r, h) => [[r, 0], [r, h]];
const seam = (s) => tube(s.d / 2 + 0.01, Math.min(0.35, s.l * 0.05));     // kademe ayrım çizgisi (ince koyu bant)
const boosterBody = (b) => nosed(b.d / 2, b.l, BOOSTER);
export function buildRocket(THREE, spec) {
  const L = rocketLayout(spec), g = new THREE.Group();
  const white = shellMat(THREE, RK_COLORS.shell), band = shellMat(THREE, RK_COLORS.band, 0.6, 0.2), boostM = shellMat(THREE, BOOSTER_COLOR), bell = shellMat(THREE, RK_COLORS.metal, 0.45, 0.6);
  const lathe = (pts, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(latheGeo(THREE, pts, 0, 48, 1e-3), mat); m.position.set(x, y, z); g.add(m); };
  for (const s of L.segs) {
    if (s.kind === 'stage') lathe(tube(s.d / 2, s.l), white, 0, s.y);
    else if (s.kind === 'inter') lathe([[s.d0 / 2, 0], [s.d1 / 2, s.l]], band, 0, s.y);
    else lathe(nosed(s.d / 2, s.l, FAIRING), white, 0, s.y);
  }
  for (const s of L.segs.filter((x) => x.kind === 'stage').slice(1)) lathe(seam(s), band, 0, s.y);
  // ana motor çanları (sayı: 1. kademe motor sayısı; çok motorda biri ortada, ötekiler halkada)
  const d0 = L.segs[0].d, ne = Math.min(L.engines, 9), br = Math.min(d0 / (ne > 1 ? 4.2 : 2.6), 1.2);
  for (let k = 0; k < ne; k++) {
    const a = (k / Math.max(ne - 1, 1)) * Math.PI * 2, rr = k ? d0 * 0.3 : 0;
    lathe([[br, -br * 1.4], [br * 0.35, 0]], bell, rr * Math.cos(a), 0, rr * Math.sin(a));
  }
  for (const b of L.boosters) {
    const x = Math.cos(b.a) * b.r, z = Math.sin(b.a) * b.r;
    lathe(boosterBody(b), boostM, x, 0, z);
    lathe([[b.d * 0.4, -b.d * 0.7], [b.d * 0.18, 0]], bell, x, 0, z);
  }
  return g;
}

// ——— kademe ayırma ve kesit görünümü (components/RocketExplorer.jsx) ———
// Parçalar: her kademe (çap değişimindeki ara koni üstteki kademeyle gider), kaporta ve yan iticiler. Saf hesaplar Node'da sınanır.
export function rocketPieces(L) {
  const out = []; let pend = [];
  for (const s of L.segs) {
    if (s.kind === 'inter') { pend.push(s); continue; }
    out.push({ key: s.kind === 'fairing' ? 'F' : s.no, segs: [...pend, s], y0: (pend[0] || s).y, y1: s.y + s.l }); pend = [];
  }
  return out;
}
// ayrık görünüm: parça başına dikey kayma (alttan üste artar) ve yan iticilerin dışa kayması; on = 0..1 (canlandırma oranı)
// sel: seçilen kademenin altına ve üstüne ek boşluk (motor çanları komşu kademeye değmeden görünsün); selOn 0…1 canlandırma payı
export function explodeOffsets(L, on = 1, sel = null, selOn = 1) {
  const P = rocketPieces(L), D = L.segs[0].d, gap = Math.max(0.06 * L.height, 0.9 * D) * on, si = sel == null ? -1 : P.findIndex((p) => p.key === sel);
  const extra = si >= 0 ? 1.4 * Math.max(...P[si].segs.map((s) => s.d || s.d0 || 0), D * 0.5) * on * selOn : 0;
  let acc = 0;
  const pieces = P.map((p, k) => {
    if (si >= 0 && k === si && k > 0) acc += extra;
    if (si >= 0 && k === si + 1) acc += extra * 0.6;
    return { key: p.key, dy: k * gap + acc };
  });
  return { pieces, booster: L.boosters.length ? (L.boosters[0].d * 1.6 + D * 0.4) * on : 0, height: L.height + (P.length - 1) * gap + acc, extra };
}
// kademenin çizimdeki ölçüsü: yan itici için itici, ötekiler için yığındaki kademe parçası
export function stageSeg(L, key) {
  if (key === '0' && L.boosters.length) return { l: L.boosters[0].l, d: L.boosters[0].d, y: 0 };
  return L.segs.find((s) => s.kind === 'stage' && s.no === key) || null;
}

// dış kabuk: kademe, ara koni ya da kaporta (parçanın tabanı y = 0); kesit açıklığıyla da çizilir. Her parçanın kendi malzemesi (vurgu için)
export function buildPieceShell(THREE, piece, cut = 0) {
  const group = new THREE.Group(), shell = shellMat(THREE, RK_COLORS.shell), band = shellMat(THREE, RK_COLORS.band, 0.6, 0.2);
  const add = (pts, mat, y, open) => { const m = new THREE.Mesh(latheGeo(THREE, pts, open), mat); m.position.y = y - piece.y0; m.userData.stage = piece.key; group.add(m); };
  for (const s of piece.segs) {
    if (s.kind === 'inter') add([[s.d0 / 2, 0], [s.d1 / 2, s.l]], band, s.y, cut);
    else if (s.kind === 'fairing') add(nosed(s.d / 2, s.l, FAIRING), shell, s.y, cut);
    else {
      // burunla birleştiği yerde ışık yumuşak geçsin: silindirin üst kenarı ayrı nokta değil
      add(s.nose ? nosed(s.d / 2, s.l, NOSE).filter((_, k) => k !== 1) : tube(s.d / 2, s.l), shell, s.y, cut);
      if (s.no !== '1' && !cut) add(seam(s), band, s.y, 0);
    }
  }
  return { group, materials: [shell, band] };
}
export function buildBoosterShell(THREE, b, cut = 0) {
  const group = new THREE.Group(), mat = shellMat(THREE, BOOSTER_COLOR), m = new THREE.Mesh(latheGeo(THREE, boosterBody(b), cut), mat);
  m.userData.stage = '0'; group.add(m);
  return { group, materials: [mat] };
}
