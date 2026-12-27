// kaynaklı roket çizimlerinin denetimi (düz Node): node site/test/test_roket_cizim.mjs — her çizimin kaynağı var, ölçüleri sitenin yazdığı
// ölçülerle uyuşuyor, parçaları roketin kademeleriyle eşleşiyor, boya ve ek tanımları tanınan türlerden ve parçanın sınırları içinde.
import fs from 'node:fs';
import { mergeVehicle, stageList } from '../lib/rocket-detail.js';
import { rocketLayout, rocketPieces, explodeOffsets, stageInternals, icOlcu } from '../lib/rocket3d.js';
import { BOYA_TURLERI, BAYRAK, dokuBoyu, boya } from '../lib/roketBoya.js';
import { EK_TURLERI } from '../lib/roketEk.js';
import { CIZIMLER, cizimOf } from '../lib/roketCizim/index.js';
import { skinGeo, ogive } from '../lib/lathe.js';
import * as THREE from '../node_modules/three/build/three.module.js';

const rd = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url)));
const D = rd('rockets.json').vehicles, det = rd('rocket-detail.json'), arac = new Map(D.map((v) => [v.slug, mergeVehicle(v, det, D)]));
let bad = 0;
const check = (name, list) => { const l = list.filter(Boolean); if (l.length) bad++; console.log(l.length ? 'HATA ' : 'TAMAM', name, l.length ? `— ${l.slice(0, 12).join('; ')}` : ''); };
const HER = CIZIMLER.flatMap((c) => c.slugs.map((s) => ({ s, c, v: arac.get(s) }))), parcalar = (c) => [...c.govde, ...(c.yan ? [c.yan] : [])];
const enBuyuk = (p) => 2 * Math.max(...p.map(([r]) => r));

check(`${HER.length} roketin çizimi var; her adres bir kez geçiyor ve sayfası var`, HER.map(({ s, v, c }) => (!v || cizimOf(s) !== c) && s));
check('her çizimin en az bir kaynağı var: adı ve https adresi yazılı; skyrocket.de yok', CIZIMLER.map((c) => (!c.kaynak?.length || c.kaynak.some(([ad, u]) => !ad || !/^https:\/\/[^ ]+$/.test(u) || /skyrocket/.test(u))) && c.slugs[0]));
check('çizimin boyu sayfanın yazdığı boy (%3)', HER.map(({ s, c, v }) => { const h = rocketLayout({ ...v.spec, cizim: c }).height; return Math.abs(h - v.spec.length) > 0.03 * v.spec.length && `${s} ${h.toFixed(1)}/${v.spec.length}`; }));
check('1. kademenin çapı sayfanın yazdığı çap (%6; Proton: ortadaki tank ve çevresindeki yakıt tankları)', HER.map(({ s, c, v }) => {
  const one = v.spec.stages.find((x) => x.no === '1'), g = c.govde[0], dis = Math.max(0, ...(g.ek || []).filter((e) => e.t === 'donel' && e.p && e.y <= 1.2).map((e) => 2 * e.r + enBuyuk(e.p)));
  const d = Math.max(enBuyuk(g.p), dis); return Math.abs(d - one.diameter) > 0.06 * one.diameter && `${s} ${d.toFixed(2)}/${one.diameter}`; }));
check('kademeler roketin kademeleri, sırayla; yan itici sayısı GCAT\'inki', HER.map(({ s, c, v }) => {
  const bek = v.spec.stages.filter((x) => /^[1-9]$/.test(x.no)).map((x) => x.no).join(), var_ = c.govde.filter((g) => g.no !== 'F').map((g) => g.no).join(), n = v.spec.stages.filter((x) => x.no === '0').reduce((t, x) => t + (x.mult || 1), 0);
  return (bek !== var_ || n !== (c.yan ? c.yan.aci.length : 0)) && `${s} ${bek}≠${var_} yan ${n}`; }));
check('kesitler alttan üste gider, tepesi parçanın boyu; yarıçap eksi değil', HER.flatMap(({ s, c }) => parcalar(c).map((g) => (g.p.some(([r, y], k) => r < 0 || (k && y < g.p[k - 1][1] - 1e-6)) || g.p[0][1] !== 0 || g.p.at(-1)[1] > g.l + 0.01) && `${s} ${g.no || 'yan'}`)));
check('boya katmanları tanınan türden, parçanın içinde; bayraklar tanımlı', HER.flatMap(({ s, c }) => parcalar(c).flatMap((g) => (g.boya || []).map((k) => {
  const y = Array.isArray(k.y) ? k.y : [k.y ?? 0]; return (!BOYA_TURLERI.includes(k.t) || y.some((h) => h < -0.5 || h > g.l + 0.5) || (k.t === 'bayrak' && !BAYRAK[k.u])) && `${s} ${g.no || 'yan'} ${k.t}`; }))));
check('ekler tanınan türden', HER.flatMap(({ s, c }) => parcalar(c).flatMap((g) => (g.ek || []).map((e) => !EK_TURLERI.includes(e.t) && `${s} ${e.t}`))));
check('ayrık görünümde her parça öncekinin üstünde açılır', HER.map(({ s, c, v }) => { const L = rocketLayout({ ...v.spec, cizim: c }), P = rocketPieces(L), E = explodeOffsets(L).pieces; return P.some((p, k) => k && p.y0 + E[k].dy < P[k - 1].y1 + E[k - 1].dy) && s; }));
check('iç parçalar kademenin kabuğunun içinde; çan sayısı motor × oda', HER.flatMap(({ s, c, v }) => {
  const L = rocketLayout({ ...v.spec, cizim: c });
  return stageList(v, det).map((st) => {
    const g = st.key === '0' ? L.boosters[0].parca : L.segs.find((x) => x.no === st.key), ic = icOlcu(g), P = stageInternals(st, ic);
    const can = P.find((p) => p.id === 'engines' || p.id === 'nozzle'), n = st.cls === 'solid' ? 1 : st.rings.reduce((a, b) => a + b, 0);
    return (ic.y < 0 || ic.y + ic.l > g.l + 1e-6 || ic.d > enBuyuk(g.p) + 1e-6 || can.items.length !== n || can.items.some((b) => ![b.x, b.z, b.r, b.len].every(Number.isFinite))) && `${s} ${st.key}`;
  });
}));
check('eğik burun: gövdenin düz kısmından yukarıda başlar, kayması yarıçapı aşmaz', HER.map(({ s, c }) => c.yan?.yatik && !(c.yan.yatik[0] > c.yan.l / 2 && c.yan.yatik[0] < c.yan.l && c.yan.yatik[1] <= enBuyuk(c.yan.p) / 2) && s));
check('doku boyu telefonda yarıya iner ve sınırı aşmaz', HER.flatMap(({ s, c }) => parcalar(c).map((g) => { const [w, h] = dokuBoyu({ l: g.l, d: enBuyuk(g.p) }), [w2, h2] = dokuBoyu({ l: g.l, d: enBuyuk(g.p) }, 0.5); return (w > 1024 || h > 2048 || w2 > w || h2 > h || w2 > 512 || h2 > 1024) && s; })));
// boyama gerçekten çalışıyor: çizim komutlarını sayan sahte tuval
const sahte = () => { const n = { ad: 0 }, c = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => { n.ad++; if (a.some((x) => typeof x === 'number' && !Number.isFinite(x))) n.kotu = 1; return { addColorStop() {} }; }), set: (o, k, v) => { o[k] = v; return true; } }); return { c, n }; };
check('her parça iki haritada da hatasız boyanır', HER.flatMap(({ s, c }) => parcalar(c).map((g) => { const { c: t, n } = sahte(), o = { l: g.l, d: enBuyuk(g.p) }; boya(t, 512, 1024, o, g); boya(t, 512, 1024, o, g, true); return (n.kotu || n.ad < 2) && `${s} ${g.no || 'yan'}`; })));
const geo = skinGeo(THREE, [[1, 0], [1, 4], [0, 6]], 0, 16), P = geo.attributes.position, N = geo.attributes.normal, UV = geo.attributes.uv;
check('kabuk geometrisi: normaller dışa bakar, v yükseklikle artar; ogiv tam boyunda biter', [
  Array.from({ length: P.count }, (_, i) => P.getX(i) * N.getX(i) + P.getZ(i) * N.getZ(i)).some((x) => x < -1e-6) && 'normal', Array.from({ length: P.count }, (_, i) => Math.abs(UV.getY(i) - P.getY(i) / 6)).some((x) => x > 1e-6) && 'uv', Math.abs(ogive(2, 5).at(-1)[1] - 5) > 1e-9 && 'ogiv']);
const buyuk = HER.map(({ s, c }) => [s, JSON.stringify(c).length]).sort((a, b) => b[1] - a[1])[0];
check(`sayfaya giden çizim kaydı küçük (en büyüğü ${buyuk[0]}: ${(buyuk[1] / 1024).toFixed(1)} kB, sınır 12)`, [buyuk[1] > 12 * 1024 && buyuk[0]]);
if (bad) { console.log(`\n${bad} hata`); process.exit(1); }
