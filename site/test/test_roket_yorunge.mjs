// roketlerin yörünge düzeyi (düz Node): node site/test/test_roket_yorunge.mjs — iç içe LEO/MEO/GEO kuralı, bilinen roketler kanıtıyla,
// kanıtsız rokete düzey yok, süzgeç sayıları kayıttan bağımsız sayımla aynı.
import fs from 'node:fs';
import { register } from 'node:module';
import { TIERS, reaches, tierOfFlight, reachOf } from '../lib/roketYorunge.js';

register(`data:text/javascript,${encodeURIComponent(`export const load = (u, c, n) => u.endsWith('.json') ? n(u, { ...c, importAttributes: { type: 'json' } }) : n(u, c);`)}`);
const { ROCKETS, rocketBySlug, rocketRecord } = await import('../lib/rockets.js'), { MISSIONS } = await import('../lib/gorevler.js'), { t } = await import('../lib/i18n.js');
const STR = ['en', 'tr'].map((l) => t(l).rk.orb);
let bad = 0;
const check = (ad, ok, not = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${ad}${ok || !not ? '' : ` — ${not}`}`); };
const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const rows = ROCKETS.map((v) => rocketRecord(v, MISSIONS)), reach = (slug) => reachOf(rocketBySlug(slug), MISSIONS);
const flights = (slug, ...orb) => MISSIONS.filter((m) => m.lvs === slug && m.ok === 'S' && orb.includes(m.orb)).length;

// iç içe kural: satır roketin düzeyi, sütun süzgeç
const tablo = [['LEO', 'LEO'], ['MEO', 'LEO,MEO'], ['GEO', 'LEO,MEO,GEO'], [null, '']];
check('GEO üçünde, MEO ikisinde, LEO yalnız kendisinde sayılır; düzeysiz hiçbirinde', tablo.every(([k, v]) => TIERS.filter((w) => reaches(k, w)).join() === v));
check('süzgeç boşsa hepsi görünür (düzeysiz de); geçersiz değer hiçbirini göstermez', [...TIERS, null].every((k) => reaches(k, '') && !reaches(k, 'XYZ')));

// tek görevin kanıtı
const f = (orb, o = {}) => tierOfFlight({ ok: 'S', orb, ...o });
check('GTO, STO, GEO → GEO; MEO, MTO, MOL, HEO → MEO; LEO, SSO, ISS, LSS → LEO', ['GTO', 'STO', 'GEO'].every((o) => f(o) === 'GEO') && ['MEO', 'MTO', 'MOL', 'HEO'].every((o) => f(o) === 'MEO') && ['LEO', 'SSO', 'ISS', 'LSS'].every((o) => f(o) === 'LEO'));
check('derin uzay uçuşu tek başına LEO\'dan yükseğini kanıtlamaz', f('DSO') === 'LEO' && f('EEO') === 'LEO');
check('başarısız, kısmi ve kalkmamış görev, alt yörünge ve bilinmeyen sınıf kanıt değildir', ['F', 'P', 'N'].every((ok) => f('GTO', { ok }) === null) && f('SUB') === null && f(null) === null);
const siniflar = new Set(MISSIONS.filter((m) => m.lvs && m.ok === 'S').map((m) => m.orb));
check('kütüphanedeki roketlerin uçtuğu her sınıf eşlemede', [...siniflar].every((o) => f(o)), [...siniflar].filter((o) => !f(o)).join());

// kanıtsız roket (elle kurulmuş): yayımlanmış yük yok, tek uçuşu başarısız
const bos = { slug: 'x', spec: { leo: null, gto: null, tli: null } }, ucus = (ok, orb) => [{ lvs: 'x', ok, orb, id: 'x-1', d: '2026-01-01' }];
check('kanıtsız roketin düzeyi yok; başka roketin uçuşu ona sayılmaz', reachOf(bos, []) === null && reachOf(bos, ucus('F', 'GTO')) === null && reachOf(bos, [{ ...ucus('S', 'GTO')[0], lvs: 'y' }]) === null && reachOf(bos, ucus('S', 'LEO')).tier === 'LEO');
const kanit = (v) => v.spec.leo || v.spec.gto || v.spec.tli || MISSIONS.some((m) => m.lvs === v.slug && m.ok === 'S');
const uyumsuz = ROCKETS.filter((v, i) => !kanit(v) !== !rows[i].orb).map((v) => v.slug);
check('veride: düzey ancak ve ancak kanıt varsa', !uyumsuz.length, uyumsuz.join());

// bilinen roketler: düzey ve dayanak
const bilinen = { falcon9: ['GEO', 'gto'], slsblock1: ['GEO', 'tli'], soyuzsta: ['GEO', null], h322s: ['GEO', null], vulcancentaurvc4s: ['GEO', null], soyuz21a: ['MEO', null], soyuz21b: ['MEO', null], changzheng3byz1: ['MEO', null], vegac: ['MEO', null], epsilon: ['MEO', null], electron: ['LEO', 'leo'], changzheng2cyz1s: ['LEO', 'leo'], kairos: ['LEO', 'leo'] };
const yanlis = Object.entries(bilinen).filter(([s, [k, p]]) => reach(s)?.tier !== k || reach(s).pay !== p).map(([s]) => `${s} ${JSON.stringify([reach(s)?.tier, reach(s)?.pay])}`);
check('bilinen roketler beklenen düzeyde ve dayanakta', !yanlis.length, yanlis.join('; '));
check('sayılar görev kaydından: Falcon 9 GTO+STO+GEO, Soyuz-2-1B MEO+Molniya; Kairos hiç başaramadı', reach('falcon9').n === flights('falcon9', 'GTO', 'STO', 'GEO') && reach('soyuz21b').n === flights('soyuz21b', 'MEO', 'MOL') && reach('kairos').n === 0 && reach('kairos').last === null);
check('Electron: tek DSO uçuşu (CAPSTONE) var, GTO yükü ve uçuşu yok', flights('electron', 'DSO') === 1 && !flights('electron', 'GTO', 'STO', 'GEO', 'MEO', 'MTO') && !rocketBySlug('electron').spec.gto);
// düzeyi yalnız GTO uçuşuna dayanan roketin kaydı GTO'ya benzemeli: yeni veride Arase gibi bir uçuş burada yakalanır (ha 2000–34 000 km: aktarma
// GEO'ya varmıyor; eğim > 85°: GCAT tanımına göre GTO değil)
const supheli = ROCKETS.filter((v) => { const r = reachOf(v, MISSIONS); return r?.tier === 'GEO' && !r.pay && MISSIONS.filter((m) => m.lvs === v.slug && tierOfFlight(m) === 'GEO').every((m) => (m.ha > 2000 && m.ha < 34000) || m.i > 85); }).map((v) => v.slug);
check('yalnız uçuşa dayanan GEO düzeyi gerçek GTO uçuşundan', !supheli.length, supheli.join());

// süzgeç sayıları: kayıt alanı üzerinden, kuraldan bağımsız sayım
const n = (k) => rows.filter((r) => r.orb === k).length, say = (w) => rows.filter((r) => reaches(r.orb, w)).length;
check('süzgeç sayıları: GEO; MEO+GEO; üçü; tümü', say('GEO') === n('GEO') && say('MEO') === n('MEO') + n('GEO') && say('LEO') === rows.length - n(null) && say('') === ROCKETS.length && n('GEO') > 40 && n('MEO') > 0, TIERS.map((k) => `${k} ${n(k)}`).join());
check('metin iki dilde; not GEO\'nun aktarma yörüngesi demek olduğunu söyler', STR.every((o) => TIERS.every((k) => o.tier[k].includes(`(${k})`)) && ['leo', 'gto', 'tli'].every((k) => o.pay[k])) && /transfer orbit/.test(STR[0].note) && /aktarma yörünge/.test(STR[1].note));
check('dizin ve roket sayfası kuralı kullanıyor; görev verisi istemciye gitmez', /reaches\(v\.orb, st\.orbit\)/.test(src('components/RocketBrowser.jsx')) && !/gorevler/.test(src('components/RocketBrowser.jsx')) && /<RocketReach /.test(src('app/[lang]/rockets/[slug]/page.jsx')));
console.log(`düzeyler: ${TIERS.map((k) => `${k} ${n(k)}`).join(', ')}, yok ${n(null)}`);
if (bad) { console.error(`${bad} hata`); process.exit(1); }
