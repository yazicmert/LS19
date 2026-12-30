// roket verisi denetimi (düz Node): node site/test/test_roket.mjs — birleştirilmiş değerler fiziksel olarak tutarlı, rampada patlama
// fırlatma sayılmıyor, Launch Library adları doğru rokete bağlanıyor, 3B çizim yazılan boyda.
import fs from 'node:fs';
import { mergeVehicle, flightNo } from '../lib/rocket-detail.js';
import { rocketLayout } from '../lib/rocket3d.js';
import { matchRocket } from '../lib/rockets-match.js';

const rd = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url)));
const D = rd('rockets.json').vehicles, det = rd('rocket-detail.json'), M = D.map((v) => mergeVehicle(v, det, D)), by = (s) => M.find((v) => v.slug === s);
let bad = 0;
const check = (name, list) => { const l = list.filter(Boolean); if (l.length) bad++; console.log(l.length ? 'HATA ' : 'TAMAM', name, l.length ? `— ${l.join('; ')}` : ''); };

check('0 değer yazılmaz (GCAT\'te 0: bilinmiyor)', M.flatMap((v) => ['launchMass', 'thrust', 'leo', 'gto', 'tli'].map((k) => v.spec[k] === 0 && `${v.slug} ${k}`)));
check('kalkış itkisi / ağırlık 1–4,2', M.map((v) => { const S = v.spec, r = S.thrust && S.launchMass ? S.thrust / S.launchMass / 9.80665 : null; return r && (r < 1 || r > 4.2) && `${v.slug} ${r.toFixed(2)}`; }));
check('GTO yükü LEO yükünden az', M.map((v) => v.spec.gto && v.spec.leo && v.spec.gto >= v.spec.leo && v.slug));
check('LEO yükü kalkış kütlesinin %5\'ini geçmez', M.map((v) => v.spec.leo && v.spec.launchMass && v.spec.leo > 50 * v.spec.launchMass && v.slug));
check('3B çizimin boyu yazılan boy (%3)', M.map((v) => { const h = rocketLayout(v.spec).height; return Math.abs(h - v.spec.length) > 0.03 * v.spec.length && `${v.slug} ${h.toFixed(1)}/${v.spec.length}`; }));
check('kaynak kimlikleri tanımlı, araç adları var', [...(det.vehicles || []).flatMap((e) => [...e.slugs.map((s) => !by(s) && s), ...Object.values(e.spec || {}).map((x) => x && !det.sources[x[1]] && x[1])])]);
check('sayılar listeyle aynı; rampada patlama (E) sayılmaz', M.map((v) => { const n = (o) => v.launches.filter((l) => l.outcome === o).length, s = v.stats;
  return (s.success !== n('S') || s.failure !== n('F') || s.pad !== n('E') || s.total !== v.launches.length - n('E')) && v.slug; }));
const names = D.map((v) => v.name), pairs = [['Falcon 9 Block 5', 'Falcon 9'], ['Long March 3B/E', 'Chang Zheng 3B'], ['Long March 2F/G', 'Chang Zheng 2F'], ['Vulcan VC4S', 'Vulcan Centaur VC4S'], ['Long March 10', null], ['Long March 10B', 'Chang Zheng 10B'], ['Soyuz 2.1a', 'Soyuz-2-1A'], [null, null]];
check('Launch Library adı → roket', pairs.map(([a, b]) => { const r = matchRocket(a, names); return r !== b && `${a} → ${r}`; }));
check('uçuş numarasında yer tutucu yok (xx, baştaki -)', M.flatMap((v) => v.launches.map((l) => l.flight && /xx|^[-?/ ]|[/ ]$|\s{2}/i.test(l.flight) && `${v.slug} "${l.flight}"`)));
// GCAT'in yazdığı biçimler: bilinmeyen parça düşer, bilinen kalır
check('uçuş numarası temizliği', [['xxx/B1081.29 F706', 'B1081.29 F706'], ['-            111-xxx', null], ['-            111-604', '111-604'], ['-          /111-305', '111-305'], ['-          /?', null], ['Yxx', null], ['-', null], ['71604/3L?', '71604/3L?'],
  ['001/B0003?   F001', '001/B0003? F001'], ['K 15000-080?', 'K 15000-080?'], ['CZ2C-3   (5)', 'CZ2C-3 (5)']].map(([a, b]) => flightNo(a) !== b && `"${a}" → "${flightNo(a)}"`));
const f9 = by('falcon9').spec;
check('Falcon 9: üreticinin değerleri (22 800 / 8300 kg, 549 t, 7607 kN)', [(f9.leo !== 22800 || f9.gto !== 8300 || Math.round(f9.launchMass) !== 549 || f9.thrust !== 7607) && JSON.stringify([f9.leo, f9.gto, f9.launchMass, f9.thrust])]);
if (bad) { console.log(`\n${bad} hata`); process.exit(1); }
