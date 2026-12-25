// astronot kayıtlarının denetimi (düz Node): node site/test/test_astronot.mjs
// lib/astronotKural.js kuralları ile data/insanli.json, gorevler.json ve ceviri-tr.json tutarlılığı. Beklenen süreler: J. McDowell, insanlı uzay
// uçuşu veritabanı (planet4589.org/space/astro)
import fs from 'node:fs';
import crypto from 'node:crypto';
import { buildCrew, bioText, STATUS_GROUP, EXTRA_FLIGHTS, ALIAS } from '../lib/astronotKural.js';
import { reachedSpace, atmospheric } from '../lib/gorevKural.js';

const rd = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
let bad = 0;
const check = (ad, ok, not = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${ad}${ok || !not ? '' : ` — ${not}`}`); };
const D = rd('insanli.json'), { flights, astronauts: A, rides } = buildCrew(D), by = new Map(A.map((a) => [a.slug, a])), G = rd('gorevler.json').missions, T = rd('ceviri-tr.json').items;
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12), day = (d, h, m, s = 0) => d * 86400 + h * 3600 + m * 60 + s;

check('uzaya çıkma kuralı: Apollo 1, STS-51-L, Soyuz T-10-1, Unity 24 ve GF01 çıkmadı; Soyuz T-10, 18a, MS-10, VP-03 ve STS-51-J çıktı',
  ['Apollo 1 (Failure before launch)', 'STS-51-L', 'Soyuz 7K-ST No.16L (Soyuz T-10a / T-10-1)'].every((name) => flights.some((f) => f.name === name) && !reachedSpace({ name }))
  && ['VSS Unity 24', 'VSS Enterprise GF01'].every((name) => !reachedSpace({ lv: 'SpaceShipTwo', name })) && ['Soyuz T-10', 'STS-51-J', 'Apollo 10', 'Soyuz MS-10', 'VSS Unity VP-03', 'VSS Unity 22'].every((name) => reachedSpace({ lv: 'SpaceShipTwo', name })));
const noFly = ['roger-b-chaffee', 'christa-mcauliffe', 'gregory-jarvis', 'michael-j-smith', 'michael-alsbury', 'peter-siebold', 'laika'];
check('uçuşu uzaya varmayanlar listede ama sayılmaz', noFly.every((s) => by.has(s) && by.get(s).nf === 0 && !by.get(s).first), noFly.filter((s) => !by.has(s) || by.get(s).nf).join());
const nf = { 'gus-grissom': 2, 'ed-white': 1, 'judith-resnik': 1, 'gennadi-strekalov': 5, 'frederick-w-sturckow': 10, 'mark-stucky': 1, 'william-brian-binnie': 1, 'mike-melvill': 2, 'john-young': 6, 'jerry-l-ross': 7 };
check('uçuş sayıları', Object.entries(nf).every(([s, n]) => by.get(s).nf === n), Object.entries(nf).map(([s, n]) => `${s} ${by.get(s).nf}/${n}`).join('; '));
const tis = { 'yuri-gagarin': day(0, 1, 48), 'neil-armstrong': 741538, 'buzz-aldrin': 1043547, 'pete-conrad': 4246679, 'alan-bean': 6018325, 'sergei-krikalev': day(803, 9, 39), 'valeri-polyakov': day(678, 16, 33),
  'francisco-rubio': day(370, 21, 22), 'valentina-tereshkova': day(2, 22, 50) };
check('uzayda geçen süre (yarım saat içinde)', Object.entries(tis).every(([s, v]) => Math.abs(by.get(s).tis - v) < 1800), Object.entries(tis).filter(([s, v]) => Math.abs(by.get(s).tis - v) >= 1800).map(([s, v]) => `${s} ${by.get(s).tis}/${v}`).join('; '));
const sum = (a) => a.flights.map((ll) => rides.get(`${a.slug}|${ll}`)).filter((r) => r.space).reduce((s, r) => s + (r.dur || 0), 0);
check('kişinin toplamı uçuşlarının toplamı; hiçbiri 0 altında, 440 gün üstünde değil', A.every((a) => (a.now || !a.nf || Math.abs((a.tis || 0) - sum(a)) < 2) && a.flights.every((ll) => { const r = rides.get(`${a.slug}|${ll}`); return r.dur == null || (r.dur >= 0 && r.dur < 440 * 86400); })),
  A.filter((a) => !a.now && a.nf && Math.abs((a.tis || 0) - sum(a)) >= 2).map((a) => a.slug).join());
const up = A.filter((a) => a.now);
check('veri alındığında uzaydakiler: en çok 20 kişi, son 450 günde kalkmış, hayatta', up.length <= 20 && up.every((a) => !a.died && Date.parse(D.retrieved) - Date.parse(a.last) < 450 * 86400e3), up.map((a) => a.slug).join());
check('ölüm doğumdan ve son uçuştan sonra; ölmüş kişi "görevde" değil', A.every((a) => !a.died || (a.died > (a.born || '') && a.died >= (a.last || '') && ['deceased', 'lost', 'lostT'].includes(STATUS_GROUP(a.status)))), A.filter((a) => a.died && a.died < (a.last || '')).map((a) => a.slug).join());
check('yer tutucu doğum günü tam tarih olarak kalmadı', A.filter((a) => /-01-01$/.test(a.born || '')).length <= 4 && A.every((a) => !a.born || /^\d{4}(-\d\d(-\d\d)?)?$/.test(a.born)));
check('görevdeyken hastalıktan ya da kazada ölen "uçuşta öldü" sayılmaz', STATUS_GROUP('Died While In Active Service') === 'deceased' && STATUS_GROUP('Lost In Flight') === 'lost' && STATUS_GROUP('Lost In Training') === 'lostT');
check('yalnız uçmamışlar ve ikinci kayıtlar dışarıda: ikinci kaydın aslı var', Object.entries(ALIAS).every(([k, v]) => !by.has(k) && by.has(v)));
check('özgeçmiş sonundaki "doğum günü bilinmiyor" notu atılır, metnin kendisi kalır', bioText('A pilot.\r\n\r\nExact date of birth unknown.') === 'A pilot.' && bioText('Pilot.\n\nDoğum tarihi bilinmiyor.') === 'Pilot.' && bioText('A pilot, born in 1970.') === 'A pilot, born in 1970.');
// görev verisi aynı kuralla üretilmiş mi, sayılar iki sayfada aynı mı (istatistik: görev kaydı olan uçuşlar)
const ms = new Map(G.filter((m) => m.crew).map((m) => [m.ll, m]));
check('SpaceShipOne uçuşları görev verisinde ve çevirisi güncel', EXTRA_FLIGHTS.every((f) => { const m = ms.get(f.ll); return m && m.desc === f.desc && T[`ms:${m.id}`] && T[`ms:${m.id}`].h === sha(f.desc); }));
check('atmosfer içi işareti kuralla aynı', flights.filter((f) => ms.has(f.ll)).every((f) => !!ms.get(f.ll).atm === atmospheric(f)));
check('uzaya çıkan her uçuşun görev kaydı var', flights.filter((f) => reachedSpace(f)).every((f) => ms.has(f.ll)), flights.filter((f) => reachedSpace(f) && !ms.has(f.ll)).map((f) => f.name).join());
{ // kaynak özgeçmişi değiştirince çeviri eskir, sayfa özgün metni gösterir (lib/ceviri.js): hata, çoğunun eskimesidir
  const cev = D.astronauts.filter((a) => a.bio && T[`as:${a.slug}`]), eskiler = cev.filter((a) => T[`as:${a.slug}`].h !== sha(a.bio));
  check(`Türkçe özgeçmişler özgün metnin güncel özetiyle (en az %95'i; eskiyen ${eskiler.length} / ${cev.length})`, cev.length > 0 && eskiler.length <= cev.length * 0.05, eskiler.slice(0, 8).map((a) => a.slug).join());
}
check('Türkçe özgeçmişlerde İngilizce ay adı, "Sefer 26" ve "Sefer\'ye" yok', Object.entries(T).every(([k, x]) => !/^as:/.test(k) || !/\b(January|February|April|June|July|August|September|October|November|December)\b|\bSefer \d|Sefer'(?:y[aeıi]|n[ıi]n|da|te)(?!\p{L})/u.test(x.tr)));
console.log(`${A.filter((a) => a.nf).length} kişi uzaya çıktı`);
if (bad) { console.error(`${bad} denetim başarısız`); process.exit(1); }
