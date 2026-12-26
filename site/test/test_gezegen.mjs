// gezegenler: görev sonuçları (GCAT), yörünge ve geçişler, JPL/IAU değerleri, yollar. Ağ yok. Kullanım: node site/test/test_gezegen.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { landKind, idle, encounter, gorevler, laterOrbit, SONUC } from '../scripts/gorevsonuc.mjs';
import { diskListesi, diskYap } from '../scripts/diskler.mjs';
import * as THREE from 'three';
import { SHAPE, RING_KM, shapeOf, ringOf, ellipsoid, ringGeometry, sunLat, earthSunLat, sunDir, texFor } from '../lib/globe.js';
import { closestPass, wide, early, schematic, minR, kirisAt, chordShare, siklastir } from '../scripts/yolkesit.mjs';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), J = (f) => JSON.parse(fs.readFileSync(path.join(SITE, f), 'utf8')), R = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
let bad = 0;
const ok = (n, c, x = '') => { console.log(`${c ? 'TAMAM' : 'HATA '} ${n}${x !== '' ? ` — ${x}` : ''}`); if (!c) bad++; };
const P = J('data/planets.json'), C = J('data/craft.json'), Y = J('data/yollar.json'), body = (s) => P.bodies.find((b) => b.slug === s), ms = (s, tag) => body(s).missions.find((m) => m.tags.includes(tag));
const kinds = (s, tag) => ms(s, tag).kinds.join();

// 1) sonuç kuralları (saf)
ok('iniş kaydı: "LC" çalışıyor demek değil; ezilen Venüs sondası sonda, inişte kesilen Mars-6 başarısız, bırakılmayan gezici sayılmaz',
  landKind({ type: 'RO', status: 'LC', dur: 94 }) === 'rover' && landKind({ type: 'LP', status: 'I', note: 'Crushed during descent in atmosphere' }) === 'probe' && landKind({ type: 'LP', status: 'L', note: 'Mars lander, contact lost on landing' }) === 'landFail'
  && landKind({ type: 'RO', status: 'LC', dur: 0.51, note: 'Rover, not deployed' }) === null && idle({ type: 'RO', status: 'LC', dur: null }) && landKind({ type: 'H', status: 'LC', dur: 1 }) === null && landKind({ type: 'LO', status: 'L', dur: 16 }) === 'landed'
  && landKind({ type: 'O', status: 'I' }, false) === 'lost' && landKind({ type: 'O', status: 'I' }, true) === 'impact');
const e = (o) => ({ at: 'X', who: 'A', d: '2020-01-01', ...o });
ok('en yakın geçiş EO/EAO kayıtlarından da okunur; planlanan ve kapalı yörünge sayılmaz; ana aracın kendi kaydı öteki parçanınkinden önce',
  encounter([e({ s: 'EN', peri: 829, apo: -5 }), e({ s: 'EO', peri: 363, apo: -5 }), e({ s: 'EO', peri: 10, apo: 90 }), e({ s: 'EO', peri: 1, apo: -5, plan: true }), e({ s: 'EN', peri: 50, who: 'B' })], ['A'], 'X').close === 363);
ok('yörünge: sonunda düşen (R, D) da yörüngedeydi; yakın noktası yüzeyin altındaki evre yörünge değil',
  encounter([e({ s: 'R', peri: 196, apo: 19439 })], ['A'], 'X').orb.apo === 19439 && encounter([e({ s: 'L', peri: -5, apo: 80 }), e({ s: 'D', peri: -5, apo: 80 })], ['A'], 'X').orb === null);
{
  const iso = (s) => s || null, row = (o) => ({ Primary: 'Luna', Type: 'P', Piece: '2030-001A', JCAT: 'S1', Name: 'Orbiter', LDate: '2030-01-01', ...o });
  const G = gorevler({ iso, updated: '2030-06-01', lpr: [row({ SDate: '2030-01-05', Status: 'O', Perigee: '100', Apogee: '120' }), row({ Name: 'Kamikaze', JCAT: 'S2', SDate: '2030-01-05', Status: 'R' })],
    land: [{ World: 'Luna', Piece: '2030-001B', JCAT: 'S2', Name: 'Kamikaze', LType: 'I', Status: 'I', LandDate: '2030-01-06' }, { World: 'Luna', Piece: '2030-001C', JCAT: 'S3', Name: 'Rover', LType: 'RO', Status: 'LC', LandDate: '2030-01-02', OffDate: '*', Dur: '3' }] });
  const m = G.missionsFor('Luna')[0];
  ok('başka aracın sonucu adıyla; çalışan aracın süresi iniş gününden kataloğun gününe', m.main === 'Orbiter' && m.who.impact === 'Kamikaze' && !m.who.orbit && m.landings.find((l) => l.active).dur === 150, JSON.stringify(m.who));
}
ok('sonraki yörünge: yakın noktanın çevresi seyrekse okunmaz', laterOrbit([{ kind: 'science', t0: '2026-01-01T00:00Z', p: [1.1, 0, 0, -9, 1, 0, -9, -1, 0] }], 1000, { peri: 500, apo: 9000 }) === null);

// 2) yayımlanan veri: bilinen olaylar
const want = { venus: { '1961 GAM': 'silent', '1967-058': 'probe', '1969-001': 'probe', '1969-002': 'probe', '1970-060': 'landed', '1978-078': 'landed,probe' },
  mars: { '1973-047': 'noOrbit', '1973-052': 'landFail', '1973-053': 'missed', '1992-063': 'lost', '1998-041': 'noOrbit', '1998-073': 'lost', '1999-001': 'landFail', '1971-049': 'orbit,landed', '2003-022': 'orbit,landFail' },
  moon: { '1959 MU': 'missed', '1959 XI': 'impact', '1962 MU': 'landFail', '1966-058': 'noOrbit', '1969-059': 'orbit,landed', '1970-029': 'flyby', '2009-031': 'orbit,impact', '2025-038': 'orbit,landed' } };
for (const [s, o] of Object.entries(want)) { const yanlis = Object.entries(o).filter(([t, k]) => !ms(s, t) || kinds(s, t) !== k).map(([t]) => `${t}: ${ms(s, t) ? kinds(s, t) : 'yok'}`); ok(`${s}: bilinen sonuçlar`, !yanlis.length, yanlis.join('; ')); }
ok('NSSDCA düzeltmelerinin her biri bir göreve denk gelir', Object.keys(SONUC).every((k) => { const [t, w] = k.split('|'); return ms(w === 'Luna' ? 'moon' : w.toLowerCase(), t); }));
ok('başka aracın sonucu adlı: LRO (LCROSS), Mars Express (Beagle 2), TGO (Schiaparelli), Blue Ghost (Resilience), Artemis I (OMOTENASHI)',
  /LCROSS/.test(ms('moon', '2009-031').who.impact) && ms('mars', '2003-022').who.landFail === 'Beagle 2' && ms('mars', '2016-017').who.landFail === 'Schiaparelli' && ms('moon', '2025-010').who.landFail === 'Resilience' && ms('moon', '2022-156').who.missed === 'OMOTENASHI');
const act = C.craft.flatMap((c) => c.landings.filter((l) => l.active).map((l) => l.name)).sort();
ok('"hâlâ çalışıyor" yalnız GCAT\'in açık tuttuklarında', act.join() === "Chang'e-4,Curiosity,Perseverance,Yutu-2", act.join());
ok('en yakın geçişler: Parker 363, Solar Orbiter 377, Artemis II 6545, New Horizons–Arrokoth 3500 km', ms('venus', '2018-065').close === 363 && ms('venus', '2020-010').close === 377 && ms('moon', '2026-069').close === 6545 && P.small.find((s) => s.slug === 'arrokoth').missions[0].close === 3500);
const names = new Set(C.craft.map((c) => c.name));
ok('görev adları: Apollo 10-17, Viking, Mars Pathfinder, Venera-1; hiçbir ad iniş aracı kısaltması taşımaz', [10, 11, 12, 13, 14, 15, 16, 17].every((n) => names.has(`Apollo ${n}`)) && ['Viking 1', 'Viking 2', 'Mars Pathfinder', 'Venera-1', 'Cassini'].every((n) => names.has(n)) && ![...names].some((n) => /^(SA|ALS|LM|AMS) |DS$/.test(n)));
ok('her aracın ana parçası kayıtlı', C.craft.every((c) => !c.parts.length || c.parts.some((p) => p.name === c.main)), C.craft.filter((c) => c.parts.length && !c.parts.some((p) => p.name === c.main)).map((c) => c.name).join());

// 3) JPL/IAU değerleri: ilişkiler ve NSSDCA bilgi sayfalarıyla karşılaştırma (nssdc.gsfc.nasa.gov/planetary/factsheet; 2026-12-24'te okundu)
const G = 6.6743e-11, near = (a, b, t) => Math.abs(a / b - 1) <= t, kotu = [];
for (const b of P.bodies) {
  const p = b.phys, r = p.r * 1e3, re = p.rEq * 1e3;
  if (!near((p.mass / ((4 / 3) * Math.PI * r ** 3)) / 1000, p.rho, 0.01)) kotu.push(`${b.key} ρ`);
  if (![r, re].some((x) => near(Math.sqrt((2 * G * p.mass) / x) / 1000, p.vesc, 0.01)))   // JPL dev gezegenlerde ortalama yarıçapla
    kotu.push(`${b.key} vₑ`);
  if (b.orbit.a && !near(b.orbit.a ** 1.5, p.perY, 0.006)) kotu.push(`${b.key} P`);
  for (const m of b.moonList) if (m.gm && m.r > 100 && m.rho && !near(m.gm / 6.6743e-20 / ((4 / 3) * Math.PI * (m.r * 1e5) ** 3) * 1e3, m.rho, 0.06)) kotu.push(`${m.name} ρ`);
}
ok('yoğunluk, kaçış hızı ve dönem kütle, yarıçap ve uzaklıkla tutarlı (gezegenler ve büyük uydular)', !kotu.length, kotu.join());
const NS = { mercury: [2439.7, 1407.6, 0.034], venus: [6051.8, -5832.6, 177.36], earth: [6371, 23.9345, 23.44], moon: [1737.4, 655.72, 6.68], mars: [3389.5, 24.6229, 25.19], jupiter: [69911, 9.925, 3.13], saturn: [58232, 10.656, 26.73], uranus: [25362, -17.24, 97.77], neptune: [24622, 16.11, 28.32], pluto: [1188, -153.2928, 119.51] };
const sap = Object.entries(NS).filter(([s, [r, h, o]]) => { const b = body(s); return !near(b.phys.r, r, 0.002) || !near(b.phys.rot * 24, h, 0.002) || Math.abs(b.obliquity - o) > 0.15; }).map(([s]) => s);
ok('yarıçap, yıldız günü (ters dönen eksi) ve eksen eğikliği NSSDCA ile uyumlu; Plüton dahil', !sap.length, sap.join());

// 4) yollar: çizilen yol olayı gösterir
const RR = (pl) => { if (pl.startsWith('sb/')) return P.small.find((s) => `sb/${s.slug}` === pl).D / 2; const [a, m] = pl.split('/'); return m ? body(a).moonList.find((x) => x.slug === m).r : body(a).phys.r; };
const uzak = [];
for (const [pl, ts] of Object.entries(Y.scenes)) for (const t of ts) {
  const c = C.craft.find((x) => x.id === t.id), at = c.at.find((a) => (a.sb ? `sb/${a.sb}` : a.moon ? `${a.slug}/${a.moon}` : a.slug) === pl);
  if (t.file && !at.orb && !t.land && wide(J(`public/yol/${t.file}`).seg, RR(pl), at.close)) uzak.push(`${c.name}@${pl}`);
  if (t.el && !(t.el.rp >= 1)) uzak.push(`${c.name}@${pl} yüzeyin altında`);
}
ok('geçiş yolu en yakın geçişin olayını gösterir, şematik yörünge yüzeyin altına inmez', !uzak.length, uzak.join());
{ // 40 günde 4000 km'den 100 km'ye alçalan varış, saatte bir örnek: kesilen yol cismin içinden geçmez ve yakalanmayı (yakın bölgeyi) gösterir
  const R = 1737.4, GM = 4902.8, yol = []; let aci = 0; for (let h = 0; h < 960; h++) { const r = R + 100 + 3900 * Math.max(0, 1 - h / 500), n = Math.sqrt(GM / r ** 3) * 3600; aci += n; yol.push({ x: r * Math.cos(aci), y: r * Math.sin(aci), z: 0 }); }
  const j = kirisAt(yol, R), duz = (l) => l.flatMap((q) => [q.x / R, q.y / R, q.z / R]);
  ok('yavaş alçalan varış ilk kirişte kesilir', chordShare(duz(yol)) > 0.3 && j > 50 && chordShare(duz(yol.slice(0, j + 1))) === 0 && kirisAt(yol.slice(0, j + 1), R) === -1, `${j}`);
}
{ // Juno benzeri: 53 günlük basık tur (1,06 R × 113 R), 155 dakikada bir örnek; yakın geçişler sıklaştırılır, sor yalnız oralar için çağrılır
  const R = 71492, GM = 126686534, rp = 1.06 * R, ra = 113 * R, a = (rp + ra) / 2, e = (ra - rp) / (ra + rp), n = Math.sqrt(GM / a ** 3);
  const yer = (t) => { const M = n * (t / 1000); let E = M % (2 * Math.PI) > Math.PI ? M % (2 * Math.PI) - 2 * Math.PI : M % (2 * Math.PI), F = E < 0 ? -Math.PI : Math.PI; for (let k = 0; k < 60; k++) F -= (F - e * Math.sin(F) - E) / (1 - e * Math.cos(F)); return { t, x: a * (Math.cos(F) - e), y: a * Math.sqrt(1 - e * e) * Math.sin(F), z: 0 }; };
  const P = (2 * Math.PI / n) * 1000, dk = 60000, seyrek = [], duz = (l) => l.flatMap((q) => [q.x / R, q.y / R, q.z / R]); for (let t = -3 * 1440 * dk + 70 * dk; t < 2.2 * P; t += 155 * dk) seyrek.push(yer(t));
  let soru = 0; const sor = async (u0, u1) => { soru++; return Array.from({ length: 61 }, (_, k) => yer(u0 + ((u1 - u0) * k) / 60)); }, sik = await siklastir(seyrek, R, sor);
  ok('basık yörüngede yakın geçişler sıklaşır, yol cismin içinden geçmez, zaman sıralı', chordShare(duz(seyrek)) > 0 && chordShare(duz(sik)) === 0 && soru > 0 && soru <= 6 && Math.abs(minR(duz(sik)) - 1.06) < 0.01 && sik.every((q, i) => !i || q.t > sik[i - 1].t), `${soru} soru, ${minR(duz(sik)).toFixed(3)}`);
  ok('kaynak yanıt vermezse yol olduğu gibi kalır; çok sayıda alçak turda sorulmaz', (await siklastir(seyrek, R, async () => null)).length === seyrek.length && (await siklastir(Array.from({ length: 200 }, (_, i) => ({ t: i, x: 1.1 * R * Math.cos(2 * i), y: 1.1 * R * Math.sin(2 * i), z: 0 })), R, () => { throw new Error('soruldu'); })).length === 200);
}
ok('yol yardımcıları: uzak pencere, erken biten varış, en yakın geçiş', wide([{ p: [900, 0, 0, 800, 0, 0] }], 1000, 100) && !wide([{ p: [1.2, 0, 0] }], 1000, 100) && early({ p: [300, 0, 0, 160, 0, 0] }, 3390, 26843) && minR([3, 4, 0, 6, 8, 0]) === 5
  && closestPass([e({ s: 'EN', peri: 9 }), e({ s: 'EAO', peri: 4, apo: -1 })], 'X').peri === 4 && schematic([e({ s: 'L', peri: -10, apo: 40 })], 'X', 10, 'A') === null);

// 5) sayfa parçaları
const T = R('lib/i18n.js');
const K = /KINDS = \[([^\]]+)\]/.exec(R('lib/planets.js'))[1].match(/\w+/g);
ok('her sonuç türünün iki dilde adı var', K.every((k) => (T.match(new RegExp(`kinds: \\{ (?=orbit: )[^}]*\\b${k}: '`, 'g')) || []).length === 2) && P.bodies.every((b) => b.missions.every((m) => m.kinds.every((k) => K.includes(k)))));
const kod = [...new Set(C.craft.flatMap((c) => c.events.map((x) => String(x.s || '').replace(/\?$/, ''))))].filter((k) => k && (T.match(new RegExp(`[ {]'?${k}'?: '`, 'g')) || []).length < 2);
ok('zaman çizelgesindeki her GCAT olay kodunun iki dilde karşılığı var', !kod.length, kod.join());
const mini = [...R('lib/planets.js').matchAll(/tex: '([\w-]+)\.\w+'/g)].map((m) => m[1]).filter((n) => !fs.existsSync(path.join(SITE, `public/mini/${n}.webp`)));
ok('küçük disk dokuları tam ve hafif', !mini.length && fs.readdirSync(path.join(SITE, 'public/mini')).every((f) => fs.statSync(path.join(SITE, 'public/mini', f)).size < 80_000), mini.join());
// kart ve şerit diskleri: tam doku ya da 640 px kopya değil, derlemede üretilen gösterim boyu; tam doku betiklerden önce istenir
{
  const PLJ = R('lib/planets.js'), D = diskListesi(PLJ), IX = R('app/[lang]/planets/page.jsx'), MO = R('components/MoonSection.jsx');
  ok('disk listesi bütün dokuları kapsar; Plüton kalbe ortalı; şeritteki büyükler 2 kat', D.length === (PLJ.match(/\w: \{ (?:cls: '\w+', )?tex: '/g) || []).length && D.length >= 27 && !D.some((d) => /viirs|radar/.test(d.ad)) && D.find((d) => d.ad === 'jupiter').face === -50 && D.find((d) => d.ad === 'pluto').face === 180 && D.find((d) => d.ad === 'jupiter').px === 512);
  ok('dizin ve uydu kartları küçük diski kullanır, uydularda görününce iner', !/miniTex|backgroundImage/.test(IX + MO) && /<img className="plc__ball" src=\{diskTex\(/.test(IX) && /<img className="plc__ball" src=\{diskTex\([^>]*loading="lazy"/.test(MO) && /diskler\(SITE\)/.test(R('scripts/modeller.mjs')));
  const PRE = R('components/TexPreload.jsx'), S1 = R('app/[lang]/planets/[slug]/page.jsx'), S2 = R('app/[lang]/planets/[slug]/[moon]/page.jsx');
  ok('küre dokusu three beklenmeden istenir; ipucu ön getirmeye sızmaz (istemci bileşeni, sunucuda <link>/hemen inen <img> yok)', /^'use client'/.test(PRE) && /crossOrigin: 'anonymous'/.test(PRE) && /<TexPreload cors srcs=/.test(S1) && /<TexPreload cors srcs=/.test(S2) && /<TexPreload srcs=/.test(IX)
    && !/rel="preload"/.test(S1 + S2 + IX) && [...(IX + MO).matchAll(/<img [^>]*>/g)].every((m) => /loading="lazy"/.test(m[0])));
  const sharp = await import('sharp').then((m) => m.default, () => null);      // site/node_modules kurulmamışsa piksel sınaması atlanır
  if (sharp) {
    const w = 400, h = 200, px = Buffer.alloc(w * h * 3); for (let k = 0; k < w * h; k++) px[k * 3 + (k % w < 100 || k % w >= 300 ? 0 : 2)] = 255;   // uzak yarı kırmızı, yakın yarı mavi
    const doku = await sharp(px, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
    const orta = async (face) => { const r = await sharp(await diskYap(sharp, doku, { face, px: 100 })).raw().toBuffer({ resolveWithObject: true }), t = [0, 0, 0]; for (let k = 0; k < r.data.length; k++) t[k % 3] += r.data[k]; return [r.info.width, r.info.height, t[0] > 20 * t[2] ? 'uzak' : t[2] > 20 * t[0] ? 'yakın' : '?'].join(); };
    ok('disk görünen yarıküreyi keser, 180° sınırında sarar', await orta(0) === '100,100,yakın' && await orta(180) === '100,100,uzak');
  } else console.log('ATLANDI disk piksel sınaması (sharp kurulu değil)');
}
ok('yüzey sütunu en uzun dayanan aracı gösterir', /const sf = longest\(m\.landings\)/.test(R('components/MissionTable.jsx')) && /sort\(\(a, b\) => b\.dur - a\.dur\)/.test(R('components/MissionTable.jsx')));
const PAY = J('data/payloads.json');
ok('alet listesinin tarihi kaydın alındığı gün (dosyanın üretildiği gün değil)', C.craft.every((c) => c.instrD === (c.nssdc.filter((i) => PAY.items[i]).map((i) => PAY.items[i].d || PAY.retrieved).sort()[0] || PAY.retrieved)));
const PG = R('components/PlanetGlobe.jsx');
ok('küre kapanışta bütün kaynakları bırakır (geç gelen doku dahil)', /cleanupBag\(\)/.test(PG) && /disposeTree\(scene\)/.test(PG) && /bag\.add\(\(\) => x\.dispose\(\)\)/.test(PG) && /return \(\) => bag\.close\(\)/.test(PG));

// 6) küreler (lib/globe.js): basıklık, halka yeri, ışık
{
  const yakin = (a, b, e) => Math.abs(a - b) < e, S = shapeOf('saturn', body('saturn').phys.r), G = ellipsoid(THREE, S, 32, 24), gp = G.attributes.position, gn = G.attributes.normal, gu = G.attributes.uv;
  ok('basık küre: her köşe IAU elipsoidinde, doku satırı planetosentrik enlem, normal yüzeye dik; basıklıklar IAU değerinde',
    [...Array(gp.count).keys()].every((i) => { const x = gp.getX(i), y = gp.getY(i), z = gp.getZ(i), h = Math.hypot(x, z), n = [x / S.eq ** 2, y / S.pol ** 2, z / S.eq ** 2], l = Math.hypot(...n);
      return yakin((h / S.eq) ** 2 + (y / S.pol) ** 2, 1, 1e-5) && yakin(Math.atan2(y, h) / Math.PI + 0.5, gu.getY(i), 1e-5) && yakin((n[0] * gn.getX(i) + n[1] * gn.getY(i) + n[2] * gn.getZ(i)) / l, 1, 1e-5); })
    && yakin(S.flat, 0.09796, 1e-4) && yakin(shapeOf('jupiter', 1).flat, 0.06487, 1e-4) && yakin(shapeOf('earth', 1).flat, 1 / 298.25, 1e-5));
  ok('yarıçaplar JPL ortalamasıyla uyumlu (hacim)', Object.entries(SHAPE).every(([s, [a, c]]) => yakin(Math.cbrt(a * a * c) / body(s).phys.r, 1, 0.002)));
  const HK = /HALKA = \((\d+)\.0, (\d+)\.0\)/.exec(R('../tools/model/gezegen_doku.py')).slice(1).map(Number), rr = ringOf(body('saturn').phys.r), rg = ringGeometry(THREE, rr), rx = rg.attributes.position;
  ok('halka şeridi betikteki km sınırlarıyla, ekvator düzleminde', HK.join() === RING_KM.join() && [...Array(rx.count).keys()].every((i) => yakin(rx.getY(i), 0, 1e-6) && yakin(rg.attributes.uv.getX(i), (Math.hypot(rx.getX(i), rx.getZ(i)) - rr[0]) / (rr[1] - rr[0]), 1e-5)));
  ok('Güneş’in enlemi: Dünya gündönümü ve ılım; Satürn’de eksen eğikliğini aşmaz; ışık eksenle o açıyı yapar',
    yakin(earthSunLat(Date.UTC(2026, 5, 21, 8)), 23.44, 0.02) && yakin(earthSunLat(Date.UTC(2026, 2, 20, 14, 46)), 0, 0.02) && Y.bodies.saturn.sun.every((x) => Math.abs(sunLat(Y.bodies.saturn.sun, x[0])) < 27)
    && yakin(sunLat(Y.bodies.saturn.sun, Date.UTC(2025, 4, 6)), 0, 0.5) && yakin(sunDir([0, 1, 0], -20, [-0.7, 0.3, 0.6])[1], Math.sin(-20 * Math.PI / 180), 1e-9));
  ok('küçük ekrana 2048’lik kopya', texFor('mars.webp', 780, true) === 'mars_2k.webp' && texFor('mars.webp', 1200, true) === 'mars.webp' && texFor('uranus.webp', 300, false) === 'uranus.webp');
}

console.log(bad ? `\n${bad} hata` : '\nGezegenler denetimleri geçti');
process.exit(bad ? 1 : 0);
