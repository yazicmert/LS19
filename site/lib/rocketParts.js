// roket kademesinin iç parçaları (tanklar, yakıt bloğu, besleme hattı, motorlar, dış donanım): stageInternals ölçüleri hesaplar (saf; Node'da
// sınanır), buildInternals three.js ağlarını kurar (THREE dışarıdan verilir). Kabuk ve yığın lib/rocket3d.js'te.
import { ellipse, latheGeo } from './lathe.js';
import { ekleriKur } from './roketEk.js';

// görsel varsayım (şematik): iki sıvılı kademede oksitleyici tankının boy payı yoğunluk farkını kabaca yansıtır; ölçek değildir
const OX_SHARE = { 'LOX/LH2': 0.36, 'LOX/Methane': 0.55, 'LOX/Kero': 0.58, 'LOX/Propane': 0.55 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ringAng = (k, n) => (k / n) * Math.PI * 2 + Math.PI / 4;

// kademenin ana ölçüleri: R yarıçap; inter ara kademe boyu; tanklar yb ile yt arasına sığar (altta motor bölmesi, üstte ekipman)
function stageFrame({ l, d }, hasInter) {
  const R = d / 2, inter = hasInter ? Math.min(0.15 * l, 2 * d) : 0;
  const hb = clamp(0.1 * l, 0.25 * R, 1.2 * R), ht = clamp(0.05 * l, 0.12 * R, 0.8 * R);
  const yb = Math.min(hb, l * 0.3), yt = Math.max(l - ht - inter, yb + Math.min(0.4 * R, l * 0.4));
  return { l, R, inter, yb, yt };
}
// tank düzenleri: { yb, yt, span } arasına. dh: kubbe yüksekliği; üstteki tankın adı ve boy payı topId, topShare
const TANKS = {
  mono: ({ yb, yt, rt, dh }) => [{ id: 'tank-fuel', kind: 'tank', y0: yb + dh, y1: yt - dh, r: rt, dBot: dh, dTop: dh }],
  hybrid({ yb, yt, span, rt, dh, R }) {                                    // üstte sıvı oksitleyici, altta katı yakıt
    const ym = yt - span * 0.4;
    return [{ id: 'tank-ox', kind: 'tank', y0: ym + dh, y1: yt - dh, r: rt, dBot: dh, dTop: dh }, { id: 'grain', kind: 'grain', y0: yb, y1: ym - dh * 0.4, r: rt, rIn: 0.32 * R }];
  },
  common({ yb, yt, rt, dh, topId, botId, topShare }) {                     // ortak bölme duvarı
    const cyl0 = yb + dh, cyl1 = yt - dh, ym = cyl1 - (cyl1 - cyl0) * topShare;
    return [{ id: topId, kind: 'tank', y0: ym, y1: cyl1, r: rt, dBot: dh, dTop: dh }, { id: botId, kind: 'tank', y0: cyl0, y1: ym, r: rt, dBot: dh, dTop: -dh },
      { id: 'bulkhead', kind: 'dome', y: ym, r: rt * 1.001, h: -dh }];
  },
  separate({ yb, yt, span, rt, dh, R, topId, botId, topShare, band }) {    // ayrı tanklar; band: aralarında dış halka
    const g = Math.max(0.5 * dh, 0.05 * span), avail = Math.max(span - 4 * dh - g, 0), ym = yb + 2 * dh + avail * (1 - topShare), top0 = ym + g + 2 * dh;
    const out = [{ id: botId, kind: 'tank', y0: yb + dh, y1: ym, r: rt, dBot: dh, dTop: dh }, { id: topId, kind: 'tank', y0: top0, y1: Math.max(yt - dh, top0), r: rt, dBot: dh, dTop: dh }];
    if (band) out.push({ id: 'intertank', kind: 'band', y0: ym, y1: top0, r: R * 1.004 });
    return out;
  },
};
function tankParts(st, { R, yb, yt }) {
  const center = st.feed.kind === 'center', rt = (center ? 0.95 : 0.86) * R, span = yt - yb, dh = Math.min(0.5 * rt, span * 0.14);
  const oxTop = st.tanks.order !== 'fuel-top', ox = OX_SHARE[st.eng && st.eng.group] ?? 0.55;
  const topId = oxTop ? 'tank-ox' : 'tank-fuel', botId = oxTop ? 'tank-fuel' : 'tank-ox';
  const kind = st.cls !== 'liquid' ? st.cls : st.tanks.kind === 'common' ? 'common' : 'separate';
  const out = TANKS[kind]({ yb, yt, span, rt, dh, R, topId, botId, topShare: oxTop ? ox : 1 - ox, band: st.tanks.kind === 'separate' });
  if (kind === 'mono') return out;
  // besleme hattı üstteki tanktan iner; yandaki hat kesit açıklığından görünsün diye kameraya dönük yanda
  const upper = out.find((p) => p.id === (kind === 'hybrid' ? 'tank-ox' : topId)), rf = center ? 0 : (rt + R) / 2;
  out.push({ id: 'feed', kind: 'pipe', x: rf * Math.sin(0.6), z: rf * Math.cos(0.6), y0: yb * 0.45, y1: upper.y0 - Math.abs(upper.dBot) * 0.5, r: Math.max(0.035 * R, 0.02) });
  return out;
}
const solidParts = ({ l, R }) => [
  { id: 'case', kind: 'band', y0: 0.02 * l, y1: 0.98 * l, r: R * 1.004 },
  { id: 'grain', kind: 'grain', y0: Math.min(0.06 * l, R), y1: l - Math.min(0.08 * l, 1.2 * R), r: 0.93 * R, rIn: 0.3 * R },
];
// motorlar: halkalar içten dışa; çan yarıçapı en dış halkaya ve iç halkaların aralığına sığacak biçimde
// can (lib/roketCizim/): kaynaktan ölçülen çan yarıçapı, boyu, halka yarıçapları (R) ve dönüklüğü (faz, derece)
function olculuCanlar({ rings, no }, can) {
  const vac = no > '1', y = can.y || 0;
  return rings.flatMap((c, j) => Array.from({ length: c }, (_, k) => {
    const a = (k / c) * Math.PI * 2 + ((can.faz || 0) * Math.PI) / 180, R = can.R ? can.R[j] : 0;
    return { x: R * Math.sin(a), z: R * Math.cos(a), r: can.r, len: can.len, vac, y };
  }));
}
function engineBells({ rings, ringsVac, no }, R) {
  const vac = no !== '0' && no !== '1', Rb = 0.93 * R, nr = rings.length, outer = rings[nr - 1], half = (c) => Math.sin(Math.PI / Math.max(c, 2));
  let b = outer === 1 ? (vac ? 0.55 : 0.42) * R : Math.min(((Rb * half(outer)) / (1 + half(outer))) * 0.94, 0.45 * R);
  const ro = outer === 1 ? 0 : Rb - b;
  const ringR = (j) => { if (rings[0] !== 1) return (ro * (j + 1)) / nr; return nr === 1 ? 0 : (ro * j) / (nr - 1); };
  const rad = rings.map((_, j) => ringR(j));
  rings.forEach((c, j) => { if (c > 1 && rad[j] > 0) b = Math.min(b, rad[j] * half(c) * 0.94); });
  return rings.flatMap((c, j) => {
    const v = ringsVac ? !!ringsVac[j] : vac;
    // vakum çanı (kaynakta ayrı halka olarak verilmişse) daha geniş ve uzun; halka aralığını aşmaz
    const r = ringsVac && v ? Math.min(b * 1.5, rad[j] ? rad[j] * half(c) * 0.98 : b * 1.5) : b;
    return Array.from({ length: c }, (_, k) => {
      const a = (k / c) * Math.PI * 2 + (j % 2 ? Math.PI / c : 0);
      return { x: rad[j] * Math.cos(a), z: rad[j] * Math.sin(a), r, len: (v ? 3.1 : 2.2) * r, vac: v };
    });
  });
}
// dış donanım (çizim sırasıyla): kaynakta varsa çizilir; sayılı olanlarda sayısı da bilinmeli
const FITTINGS = [
  ['gridfins', ({ l, R, inter }, n) => ({ kind: 'panels', n, y: (inter ? l - inter : l * 0.94) - 0.35 * R, w: 0.55 * R, h: 0.6 * R, out: R * 1.28, grid: true })],
  ['fins', ({ l, R }, n) => ({ kind: 'panels', n, y: l * 0.92 - 0.5 * R, w: 0.5 * R, h: 0.9 * R, out: R * 1.25, grid: false })],
  ['legs', ({ l, R }, n) => ({ kind: 'legs', n, y0: -0.1 * R, y1: Math.min(0.24 * l, 4.5 * R), r: R * 1.06 })],
  ['apu', ({ R, yb }) => ({ kind: 'box', x: 0.55 * R, z: -0.25 * R, y: yb * 0.55, s: 0.28 * R })],
  ['rcs', ({ l, R }, n) => ({ kind: 'pods', n, y: l * 0.5, r: R * 0.97, s: Math.min(0.18 * R, l * 0.3) })],
  ['verniers', ({ R }, n) => ({ kind: 'bells', items: Array.from({ length: n }, (_, k) => {
    const a = Math.PI / 2 + (k * 2 * Math.PI) / n;
    return { x: 0.72 * R * Math.cos(a), z: 0.72 * R * Math.sin(a), r: 0.12 * R, len: 0.3 * R, vac: false };
  }) })],
  ['aerofins', ({ l, R }, n) => ({ kind: 'fin', n, y0: 0.02 * l, y1: Math.min(0.2 * l, 3 * R), r: R, span: 0.7 * R })],
];
// kademenin iç parçaları, kademenin kendi ekseninde (taban y = 0, tepe y = l, yarıçap R). Çanlar ve dış parçalar (kanat, bacak) dışarıda olabilir;
// tanklar, yakıt bloğu ve besleme hattı kademe gövdesinin içinde kalır (test_site.js denetler).
export function stageInternals(st, seg) {
  const has = (id) => st.parts.find((p) => p.id === id), f = stageFrame(seg, has('interstage')), { l, R, inter } = f, solid = st.cls === 'solid', P = [];
  if (inter) P.push({ id: 'interstage', kind: 'band', y0: l - inter, y1: l, r: R * 1.004 });
  if (solid) P.push(...solidParts(f));
  else if (['liquid', 'mono', 'hybrid'].includes(st.cls)) P.push(...tankParts(st, f));
  const bells = seg.can ? olculuCanlar(solid ? { rings: [1], no: st.no } : st, seg.can) : null;
  P.push(solid ? { id: 'nozzle', kind: 'bells', items: bells || [{ x: 0, z: 0, r: 0.38 * R, len: 0.95 * R, vac: false }] } : { id: 'engines', kind: 'bells', items: bells || engineBells(st, R) });
  for (const [id, make] of FITTINGS) {
    const part = has(id);
    if (part && (id === 'apu' || part.n)) P.push({ id, ...make(f, part.n) });
  }
  return P;
}

// ——— three.js yapımı ———
export const RK_COLORS = { shell: 0xeceae4, band: 0x2c2f34, ox: 0x8fb4e3, fuel: 0xe0b25c, solid: 0xc49a66, metal: 0x3a3d42, pipe: 0x9aa0a8, part: 0x5b6068, bulk: 0xb07a4a };
export const PART_COLOR = { 'tank-ox': 'ox', 'tank-fuel': 'fuel', grain: 'solid', bulkhead: 'bulk', feed: 'pipe', engines: 'metal', nozzle: 'metal', verniers: 'metal', interstage: 'band', intertank: 'band', case: 'band', gridfins: 'part', fins: 'part', legs: 'part', apu: 'part', rcs: 'part', aerofins: 'part', strakes: 'part' };
const SHINY = ['engines', 'nozzle', 'verniers', 'feed'];

// şematik motor: yanma odası, enjektör kubbesi, turbopompa (yalnız parça görünümünde ayrıntı olarak görünür)
function engineBody(THREE, add, id, { x, z, r }) {
  const rc = r * 0.42, hc = r * 0.9, y0 = r * 0.55;
  add(latheGeo(THREE, [[rc * 0.98, y0], [rc, y0 + hc * 0.15], [rc, y0 + hc], ...ellipse(rc, rc * 0.6).map(([q, y]) => [q, y0 + hc + y])], 0, 24), id, x, 0, z);
  add(new THREE.CylinderGeometry(rc * 0.42, rc * 0.42, hc * 0.75, 16), id, x + rc * 1.35, y0 + hc * 0.55, z).rotation.z = 0.12;
  add(new THREE.CylinderGeometry(rc * 0.14, rc * 0.14, rc * 1.2, 8), id, x + rc * 0.75, y0 + hc * 0.35, z).rotation.z = Math.PI / 2;
}
const bellProfile = ({ r, len }) => [[r * 0.4, r * 0.55], [r * 0.42, 0.02], [r * 0.3, -len * 0.12], ...Array.from({ length: 6 }, (_, i) => { const s = (i + 1) / 6; return [r * (0.3 + 0.7 * Math.sqrt(s)), -len * (0.12 + 0.88 * s)]; })];
// n parçayı eksenin çevresine dizer
const around = (n, angle, put) => { for (let k = 0; k < n; k++) put(angle(k, n)); };

// parça türü (kind) → ağları. add(geometri, parça adı, x, y, z) ağı ekler ve döndürür; d: kademe çapı
const BUILD = {
  tank({ THREE, add, cut }, { id, r, y0, y1, dBot, dTop }) {               // eksi kubbe tankın içine bakar
    const bot = ellipse(r, Math.abs(dBot)).map(([q, y]) => [q, dBot >= 0 ? y0 - y : y0 + y]).reverse(), top = ellipse(r, Math.abs(dTop)).map(([q, y]) => [q, dTop >= 0 ? y1 + y : y1 - y]);
    add(latheGeo(THREE, [...bot, ...top], cut), id);
  },
  dome({ THREE, add, cut }, { id, r, y, h }) { add(latheGeo(THREE, ellipse(r, Math.abs(h)).map(([q, v]) => [q, y + Math.sign(h) * v]), cut), id); },
  band({ THREE, add, cut }, { id, r, y0, y1 }) {                           // ara kademe dışarıdan da görünür: tam halka
    if (id !== 'case') add(latheGeo(THREE, [[r, y0], [r, y1]], id === 'interstage' ? 0 : cut), id);
  },
  pipe({ THREE, add }, { id, r, x, z, y0, y1 }) { add(new THREE.CylinderGeometry(r, r, y1 - y0, 12), id, x, (y0 + y1) / 2, z); },
  grain({ THREE, add, cut }, { id, r, rIn, y0, y1 }) {
    add(latheGeo(THREE, [[rIn, y0], [r, y0], [r, y1], [rIn, y1], [rIn, y0]], cut), id);
    for (const a of [cut / 2, -cut / 2]) {                                  // kesit yüzleri: yakıt bloğunun kesiti görünsün
      const rm = (r + rIn) / 2;
      add(new THREE.PlaneGeometry(r - rIn, y1 - y0), id, rm * Math.sin(a), (y0 + y1) / 2, rm * Math.cos(a)).rotation.y = a + Math.PI / 2;
    }
  },
  bells({ THREE, add }, { id, items }) {
    for (const b of items) {
      add(latheGeo(THREE, bellProfile(b), 0, 32), id, b.x, b.y || 0, b.z);
      if (id !== 'nozzle') engineBody(THREE, add, id, b);
    }
  },
  // kafes çizgileri ızgara kanadı, düz levha öteki kanadı gösterir
  panels({ THREE, add }, { id, n, w, h, y, out, grid }) {
    const put = (gw, gh, gz, dx, dy) => around(n, ringAng, (a) => {
      const m = add(new THREE.BoxGeometry(gw, gh, gz).translate(dx, dy, 0), id, Math.cos(a) * out, y, Math.sin(a) * out); m.rotation.y = -a + Math.PI / 2;
    });
    if (!grid) { put(w, h, w * 0.06, 0, 0); return; }
    for (let i = 0; i <= 5; i++) { const s = i / 5 - 0.5; put(w * 0.05, h, w * 0.12, s * w, 0); put(w, h * 0.05, w * 0.12, 0, s * h); }
  },
  legs({ THREE, add, d }, { id, n, r, y0, y1 }) {
    around(n, ringAng, (a) => { add(new THREE.CylinderGeometry(d * 0.03, d * 0.075, y1 - y0, 4, 1), id, Math.cos(a) * r, y0 + (y1 - y0) / 2, Math.sin(a) * r).rotation.y = -a; });
  },
  box({ THREE, add }, { id, s, x, y, z }) { add(new THREE.BoxGeometry(s, s * 0.7, s), id, x, y, z); },
  pods({ THREE, add }, { id, n, s, r, y }) { around(n, (k) => Math.PI / 2 + (k / n) * Math.PI * 2, (a) => add(new THREE.BoxGeometry(s, s * 1.4, s), id, Math.cos(a) * r, y, Math.sin(a) * r)); },
  fin({ THREE, add, d }, { id, r, span, y0, y1 }) {
    const sh = new THREE.Shape(); sh.moveTo(0, y0); sh.lineTo(span, y0); sh.lineTo(span * 0.35, y1); sh.lineTo(0, y1); sh.closePath();
    add(new THREE.ExtrudeGeometry(sh, { depth: d * 0.04, bevelEnabled: false }), id, r * 0.98, 0, -d * 0.02);
  },
};
// iç parçalar: her ağ userData.part taşır (tıklama ve vurgulama için)
export function buildInternals(THREE, st, seg, cut = Math.PI * 0.7) {
  const ekler = (seg.ekler || []).filter((e) => e.parca), cizili = new Set(ekler.map((e) => e.parca));   // çizimde yeri belli parçanın genel biçimi çizilmez
  const group = new THREE.Group(), prims = stageInternals(st, seg).filter((p) => !cizili.has(p.id)), mats = {};
  const mat = (id) => (mats[id] ||= new THREE.MeshStandardMaterial({ color: RK_COLORS[PART_COLOR[id] || 'part'], roughness: 0.6, metalness: SHINY.includes(id) ? 0.55 : 0.08, side: THREE.DoubleSide }));
  const add = (geo, id, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat(id)); m.position.set(x, y, z); m.userData.part = id; group.add(m); return m; };
  for (const p of prims) BUILD[p.kind]({ THREE, add, cut, d: seg.d }, p);
  ekleriKur(THREE, ekler, (m, e) => { m.position.y -= seg.y || 0; m.userData.part = e.parca; group.add(m); });
  return { group, prims };
}
