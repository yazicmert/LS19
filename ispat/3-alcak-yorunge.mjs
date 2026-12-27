// 3) Alçak Ay yörüngesinin ömrü: haftalarca GRAIL çekim alanıyla tümleme. Bir günlük uçuş ~1 sn sürer; sitede bu yüzden koşmaz.
import { parentPort, isMainThread } from 'node:worker_threads';
import * as E from '../web/js/engine.js';
import { makeLive } from '../web/js/live.js';
import { BODIES } from '../web/js/ephem.js';
import { baslik, satir, bitir, say, uzun, hizli, sec, jpl, gbs, boy, topla, ayCekimi, ayDonus, paylas, cekirdek } from './ortak.mjs';

const GUN = 86400, D = Math.PI / 180, GM = Object.fromEntries(BODIES.map((b) => [b.id, b.gm]));

// yörünge { rp, ra: en alçak ve en yüksek (km), i: eğim, dugum: düğümün Ay boylamı, w: düğümden en alçak noktaya açı (°) } → ICRF konum ve hız (Ay'a göre)
function basla(K, { rp, ra, i, dugum = 0, w = 0 }) {
  const a = (rp + ra) / 2 + E.R_M, e = (ra - rp) / 2 / a, v = Math.sqrt(E.MU_M / a * (1 + e) / (1 - e)), [ci, si, cn, sn, cw, sw] = [i, dugum, w].flatMap((x) => [Math.cos(x * D), Math.sin(x * D)]);
  const p = [cn * cw - sn * sw * ci, sn * cw + cn * sw * ci, sw * si], q = [-cn * sw - sn * cw * ci, -sn * sw + cn * cw * ci, cw * si], ay = ayDonus(K.pck.angles(K.et0)[0]);
  return [...ay.ters(p.map((x) => x * a * (1 - e))), ...ay.ters(q.map((x) => x * v))];
}
// bağımsız hareket denklemi (Ay merkezli): ayrı yazılmış 60. derece Ay çekimi + JPL'in konumlarıyla Dünya, Güneş ve gezegenler
const turev = (K) => (T, y) => {
  const et = K.et0 + T, r = y.slice(0, 3), ay = ayDonus(K.pck.angles(et)[0]), a = ay.ters(ayCekimi(ay.duz(r), GM[301], 60)), M = K.spk.ssb(301, et)[0];
  for (const { id } of BODIES) if (id !== 301) {
    const R = topla(K.spk.ssb(id, et)[0], M, -1), d = topla(R, r, -1), k = GM[id] / boy(d) ** 3, m = GM[id] / boy(R) ** 3;
    for (let j = 0; j < 3; j++) a[j] += k * d[j] - m * R[j];
  }
  return [...y.slice(3), ...a];
};
// bir yörüngeyi çarpana ya da süre bitene dek uçurur → { carp: gün ya da null, enAz (km), gunluk: her günün en alçak noktası, r1: 1. gün sonundaki konum, yer: çarpma enlemi ve boylamı }
function kos({ yol, tarih, gun, bagimsiz = false, derece = 60, adim = 60 }) {
  const { spk, pck, eo } = jpl(), t0 = (tarih - Date.UTC(2026, 9, 1)) / 1000 + 69.184, K = makeLive(spk, pck, eo, t0), y0 = basla(K, yol), gunluk = []; let carp = null, r1, yer = null;
  const isle = (T, r) => { const h = boy(r) - E.R_M, g = Math.floor(T / GUN); gunluk[g] = Math.min(gunluk[g] ?? Infinity, h); if (h <= 0) carp = T / GUN; return h <= 0; };
  if (bagimsiz) {
    const git = (y, a, b) => gbs(turev(K), y, a, b, { tol: 1e-7, olcek: (k) => (k < 3 ? 1 : 1e-3), h: 100, her: isle }).y, y1 = git(y0, 0, GUN); r1 = y1.slice(0, 3);
    if (carp === null && gun > 1) git(y1, GUN, gun * GUN);
  } else {
    E.OPTS.moonGravDeg = derece;
    const P = new E.Propagator(new E.State(t0, y0.slice(0, 3), y0.slice(3), 'M').toFrame('N'), E.dummyVehicle(), adim, 1, { nbody: true }), dur = () => isle(P.s.t - t0, P.s.seleno()[0]);
    P.runUntil(t0 + GUN, null, dur); r1 = P.s.seleno()[0]; if (carp === null) P.runUntil(t0 + gun * GUN, null, dur);
    if (carp !== null) { const p = E.mv(E.moonIcrfToMe(P.s.t), P.s.seleno()[0]); yer = [Math.asin(p[2] / boy(p)) / D, Math.atan2(p[1], p[0]) / D]; }
  }
  return { carp, enAz: Math.min(...gunluk), gunluk, r1, yer };
}

if (!isMainThread) parentPort.on('message', (is) => parentPort.postMessage(kos(is)));
else {
  jpl();
  baslik('3) Alçak Ay yörüngesinin ömrü', "Ay'ın pürüzlü çekim alanı (GRAIL) alçak yörüngeyi motor çalışmadan haftalar içinde yere düşürür; eğimi uygun olan ise kalır.",
    `motor ile ayrı yazılmış Ay çekimi + 16. mertebe çözücü aynı yörüngeleri uçurur; sonra 1971–72'deki iki gerçek uydu denenir. ${cekirdek} çekirdek.`);
  const T26 = Date.UTC(2026, 10, 1), T16 = Date.UTC(1972, 3, 24, 21, 56, 9), T15 = Date.UTC(1971, 7, 4, 21), KAYIT = { gun: (Date.UTC(1972, 4, 29, 21) - T16) / 864e5, yer: [10.2, 112] };
  const h = sec([30], [30, 50, 100], [30, 50, 100]), isler = h.flatMap((k) => [false, true].map((bagimsiz) => ({ yol: { rp: k, ra: k, i: 10 }, tarih: T26, gun: sec(1, 30, 60), bagimsiz })));
  const duz = { yol: { rp: 30, ra: 30, i: 10 }, tarih: T26, gun: sec(1, 30, 60), derece: 0 };                    // aynı yörünge, yalnız basıklık (J2, C22)
  const pfs2 = sec([], [0, 90, 180, 270], Array.from({ length: 12 }, (_, k) => 30 * k)).flatMap((dugum) => (uzun ? [0, 180] : [0]).map((w) => ({ yol: { rp: 96.3, ra: 122.2, i: 169.28, dugum, w }, tarih: T16, gun: 60, adim: 300 })));
  const pfs1 = hizli ? [] : (uzun ? [0, 180] : [0]).map((dugum) => ({ yol: { rp: 102, ra: 139, i: 151.28, dugum }, tarih: T15, gun: uzun ? 365 : 60, adim: 300 }));
  const S = await paylas(import.meta.url, [...isler, duz, ...pfs2, ...pfs1]), omur = (s) => (s.carp === null ? 'çarpmaz' : `${say(s.carp)} gün`);
  const gosterge = (s) => s.gunluk.filter((_, k) => k % Math.ceil(s.gunluk.length / 16) === 0).map((x) => x.toFixed(0)).join(' ');

  h.forEach((k, i) => {
    const [m, b] = [S[2 * i], S[2 * i + 1]], fark = boy(topla(m.r1, b.r1, -1)) * 1000;
    console.log(`${k} km, eğim 10°: en alçak nokta (km) ${gosterge(m)}`);
    satir(`${k} km: motor / bağımsız konum farkı, 1. gün`, `${say(fark, 1)} m`, '100 m', fark < 100);
    if (!hizli) satir(`${k} km: ömür, motor / bağımsız`, `${omur(m)} / ${omur(b)}`, 'fark 15 dk', m.carp !== null && b.carp !== null && Math.abs(m.carp - b.carp) * 1440 < 15);
  });
  const d = S[isler.length]; satir(`30 km, pürüzsüz Ay (yalnız basıklık), ${duz.gun} gün`, `${omur(d)}, en az ${say(d.enAz, 1)} km`, 'çarpmaz', d.carp === null);
  if (!hizli) {
    const A = S.slice(isler.length + 1, isler.length + 1 + pfs2.length), B = S.slice(-pfs1.length), uzak = ({ yer }) => (yer ? Math.hypot(yer[0] - KAYIT.yer[0], yer[1] - KAYIT.yer[1]) : Infinity);
    console.log('\nApollo 16 uydusu (PFS-2). Yörüngenin düğüm boylamı elde yok, taranır:');
    A.forEach((s, k) => console.log(`  düğüm ${String(pfs2[k].yol.dugum).padStart(3)}°, açı ${String(pfs2[k].yol.w).padStart(3)}°: ömür ${omur(s)}, çarpma ${s.yer ? s.yer.map((x) => say(x, 1)).join('° K, ') + '° D' : '—'}; en alçak nokta (km) ${gosterge(s)}`));
    const e = A.reduce((a, s) => (uzak(s) < uzak(a) ? s : a)), w = A.map((s) => s.carp ?? Infinity);
    satir(`Apollo 16 uydusu (eğim 169°), ${A.length} deneme: ömür`, `${say(Math.min(...w), 1)} – ${say(Math.max(...w), 1)} gün`, 'hepsi 60 günde çarpar', w.every(Number.isFinite));
    satir(`… çarpma yeri kayda en yakın deneme`, `${say(e.carp, 1)} gün; ${e.yer.map((x) => say(x, 1)).join('° K, ')}° D`, `kayıt ${say(KAYIT.gun, 1)} gün; 10,2° K, 112° D (±5 gün)`, Math.abs(e.carp - KAYIT.gun) < 5);
    satir(`Apollo 15 uydusu (eğim 151°), ${pfs1[0].gun} gün`, `${B.map(omur).join(', ')}, en az ${say(Math.min(...B.map((s) => s.enAz)), 0)} km`, 'çarpmaz (kayıt: 6 ay veri yolladı)', B.every((s) => s.carp === null));
  }
  console.log(''); bitir();
}
