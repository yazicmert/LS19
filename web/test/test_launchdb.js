// Fırlatma veritabanı (data/launchdb.json, tools/firlatma_db.mjs; GCAT — J. McDowell, CC-BY-4.0) ve sorguları (js/launchdb.js):
// bütünlük (sütun uzunlukları, dizinler), bilinen fırlatmalar (Sputnik 1, Vanguard TV3 başarısızlığı, Apollo 11, Starlink 15-18), arama/süzgeç, yıllık sayılar.
import fs from 'fs';
import { row, size, success, filterIdx, perYear, yearSummary, tagIndex, countryOf, countryName, yearOf, COUNTRY, veriBoslugu } from '../js/launchdb.js';

let fail = 0;
const ok = (c, m) => { if (!c) { fail++; console.log('HATA', m); } else console.log('tamam', m); };
const db = JSON.parse(fs.readFileSync(new URL('../data/launchdb.json', import.meta.url), 'utf8'));
const n = size(db);

ok(db.meta.lisans === 'CC-BY-4.0' && /McDowell/.test(db.meta.kaynak) && /planet4589/.test(db.meta.url) && db.meta.n === n, 'kaynak ve lisans (CC-BY-4.0, atıf) üst bilgide');
ok(n > 7000 && Object.values(db.c).every((a) => a.length === n), `${n} fırlatma; tüm sütunlar aynı uzunlukta`);
ok(db.c.lv.every((k) => db.lv[k] !== undefined) && db.c.site.every((k) => Array.isArray(db.site[k])) && db.c.ag.every((k) => Array.isArray(db.ag[k])), 'roket, yer ve kuruluş dizinleri geçerli');
ok(db.c.t.every((t, i) => !i || db.c.t[i - 1] <= t), 'zaman sırasında');
ok(db.c.r.every((r) => r === 'S' || r === 'F'), 'sonuç S ya da F');

const T = tagIndex(db);
const sp = row(db, T.get('1957 ALP'));
ok(sp.gorev === 'PS-1' && sp.t === Date.UTC(1957, 9, 4, 19, 28, 34) && sp.ulke === 'SU' && success(db, sp.i) && /Baykonur/.test(sp.yer), 'Sputnik 1: 4 Ekim 1957 19:28:34 UTC, SSCB, Baykonur, başarılı');
ok(row(db, 0).tag === '1957 ALP', 'ilk kayıt Sputnik 1');
const vg = filterIdx(db, { q: 'vanguard', yil: 1957 }).map((i) => row(db, i));
ok(vg.length === 1 && vg[0].sonuc === 'F' && vg[0].ulke === 'US', 'Vanguard TV3 (Aralık 1957): ABD, başarısız');
const ap = filterIdx(db, { q: 'apollo 11' }).map((i) => row(db, i));
ok(ap.some((r) => r.tag === '1969-059' && r.gorev === 'Apollo 11' && r.yuk === 'Apollo CM-107' && r.roket === 'Saturn V' && r.ucus === 'SA-506' && r.yorunge === 'DSO'), 'Apollo 11: 1969-059, Saturn V SA-506, derin uzay; yük adı ayrı');
ok(row(db, filterIdx(db, { q: 'apollo 11' })[0]).gorev === 'Apollo 11', 'aramada ifadenin bütün geçtiği kayıt önde ("apollo 11" -> Apollo 11, CM-111 değil)');
const sl = row(db, T.get('2026-246'));
ok(sl.roket === 'Falcon 9' && sl.gorev === 'Starlink Group 15-18' && sl.yuk === 'Starlink-429' && sl.ucus === 'B1093.18 F701' && sl.ulke === 'US' && sl.kg > 10000, `2026-246: Falcon 9, Starlink 15-18, itici ${sl.ucus}, ${sl.kg} kg`);

// arama: Türkçe büyük/küçük ve aksan duyarsız, sözcüklerin hepsi geçmeli
const a = filterIdx(db, { q: 'FALCON starlink', yil: 2026 });
ok(a.length > 50 && a.every((i) => db.lv[db.c.lv[i]] === 'Falcon 9' && yearOf(db, i) === 2026) && a[0] > a[a.length - 1], `2026 Falcon 9 Starlink: ${a.length} (yeniden eskiye)`);
ok(filterIdx(db, { q: 'cin', yil: 2025 }).length === filterIdx(db, { ulke: 'CN', yil: 2025 }).length, 'ülke adıyla arama ("cin" = Çin)');
const f = filterIdx(db, { sonuc: 'F', yil: 2025 }), s = filterIdx(db, { sonuc: 'S', yil: 2025 });
ok(f.length > 0 && f.length + s.length === filterIdx(db, { yil: 2025 }).length, `2025: ${s.length} başarılı + ${f.length} başarısız`);

// veritabanı ile canlı liste (LL2 son 20) arasındaki boşluk
{ const g = 86400e3, son = db.c.t[n - 1] * 1000, m = /^(\d{4})-(\d{3})/.exec(db.c.tag[n - 1]), L = (gun, no) => ({ net: son + gun * g, cospar: no ? `${m[1]}-${String(+m[2] + no).padStart(3, '0')}` : null });
  ok(veriBoslugu(db, [L(40, 40), L(30, 27)])?.to === son + 30 * g && !veriBoslugu(db, [L(5, 2), L(4, 1)]) && veriBoslugu(db, [L(10)]) && !veriBoslugu(db, [L(2)]) && !veriBoslugu(db, [L(3, 1), L(-2)]) && !veriBoslugu(db, []) && !veriBoslugu(db, null),
    'boşluk: COSPAR numarası atlıyorsa ya da numarasız 3 günü aşıyorsa bildirilir; örtüşen ya da ardışık listede yok'); }

// yıllar ve özet
const py = perYear(db), k2025 = py.yillar.indexOf(2025);
ok(py.yillar[0] === 1957 && py.toplam.reduce((x, y) => x + y, 0) === n && py.toplam[k2025] === filterIdx(db, { yil: 2025 }).length, 'yıllık sayılar toplamı tutar');
ok(py.toplam[k2025] > py.toplam[py.yillar.indexOf(2015)], '2025 fırlatma sayısı 2015\'ten fazla');
const ys = yearSummary(db, 2025);
ok(ys.n === py.toplam[k2025] && ys.basarili + ys.basarisiz === ys.n && ys.roket[0][0] === 'Falcon 9' && ys.ulke[0][0] === 'US' && ys.oran > 0.9, `2025: ${ys.n} fırlatma, başarı %${(ys.oran * 100).toFixed(1)}, en çok ${ys.roket[0][0]} (${ys.roket[0][1]})`);
const codes = new Set(Array.from({ length: n }, (_, i) => countryOf(db, i)));
ok([...codes].filter((c) => c && !COUNTRY[c]).length === 0, 'her ülke kodunun adı var');
ok(countryName('CN') === 'Çin' && countryName('XX') === 'XX', 'ülke adları');

{
  const check = (m, c) => ok(c, m), { canliUyar } = await import('../js/launchdb.js'), l = { roket: 'Falcon 9', gorev: 'ISS CRS-40', yer: 'Cape Canaveral', saglayici: 'SpaceX', durum: 'basarisiz', net: Date.parse('2026-12-20T00:00:00Z') };
  check('canlı kayıt sonuç süzgeci: başarısız fırlatma yalnız "Başarısız"da', !canliUyar(l, { sonuc: 'S' }) && canliUyar(l, { sonuc: 'F' }) && canliUyar({ ...l, durum: 'kismi' }, { sonuc: 'F' }) && canliUyar({ ...l, durum: 'basarili' }, { sonuc: 'S' }) && !canliUyar({ ...l, durum: 'ucusta' }, { sonuc: 'S' }));
  check('canlı kayıtta küçük harfli arama ve yıl/ülke', canliUyar(l, { q: 'iss falcon' }) && !canliUyar(l, { q: 'soyuz' }) && canliUyar(l, { yil: 2026 }) && !canliUyar(l, { yil: 2025 }) && !canliUyar(l, { ulke: 'US' }));
}
{
  const { yeniler, veriGunu } = await import('../js/launchdb.js');
  // İstatistik satırındaki sayı, dokununca açılan listenin sayısıdır (her yıl, her satır)
  let satir = 0, fark = 0;
  for (const y of py.yillar) { const s = yearSummary(db, y);
    for (const [ad, L] of Object.entries({ roket: s.roket, yer: s.yer, ulke: s.ulke, amac: s.amac })) for (const [k, c] of L) { satir++; if (filterIdx(db, { yil: y, [ad]: k }).length !== c) fark++; } }
  ok(fark === 0, `istatistik satırı = açılan liste: ${satir} satır, ${fark} fark`);
  // McDowell'in yıllık raporları (Space Activities in 2023/2024/2025, Tablo 1a): ülkelere göre. Raporda sayılan 3 yarı yörüngesel Starship (2023-F05, F11, 2024-U01) GCAT'te bugün N kodlu
  const say = (y, u) => filterIdx(db, { yil: y, ulke: u }).length, B = [[2023, 'US', 107], [2023, 'CN', 67], [2023, 'RU', 19], [2023, 'NZ', 7], [2024, 'US', 144], [2024, 'CN', 68], [2024, 'RU', 17], [2024, 'NZ', 13], [2024, 'J', 7], [2025, 'US', 181], [2025, 'CN', 92], [2025, 'RU', 17], [2025, 'NZ', 17]];
  ok(B.every(([y, u, c]) => say(y, u) === c) && py.toplam[k2025] === 329, 'ülke sayıları McDowell raporlarıyla aynı (2025 toplam 329)');
  const T0 = Date.UTC(2026, 10, 2), mini = { c: { tag: ['2026-245', '2026-F05', '2026-246'], t: [T0 / 1000 - 9e4, T0 / 1000 - 8e4, T0 / 1000] }, meta: { veri: '2026 Nov  6' } };
  const G = (cospar, net) => ({ cospar, net });
  const y = yeniler(mini, [G('2026-248', T0 + 9e7), G(null, T0 + 8e7), G('2026-246', T0 + 480e3), G(null, T0 - 9e6)]);
  ok(y.length === 2 && y[0].cospar === '2026-248' && y[1].cospar === null, 'canlı kayıt COSPAR ile eşlenir: saati 8 dk farklı aynı fırlatma iki kez görünmez');
  ok(veriGunu(mini) === Date.UTC(2026, 10, 6) && veriGunu({ meta: {} }) === null && veriGunu(db) > Date.UTC(2026, 0, 1), 'verinin alındığı gün');
}
{
  const { ilkYorunge, aracDahil, cosparMi, kesinKod, row, tagIndex } = await import('../js/launchdb.js'), { eksenAdimi } = await import('../js/launchpanel.js');
  const T = tagIndex(db), R = (tag) => row(db, T.get(tag)), yo = Array.from({ length: n }, (_, i) => row(db, i));
  ok(yo.every((r) => { const o = ilkYorunge(r); return !o || (o.perije >= 80 && o.apoje >= o.perije); }) && yo.filter((r) => r.perije != null && !ilkYorunge(r)).length > 100, 'imkânsız yörünge gösterilmez (negatif perije/apoje, ters sıra)');
  ok(ilkYorunge(R('1969-059')).apoje === 192 && R('1969-059').yorunge === 'DSO' && ['2023-053', '2022-024', '2024-001'].every((x) => ilkYorunge(R(x)) === null), 'Apollo 11 park yörüngesi 188 × 192; JUICE, Noor 2 ve XPoSat satırında yörünge yazılmaz');
  ok(aracDahil('Space Shuttle') && aracDahil('Starship V3') && aracDahil('Energiya/Buran') && !aracDahil('Energiya') && !aracDahil('Falcon 9'), 'yük kütlesine araç dahil olan roketler');
  ok(cosparMi('2026-246') && cosparMi('1961 MU') && cosparMi('1962 A ALP') && cosparMi('1998-067A') && !cosparMi('2025-F05') && !cosparMi('2025-U02'), 'COSPAR kodu ile GCAT\'in kendi kodu ayrılır');
  const tk = { 0: 0, 1: 0, 2: 0 }; for (const r of yo) tk[r.zamanK]++;
  ok(tk[1] === 76 && tk[2] === 16 && R('2019-F02').zamanK === 2 && R('2026-246').zamanK === 0, `zaman kesinliği: ${tk[1]} saat belirsiz, ${tk[2]} yalnız gün`);
  ok(yo.every((r) => r.gorev !== '?'), 'adsız fırlatmada ilk yükün adı');
  const ilk = (q) => { const L = filterIdx(db, { q }); return L.length ? db.c.tag[L[0]] : null; };
  const U = { 'vostok 1': '1961 MU', 'Luna 9': '1966-006', 'sputnik 1': '1957 ALP', 'explorer 1': '1958 ALP', 'salyut 1': '1971-032', 'venera 7': '1970-060', 'kosmos 954': '1977-090', 'apollo 11': '1969-059', hubble: '1990-037', '2019-F02': '2019-F02', '1961 MU': '1961 MU', 'james webb': '2021-130' };
  ok(Object.entries(U).every(([q, tag]) => ilk(q) === tag), 'ünlü görev adıyla aranınca en önde: ' + Object.entries(U).filter(([q, tag]) => ilk(q) !== tag).map(([q]) => q + ' → ' + ilk(q)).join(', '));
  const cz = ['Long March 5', 'chang zheng 5', 'CZ-5', 'cz 5'].map((q) => filterIdx(db, { q }));
  ok(cz[0].length > 10 && cz.every((L) => L.slice(0, 15).every((i) => db.lv[db.c.lv[i]].startsWith('Chang Zheng 5'))), `Long March 5 = Chang Zheng 5 = CZ-5 (${cz[0].length} kayıt)`);
  const mini = { c: { tag: ['2026-291', '2026-292'], t: [1000, 90000] } };
  ok(kesinKod(mini, { cospar: '2026-291', net: 90100e3 }) === '2026-292' && kesinKod(mini, { cospar: '2026-300', net: 2e8 }) === '2026-300' && kesinKod(null, { cospar: 'x' }) === 'x', 'LL2 geçici numarası veritabanındaki kesin numaraya çevrilir');
  ok([329, 97, 141, 12, 401, 1500].every((m) => { const { step, top } = eksenAdimi(m); return top >= m && top % step === 0; }) && eksenAdimi(329).top === 360, 'grafik ekseni tepeye yakın biter (329 → 360)');
}
console.log(fail ? `\n${fail} HATA` : '\nTAMAM');
process.exit(fail ? 1 : 0);
