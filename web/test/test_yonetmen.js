// Fragmanın yaşam döngüsü (Node 20+): cd web && node test/test_yonetmen.js
//  1) yönetmen (cinema.js): yükleme hatası, yarıda durdurma, yeniden izleme, önizlemeden çıkış, gizli sekme, canlı kurguda hedef çekim
//  2) dışa aktarıcı (exporter.js run): yarıda durdurulan fragman teslim edilmez; ses ve disk hataları; hazırlıkta iptal
//  3) ses (cineaudio.js): kapatılan müzik geri gelmez; masa (producerui.js): saklanamayan kurguya "Kaydedildi" denmez, geri alma adımları
import fs from 'fs';
import { register } from 'node:module';
import { appSrc } from './appsrc.js';
register('./importmap_loader.mjs', import.meta.url);

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const ab = (f) => { const b = fs.readFileSync(new URL(f, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const json = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
console.error = () => {};                                                            // beklenen hata kayıtları

// sahte sayfa: dinleyiciler ve zamanlayıcılar sayılır
const dinleyen = new Map(); globalThis.window = globalThis; globalThis.innerWidth = 1280; globalThis.innerHeight = 720;
globalThis.addEventListener = (t, f) => { if (!dinleyen.has(t)) dinleyen.set(t, new Set()); dinleyen.get(t).add(f); };
globalThis.removeEventListener = (t, f) => { if (dinleyen.has(t)) dinleyen.get(t).delete(f); };
globalThis.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 5); globalThis.cancelAnimationFrame = clearTimeout;
const sinif = () => ({ add() {}, remove() {}, toggle() {}, contains: () => false });
const dugum = () => ({ classList: sinif(), style: { cssText: '' }, dataset: {}, children: [], append() {}, appendChild() {}, replaceChildren() {}, setAttribute() {}, getAttribute: () => null, removeAttribute() {}, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, getContext: () => ({ drawImage() {}, getImageData: () => ({ data: [0] }) }) });
globalThis.document = { hidden: false, querySelector: () => null, querySelectorAll: () => [], createElement: dugum, body: dugum(), head: dugum(), addEventListener() {}, documentElement: dugum(), title: '' };
globalThis.MutationObserver = class { observe() {} disconnect() {} };
const saklanan = new Map(); globalThis.localStorage = { getItem: (k) => saklanan.get(k) ?? null, setItem: (k, v) => saklanan.set(k, String(v)), removeItem: (k) => saklanan.delete(k) };
if (!globalThis.location) globalThis.location = { hostname: 'localhost', host: 'localhost', href: 'http://localhost/', search: '' };

const E = await import('../js/engine.js'), EO = await import('../js/earth.js'), { makeLive } = await import('../js/live.js'), MI = await import('../js/mission.js');
const C = await import('../js/cinema.js'), P = await import('../js/producer.js'), A = await import('../js/cineaudio.js'), X = await import('../js/exporter.js');

const eo = json('../data/earth_orient.json'), ALL = json('../data/designs_default.json'); EO.loadEarthOrientation(eo);
const D = ALL.profiles.APOLLO.design; E.setMoonZone(E.SOI_M); makeLive(ab('../data/de440s.bsp'), ab('../data/moon_pa_de440_200625.bpc'), eo, ALL.tStart);
const PLAN = new MI.Mission({ design: D, landing: 'zem' }).plan, INS = PLAN.find((p) => p.key === 'INS').t;
const sahteUi = () => { const f = new Proxy({}, { get: (_, k) => (f._[k] = f._[k] || { classList: sinif(), textContent: '', innerHTML: '' }) }); f._ = {}; return new Proxy({ root: { classList: sinif() }, f: { hint: { classList: sinif() } }, dark: 0, muteBtn: {}, exitBtn: {}, editBtn: {}, zaman: [] }, { get: (t, k) => (k in t ? t[k] : () => {}) }); };
function kurulum(o = {}) {
  const T = { ileti: [], oynat: [], durdu: 0, hata: 0, x: { t: INS, r: [6563, 0, 0], v: [0, 7.8, 0], thr: 0, phase: 'PARK', warpSet: 3, debris: [] } };
  T.world = { cam: { mode: 'EARTH', dist: 9 }, cine: {}, canvas: null, sinema: [], setCinematic: async (on) => { T.world.sinema.push(on); if (on && o.yukle) await o.yukle(); } };
  T.C = new C.Cinema({ world: T.world, send: (m) => T.ileti.push(m), ui: { plan: PLAN, design: D, t0: INS, tLaunch: INS - 700 }, root: {}, latest: () => T.x, play: (on) => { T.oynat.push(on); T.calisir = on; }, running: () => !!o.running, landing: () => 'zem',
    ascent: () => null, hidden: () => !!T.gizli, onStop: () => T.durdu++, onError: () => T.hata++ });
  T.C.cu = sahteUi(); return T;
}
const tuslar = () => (dinleyen.get('keydown') ? dinleyen.get('keydown').size : 0);

// ---------------------------------------------------------------- 1) yönetmen
{
  let n = 0; const T = kurulum({ yukle: async () => { if (!n++) throw new Error('ağ yok'); } });
  const a = await T.C.start({}), kapali = !T.C.on && T.hata === 1 && T.durdu === 1 && tuslar() === 0 && !T.ileti.some((m) => m.cmd === 'restart');
  const b = await T.C.start({}); const acik = T.C.on;
  T.C.stop();
  check('son işlem yüklenemezse gösterim sökülür, kullanıcıya söylenir, süren görev bozulmaz; sonraki deneme çalışır', a === false && kapali && b === true && acik);
  let ac; const G = kurulum({ yukle: () => new Promise((r) => { const once = ac; ac = r; if (once) once(); }) });
  const s1 = G.C.start({}); await bekle(0); G.C.stop(); const s2 = G.C.start({}); await bekle(0); ac();
  const [r1, r2] = await Promise.all([s1, s2]), t = tuslar(); G.C.stop();
  check('yüklenirken durdurup yeniden başlatınca yalnız ikinci gösterim kurulur; çıkınca tuş dinleyicisi ve zamanlayıcı kalmaz', r1 === false && r2 === true && t === 1 && tuslar() === 0 && !G.C.timer, JSON.stringify({ r1, r2, t }));
  const Y = kurulum({ yukle: () => bekle(20) }), sy = Y.C.start({}); for (const f of dinleyen.get('keydown')) f({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
  check('yüklenirken Esc vazgeçirir ve süren görevi baştan kurmaz', (await sy) === false && !Y.C.on && !Y.ileti.length);
}
{
  const T = kurulum(); await T.C.start({}); T.world.cam.mode = 'CINE'; T.x.warpSet = 900;
  await T.C.restart(); const acik = T.C.on; T.world.cam.mode = 'CINE'; T.C.stop();
  const w = T.ileti.filter((m) => m.cmd === 'warp').at(-1);
  check('yeniden izledikten (R) sonra çıkınca kamera ve zaman hızı ilk gösterimden öncekine döner', acik && T.world.cam.mode === 'EARTH' && w.value === 3, JSON.stringify([T.world.cam, w]));
}
{
  const T = kurulum({ running: false }); const s = T.C.start({ preview: true }); await s; T.C.stop();
  const sk = T.ileti.find((m) => m.cmd === 'seek');
  check('duraklatılmış görevde bölüm önizlemesinden çıkınca görev duraklatılmış kalır (sarma komutu oynama durumunu taşır)', sk && sk.play === false && T.oynat.at(-1) === false, JSON.stringify(sk));
  const wk = fs.readFileSync(new URL('../js/worker.js', import.meta.url), 'utf8'), app = appSrc();
  check('işçi oynama durumunu yanıtta geri verir, app.js ona uyar; fragmandan çıkınca sökülen kalkış görevi oynatmaz', /seek: true, play: d\.play \}\)/.test(wk) && /const on = d\.play !== false; if \(S\.running !== on\) setPlay\(on\);/.test(app) && /if \(quiet && !cinema\.on\) return;/.test(app));
}
{
  // önizleme çubuğunda çift tıklama: iki istek birlikte beklerken yalnız sonuncusu çekimi kurar, sarma görevi oynatmaz
  const T = kurulum(); await T.C.start({ preview: true }); clearInterval(T.C.timer);
  const kurulan = [], id = T.C.shots.find((s) => s.grp === 'loi').id, id2 = T.C.shots.filter((s) => s.grp === 'loi').at(-1).id;
  T.C.beginShot = function (i) { kurulan.push(this.shots[i].id); this.shot = this.shots[i]; }; T.C.previewCards = T.C.strip = () => {}; T.ileti.length = 0;
  const p1 = T.C.preview(id, 0.5), p2 = T.C.preview(id2, 0.5); T.x = { ...T.x, t: T.ileti.at(-1).t };
  const [r1, r2] = await Promise.all([p1, p2]), sar = T.ileti.filter((m) => m.cmd === 'seek');
  check('önizlemede art arda istenen çekimlerden yalnız sonuncusu kurulur ve sarma görevi oynatmaz', r1 === false && r2 === true && kurulan.join() === id2 && sar.length === 2 && sar.every((m) => m.play === false), JSON.stringify({ r1, r2, kurulan, sar }));
  T.C.stop();
}
const oynarken = async (cut = {}) => { const T = kurulum(); await T.C.start({ cut: P.normalize(cut), ascent: false }); clearInterval(T.C.timer); T.C.onRestarted(); T.C.wall = 0; T.C.startShot(0); return T; };
{
  const T = await oynarken(), c = T.C; c.tick(0.1); const i = c.i, st = c.shotT, w = c.wall; T.gizli = true; for (let k = 0; k < 1000; k++) c.tick(0.25);
  const durdu = c.i === i && c.shotT === st && c.wall === w; T.gizli = false; c.tick(0.1);
  check('sekme gizliyken gösterim bekler (çekim ve süre ilerlemez), dönünce kaldığı yerden sürer', durdu && c.shotT > st);
  c.setPaused(true); const sira = c.shots[c.i + 1]; c.skip(); for (let k = 0; k < 8; k++) c.tick(0.1);
  check('duraklıyken → sonraki çekime geçer ve sürer: ekran kararmada kalmaz', !c.paused && T.calisir === true && !c.pending && (c.shot === sira || c.catchUp.shot === sira), JSON.stringify({ p: c.paused, k: !!c.pending, d: c.state }));
  c.setPaused(true); c.yakala(3); const w2 = c.wall; for (let k = 0; k < 50; k++) c.tick(0.25);
  check('duraklatılmışken yakalama süresi de işlemez (zaman aşımıyla atlanmaz)', c.wall === w2 && c.state === 'catch');
  c.stop();
  const I = kurulum(); await I.C.start({ ascent: false }); clearInterval(I.C.timer); I.C.playIntro(); I.C.tick(1); I.C.setPaused(true); for (let k = 0; k < 40; k++) I.C.tick(0.25);
  const bekler = I.C.state === 'intro' && I.calisir === false; I.C.setPaused(false); for (let k = 0; k < 12; k++) I.C.tick(0.25);
  check('soğuk girişte duraklatınca giriş de bekler, devam edince ilk çekim başlar', bekler && I.C.state !== 'intro' && I.calisir === true, I.C.state); I.C.stop();
}
{
  const kes = (off) => P.normalize({ ch: Object.fromEntries(off.map((k) => [k, { on: false }])) });
  const T = await oynarken(kes(['uydu'])), c = T.C, k = c.shots.findIndex((s) => s.id === 'loi-approach');
  c.i = 0; c.shots[k].afterCut = true; c.yakala(k); const once = c.catchUp.shot.id;
  c.liveCut(kes(['uydu', 'park', 'tli']));
  const ayni = c.catchUp.shot.id === once && c.shots.includes(c.catchUp.shot) && c.shots.length < k + 20;
  c.liveCut(kes(['uydu', 'park', 'tli', 'loi']));
  const yeni = c.catchUp.shot, sonraki = c.shots.includes(yeni) && P.GROUP_OF[yeni.id] !== 'loi' && yeni.tStart === undefined && yeni.id === 'llo';
  T.x.t = c.catchUp.tStart; c.tick(0.03);
  check('sahne atlanırken önceki bölüm kapatılınca hedef çekim aynı kalır; hedefin bölümü kapatılınca sonraki açık çekim başlar', ayni && sonraki && c.state === 'run' && c.shot.id === 'llo', `${once} → ${yeni.id} / ${c.state} ${c.shot && c.shot.id}`);
  c.pending = { shot: c.shots.find((s) => s.id === 'sep2') || c.shots.at(-1), at: 0 }; const p0 = c.pending.shot.id; c.liveCut(kes(['uydu', 'tli', 'loi']));
  check('kararma bekleyen geçişte de hedef çekim kimliğiyle bulunur', c.pending && c.pending.shot.id === p0 && c.shots.includes(c.pending.shot));
  c.stop();
}

{
  // canlı kurguda film hızı ya da bölüm uzunluğu değişince: çekimdeki konum (τ) ve yakış, temas, kart anından geçen süre aynı kalır
  const T = await oynarken(), c = T.C, tau = () => c.shotT / c.durOf(c.shot), dur0 = c.durOf(c.shot), sonuc = [];
  for (const cut of [{ tempo: 1.3 }, { tempo: 0.7 }, { ch: { uydu: { len: 'long' }, park: { len: 'long' } } }, {}]) {
    c.shotT = 0.6 * c.durOf(c.shot); c.burnStart = c.shotT - 0.5; c.landT = c.shotT - 0.2; c.cardAt = c.shotT - 1; const t0 = tau();
    c.liveCut(P.normalize(cut)); sonuc.push([tau() - t0, c.shotT - c.burnStart - 0.5, c.shotT - c.landT - 0.2, c.shotT - c.cardAt - 1, c.durOf(c.shot) / dur0]);
  }
  check('canlı kurguda film hızı ve uzunluk değişince kamera sıçramaz: τ aynı, yakış/temas/kart süreleri değişmez', sonuc.every((r) => r.slice(0, 4).every((x) => Math.abs(x) < 1e-9)) && Math.abs(sonuc[0][4] - 1.3) < 1e-9, sonuc.map((r) => `${r[0].toExponential(1)} (×${r[4].toFixed(2)})`).join(', '));
  c.stop();
}
{
  // TLI kartındaki hız Dünya'ya göredir (şeritteki sayıyla aynı); Ay'ın hızı (~1 km/s) karışmaz
  const D1 = C.buildShots({ INS: 0, TLI: 6000, SEP: 6600 }, {}).find((q) => q.id === 'tli-ignite'), yazi = D1.chapter.sub({ x: { v: [0, 7.79, 0] }, vrel: 8.74 });
  check('TLI kartı: yakıştan önceki hız Dünya\'ya göre', /7[.,]79 km\/s/.test(yazi), yazi);
}

// fragman baştan sona, hafif fizikle: saat yönetmenin zaman hızıyla yürür, 'until' sınırını geçmez; yakışlar APOLLO görevinde ölçülen anlarında (plan LOI anma değeridir: gerçek ateşleme 2–32 s sonra).
// gec: iniş yerinin yörünge altına geç gelmesi (NRHO görevinde ölçülen ~3000 s): DOI, PDI ve temas plandan geç
const film = async (gec) => {
  const now0 = performance.now, T = kurulum(), c = T.C, Pl = Object.fromEntries(PLAN.map((p) => [p.key, p.t])); let saat = now0.call(performance), kara = 0, enUzun = 0, sure = 0, loi = 0, tli = 0, inis = 0, temas = null, sonW = { value: 1, until: null }, sonraki = Infinity;
  const loi0 = Pl.LOI + 31.9, yakis = [[Pl.TLI + 0.1, Pl.TLI + 272.8], [loi0, loi0 + 118.7], [Pl.PDI + gec, Pl.INDI + gec]], doi = (Pl.DOI ?? Pl.PDI - 3400) + gec;
  performance.now = () => saat;
  try {
    c.closingCard = () => {}; T.C.cu.after = () => {}; await c.start({ ascent: false }); clearInterval(c.timer); T.C.onRestarted(); let kar = 1; c.cu.fade = undefined;
    const ui = c.cu; c.cu = new Proxy(ui, { get: (t, k) => (k === 'fade' ? (to) => { kar = to; } : k === 'dark' ? kar : t[k]) });
    for (let k = 0; k < 30 * 400 && c.state !== 'ended'; k++) {
      saat += 1000 / 30; const w = T.ileti.filter((m) => m.cmd === 'warp').at(-1); if (w) sonW = w; T.ileti.length = 0; if (w) T.ileti.push(w);
      if (T.calisir !== false) { let h = T.x.t + sonW.value / 30; if (sonW.until != null) h = Math.min(h, Math.max(T.x.t, sonW.until)); const y = yakis.find((q) => h >= q[0] && h < q[1]); const ayda = h > loi0 + 119, suzul = h >= doi; sonraki = T.x.t < loi0 ? loi0 : suzul ? (h < Pl.PDI + gec ? Pl.PDI + gec : null) : h > doi - 5000 ? doi : ayda ? doi - 5000 + 600 : Infinity;
        T.x = { ...T.x, t: h, thr: y ? 1 : 0, tNext: sonraki, phase: y ? ['TLI', 'LOI', 'PDI'][yakis.indexOf(y)] : h >= Pl.INDI + gec ? 'INDI' : suzul ? 'INIS_SUZULME' : ayda ? 'AY_YORUNGESI' : 'SUZULME', done: h >= Pl.INDI + gec };
        if (ayda) T.x.local = { p: [0, 0, h < Pl.PDI + gec ? 15 : Math.max(0, 15 * (1 - (h - Pl.PDI - gec) / (Pl.INDI - Pl.PDI)) ** 2)] }; }
      c.tick(1 / 30); if (c.state === 'intro' || c.state === 'wait') continue;
      sure += 1 / 30; if (kar > 0.5) { kara += 1 / 30; enUzun = Math.max(enUzun, (c._k = (c._k || 0) + 1 / 30)); } else c._k = 0;
      if (T.x.thr && c.state === 'run' && c.shot.id === 'loi-burn') loi += 1 / 30; if (T.x.thr && c.state === 'run' && /^tli/.test(c.shot.id)) tli += 1 / 30;
      if (T.x.thr && c.state === 'run' && ['pdi', 'approach', 'touchdown'].includes(c.shot.id)) inis += 1 / 30; if (temas == null && T.x.phase === 'INDI') temas = c.shot.id;
    }
  } finally { performance.now = now0; }
  const bitti = c.state; c.stop();
  return { bitti, sure, kara, enUzun, loi, tli, inis, temas };
};
for (const [ad, gec] of [['plana uyan iniş', 0], ['3000 s geç iniş', 3000], ['200 s erken iniş', -200]]) {
  const f = await film(gec), oz = Object.entries(f).map(([k, v]) => `${k} ${typeof v === 'number' ? v.toFixed(1) : v}`).join(' · ');
  check(`fragman baştan sona (${ad}): ekran en çok ~2 s siyah kalır (toplam < 16 s), TLI, LOI ve iniş yakışı kendi çekiminde görünür, temas iniş çekiminde`,
    f.bitti === 'ended' && f.enUzun < 2.2 && f.kara < 16 && f.loi > 5 && f.tli > 8 && f.inis > 12 && /approach|touchdown/.test(f.temas), oz);
}
{
  // iniş kademesinin ayrılma anı: iki cisim yayında yüksekliğe iniş süresi, bağımsız sayısal yayılımla (RK4, 0,05 s) aynı; periselen daha yüksekse null
  const t = INS, m = E.MU_M, rp = E.R_M + 9, ra = E.R_M + 111, a = (rp + ra) / 2, R = E.R_M + 15, f = ([x, y, u, v]) => { const k = -m / Math.hypot(x, y) ** 3; return [u, v, k * x, k * y]; }, top = (p, q, h) => p.map((w, i) => w + q[i] * h);
  let s = [ra, 0, 0, Math.sqrt(m * (2 / ra - 1 / a))], sn = 0, h = 0.05, x0 = null, dt0 = 0; while (Math.hypot(s[0], s[1]) > R && sn < 4000) { if (!x0 && sn > 700) { x0 = s.slice(); dt0 = sn; } const a1 = f(s), a2 = f(top(s, a1, h / 2)), a3 = f(top(s, a2, h / 2)), a4 = f(top(s, a3, h)); s = s.map((w, i) => w + h / 6 * (a1[i] + 2 * a2[i] + 2 * a3[i] + a4[i])); sn += h; }
  const X = { t, r: E.add(E.moonPos(t), [x0[0], x0[1], 0]), v: E.add(E.moonVel(t), [x0[2], x0[3], 0]) }, dt = C.inisAni(X, R);
  check('iniş kademesinin ayrılma anı (15 km): yay süresi sayısal yayılımla 0,1 s içinde aynı; ulaşılmayan yükseklikte null', Math.abs(dt - (sn - dt0)) < 0.1 && C.inisAni(X, rp - 1) === null, `${dt.toFixed(2)} / ${(sn - dt0).toFixed(2)} s`);
}
{
  // dışa aktarımda özet düz metindir: sayılar biçimlenir (ham 5911.0518894944435 yazıyordu)
  const { CineUI } = await import('../js/cinemaui.js'), { LOC } = await import('../js/i18n.js'), ce = globalThis.document.createElement, uretilen = []; globalThis.document.createElement = () => { const e = dugum(); uretilen.push(e); return e; };
  const r = [{ label: 'a', value: 5911.0518894944435, unit: 'm/s', format: { maximumFractionDigits: 0 } }, { label: 'b', value: 1.4174875944319396, format: { minimumFractionDigits: 2, maximumFractionDigits: 2 } }, { label: 'c', text: 'T+4g' }];
  await CineUI.prototype.summary.call({ plain: true }, r); globalThis.document.createElement = ce; const y = uretilen.map((e) => e.textContent).filter(Boolean);
  check('dışa aktarılan kapanış özeti: sayılar dilde biçimlenir, ham ondalık yazılmaz', y.includes((5911).toLocaleString(LOC)) && y.includes((1.42).toLocaleString(LOC)) && y.includes('T+4g') && !y.some((t) => /\d{5}/.test(t)), y.join(' | '));
}
{
  // sonuç yokken (iniş tamamlanmadan) kapanış kartı başarı yazmaz, temas hızı uydurmaz
  const kart = async (x) => { let baslik = null, satir = null; const c = Object.create(C.Cinema.prototype); Object.assign(c, { cut: P.normalize({}), h: { ui: {} } }); Object.defineProperty(c, 'ui', { value: { summary: async (q) => { satir = q.map((a) => a.label); return { box: 0, run() {} }; }, card: (k) => { baslik = k.title; return dugum(); }, root: dugum(), credits: () => dugum(), after() {} } }); c.closingCard(x); await new Promise((r) => setTimeout(r)); return [baslik, satir.includes('Temas: dikey')]; };
  const yok = await kart({ t: 1, dv: 1, result: null }), iyi = await kart({ t: 1, dv: 1, result: { ok: true, v_mps: [0, 0, -1] } }), kotu = await kart({ t: 1, dv: 1, result: { ok: false } });
  check('kapanış kartı: "İNİŞ BAŞARILI" yalnız başarılı sonuçla; sonuç yoksa temas hızı yazılmaz', yok[0] === 'GÖREV SONA ERDİ' && !yok[1] && iyi[0] === 'İNİŞ BAŞARILI' && iyi[1] && kotu[0] === 'GÖREV SONA ERDİ', JSON.stringify([yok, iyi, kotu]));
}

// ---------------------------------------------------------------- 2) dışa aktarıcı
class Parca { constructor(o) { Object.assign(this, o); this.byteLength = 64; } copyTo(d) { new Uint8Array(d.buffer || d, d.byteOffset || 0, 64).fill(7); } }
globalThis.EncodedVideoChunk = globalThis.EncodedAudioChunk = Parca;
globalThis.VideoFrame = class { constructor(c, o) { this.timestamp = o.timestamp; } close() {} };
const S = { sesHatasi: false, sesKapandi: 0 };
class Kodlayici {
  constructor(h) { this.h = h; this.state = 'configured'; this.encodeQueueSize = 0; this.n = 0; }
  configure(c) { this.c = c; } close() { this.state = 'closed'; } addEventListener() {}
}
globalThis.VideoEncoder = class extends Kodlayici {
  static async isConfigSupported(c) { return { supported: c.codec.startsWith('vp09'), config: c }; }
  encode(f) { this.h.output(new Parca({ type: this.n++ % 60 ? 'delta' : 'key', timestamp: f.timestamp, duration: 33333 }), { decoderConfig: { codec: this.c.codec, codedWidth: this.c.width, codedHeight: this.c.height, colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } } }); }
  async flush() {}
};
globalThis.AudioData = class { constructor(o) { this.timestamp = o.timestamp; } close() {} };
globalThis.AudioEncoder = class extends Kodlayici {
  static async isConfigSupported(c) { return { supported: c.codec === 'mp4a.40.2', config: c }; }
  encode(d) { this.h.output(new Parca({ type: 'key', timestamp: d.timestamp, duration: 100000 }), { decoderConfig: { codec: this.c.codec, sampleRate: 48000, numberOfChannels: 2, description: new Uint8Array([17, 144]) } }); }
  async flush() { if (S.sesHatasi) throw new Error('kodlayıcı düştü'); } close() { super.close(); S.sesKapandi++; }
};
const param = () => new Proxy(function () {}, { get: (_, k) => (k === 'value' ? 0 : k === Symbol.toPrimitive ? () => 0 : param()), set: () => true, apply: () => param() });
globalThis.OfflineAudioContext = class { constructor(c, n, r) { this.len = n; this.sampleRate = r; return new Proxy(this, { get: (t, k) => (k in t ? t[k] : k === 'currentTime' ? 0 : k === 'then' ? undefined : (...a) => (k === 'createBuffer' ? { getChannelData: () => new Float32Array(a[1]) } : param()))}); }
  suspend() { return { then() {} }; } async startRendering() { if (S.iptal) S.iptal(); return { length: this.len, getChannelData: () => new Float32Array(this.len) }; } };
function disa(o = {}) {
  const el = { width: 0, height: 0 }, T = { kare: 0 };
  const cin = { on: false, state: 'idle', ui: { root: dugum() }, shot: null, start: async () => { cin.on = true; cin.state = 'run'; return true; }, stop: () => { cin.on = false; cin.state = 'idle'; } };
  const gl = { MAX_RENDERBUFFER_SIZE: 1, MAX_VIEWPORT_DIMS: 2, MAX_TEXTURE_SIZE: 3, getParameter: (p) => (p === 2 ? [8192, 8192] : 8192) };
  T.cin = cin; T.X = new X.Exporter({ world: { cine: {}, renderer: { getContext: () => gl, domElement: el }, render() {} }, cinema: cin, appEl: dugum(), resize: () => { el.width = 320; el.height = 180; }, send() {},
    step: async () => { T.kare++; if (o.kare) o.kare(T); if (T.kare === (o.son || 6)) cin.state = 'ended'; } });
  T.run = (r = {}) => T.X.run({ cut: {}, size: [320, 180], fps: 30, audio: true, ...r }).then((v) => ({ v }), (e) => ({ e }));
  return T;
}
globalThis.fetch = async () => { throw new Error('ağ yok'); };
{
  const n = await disa().run();
  check('dışa aktarım: fragman doğal bitince video (son kart dahil) teslim edilir', n.v && n.v.blob.size > 1000 && n.v.frames === 6 + 180 && !n.v.audioFailed && n.v.codec === 'VP9 + AAC', n.e ? n.e.stack : JSON.stringify(n.v));
  const gercek = Date.now.bind(Date), yavas = () => { const b = gercek() + 10; while (gercek() < b) { /* yavaş makine */ } }, olcum = [];
  await disa({ son: 30, kare: yavas }).run({ audio: false, onProgress: (p) => { if (p.phase === 'video') olcum.push([p.elapsed, gercek() / 1000]); } });
  const [panel, ger] = [0, 1].map((k) => olcum.at(-1)[k] - olcum[0][k]);
  check('dışa aktarımın hızı ve kalan süresi gerçek saatle ölçülür (sanal saatle hep ×1 çıkardı)', Math.abs(panel - ger) < 0.05 * ger, `panel ${panel.toFixed(2)} s, gerçek ${ger.toFixed(2)} s`);
  const d = await disa({ kare: (T) => { if (T.kare === 4) T.cin.stop(); } }).run();
  check('dışa aktarım sürerken fragman durdurulursa yarım video "hazır" diye verilmez: iptal', d.e && d.e.code === 'cancel', JSON.stringify(d.v || d.e.code));
  S.sesHatasi = true; const k0 = S.sesKapandi, s = await disa().run(); S.sesHatasi = false;
  check('ses kodlanamazsa bitmiş görüntü atılmaz: video sessiz verilir, audioFailed bildirilir, kodlayıcı kapanır', s.v && s.v.blob.size > 1000 && s.v.audioFailed === true && s.v.codec === 'VP9' && S.sesKapandi === k0 + 1, s.e && s.e.stack);
  const OAC = globalThis.OfflineAudioContext; globalThis.OfflineAudioContext = undefined; const y = await disa().run(); globalThis.OfflineAudioContext = OAC;
  check('ses hiç üretilemezse de (tek örnek yok) dosya sessiz olarak kapanır', y.v && y.v.audioFailed === true && y.v.blob.size > 1000, y.e && y.e.stack);
  const c = disa(); S.iptal = () => c.X.cancel(); const ci = await c.run(); S.iptal = null;
  check('ses aşamasında iptal işler', ci.e && ci.e.code === 'cancel' && !c.X.busy);
}
{
  let reddedilen = 0; const yakala = () => { reddedilen++; }; process.on('unhandledRejection', yakala);
  const w = { write: async () => { throw new Error('disk dolu'); }, close: async () => {}, abort: async () => { w.iptal = true; } };
  const J = await disa().run({ handle: { createWritable: async () => w, getFile: async () => ({ size: 1 }) } });
  // muxer ilk parçayı 16 MB'de yazar: kısa denemede yazma hatası kapanışta görülür
  check('diske yazılamazsa sonuç "disk" hatasıdır, dosya bırakılmaz, sahipsiz ret oluşmaz', J && J.e && J.e.code === 'disk' && w.iptal && !reddedilen, JSON.stringify(J && (J.v || J.e.code)));
  let hata = null; const K = new X.DiskSink({ write: async () => { throw new Error('dolu'); } }, (e) => { hata = e; }); K.write(new Uint8Array(10), 0); K.write(new Uint8Array(5), 10); const dolu = K.bekleyen; await K.bitti();
  check('dosya hedefi: ilk ret hemen bildirilir, bekleyen bayt sayılır ve boşalır', dolu === 15 && hata && K.bekleyen === 0);
  process.off('unhandledRejection', yakala);
}
{
  const t0 = Date.now(), bos = await X.embedFonts(['Exo'], () => new Promise(() => {}), { ms: 60 });
  check('yazı tipi sunucusu yanıt vermezse süre sınırında yerel yazı tipine geçilir', bos === '' && Date.now() - t0 < 1000);
  const ac = new AbortController(); setTimeout(() => ac.abort(), 30); const t1 = Date.now(); await X.embedFonts(['Exo'], () => new Promise(() => {}), { signal: ac.signal });
  check('yazı tipi beklenirken iptal hemen işler', Date.now() - t1 < 1000);
  const T = disa(); const p = T.run(); T.X.cancel(); const r = await p;
  check('hazırlıkta iptal: kısa sürede "cancel", yeni kayıt başlatılabilir', r.e && r.e.code === 'cancel' && !T.X.busy);
}

// ---------------------------------------------------------------- 3) ses, masa
{
  // sahte AudioParam: zaman çizelgesi (setTarget hedefleri) tutulur
  let an = 0; const P2 = () => { const L = []; return { L, get value() { let v = 0; for (const [t, x] of L) if (t <= an) v = x; return v; }, set value(v) { L.push([an, v]); }, setTargetAtTime(v, t) { L.push([t, v]); }, setValueAtTime(v, t) { L.push([t, v]); }, linearRampToValueAtTime(v, t) { L.push([t, v]); }, exponentialRampToValueAtTime() {}, cancelScheduledValues(t) { for (let i = L.length - 1; i >= 0; i--) if (L[i][0] >= t) L.splice(i, 1); } }; };
  const dg = () => { const n = {}; return new Proxy(n, { get: (t, k) => (k in t ? t[k] : /^(gain|frequency|detune|Q|threshold|ratio|offset)$/.test(k) ? (t[k] = P2()) : () => {}), set: (t, k, v) => { t[k] = v; return true; } }); };
  const ctx = new Proxy({ sampleRate: 48000, state: 'running' }, { get: (t, k) => (k === 'currentTime' ? an : k in t ? t[k] : k === 'startRendering' ? () => {} : (...a) => (k === 'createBuffer' ? { getChannelData: () => new Float32Array(a[1]) } : dg())) });
  const si = globalThis.setInterval; let aralik = 0; globalThis.setInterval = (...a) => { aralik++; return si(...a); };
  const a = new A.CineAudio({ mood: 'gizem' }); a.start(ctx);
  an = 4; a.chapter(3); an = 5; a.setMix({ mood: 'off' }); an = 20;
  check('müzik kapatılınca bölüm kabarmasının ileriki adımı onu geri açmaz', a.music.gain.value === 0, String(a.music.gain.value));
  a.setMix({ mood: 'umut' }); a.land(); an = 21; a.setMix({ mood: 'off' }); an = 60; const kapali = a.music.gain.value === 0;
  a.setMix({ mood: 'gizem' }); an = 90; const acik = a.music.gain.value > 0.2; globalThis.setInterval = si;
  check('temastan sonra kapatma da kalıcı; yeniden açınca müzik gelir; çevrimdışı üretimde çan zamanlayıcısı kurulmaz', kapali && acik && aralik === 0, JSON.stringify({ kapali, acik, aralik }));
}
{
  check('metin süzgeci: yarım emoji ve XML\'de geçersiz kodlar videoyu düşürmez, geçerli emoji kalır',
    ['A\ud800B', '\udc00', 'x\uffffy\ufffe', '😀 Ay'].every((s) => { try { encodeURIComponent(P.cleanText(s, 40)); return !/[\ufffe\uffff]/.test(P.cleanText(s, 40)); } catch (e) { return false; } }) && P.cleanText('😀 Ay', 40) === '😀 Ay' && P.normalize({ title: 'A\ud800B' }).title === 'A\ufffdB' && [...P.cleanText('😀'.repeat(9), 4)].length === 4);
  const { ProducerDesk } = await import('../js/producerui.js'), M = ProducerDesk.prototype;
  const masa = () => ({ cut: P.normalize({}), hist: new P.History(), h: { onChange() {} }, bant: '', kayit: 0, fill() {}, say() {}, flashSaved() { this.kayit++; }, setBanner(t) { this.bant = t; }, sakla: M.sakla, update: M.update, duzenle: M.duzenle, undo: M.undo, restore: M.restore });
  const m = masa(), dp = globalThis.localStorage, yaz = dp.setItem; dp.setItem = () => { throw new Error('kota'); };
  m.update((c) => { c.title = 'X'; }, 'title'); const uyari = m.kayit === 0 && /saklanamıyor/.test(m.bant); dp.setItem = yaz; m.update((c) => { c.title = 'XY'; }, 'title');
  check('kurgu saklanamıyorsa "Kaydedildi" denmez, uyarı durur; ilk başarılı kayıtta kalkar', uyari && m.kayit === 1 && m.bant === '');
  const n = masa(); n.update((c) => { c.hWeight = 'bold'; }, 'hWeight'); n.update((c) => { c.hWeight = Object.keys(P.WEIGHTS).find((k) => k !== 'bold' && k !== 'normal'); }, 'hWeight'); const secim = n.hist.past.length;
  for (const t of ['A', 'Ay', 'Ay ', 'Ay g']) n.duzenle(() => n.update((c) => { c.title = t; }, 'title'));
  check('art arda seçimler ayrı geri alma adımlarıdır, yazma tek adım', secim === 2 && n.hist.past.length === 3, `${secim}, ${n.hist.past.length}`);
  // sürgü: odaktayken geri alınca topuz da modele döner
  globalThis.document.createElement = () => { const e = { ...dugum(), value: '', hidden: false }; return e; };
  let v = 1; const s = M.slider.call({ duzenle: M.duzenle, hist: n.hist }, 'Tempo', [0.5, 2, 0.05], () => v, (x) => { v = x; }, String, { def: 1 });
  void s; check('sürgü topuzu, sürükleme dışında (geri alma, varsayılana dönüş) her zaman modele uyar', /if \(!surukleniyor\) r\.value/.test(M.slider.toString()));
}
console.log(fail ? `\n${fail} HATA` : '\nTAMAM');
process.exit(fail ? 1 : 0);
