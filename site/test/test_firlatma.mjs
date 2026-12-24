// fırlatmalar modülünün saf kuralları (ağ yok): node site/test/test_firlatma.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { statusOf, isDone, isHeld, nextLaunch, getUpcoming, LL2_UPCOMING } from '../lib/launches.js';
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
console.log('TAMAM fırlatmalar: durum, sıradaki, kaynak yanıtı, yörünge grubu, üs toplamları');
