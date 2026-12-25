// görev kayıtlarının denetimi (düz Node): node site/test/test_gorev.mjs
// lib/gorevKural.js kuralları ve data/gorevler.json, gorevler-ozel.json, ceviri-tr.json, missions.json tutarlılığı.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { outcomeOf, cleanName, atmospheric, flightTime, fixDesc, reachedOrbit, KIND_OF } from '../lib/gorevKural.js';
import { PROGRAMS, programOf } from '../lib/programs.js';

const rd = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
let bad = 0;
const check = (ad, ok, not = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${ad}${ok || !not ? '' : ` — ${not}`}`); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const G = rd('gorevler.json').missions, by = new Map(G.map((m) => [m.id, m])), T = rd('ceviri-tr.json').items, OZ = rd('gorevler-ozel.json').missions;

check('sonuç kodu: S, F, kısmi (yüzdeli), rampada patlama ve iptal', eq(outcomeOf('OS'), { ok: 'S' }) && eq(outcomeOf('OF'), { ok: 'F' }) && eq(outcomeOf('OS75'), { ok: 'P' }) && eq(outcomeOf('DF40'), { ok: 'F' })
  && eq(outcomeOf('OE'), { ok: 'F', nl: 'E' }) && eq(outcomeOf('OA'), { ok: 'F', nl: 'A' }));
check('ad temizliği', cleanName('Luna-5    [8K78/E6?]') === 'Luna-5' && cleanName('-           [NOSS4]') === null && cleanName('NNS O-6  (N-5)') === 'NNS O-6 (N-5)' && cleanName('Apollo 11') === 'Apollo 11');
check('atmosfer içi SpaceShipTwo denemesi: GF01 evet; VP-03, VF-03, Galactic 01, NS-16 hayır', atmospheric({ lv: 'SpaceShipTwo', name: 'VSS Enterprise GF01' }) && atmospheric({ lv: 'SpaceShipTwo', name: 'VSS Unity VF-02' })
  && ['VSS Unity VP-03', 'VSS Unity VF-03', 'Galactic 01'].every((name) => !atmospheric({ lv: 'SpaceShipTwo', name })) && !atmospheric({ lv: 'New Shepard', name: 'NS-16' }));
check('uçuş süresi: Apollo 17 düzeltilir, süren uçuşa süre yazılmaz', flightTime({ tag: '1972-096', d: '1972-12-07', t: '05:33', end: 'x' }).dur === 1086719 && eq(flightTime({ tag: 'x', d: '2026-01-01', t: '00:00', dur: 5 }), {})
  && eq(flightTime({ tag: 'x', d: '2026-01-01', t: '00:00', dur: 5, end: '2026-01-01T00:00:05Z' }), { dur: 5, end: '2026-01-01T00:00:05Z' }));
check('açıklama düzeltmesi yalnız kendi görevinde', fixDesc('1989-021', 'the TDRS-D 10 satellite.') === 'the TDRS-D communications satellite.' && fixDesc('x', 'the 10 satellites') === 'the 10 satellites');
check('yörüngeye ulaşma', reachedOrbit({ tag: '1969-059', ok: 'S' }) && !reachedOrbit({ tag: '1958-F15', ok: 'F' }) && !reachedOrbit({ tag: '1966-U06', ok: 'S', hp: -2331 }) && !reachedOrbit({ sub: 1, tag: null }) && !reachedOrbit({ tag: '2016-E01', nl: 'E' }));

const crew = G.filter((m) => m.crew && !m.sub);
check('insanlı uçuş süresi dönüş anıyla tutarlı (±2 dk) ve 0–440 gün arasında', crew.every((m) => !m.dur || (Math.abs((Date.parse(m.end) - Date.parse(`${m.d}T${m.t || '00:00'}Z`)) / 1000 - m.dur) <= 120 && m.dur > 0 && m.dur < 440 * 86400)),
  crew.filter((m) => m.dur && Math.abs((Date.parse(m.end) - Date.parse(`${m.d}T${m.t || '00:00'}Z`)) / 1000 - m.dur) > 120).map((m) => `${m.n} ${m.dur} ${m.end}`).join('; '));
check('yükseklikler: yakın nokta uzak noktadan yüksek değil, uzak nokta eksi değil', G.every((m) => (m.hp == null || m.ha == null || m.hp <= m.ha) && !(m.ha < 0)), G.filter((m) => m.hp > m.ha || m.ha < 0).map((m) => m.id).join());
check('adlarda köşeli ayraç, çift boşluk yok', G.every((m) => m.n && !/\[|\s{2}|^-/.test(m.n)));
check('tür düzeltmeleri veride', [...KIND_OF].every(([tag, k]) => G.some((m) => m.tag === tag && m.kind === k)), [...KIND_OF].filter(([tag, k]) => !G.some((m) => m.tag === tag && m.kind === k)).join('; '));
const say = (s) => G.filter((m) => !m.nl && (programOf(m) || {}).slug === s).length;
check('program sayıları: Apollo 15, Gemini 11 (kalkmayan Gemini 6 ve yörüngeye çıkmayan Gemini 2 hariç), Mekik 135, Mars programında 2M sondaları', say('apollo') === 15 && say('gemini') === 11 && say('shuttle') === 135 && (programOf(by.get('1969-f06')) || {}).slug === 'mars-soviet'
  && (programOf(by.get('1963-001')) || {}).slug === 'luna', [say('apollo'), say('gemini'), say('shuttle')].join());
check('her görev en çok bir programda (STS-34 dışında kural örtüşmez)', PROGRAMS.length > 0 && G.every((m) => m.id === '1989-084' || PROGRAMS.filter((p) => programOf(m) === p).length <= 1));
check('öne çıkan olaylar tarih sıralı ve gelecekte değil', Object.values(OZ).every((o) => o.e.every((e, i) => (!i || o.e[i - 1][0] <= e[0]) && e[0] <= new Date().toISOString().slice(0, 10))));
// kaynak (LL2) açıklamayı değiştirince çeviri eskir: sayfa eskisini göstermez, özgün metin kalır (lib/ceviri.js). Haftalık veri bunu yapabilir; hata, çoğunun eskimesidir
{
  const kural = fs.readFileSync(new URL('../lib/ceviri.js', import.meta.url), 'utf8'), sha = (x) => crypto.createHash('sha1').update(x).digest('hex').slice(0, 12), cev = G.filter((m) => m.desc && T[`ms:${m.id}`]), eskiler = cev.filter((m) => T[`ms:${m.id}`].h !== sha(m.desc));
  check(`Türkçe açıklamalar özgün metnin güncel özetiyle (en az %95'i; eskiyen ${eskiler.length} / ${cev.length}); eskiyen çeviri sayfada gösterilmez`, cev.length > 0 && eskiler.length <= cev.length * 0.05
    && /return x && x\.h === sha\(src\) \? x\.tr : null;/.test(kural), eskiler.slice(0, 8).map((m) => m.id).join());
}
check('açıklamalarda "10 satellites" bozulması yok', G.every((m) => !m.desc || !/\b(a|deployed|TDRS-D|defence|Advanced|commercial|of|3|three|two) 10 (satellite|Technology)/.test(m.desc)) && !Object.entries(T).some(([k, x]) => /^ms:/.test(k) && /\b1[06] uydu/.test(x.tr)));
if (bad) { console.error(`${bad} denetim başarısız`); process.exit(1); }
