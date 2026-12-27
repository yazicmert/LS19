// fırlatmalar modülünün saf kuralları (ağ yok): node site/test/test_firlatma.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { statusOf, isDone, isHeld, nextLaunch, getUpcoming, LL2_UPCOMING } from '../lib/launches.js';
import { missionName, missionTitle, doubtText, launchTitle, known } from '../lib/gorevAdi.js';
import { windowRows, isLifted } from '../lib/launchTimes.js';
import { mapLaunchDetail } from '../lib/launch-detail.js';
import { mapLaunch, netPrecision, precisionOf } from '../lib/launches.js';
import { t, netLabel, ll2tr } from '../lib/i18n.js';
import { groupKey } from '../lib/orbit-shapes.js';

const now = Date.parse('2026-12-24T18:00:00Z'), at = (h) => new Date(now + h * 3600e3).toISOString();
const st = (id, abbrev) => statusOf({ id, abbrev, name: abbrev }), row = (id, h, s, kind = 'exact') => ({ id, net: at(h), status: s, precision: { kind } });

// durum: yük bırakıldı ve kısmi başarısızlık sonuçlanmıştır; bilinmeyen durum sonuç (başarı) sayılmaz; Hold ayrı
for (const [id, a] of [[3, 'Success'], [4, 'Failure'], [7, 'Partial Failure'], [9, 'Deployed']]) assert.ok(isDone(st(id, a)), a);
for (const s of [st(1, 'Go'), st(2, 'TBD'), st(6, 'In Flight'), st(8, 'TBC'), st(5, 'Hold'), statusOf(null), statusOf({ id: 99, abbrev: 'New', name: 'New' })]) assert.ok(!isDone(s), JSON.stringify(s));
assert.ok(isHeld(st(5, 'Hold')) && !isHeld(st(1, 'Go')));

// sıradaki: geçmiş, sonuçlanmış ve yalnız ayı bilinen kayıtlar atlanır
const list = [row('gecmis', -5, st(1, 'Go')), row('kismi', 1, st(7, 'Partial Failure')), row('ay', 2, st(2, 'TBD'), 'month'), row('sira', 3, st(1, 'Go'), 'hour')];
assert.equal(nextLaunch(list, now).id, 'sira');
assert.equal(nextLaunch(list.slice(0, 3), now), null);

// kaynak yanıtı: tek istek; boş liste, 429 ve bozuk biçim "veri yok" (derlemede) ya da hata (yayında: eski sayfa kalır)
const rec = { id: 'x', name: 'A | B', net: at(3), status: { id: 1, abbrev: 'Go', name: 'Go' } }, date = 'Thu, 24 Dec 2026 17:30:00 GMT';
let n = 0;
const reply = (body, status = 200) => async (u) => { n++; assert.equal(u, LL2_UPCOMING); return new Response(JSON.stringify(body), { status, headers: { date } }); };
const ok = await getUpcoming({ fetchImpl: reply({ results: [rec, null, { id: 'y' }] }), atBuild: true });
assert.ok(ok.ok && ok.launches.length === 1 && n === 1); assert.equal(ok.fetched, '2026-12-24T17:30:00.000Z');
const warn = console.warn; console.warn = () => {};
for (const f of [reply({ results: [] }), reply({}, 429), reply({ detail: 'x' })]) {
  assert.equal((await getUpcoming({ fetchImpl: f, atBuild: true })).ok, false);
  await assert.rejects(getUpcoming({ fetchImpl: f, atBuild: false }));
}
console.warn = warn;

// yörünge grubu: belirtilmiş ama gruplanmamış yörünge "belirtilmemiş" sayılmaz
assert.equal(groupKey(null), 'other'); assert.equal(groupKey('Sub'), 'misc'); assert.notEqual(groupKey('LEO'), 'misc');

// üs verisi: toplamlar listeyle tutar; rampadan kalkmayanlar (E, A) toplamda değil; rampa kodu üs içinde tekil
const { sites } = JSON.parse(fs.readFileSync(new URL('../data/sites.json', import.meta.url), 'utf8')), sum = (a) => a.reduce((x, y) => x + y, 0);
for (const s of sites) {
  assert.equal(s.launches.length, s.stats.total, s.slug); assert.equal(sum(Object.values(s.byYear)), s.stats.total, s.slug); assert.equal(sum(s.rockets.map((r) => r.n)), s.stats.total, s.slug);
  assert.ok(sum(s.pads.map((p) => p.n)) <= s.stats.total, s.slug); assert.equal(new Set(s.pads.map((p) => p.code)).size, s.pads.length, s.slug);
  assert.ok(!s.launches.some((l) => /^(E|A)$/.test(l.o)), s.slug);
}
const by = (x) => sites.find((s) => s.slug === x);
assert.ok(by('sohae') && by('tonghae') && Math.abs(by('sohae').lon - by('tonghae').lon) > 4);
assert.ok(by('kennedy').aborts.length >= 5);

// görev adı: LL2'nin listelerinde (465 yaklaşan, 100 son fırlatma ve "?" araması, Aralık 2026) görülen bütün işaretli adlar.
// Ad işaretsiz çıkar, etiket kesin olmayan parçayı söyler, kaynağın yazdığı ad saklanır
const EN = t('en').launch, TR = t('tr').launch;
const NAMES = [
  ['Geely Constellation Group 07?', 'Geely Constellation Group 07', 'Group number not confirmed'],
  ['SatNet LEO Group TBD?', 'SatNet LEO Group', 'Group number not given yet'],
  ['OneWeb L?', 'OneWeb', 'Launch number not given yet'],
  ['Kosmos 2626? (EKS 7/Tundra 7)', 'Kosmos 2626 (EKS 7/Tundra 7)', '“Kosmos 2626” not confirmed'],
  ['Kosmos 2622-2625?', 'Kosmos 2622-2625', '“Kosmos 2622-2625” not confirmed'],
  ['Glonass-K1 No. 21 (Kosmos 2621?)', 'Glonass-K1 No. 21 (Kosmos 2621)', '“Kosmos 2621” not confirmed'],
  ['Kosmos 2573 (Bars-M No. 5?)', 'Kosmos 2573 (Bars-M No. 5)', '“Bars-M No. 5” not confirmed'],
  ['Jilin-1 Mofang-01A (?)', 'Jilin-1 Mofang-01A', 'Name not confirmed'],
  ['KT-1 satellite?', 'KT-1 satellite', 'Name not confirmed'],
  ['Yaogan 60 TBD', 'Yaogan 60', 'Part of the name not given yet'],
];
for (const [source, name, label] of NAMES) {
  const m = missionName(source);
  assert.deepEqual([m.payload, m.name, m.source, doubtText(EN, m)], ['partial', name, source, label]);
  assert.ok(doubtText(TR, m) && !/[?]|TBD/.test(m.name + doubtText(TR, m)), source);
}
assert.deepEqual(missionName('Starlink Group 15-21'), { payload: 'known', name: 'Starlink Group 15-21', doubt: null, source: null });
for (const x of ['Unknown Payload', 'TBD', 'TBD?', '?', '(?)', '', null]) assert.deepEqual([missionName(x).payload, missionName(x).name], ['unknown', null], String(x));
for (const x of ['Unknown', 'Unknown Pad', 'Unknown Launch Vehicle', 'N/A', 'TBC']) assert.equal(known(x), null, x);
// liste, kart ve ayrıntı aynı adı verir
const FX = JSON.parse(fs.readFileSync(new URL('../../web/test/fixtures/ll2_ayrinti.json', import.meta.url), 'utf8')).results, sat = FX.find((r) => /TBD\?/.test(r.name));
const a = mapLaunch(sat), b = mapLaunchDetail(sat);
assert.deepEqual([a.mission.name, a.mission.doubt, a.mission.source], [b.mission.name, b.mission.doubt, b.mission.source]);
assert.ok(!/TBD|\?/.test(launchTitle(EN, a)) && missionTitle(TR, missionName(null)) === TR.unknownPayload);
// ad yazılan her yer ortak yardımcıyı ve etiketi kullanır; element satırında ve LL2 tablolarında çıplak "—" kalmaz
const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
for (const f of ['components/LaunchBrowser.jsx', 'components/NextLaunch.jsx', 'app/[lang]/companies/[slug]/page.jsx']) assert.ok(/<Doubt /.test(src(f)) && /(mission|launch)Title\(/.test(src(f)), f);
assert.ok(/<Doubt /.test(src('components/LaunchDetail.jsx')) && /doubtText\(L, d\.mission\)/.test(src('app/[lang]/launches/[id]/page.jsx')));
for (const f of ['components/launchRows.jsx', 'components/launchSections.jsx']) assert.ok(!src(f).includes("'—'"), f);
// bilinmeyen kurum ("Unknown", ülke "??") değer sayılmaz
const none = mapLaunchDetail({ ...sat, launch_service_provider: { name: 'Unknown', country: [{ alpha_2_code: '??', name: 'Unknown' }] }, rocket: { configuration: { name: 'Unknown Launch Vehicle' } } });
assert.ok(none.provider === null && none.vehicle.name === null);

// zaman: saat kesinliğinde kaynağın anı "~" ile; NET pencerenin dışına düşmez; pencere NET'ten darsa kesinlik satırı bunu söyler
const at2 = (hhmm) => `2026-12-27T${hhmm}:00Z`, zaman = (net, start, end, prec = 'Hour', abbrev = 'Go') => {
  const d = { net: at2(net), windowStart: at2(start), windowEnd: at2(end), precision: precisionOf(prec), status: { abbrev }, probability: null };
  return Object.fromEntries(windowRows({ lang: 'en', L: EN, F: EN.f, d, p: { tz: 'Asia/Shanghai' }, exact: true, raw: (x) => x }).filter(Boolean).map((r) => [r[1], r[2]]));
};
const geely = zaman('00:50', '00:41', '01:02');
assert.equal(geely['Planned time'], '27 Dec 2026, ~00:50 UTC'); assert.equal(geely['Time known to'], 'the launch window (21 min)');
assert.equal(geely['Window opens'], '27 Dec 2026, 00:41 UTC'); assert.ok(geely['Local time at the pad'].startsWith('~27 Dec, 08:50'));
const genis = zaman('12:15', '12:15', '15:00');
assert.ok(genis['No earlier than'] && genis['Time known to'] === 'the hour' && genis['Window length'] === '2 h 45 min');
// saat düzeyinde açılış = kapanış = NET: kaynak pencere vermemiştir, "anlık" yazılmaz; dakika düzeyinde anlıktır
const yok = zaman('13:00', '13:00', '13:00');
assert.ok(yok['Launch window'] === EN.notStated && !yok['Window opens'] && !yok['Window length']);
assert.equal(zaman('13:00', '13:00', '13:00', 'Minute')['Window length'], 'instantaneous');
assert.ok(zaman('00:51', '00:41', '01:02', 'Minute', 'Success')['Launch time'] && isLifted({ abbrev: 'In Flight' }) && !isLifted({ abbrev: 'Go' }));
// on yıl ve yarıyıl kesinliği güne ya da yıla çevrilmez; kesinliği yazılmamış TBD tarihi yer tutucudur
assert.equal(netLabel('en', '2029-12-31T00:00:00Z', precisionOf('Decade')), '2020–2029');
assert.equal(netLabel('en', '2027-06-30T00:00:00Z', precisionOf('Year Half 1')), 'H1 2027');
assert.equal(netPrecision({ net_precision: null, status: { abbrev: 'TBD' } }).kind, 'year'); assert.equal(netPrecision({ net_precision: null, status: { abbrev: 'Go' } }).kind, 'exact');
assert.equal(ll2tr('en', 'status', 'TBD', 'To Be Determined'), 'Date not set'); assert.equal(ll2tr('en', 'status', 'Go', 'Go for Launch'), 'Go for Launch');
console.log('TAMAM fırlatmalar: durum, sıradaki, kaynak yanıtı, yörünge grubu, üs toplamları, görev adı ve zaman belirsizliği');
