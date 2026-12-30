// lookstar19 sitesi: kaynak hatası ve sınır durumları (ağ sahte, gerçek istek yok) — cd web && node test/test_sitehata.js
//  1) JPL: hata "bulunamadı" sayılmaz, eksik arama işaretlenir, kuyruk sınırlı ve tek sıralı  2) indirme yarıda kesilince söz asılı kalmaz
//  3) Horizons: tablosuz/bozuk yanıt hata, iyi veri ezilmez  4) süzgeçler verideki her değeri tanır, tarih sırası doğru, süre taşmaz
//  5) fırlatma hesabı iki yönde sınırlı; gezegen dönüşü bir kez ters; açık yörünge sonlu  6) sürükleme iptali ve temizlik listesi  7) sayfa bağlantıları
import http from 'node:http';
import { al, oku } from './site_yukle.js';

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const dene = async (name, f) => { try { const [ok, d] = [].concat(await f()); check(name, !!ok, d); } catch (e) { check(name, false, String(e && e.message).slice(0, 140)); } };
const hatali = async (p) => { try { await p; return false; } catch { return true; } };
const yanit = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => (typeof body === 'string' ? JSON.parse(body) : body) });
const uyku = (ms) => new Promise((r) => setTimeout(r, ms));

// 1) JPL
let kur = () => yanit(200, {}); const giden = []; let ayni = 0, enCok = 0;
globalThis.fetch = async (u) => { giden.push(String(u)); enCok = Math.max(enCok, ++ayni); try { await uyku(1); return await kur(String(u)); } finally { ayni--; } };
const SL = await al('lib/sbdb-live.js'), YOK = { message: 'specified object was not found', code: '200' };
const bul = async (q) => { const r = await SL.liveFind(q); return Array.isArray(r) ? { rows: r } : r; };
await dene('JPL yanıt vermezse arama hata verir (boş liste bir gün saklanmasın)', async () => {
  kur = () => { throw new Error('zaman aşımı'); }; const a = await hatali(SL.liveFind('apophis')); kur = () => yanit(503, {}); return a && await hatali(SL.liveFind('bennu'));
});
await dene('JPL 429 ve 403 "bulunamadı" sayılmaz: cisim sayfası 404 yerine hata verir', async () => {
  const r = []; for (const s of [429, 403, 400]) { kur = () => yanit(s, { message: 'Too many requests' }); r.push(await hatali(SL.liveAsteroid(`2024 YR${s % 10}`))); } return r.every(Boolean);
});
await dene('JPL bakım sayfası (JSON değil) hatadır', async () => { kur = () => yanit(200, '<html>'); return hatali(SL.liveAsteroid('99942')); });
await dene('gerçek "bulunamadı": cisim null, arama boş ve eksiksiz', async () => { kur = () => yanit(200, YOK); const f = await bul('zzzq'); return (await SL.liveAsteroid('zz9')) === null && f.rows.length === 0 && f.partial === false; });
await dene('çok eşleşme (300 + liste) ve tek eşleşme okunur; sorgulardan biri başarısızsa partial', async () => {
  const L = { list: [{ pdes: '433', name: '433 Eros' }, { pdes: '4330', name: '4330 Vivaldi' }] };
  kur = (u) => (u.endsWith('*') || u.endsWith('%2A') ? yanit(300, L) : yanit(200, { object: { des: '433', fullname: '433 Eros', kind: 'an' } })); const a = await bul('433');
  kur = (u) => (u.endsWith('*') || u.endsWith('%2A') ? yanit(300, L) : yanit(503, {})); const b = await bul('0433');
  return [a.rows.map((r) => r.des).join() === '433,4330' && a.partial === false && b.rows.length === 2 && b.partial === true, JSON.stringify([a.partial, b.partial])];
});
check('JPL\'e aynı anda en çok bir istek gider', enCok === 1, `en çok ${enCok}`);
await dene('katalog sayıları: ilk hatada durur, 21 sorguyu birden sıraya koymaz', async () => { giden.length = 0; kur = () => yanit(503, {}); const s = await SL.catalogStats(); return [s.ok === false && giden.length === 1, `${giden.length} istek`]; });
kur = () => { throw new Error('sınamada gerçek ağ yok'); };                // sahte ağ dosyanın sonuna kadar kalır: hiçbir sınama JPL'e gidemez
await dene('kuyruk: dolunca yeni istek hemen hata alır, bekleme süresi dolan gönderilmez, aynı adres tek uçuş', async () => {
  const { serialQueue } = await al('lib/serial.js'), q = serialQueue({ max: 2, waitMs: 40 }), ran = []; let birak;
  const ilk = q('a', () => { ran.push('a'); return new Promise((r) => { birak = r; }); }), ikiz = q('a', () => ran.push('a2'));
  const b = q('b', () => ran.push('b')).then(() => 'ok', () => 'süre'), c = q('c', () => ran.push('c')).then(() => 'ok', () => 'süre'), t = Date.now(), d = await hatali(q('d', () => ran.push('d'))), hemen = Date.now() - t < 20;
  const bc = await Promise.all([b, c]); birak(7); const v = await ilk; const son = await q('a', () => 8);
  return [ilk === ikiz && d && hemen && bc.join() === 'süre,süre' && ran.join() === 'a' && v === 7 && son === 8, ran.join()];
});

// 2) yarıda kesilen indirme
await dene('GP kopyası yarıda kesilirse söz hatayla sonuçlanır; toplam süre sınırı var; sağlam yanıt okunur', async () => {
  const { getText } = await al('lib/launch-objects.js');
  const srv = http.createServer((q, r) => {
    if (q.url === '/kes') { r.writeHead(200, { 'content-length': '1000' }); r.write('[1,2'); setTimeout(() => r.destroy(), 20); } else if (q.url === '/yavas') { r.writeHead(200); r.write('['); } else if (q.url === '/yok') { r.writeHead(404); r.end(); } else r.end('[1]');
  });
  await new Promise((r) => srv.listen(0, r)); const u = `http://127.0.0.1:${srv.address().port}`, o = { get: http.get };
  const sinir = (p) => Promise.race([hatali(p), uyku(3000).then(() => 'asılı')]);
  const r = [await sinir(getText(`${u}/kes`, 2500, o)), await sinir(getText(`${u}/yavas`, 150, o)), await sinir(getText(`${u}/yok`, 1000, o)), await sinir(getText(`${u}/iyi`, 1000, { ...o, max: 2 })), await getText(`${u}/iyi`, 1000, o)];
  srv.closeAllConnections(); srv.close(); return [r.slice(0, 4).every((x) => x === true) && r[4] === '[1]', r.join()];
});

// 3) Horizons
await dene('Horizons: HTTP 500 ve tablosuz metin yeniden denenir, sonunda hata; kapsama iletisi geçer', async () => {
  const H = await al('scripts/horizons.mjs'), ok = '$$SOE\n2451545.0, A.D. 2000, 1, 2, 3,\n$$EOE'; let n = 0;
  const hz = (seq) => { n = 0; return H.horizons({ fetch: async () => seq[Math.min(n++, seq.length - 1)], wait: async () => {} }); };
  const a = await hz([yanit(500, { result: 'x' }), yanit(200, { result: 'maintenance' }), yanit(200, { result: ok })])({}), an = n;
  const b = await hatali(hz([yanit(500, { result: ok })])({})), bn = n, c = await hz([yanit(200, { result: 'No ephemeris for target "X" prior to A.D. 1977' })])({}), d = await hatali(hz([yanit(200, { result: '' })])({}, { table: false }));
  const neden = await hz([yanit(200, { result: `${'*'.repeat(79)}\n Ephemeris\n${'*'.repeat(79)}\n Bu aralık yok` })])({}).catch((e) => e.message);   // iletide yıldızlı çerçeve değil neden
  // reddedilen ayar yeniden denenmez (30 Aralık'ta denemeler işin 30 dakikasını doldurdu); düzlem adında boşluk yok
  const red = await hatali(hz([yanit(200, { result: 'REF_PLANE=BODY EQUATOR\n ^ Too many constants\nwldini(): error loading execution-control file.' })])({})), rn = n, C = await al('scripts/yolcisim.mjs');
  const bosluksuz = !/\s/.test(C.EQUATOR) && !/REF_PLANE: "/.test(oku('scripts/yolyonelim.mjs') + oku('scripts/yolsorgu.mjs')) && C.bodyTable({ bodies: [] }).planeOf('mars') === C.EQUATOR;
  return [a === ok && an === 3 && b && bn === 3 && red && rn === 1 && bosluksuz && /No ephem/.test(c) && d && /Ephemeris Bu aralık yok$/.test(neden), `${an} ${bn}`];
});
await dene('Horizons ayrıştırıcısı: sayılar sonlu olmalı; tablosuz, boş ya da bozuk satır hata', async () => {
  const H = await al('scripts/horizons.mjs'), v = H.vecRows('x $$SOE\n2451545.0, A.D., 1, -2, 3e5,\n$$EOE');
  const bozuk = ['bakım', '$$SOE\n$$EOE', '$$SOE\n2451545.0, A.D., n.a., 2, 3\n$$EOE', '$$SOE\n2451545.0, A.D., 1, 2\n$$EOE'].every((t) => { try { H.vecRows(t); return false; } catch { return true; } });
  return v.length === 1 && v[0].t === Date.UTC(2000, 0, 1, 12) && v[0].z === 3e5 && bozuk;
});
await dene('Güneş yönü: yıllık sorgu alınamasa da yolun aralığı sorulur; aralığın eski örnekleri yenilenir, alınamayan aralıkta eskiler kalır', async () => {
  const O = await al('scripts/yolyonelim.mjs'), G = 86400000, T = Date.UTC(2026, 9, 30), table = { smallOf: () => ({ rot: 2.26 }), CODE: {} }, warn = console.warn; console.warn = () => {};
  const old = { sun: [[Date.UTC(2022, 8, 26), 1, 0, 0], [T + G, 1, 0, 0]] }, windows = [[T, T + 40 * G]];
  // sahte Horizons: STEP_SIZE eşit aralık, uçlar dahil; yıllık sorguyu (72 adım) ve istenirse aralığı reddeder
  const sor = (aralik) => async (_, w) => { const n = +w.STEP_SIZE.slice(1, -1), at = (s) => Date.parse(`${s.slice(1, -1).replace(' ', 'T')}Z`), a = at(w.START_TIME), b = at(w.STOP_TIME); if (n === 72 || !aralik) throw new Error('tablo yok'); return Array.from({ length: n + 1 }, (_, i) => ({ t: a + ((b - a) * i) / n, x: 0, y: 2, z: 0 })); };
  try {
    const yeni = (await O.orientation('sb/x', { hz: null, sunFrom: sor(true), table, windows, old })).sun, eski = (await O.orientation('sb/x', { hz: null, sunFrom: sor(false), table, windows, old })).sun;
    const bos = (await O.orientation('sb/x', { hz: null, sunFrom: sor(false), table, windows, old: null })).sun, ic = yeni.filter((q) => q[0] >= T);
    return [yeni.length === 12 && yeni[0][1] === 1 && ic.length === 11 && ic.every((q, i) => q[2] === 1 && (!i || q[0] - ic[i - 1][0] < 4.01 * G)) && JSON.stringify(eski) === JSON.stringify(old.sun) && bos === null, `${yeni.length} ${eski.length}`];
  } finally { console.warn = warn; }
});
await dene('yollar: önceki dosyaya göre yiten uydu, yönelim, dönme açısı ya da Güneş örneği yazmayı durdurur; bugünkü dosya kendisiyle geçer', async () => {
  const H = await al('scripts/horizons.mjs'), Y = JSON.parse(oku('data/yollar.json')), k = (f) => { const x = structuredClone(Y); f(x); return H.losses(x, Y).length; };
  return H.losses(Y, Y).length === 0 && H.losses(Y, null).length === 0 && k((x) => { x.moons.saturn.pop(); }) === 1 && k((x) => { delete x.bodies.mars; }) === 1 && k((x) => { x.bodies.mars.w = null; }) === 1
    && k((x) => { x.bodies.venus.sun.length = 5; }) === 1 && /losses\(\{ scenes, moons, bodies \}, OLD\)/.test(oku('scripts/yollar.mjs')) && !['yollar', 'yolsorgu', 'yolalma', 'yolyonelim'].some((f) => /indexOf\('\$\$/.test(oku(`scripts/${f}.mjs`)));
});

// 4) süzgeç, sıralama, süre
const G = await al('lib/gorevler.js'), sor = (o) => G.parseMsQuery((k) => o[k]);
await dene('görevler: tarih sırası her sayfada azalan; saati bilinmeyen gün ayın başına düşmez', async () => {
  const d = []; for (let p = 0; ; p++) { const r = G.queryMissions(sor({ page: String(p) })); d.push(...r.rows.map((x) => x.d)); if ((p + 1) * G.MS_PAGE >= r.count) break; }
  const ters = d.filter((x, i) => i && d[i - 1] < x).length; return [d.length === G.MISSIONS.length && ters === 0, `${ters} yerde ters`];
});
await dene('görevler: süzgeç listesindeki her roket seçilebilir ("Delta 4M+(4,2)" dahil)', async () => {
  const kotu = G.missionFacets().lvs.filter(([n, c]) => { const Q = sor({ lv: n }); return Q.lv !== n || G.queryMissions(Q).count !== c; }); return [kotu.length === 0 && sor({ lv: 'yok böyle' }).lv === '', kotu.slice(0, 3).join(' ')];
});
await dene('uydu kataloğu: verideki her işletmeci ve ülke kodu süzgeçte tanınır ("ZLZB?" dahil)', async () => {
  const S = await al('lib/satcat.js'), C = JSON.parse(oku('data/satcat.json')), io = C.cols.indexOf('Owner'), is = C.cols.indexOf('State');
  const own = new Set(C.sats.flatMap((r) => String(r[io] || '').split('/').map((x) => x.trim())).filter((x) => x && x !== '-')), st = new Set(C.sats.map((r) => r[is]).filter((x) => x && x !== '-'));
  const kotu = [...own].filter((v) => S.parseCatQuery((k) => (k === 'owner' ? v : '')).owner !== v).concat([...st].filter((v) => S.parseCatQuery((k) => (k === 'state' ? v : '')).state !== v));
  return [own.size > 100 && kotu.length === 0 && S.parseCatQuery((k) => (k === 'owner' ? '<b>' : '')).owner === '', kotu.slice(0, 5).join(' ')];
});
await dene('süre: dakika ve saat taşmaz (3 599 s = 1 sa, 10 gün − 20 s = 10 gün); en büyük birim gün', async () => {
  const { fmtDur } = await al('lib/duration.js'), r = [fmtDur('tr', 3599), fmtDur('en', 10 * 86400 - 20), fmtDur('tr', 8 * 86400 + 3 * 3600 + 18 * 60), fmtDur('en', 0), fmtDur('en', 365.25 * 86400 + 3600)];
  let tasan = 0; for (let s = 0; s < 4e6; s += 977) if (/\b60 min|\b24 h/.test(fmtDur('en', s, 4))) tasan++;
  return [r.join('|') === '1 sa|10 d|8 gün 3 sa 18 dk|0 min|365 d 7 h' && tasan === 0, r.join('|')];
});
await dene('Mercury programı: iki Redstone uçuşu da listede, metin "katalogda yok" demiyor', async () => {
  const P = await al('lib/programs.js'), m = P.PROGRAMS.find((p) => p.slug === 'mercury'), l = G.MISSIONS.filter((x) => (P.programOf(x) || {}).slug === 'mercury').map((x) => x.id);
  return [['mercury-redstone-3', 'mercury-redstone-4'].every((n) => l.includes(n)) && !/leaves out/.test(m.desc.en) && !/yer almaz/.test(m.desc.tr), `${l.length} uçuş`];
});

// 5) hesap ve çizim
await dene('fırlatma hesabı: eğim [|φ|, 180° − |φ|] dışındaysa ulaşılamaz; Δi ve dönüş katkısı en yakın sınırdan', async () => {
  const L = await al('lib/launchsite.js'), a = L.reach(62.9, 140), b = L.reach(46, 0), c = L.reach(-28.5, 51.6), d = L.reach(28.5, 151.5);
  const ref = 2 * Math.sqrt(398600.4418 / 6778.137) * Math.sin((22.9 / 2) * Math.PI / 180) * 1000;
  return [!a.ok && a.side === 'high' && Math.abs(a.lim - 117.1) < 1e-9 && Math.abs(L.planeChange(a.di) - ref) < 0.1 && !b.ok && b.side === 'low' && Math.abs(L.rotBoost(b.launchInc) - 465.1 * Math.cos(46 * Math.PI / 180)) < 0.5 && c.ok && c.di === 0 && d.ok, `${ref.toFixed(0)} m/s`];
});
await dene('gezegen dönüşü: ε > 90° ters dönüşü bir kez uygular (Venüs, Uranüs); Dünya, Satürn, eğikliği olmayan Plüton aynı', async () => {
  const { spinAxis } = await al('lib/gezegen3b/hesap.js'), D = Math.PI / 180;
  // ekrandaki dönüş: açısal hız vektörünün dikey bileşeni = spin · cos(eksen eğikliği); gerçekte cos ε
  const v = (t, r) => { const a = spinAxis(t, r); return a.spin * Math.cos(a.tilt * D); };
  const kuzey = (t, r) => Math.cos(spinAxis(t, r).tilt * D) > 0;
  return [177.3, 97.77].every((t) => Math.abs(v(t, true) - Math.cos(t * D)) < 1e-12 && kuzey(t, true)) && [23.44, 26.73, 0].every((t) => spinAxis(t, false).tilt === t && spinAxis(t, false).spin === 1) && spinAxis(0, true).spin === -1;
});
await dene('açık yörünge (1I/ʻOumuamua: a = −1,27, e = 1,20): noktalar sonlu, r = p/(1+e·cos ν), en yakını q; elips değişmedi', async () => {
  const { conicPoints } = await al('lib/conic.js'), a = -1.2723, e = 1.2011, q = a * (1 - e), P = conicPoints({ a, e }, 2), r = P.map(([x, y]) => Math.hypot(x, y));
  const kon = P.every(([x], i) => Math.abs(r[i] + e * x - q * (1 + e)) < 1e-9), par = conicPoints({ a: null, e: 1, q: 0.5 }, 3).flat();
  const el = conicPoints({ a: 2, e: 0.5 }, Infinity, 4), b = 2 * Math.sqrt(0.75), ref = [[1, 0], [-1, b], [-3, 0], [-1, -b], [1, 0]];
  return P.flat().every(Number.isFinite) && kon && Math.abs(Math.min(...r) - q) < 1e-9 && Math.max(...r) <= 2 + 1e-9 && par.every(Number.isFinite) && el.every((p, i) => Math.hypot(p[0] - ref[i][0], p[1] - ref[i][1]) < 1e-12);
});

// 6) sürükleme ve temizlik
const oge = () => { const m = {}; return { m, addEventListener: (n, f) => { (m[n] ||= new Set()).add(f); }, removeEventListener: (n, f) => { m[n].delete(f); }, setPointerCapture() {}, at(n, o = {}) { for (const f of [...(m[n] || [])]) f({ pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0, preventDefault() {}, ...o }); } }; };
await dene('sürükleme: pointercancel ve yakalamanın yitmesi bitirir, dokunma sayılmaz; ikinci parmak devralmaz, basılıyken dönme durur; sınır ve klavye', async () => {
  const { orbitDrag } = await al('lib/orbitDrag.js'), el = oge(); let tap = 0, hov = 0;
  const v = orbitDrag(el, { pitch: 0.3, k: 0.01, min: -1, max: 1, keys: { ArrowLeft: [0.1, 0] }, onTap: () => tap++, onHover: () => hov++ });
  el.at('pointerdown'); el.at('pointercancel'); const a = v.drag === null && tap === 0; el.at('pointermove', { clientX: 90, pointerType: 'mouse' }); const b = v.yaw === 0 && hov === 1;
  el.at('pointerdown'); el.at('pointerdown', { pointerId: 2, clientX: 500 }); el.at('pointermove', { pointerId: 2, clientX: 900 }); el.at('pointermove', { clientX: 230 }); const c0 = v.yaw === 0;
  el.at('pointerup', { pointerId: 2 }); el.at('pointermove', { clientX: 280, clientY: 900 }); const c = c0 && Math.abs(v.yaw - 0.5) < 1e-12 && v.pitch === 1;
  el.at('pointerup', { clientX: 50 }); const d = v.drag === null && tap === 0; el.at('pointerdown'); el.at('pointerup'); el.at('lostpointercapture'); el.at('keydown', { key: 'ArrowLeft' });
  const e = tap === 1 && Math.abs(v.yaw - 0.6) < 1e-12; v.dispose(); return [a && b && c && d && e && Object.values(el.m).every((s) => s.size === 0), [a, b, c, d, e].join()];
});
await dene('temizlik listesi: sondan başa; kapandıktan sonra gelen kaynak hemen bırakılır; biri atarsa ötekiler sürer', async () => {
  const { cleanupBag, disposeTree } = await al('lib/cleanup.js'), b = cleanupBag(), o = []; b.add(() => o.push(1)); b.add(() => { throw new Error('x'); }); b.add(() => o.push(2)); b.close(); b.add(() => o.push('geç')); b.close();
  const n = []; disposeTree({ traverse(f) { f({ geometry: { dispose: () => n.push('g') }, material: { map: { isTexture: true, dispose: () => n.push('t') }, dispose: () => n.push('m') } }); f({}); } });
  return [o.join() === '2,1,geç' && b.closed && n.join() === 'g,t,m', o.join()];
});

await dene('görevler: on yıl, ülke, grup ve arama süzgeçleri ile istatistik toplamları veriden ayrı sayımla aynı', async () => {
  const S = await al('lib/gvstats.js'), M = JSON.parse(oku('data/gorevler.json')).missions, AS = JSON.parse(oku('data/insanli.json')).astronauts, n = (o) => G.queryMissions(sor(o)).count, el = (f) => M.filter(f).length;
  const grup = (m) => { const y = (m.lcc || m.cc || [])[0]; return ['FR', 'I-ESA'].includes(y) ? 'EU' : y; }, top = (b) => b.reduce((a, x) => a + x.total, 0), yor = el((m) => !m.sub && !m.nl), Y = S.launchesPerYear().buckets, uc = new Set(AS.filter((a) => a.nf).map((a) => a.slug));
  const r = [[n({ decade: '1960' }), el((m) => m.d.startsWith('196'))], [n({ country: 'JP' }), el((m) => [...m.cc, ...(m.lcc || [])].includes('JP'))], [n({ lg: 'EU' }), el((m) => grup(m) === 'EU')],
    [top(Y), yor], [top(S.outcomePerDecade().buckets), yor], [top(S.kindPerDecade().buckets), yor], [Y.find((b) => b.key === 1965).vals[0], n({ year: '1965', lg: 'US', orb: '1' })]], q = n({ q: 'apollo' });
  return [r.every(([a, b]) => a === b && a > 0) && q > 10 && q < 100 && S.topTime(500).every((x) => uc.has(x.s)), r.map((x) => x.join('=')).join(' ') + ` apollo ${q}`];
});
await dene('konum fiziği: yakıt payı roket denklemi (1.477 m/s, 320 s → %37,5)', async () => { const { propFraction: f } = await al('lib/launchsite.js'); return [Math.abs(f(1477, 320) - 0.3754) < 5e-4, f(1477, 320).toFixed(4)]; });

// 7) canlı veri: eksik kayıt yayımlanmaz, süreçte tek kuyruk; arama hatası; fırlatma yönü; izdüşüm; görev yolları
await dene('yakın geçiş ya da Sentry verisi alınamazsa cisim sayfası hata verir ("yakın geçiş yok" yazılmaz)', async () => {
  const S = { object: { des: '99942', fullname: '99942 Apophis', kind: 'an', neo: true, orbit_class: { code: 'ATE' } }, orbit: { elements: [], model_pars: [] }, phys_par: [] }, r = [];
  for (const bozuk of ['cad.api', 'sentry.api']) { kur = (u) => (u.includes(bozuk) ? yanit(503, {}) : u.includes('sbdb.api') ? yanit(200, S) : u.includes('cad.api') ? yanit(200, { count: 0 }) : yanit(200, { error: 'specified object not found' })); r.push(await SL.liveAsteroid('99942').then(() => 'geldi', (e) => (/JPL 503/.test(e.message) ? 'hata' : e.message))); }
  return [r.join() === 'hata,hata', r.join()];
});
await dene('ayrı paketlere kopyalanan modül JPL için aynı kuyruğu kullanır', async () => {
  const { pathToFileURL } = await import('node:url'), { SITE } = await import('./site_yukle.js'), u = pathToFileURL(`${SITE}/lib/sbdb-live.js`).href, [a, b] = await Promise.all([import(`${u}?a`), import(`${u}?b`)]);
  kur = () => yanit(200, YOK); enCok = 0; await Promise.all([a.liveFind('ceres'), b.liveFind('vesta'), a.liveFind('juno')]); return [enCok === 1, `${enCok} eşzamanlı`];
});
await dene('kütüphane araması: 502 "sonuç yok" sayılmaz, vazgeçilen istek yok sayılır', async () => {
  const { liveRows } = await al('lib/liveRows.js'), c = new AbortController(), al1 = (r) => liveRows('/x', 'q', c.signal, async () => r);
  const a = await al1(yanit(502, { error: 'JPL' })), b = await al1(yanit(200, { rows: [{ des: '1' }] })), d = await liveRows('/x', 'q', c.signal, async () => { throw new Error('ağ'); }); c.abort(); const e = await liveRows('/x', 'q', c.signal, async () => { throw new Error('iptal'); });
  return a.failed && !b.failed && b.rows.length === 1 && d.failed && e === null && /yanitsiz\(live, q\)\) return bulundu \? S\.partial : S\.failed\(q\)/.test(oku('components/useSiteAra.js'));
});
await dene('fırlatma yönü izinli azimut aralığındaki koldan: Vandenberg 97° → 188,5°, 51,6° ve Kourou sınırları', async () => {
  const { launchAzimuth: A, RANGES: G } = await al('lib/launchsite.js'), y = (x) => (x.out ? 'dışarıda' : x.az == null ? 'yok' : x.az.toFixed(1)), V = 34.6;
  const r = [A(V, 97, G.vandenberg.az), A(V, 51.6, G.vandenberg.az), A(28.5, 51.6, G.canaveral.az), A(5.2, 98, G.kourou.az), A(28.5, 10, G.canaveral.az), A(45.9, 97, null)].map(y);
  return [r[0] === '188.5' && r[1] === 'dışarıda' && Math.abs(r[2] - 45) < 0.2 && r[3] === '352.0' && r[4] === 'yok' && +r[5] > 345 && /launchAzimuth\(lat, inc, R && R\.az\)/.test(oku('components/LaunchCalc.jsx')), r.join(', ')];
});
await dene('yörünge planı gerçek izdüşüm: ʻOumuamua günberisi 159,3°; eğim 0 iken yalnız Ω + ω', async () => {
  const { projector } = await al('lib/conic.js'), aci = ([x, y]) => ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, a = aci(projector(24.6, 122.7, 241.8)([0.256, 0])), b = aci(projector(30, 0, 50)([1, 0]));
  return [Math.abs(a - 159.3) < 0.5 && Math.abs(b - 80) < 1e-9 && /i=\{E\.i\}/.test(oku('components/AsteroidRecord.jsx')), `${a.toFixed(1)}°`];
});
await dene('görev yolları: yörüngede ölen ya da taşınan araç kapalı yörüngede sayılır, ayrılan parça sayılmaz; pencere örnek aralığına göre daralır', async () => {
  const Y = await al('scripts/yolkesit.mjs'), C = JSON.parse(oku('data/craft.json')).craft, k = (id, pl) => { const c = C.find((x) => x.id === id); return Y.closedEvents(c.events, pl, c.main).map((e) => e.s).join('+'); };
  const r = [k('2007-039', 'moon'), k('2013-047', 'moon'), k('2007-043', 'sb/vesta'), k('2018-042', 'mars')], G = 86400000, w = Y.flybyWindow(0, 5000 * G, 100 * G, 1838, 4902.8), g = Y.flybyWindow(0, 10 * G, 5 * G, 1e5, 4902.8);
  return [r.join() === 'D,D,OE,' && w[1] - w[0] < 4 * G && w[0] < 100 * G && w[1] > 100 * G && g[1] === 10 * G, `${r.join()}; ${((w[1] - w[0]) / G).toFixed(1)} gün`];
});
await dene('yayımlanan yollar cismin içinden geçmez; Güneş yönü örnekleri sonlu', async () => {
  const fs = await import('node:fs'), { SITE } = await import('./site_yukle.js'), Y = await al('scripts/yolkesit.mjs'), I = JSON.parse(oku('data/yollar.json')), d = `${SITE}/public/yol/`;
  const T = Object.values(I.scenes).flat().filter((t) => t.file), kotu = T.filter((t) => !fs.existsSync(d + t.file) || JSON.parse(fs.readFileSync(d + t.file, 'utf8')).seg.some((s) => Y.chordShare(s.p) > Y.KIRIS)).map((t) => t.name);
  return [T.length > 40 && !kotu.length && Object.values(I.bodies).every((b) => b.sun === null || (b.sun.length && b.sun.every((q) => q.every(Number.isFinite)))), `${T.length} yol ${kotu.join()}`];
});

await dene('görev yolu sahnesi: uydular gerçek dönemleriyle döner (derece/gün)', async () => {
  const I = JSON.parse(oku('data/yollar.json')), B = JSON.parse(oku('data/planets.json')).bodies, L = Object.entries(I.moons).flatMap(([k, l]) => l.map((m) => [m.slug, 360 / m.n / Math.abs(B.find((b) => b.slug === k).moonList.find((x) => x.slug === m.slug).P)]));
  const kotu = L.filter(([, r]) => !(Math.abs(r - 1) < 1e-6)).map(([s]) => s);
  return [L.length > 15 && !kotu.length && /n: 360 \/ Math\.abs\(mo\.P\)/.test(oku('scripts/yolyonelim.mjs')), `${L.length} uydu ${kotu.join()}`];
});
await dene('görev yolu sahnesi: bitince araç ve tarih kalır, kilitli kamera cisme girmez, kıstırma parmak kalkınca biter; küreler bağlam dönünce yeniden çizilir', async () => {
  const T = oku('components/trajectoryScene3d.js');
  return /if \(cur \|\| !plan\.length \|\| clock < total\) return cur;/.test(T) && /cam\.position\.length\(\) < 1\.25\) cam\.position\.setLength\(1\.25\)/.test(T) && /listen\('touchend', birak\)/.test(T)
    && ['SiteGlobe', 'LaunchGlobe', 'MissionOrbit'].every((n) => /'webglcontextrestored', \(\) => \{ dirty = true; \}/.test(oku(`components/${n}.jsx`)))
    && /'webglcontextrestored', onRestore/.test(T) && /makeRenderer\(THREE, bag, el, \(\) => \{ dirty = true; \}\)/.test(T);
});
await dene('3B modeller: yalnız başlatan parmak döndürür; telefonda sayfa modelin üstünden de kayar', async () => {
  const stil = oku('app/globals.css');
  const { orbitDrag } = await import('../../site/lib/orbitDrag.js'), D = {}, el = { addEventListener: (n, f) => { D[n] = f; }, removeEventListener() {} }, v = orbitDrag(el), olay = (n, pointerId, x, target) => D[n]({ pointerId, clientX: x, clientY: 0, target });
  olay('pointerdown', 9, 0, { closest: (s) => s === 'button' }); const dugme = v.drag === null;                                // "yeniden dene" düğmesine basmak sürükleme başlatmaz: tıklama düğmeye gider
  olay('pointerdown', 1, 0); olay('pointermove', 2, 500); const ikinci = v.yaw; olay('pointermove', 1, 100); const ilk = v.yaw; olay('pointerup', 2, 0); const surer = !!v.drag; olay('pointerup', 1, 0);
  return dugme && ikinci === 0 && Math.abs(ilk - 0.8) < 1e-9 && surer && !v.drag && /orbitDrag\(oge, /.test(oku('lib/model3b/izleyici.js'))
    && (oku('components/RocketStage3D.jsx').match(/!drag \|\| e\.pointerId !== drag\.id/g) || []).length === 2 && /\.mv__stage \{[^}]*touch-action: pan-y/.test(stil) && !/touch-action: none/.test(stil);
});
await dene('şemalar: sık bölme çizgisi çubuğu silmez, MOID yazısı ve en küçük eğim çizgisi kutudan taşmaz', async () => {
  const V = oku('components/viz.jsx'), B = oku('components/vizBody.jsx'), Lm = (lat) => Math.min(118, 48 / Math.max(0.01, Math.abs(Math.sin((lat * Math.PI) / 180))));
  return /if \(step \* s >= 3\) for \(let k = 1/.test(V) && /Math\.max\(X\(ld\), hw\), 300 - hw/.test(V) && B.includes('Lm = Math.min(118, 48 / Math.max(0.01, Math.abs(Math.sin(t))))') && [0, 28.5, 45.6, 62.9, 90].every((l) => Lm(l) * Math.sin((l * Math.PI) / 180) <= 48.0001);
});

// 8) sayfa bağlantıları (kaynak denetimi)
await dene('hata sayfası: bölümü yoldan seçer; fırlatmada Launch Library, bilinmeyende genel ileti; iki dilde', async () => {
  const { errorSection } = await al('lib/errorSection.js'), { t } = await al('lib/i18n.js'), h = (s) => errorSection(s).href;
  const tam = ['en', 'tr'].every((l) => ['sb', 'sat', 'launches', 'rockets', 'constructor'].every((s) => { const x = errorSection(s).text(t(l)); return x.errTitle && x.errBody && x.retry && x.back; }));
  return h('sb') === '/asteroids' && h('satellites') === '/satellites' && h('launches') === '/launches' && h('rockets') === '' && h('constructor') === '' && tam && /Launch Library/.test(errorSection('launches').text(t('tr')).errBody) && /errorSection\(p\[2\]/.test(oku('app/[lang]/error.jsx'));
});
await dene('küreler ve görev yolu sahnesi ortak sürüklemeyi kullanır; sahne her await\'ten sonra kapanışa bakar; arama seçimi adresle tutulur; /api/sb eksik sonucu saklamaz', async () => {
  const k = ['SiteGlobe.jsx', 'LaunchGlobe.jsx', 'MissionOrbit.jsx', 'trajectoryScene3d.js'].every((n) => { const s = oku(`components/${n}`); return /orbitDrag\(el/.test(s) && /view\.dispose\b/.test(s) && !/addEventListener\('pointerdown'/.test(s); })
    && /B = orbitDrag\(oge/.test(oku('lib/model3b/izleyici.js')) && /B\.dispose\(\)/.test(oku('lib/model3b/izleyici.js')) && ['components/PlanetGlobe.jsx', 'lib/gezegen3b/index.js', 'lib/model3b/izleyici.js'].every((n) => !/addEventListener\('pointerdown'/.test(oku(n))) && /modelKutusu\(oge/.test(oku('lib/gezegen3b/index.js'));      // gezegen küresi: model kutusunun sürüklemesi
  // three, doku ve model bekleyen her satırın ardından (aynı satırda ya da sonrakinde) checkOpen(bag); addMoon kapanışta kendi ağacını bırakır
  const T = oku('components/trajectoryScene3d.js').split('\n'), acik = T.filter((l, i) => /await (import|Promise\.all|loadTexture|\(?new GLTF)|\(await new GLTF/.test(l) && !/checkOpen\(bag\)|m\.tex/.test(l + (T[i + 1] || '')));
  const S = oku('components/useSiteAra.js');
  return [k && acik.length === 0 && /findIndex\(\(r\) => r\.href === picked\)/.test(S) && /f\.partial \? NOSTORE : CACHE/.test(oku('app/api/sb/route.js')), acik.join(' ').slice(0, 100)];
});
console.log(fail ? `\n${fail} HATA` : '\nTüm site hata denetimleri geçti');
process.exit(fail ? 1 : 0);
