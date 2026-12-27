// Asteroit bölümü denetimleri (düz Node): node site/test/test_asteroit.mjs. JPL'e gitmez; depodaki veriyi ve saf işlevleri kullanır.
import fs from 'node:fs';
import { cadOk, mapCad, checkObject, sizeEstimate, oddsOf } from '../lib/jpl.js';

let bad = 0;
const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ok || !ek ? '' : ` — ${ek}`}`); if (!ok) bad++; };
const rd = (p) => JSON.parse(fs.readFileSync(new URL(`../data/${p}`, import.meta.url), 'utf8'));
const O = rd('asteroids.json').objects, SP = rd('spectra.json').objects, SB = rd('planets.json').small;

// yarım ya da tanınmayan CAD yanıtı "yakın geçiş yok" sayılmaz
const F = ['des', 'orbit_id', 'jd', 'cd', 'dist', 'dist_min', 'dist_max', 'v_rel', 'v_inf', 't_sigma_f'], row = (cd) => ['99942', '220', '2462240.4', cd, '0.000254', '0.0002540', '0.0002541', '7.42', '5', '< 00:01'];
check('CAD: 0 geçiş geçerli; sayı var satır yok, ileti ya da okunamayan tarih geçersiz',
  cadOk({ count: '0' }) && cadOk({ count: 0 }) && cadOk({ count: '1', fields: F, data: [row('2029-Apr-13 21:46')] })
  && !cadOk({ count: '3' }) && !cadOk({ message: 'no data' }) && !cadOk(null) && !cadOk({ count: '1', fields: F, data: [row('2029-13-04')] }) && mapCad({ count: 0 }).length === 0);

// H'den çap: D = 1329/√p · 10^(−H/5); H 17,75 ≈ 1 km, H 22 ≈ 140 m (albedo 0,14)
const e = sizeEstimate(22), k = sizeEstimate(17.75);
check('çap tahmini: albedo 0,14; aralık 0,25–0,05', Math.abs(e.d - 0.1415) < 1e-3 && Math.abs(k.d - 1.001) < 2e-3 && e.lo < e.d && e.d < e.hi && Math.abs(e.hi / e.lo - Math.sqrt(5)) < 1e-9 && sizeEstimate(null) === null);
check('olasılık: Bennu 0,0005717 → 1/1 750 (üç basamak)', oddsOf(0.0005717) === 1750 && oddsOf(0) === null);

// yörünge sınıfı, NEO ve PHA bayrakları JPL tanımından yeniden hesaplanır (elemanlardan)
const cls = ({ a, e: ec, q, ad }) => (a < 1 ? (ad < 0.983 ? 'IEO' : 'ATE') : q < 1.017 ? 'APO' : q < 1.3 ? 'AMO' : a < 3.2 && q < 1.666 ? 'MCA' : a < 2 ? 'IMB' : a < 3.2 ? 'MBA' : a < 4.6 ? 'OMB' : a < 5.5 && ec < 0.3 ? 'TJN' : a > 30.1 ? 'TNO' : 'CEN');
const yanlis = O.filter((o) => cls(o.elements) !== o.orbitClass.code || (o.elements.q < 1.3) !== o.neo || (o.neo && o.moid <= 0.05 && o.phys.H <= 22) !== o.pha || checkObject(o).length);
check(`veri: ${O.length} cisimde sınıf, NEO ve PHA bayrağı elemanlarla tutarlı`, !yanlis.length, yanlis.map((o) => o.name).join());
check('Sentry: Torino değeri boş olan listedekilerde bütün çarpma yılları 100 yıldan uzak', O.filter((o) => o.sentry && o.sentry.status === 'listed' && o.sentry.tsMax == null).every((o) => o.sentry.years[0] > 2126));
check('spektrumlar doğru cisimde: numara eşleşen her kayıtta ad ya da geçici gösterim tutar', O.every((o) => { const s = SP[o.number ?? o.des]; return !s || o.fullname.includes(s.name); }));
check('küçük cisimler: tahminî çap H ve 0,14 albedodan', SB.filter((s) => s.Dest && !(s.ov && s.ov.D)).every((s) => Math.abs(sizeEstimate(s.H).d / s.D - 1) < 0.01));

console.log(bad ? `\n${bad} HATA` : '\nTüm asteroit denetimleri geçti'); process.exit(bad ? 1 : 0);
