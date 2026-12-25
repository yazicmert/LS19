// uydu kataloğunun kaynağı kesilince: sunucu kısa aralıkla yeniden dener, düzelince beklemeden döner; hata sayfasının düğmesi sunucudan yeniden ister;
// sunucu açılışında katalog ziyaretçi beklemeden belleğe alınır (yeniden başlatmadan sonra ilk ziyaretçi hata görmesin)
import { registerHooks } from 'node:module';
import fs from 'node:fs';
registerHooks({ load: (url, ctx, next) => (url.endsWith('.json') ? { format: 'json', shortCircuit: true, source: fs.readFileSync(new URL(url)) } : next(url, ctx)),
  resolve: (s, ctx, next) => next(s, s.endsWith('.json') ? { ...ctx, importAttributes: { type: 'json' } } : ctx) });
let hata = 0; const check = (ad, ok, ek = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${ad}${ok || !ek ? '' : ` → ${ek}`}`); if (!ok) hata++; };
const oku = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');

const CAT = JSON.parse(oku('data/satcat.json')), gp = CAT.sats.map((r) => ({ OBJECT_NAME: 'S' + r[0], OBJECT_ID: '2020-001A', NORAD_CAT_ID: r[0], EPOCH: '2026-12-24T00:00:00', MEAN_MOTION: 15.2, ECCENTRICITY: 0.001, INCLINATION: 53, RA_OF_ASC_NODE: 0, ARG_OF_PERICENTER: 0, MEAN_ANOMALY: 0, BSTAR: 0 }));
const bir = String(CAT.sats[0][0]);
let durum = [], n = 0;                                                          // sıradaki yanıtlar; bitince sağlam
globalThis.fetch = async (url) => { if (String(url).includes('meta.json')) return Response.json({ t: 1766600000000 }); n++; const d = durum.shift() || 200; if (d === 'kop') throw new TypeError('fetch failed'); return d === 200 ? Response.json(gp) : new Response('x', { status: d }); };
const { liveSat } = await import('../lib/satcat-live.js'), S = globalThis[Symbol.for('ls19.gp')];
const sor = () => liveSat(bir).then((x) => x?.s?.id ?? x?.s?.norad, (e) => 'HATA ' + e.message);

durum = ['kop', 503]; let t0 = Date.now(), c = await sor();
check('iki kısa kesinti: aynı istek içinde yeniden denenir, ziyaretçi hata görmez', String(c) === bir && n === 3 && Date.now() - t0 < 8000, `${c}, ${n} istek`);
S.cur = null; n = 0; durum = [503, 503, 503]; c = await sor();
check('üç deneme de başarısız: hata bildirilir', /^HATA GP 503/.test(c) && n === 3, `${c}, ${n} istek`);
c = await sor(); check('hemen gelen istek kaynağı yeniden yormaz', /^HATA/.test(c) && n === 3, `${n} istek`);
S.fail.t -= 10_001; c = await sor(); check('on saniye sonra yeniden denenir ve düzelir', String(c) === bir && n === 4, `${c}, ${n} istek`);

const E = oku('app/[lang]/error.jsx');
check('hata sayfası: "yeniden dene" sayfayı sunucudan ister (retry), yalnız yeniden çizmez (reset)', /function Error\(\{ retry \}\)/.test(E) && /onClick=\{\(\) => retry\(\)\}/.test(E));

// "veriler güncelleniyor": sayfa kendiliğinden yeniden denenir, sonsuza dek değil
const { waitCounter, waitPlan } = await import('../lib/bekle.js'), { kabuk } = await import('../lib/i18nKabuk.js'), say = waitCounter(), top = (a) => a.reduce((x, y) => x + y, 0);
const uydu = Array.from({ length: 8 }, (_, k) => say('/en/sat/25575', k * 20_000));
check('uydu sayfası: denemeler plana göre, bitince durur; adresler ayrı sayılır', uydu.slice(0, 6).join() === waitPlan('sat').join() && uydu[6] === null && uydu[7] === null && say('/tr/sat/25575', 0) === 4, uydu.join());
check('beş dakika sonra baştan sayılır', say('/en/sat/25575', 140_000 + 300_000) === 4);
check('kaynak yükü: JPL sayfası en çok iki kez ve seyrek; veri beklemeyen sayfa bir kez', waitPlan('sb').length === 2 && waitPlan('sb')[0] >= 20 && waitPlan('rockets').length === 1 && waitPlan('constructor').length === 1 && top(waitPlan('sat')) > 60);
check('metin iki dilde', ['en', 'tr'].every((l) => { const w = kabuk(l).errWait; return w.errTitle && w.errBody && w.list; }) && /errWait/.test(E) && /errWait\.list/.test(oku('components/SatCatalogBrowser.jsx')));

// açılış: yalnız sürekli çalışan sunucuda ve kopya okunabiliyorsa; başarısızsa yeniden dener, başarılı olunca durur
const { register } = await import('../instrumentation.js'), env = { ...process.env }, st = globalThis.setTimeout, log = console.log;
const ac = async (ek, yanit) => {
  for (const k of ['VERCEL', 'NEXT_PHASE', 'LS19_VERI_TOKEN', 'LS19_DATA_RAW']) delete process.env[k];
  Object.assign(process.env, { NEXT_RUNTIME: 'nodejs', NODE_ENV: 'production', PORT: '3999' }, ek);
  const kuyruk = [], istek = []; globalThis.setTimeout = (f, ms, ...a) => { kuyruk.push(() => f(...a)); return { unref() {} }; };
  globalThis.fetch = async (u) => { istek.push(String(u)); const d = yanit[istek.length - 1] ?? 200; if (d === 'kop') throw new TypeError('fetch failed'); return new Response('{}', { status: d }); };
  console.log = () => {}; try { register(); while (kuyruk.length) await kuyruk.shift()(); } finally { globalThis.setTimeout = st; console.log = log; Object.assign(process.env, env); }
  return istek;
};
let i = await ac({ LS19_VERI_TOKEN: 'x' }, ['kop', 502, 200]);
check('açılış: sunucu dinleyene ve kopya okunana dek dener, sonra durur', i.length === 3 && i.every((u) => u === 'http://127.0.0.1:3999/api/sat?find=25544'), i.join());
check('açılış: sürekli hatada sonsuza dek denemez', (await ac({ LS19_VERI_TOKEN: 'x' }, Array(50).fill(502))).length === 7);
check('açılış: jetonsuz, derlemede ve sunucusuz ortamda istek yok', !(await ac({}, [])).length && !(await ac({ LS19_VERI_TOKEN: 'x', NEXT_PHASE: 'phase-production-build' }, [])).length && !(await ac({ LS19_VERI_TOKEN: 'x', VERCEL: '1' }, [])).length);
console.log(hata ? `\n${hata} hata` : '\nGP kopyası denetimleri geçti'); process.exit(hata ? 1 : 0);
