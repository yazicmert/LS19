// roketin ölçülerden 3B çizimi (GCAT: aracın boyu ve çapı, kademelerin boyu, çapı ve çokluğu). Gerçek bir model değil: dönel gövdeler.
// Ana gövde 1. kademeden yukarı istiflenir; çap değişen yerde ara kademe konisi; en üstte burun kaportası (aracın boyundan kalan uzunluk,
// en az 1,2 çap; kaporta çapı aracın çapı ya da üst kademeninki, büyük olan). Çokluğu olan 0. kademe yan iticidir, gövdenin çevresine dizilir.
// Kademe boylarının toplamı aracın boyunu aşıyorsa (GCAT'in iki tablosu çelişir; ör. Jielong-3 38 m'ye karşı 31 m) kademeler araca sığacak oranda
// kısaltılır (shrink < 1; sayfa bunu yazar): çizimin boyu yanındaki "Boy" değeriyle aynı kalsın. spec.nose: üst kademenin burnu kendisindedir
// (Starship), ayrı kaporta yok. spec.fairingD: aracın çapı yalnız 1. kademenin olduğunda (Proton 7,4 m) kaporta çapı.
// Birim metre, eksen +Y, taban y = 0. THREE dışarıdan verilir (bileşen three'yi tembel yükler).
// spec.cizim varsa (lib/roketCizim/: kaynaklı biçim ve boya) kademeler onun kesitleriyle ve boyalı dokuyla çizilir; yoksa düz, boyasız gövdeler.
import { nosed, skinGeo } from './lathe.js';
import { boyaMalzemesi } from './roketBoya.js';
import { ekleriKur } from './roketEk.js';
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
// kaynaklı çizimin yerleşimi: parçalar alttan üste; sar: parçanın alttakinin üstüne bindiği boy (üst kademeyi saran kaporta)
const genis = (p) => 2 * Math.max(...p.map(([r]) => r));
function cizimDuzeni({ cizim: C }) {
  let y = C.alt || 0;
  const segs = C.govde.map((g) => {
    const y0 = y - (g.sar || 0); y = y0 + g.l;
    return { ...g, kind: g.no === 'F' ? 'fairing' : 'stage', y: y0, d: genis(g.p), gorunum: g };
  });
  const B = C.yan && { ...C.yan, d: genis(C.yan.p), gorunum: C.yan };       // eş yan iticiler tek tanımı (ve dokuyu) paylaşır
  const boosters = B ? B.aci.map((phi) => ({ a: ((90 - phi) * Math.PI) / 180, r: B.r, d: B.d, l: B.l, y: B.y || 0, egim: ((B.egim || 0) * Math.PI) / 180, parca: B })) : [];
  return { segs, boosters, height: y, shrink: 1, engines: 1, cizim: C };
}
// iç parçaların (tanklar, motorlar) sığdığı silindir: çizimde ic: [alt, üst, çap]
export function icOlcu(seg) {
  if (!seg.gorunum) return { l: stageBody(seg), d: seg.d, y: 0 };
  const [a, b, d] = seg.ic || [0, seg.l, seg.d];
  return { l: b - a, d, y: a, can: seg.can && { ...seg.can, y: (seg.can.y || 0) - a }, ekler: seg.ek };
}
export function rocketLayout(spec) {
  if (spec.cizim) return cizimDuzeni(spec);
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
const shellMat = (THREE, color, roughness = 0.5, metalness = 0.05) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide });
const tube = (r, h) => [[r, 0], [r, h]];
const seam = (s) => tube(s.d / 2 + 0.01, Math.min(0.35, s.l * 0.05));     // kademe ayrım çizgisi (ince koyu bant)
const boosterBody = (b) => nosed(b.d / 2, b.l, BOOSTER);
// ——— kademe ayırma ve kesit görünümü (components/RocketExplorer.jsx) ———
// Parçalar: her kademe (çap değişimindeki ara koni üstteki kademeyle gider), kaporta ve yan iticiler. Saf hesaplar Node'da sınanır.
export function rocketPieces(L) {
  const out = []; let pend = [];
  for (const s of L.segs) {
    if (s.kind === 'inter') { pend.push(s); continue; }
    out.push({ key: s.kind === 'fairing' ? 'F' : s.no, segs: [...pend, s], y0: (pend[0] || s).y, y1: s.y + s.l, sar: s.sar || 0 }); pend = [];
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
    acc += p.sar * on;                                                       // saran kaporta içindekini tam açığa çıkarır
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

// boyalı parça: dışı dokulu, içi sade (kesitte görünür); ekler yalnız bütün kabukta
const IC_YUZ = 0xb9bcc0;
// eğik burun (yatik: [başladığı yükseklik, tepenin çekirdeğe doğru kayması]): yan iticinin yerel -X'i çekirdeğe bakar
function burunYatir(geo, [y0, kayma], l) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > y0) p.setX(i, p.getX(i) - (kayma * (p.getY(i) - y0)) / (l - y0));
  return geo;
}
function boyaliKabuk(THREE, group, seg, y, cut, materials) {
  const geo = seg.yatik ? burunYatir(skinGeo(THREE, seg.p, cut), seg.yatik, seg.l) : skinGeo(THREE, seg.p, cut), dis = boyaMalzemesi(THREE, seg), put = (mat) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; group.add(m); };
  dis.side = cut ? THREE.FrontSide : THREE.DoubleSide; put(dis); materials.push(dis);
  if (cut) { const ic = new THREE.MeshStandardMaterial({ color: IC_YUZ, roughness: 0.7, side: THREE.BackSide }); put(ic); materials.push(ic); return; }
  materials.push(...ekleriKur(THREE, (seg.ek || []).filter((e) => !e.parca), (m) => { m.position.y += y; group.add(m); }));
}
// dış kabuk: kademe, ara koni ya da kaporta (parçanın tabanı y = 0); kesit açıklığıyla da çizilir. Her parçanın kendi malzemesi (vurgu için)
export function buildPieceShell(THREE, piece, cut = 0) {
  const group = new THREE.Group(), shell = shellMat(THREE, RK_COLORS.shell), band = shellMat(THREE, RK_COLORS.band, 0.6, 0.2), materials = [shell, band];
  const add = (pts, mat, y, open) => { const m = new THREE.Mesh(skinGeo(THREE, pts, open), mat); m.position.y = y - piece.y0; group.add(m); };
  for (const s of piece.segs) {
    if (s.gorunum) boyaliKabuk(THREE, group, s, s.y - piece.y0, cut, materials);
    else if (s.kind === 'inter') add([[s.d0 / 2, 0], [s.d1 / 2, s.l]], band, s.y, cut);
    else if (s.kind === 'fairing') add(nosed(s.d / 2, s.l, FAIRING), shell, s.y, cut);
    else {
      add(s.nose ? nosed(s.d / 2, s.l, NOSE) : tube(s.d / 2, s.l), shell, s.y, cut);
      if (s.no !== '1' && !cut) add(seam(s), band, s.y, 0);
    }
  }
  group.traverse((o) => { o.userData.stage = piece.key; });
  return { group, materials };
}
export function buildBoosterShell(THREE, b, cut = 0) {
  const group = new THREE.Group(), materials = [];
  if (b.parca) boyaliKabuk(THREE, group, b.parca, 0, cut, materials);
  else { const mat = shellMat(THREE, BOOSTER_COLOR); materials.push(mat); group.add(new THREE.Mesh(skinGeo(THREE, boosterBody(b), cut), mat)); }
  group.traverse((o) => { o.userData.stage = '0'; });
  return { group, materials };
}
