// Bütün 2B grafiklerin çizim örnekleri: [ad, yükseklik (0: kare), { durum: (tuval) → çizim }]. test_grafik.js kayıt tutan sahte tuvalle Node'da koşturur;
// aynı dosya tarayıcıda gerçek tuvale de çizer (görüntüyle inceleme). Panel kurulmaz: yöntemler boş nesneye ödünç verilir.
export function sahneler({ LineChart, AyMC, ControlPanel, DeflectUI, ImpactUI, LagrangeUI, SkyUI, G }) {
  const oyna = (C, alan) => Object.assign(Object.create(C.prototype), alan);
  const { document } = globalThis, q$ = document.querySelector.bind(document), yer = {};
  document.querySelector = (s) => yer[s] || q$(s) || (yer[s] = { hidden: false, textContent: '' });
  const cizgi = (x, y, log) => (cv) => { const c = new LineChart(cv, log ? 'İrtifa' : 'Hız', log ? 'km' : 'km/s', log); c.set(x, y); c.draw(); return c; };
  const seri = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
  const mc = (runs, opts) => (cv) => { yer['#mcScatter'] = cv; oyna(AyMC, { runs, opts }).draw(); };
  const tohum = (k) => { let s = k; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
  const kosu = (n, vmax, ek = {}) => { const r = tohum(7); return Array.from({ length: n }, (_, i) => ({ ok: vmax < 3 || i % 5 > 0, pos: [(r() - 0.5) * 60, (r() - 0.5) * 40], vh: r() * vmax, vz: -r() * vmax, landing: ['opt', 'free', 'zem'][i % 3], ...ek })); };
  const SAP = { r: { b0: { xi: 2100, zeta: -38000, bE: 9300, vinf: 5.8, rp: 38000 }, dXi: 300, dZeta: 9000, dvMps: 0.012, leadDays: 200, enc: null, sweep: seri(60, (k) => ({ lead: 10 ** (0.3 + 3.2 * k), shift: 10 ** (0.5 + 4.2 * k) })) }, p: { hypo: false, method: 'kinetic', days: 0 } };
  const mcS = { kQ: [0.6, 1, 1.5], SB: [[250 ** 2, 0], [0, 900 ** 2]] };
  const sap = (yontem, id, alan) => (cv) => { yer[id] = cv; oyna(DeflectUI, alan)[yontem](); };
  const bd = (r, p = {}, m = null) => sap('drawBplane', '#dfBplane', { result: { ...SAP.r, ...r }, lastP: { ...SAP.p, ...p }, mc: m });
  const sw = (r) => sap('drawSweep', '#dfSweep', { result: { ...SAP.r, ...r }, lastP: SAP.p });
  const ork = (nL, nT, bE) => ({ nL, nT, h: 10 * 86400, j0: 6, L0: 8.2e8, bE, shift: Float64Array.from({ length: nL * nT }, (_, k) => (k % 7 ? 10 ** (k % 5) : NaN)), best: { i: nL - 1, j: 2 } });
  const egri = (n, gun, hp, ha) => ({ ecc: ha > hp + 50 ? 0.2 : 0.001, epochMs: Date.now() - Math.min(3, gun / 3) * 864e5, curve: seri(n, (k) => [gun * k, 120 + (hp - 120) * (1 - k) ** 0.4, 120 + (ha - 120) * (1 - k) ** 0.4]) });
  const tel = (o, ek = {}) => ({ t: 1, R: 6378, r: 6378 + 400, isMoon: false, orbit: { e: 0.001, p: 6778, rp: 6771, ra: 6785, altPeri: 393, altApo: 407, nu: 1, ...o }, ...ek });
  const kp = (yontem, cvAd, t, trail = []) => (cv) => oyna(ControlPanel, { [cvAd]: cv, trail, s: {} })[yontem](t);
  const inis = (h, vz) => tel({}, { land: { h, vz, vh: 0.0005, aNet: 0.0025, stopMargin: h - (vz * vz) / 0.005 } });
  const lg = (st, ek = {}) => { const S = G.systemOf(st.sys || 'em', 0.0121), u = oyna(LagrangeUI, { shown: true, P: G.points(S.mu), st: { sys: 'em', mu: 0.0121, point: 'L1', step: 1, view: null, proj: 'xy', Cj: 3.17, ...st }, run: null, halo: null, ...ek }); return u; };
  const harita = (st, ek) => (cv) => { yer['#lgMap'] = cv; lg(st, ek).drawNow(); };
  const uzak = (T, d0, dm, lin) => (cv) => { yer['#lgDist'] = cv; const n = 200, run = { tEnd: T, t: seri(n, (k) => T * k), d: seri(n, (k) => d0 * (dm / d0) ** k), pts: [], nearKm: 58000, growthLin: lin, d0Km: d0 }; lg({ step: 3 }, { run }).drawDistNow(); };
  const gecis = (az0, az1, elm, dk) => (cv) => { const n = 60, t0 = Date.UTC(2026, 0, 5, 18, 0), path = seri(n, (k) => ({ ms: t0 + dk * 60e3 * k, az: az0 + (az1 - az0) * k, el: elm * Math.sin(Math.PI * k), vis: k > 0.2 && k < 0.6, sunlit: k < 0.6 }));
    oyna(SkyUI, { tracker: { observer: { tz: 'Europe/Istanbul' } } }).drawSky({ visible: true, path, rise: { ms: t0 }, set: { ms: t0 + dk * 60e3 }, max: { ms: t0 + dk * 30e3, el: elm } }, cv); };
  const GEC = { meta: { eksen: seri(60, (k) => k * 420), adimGun: 7, t0Gun: 20000 }, seri: {}, sats: {} };
  const gecmis = (ser, h) => (cv) => oyna(ImpactUI, {}).drawHist(cv, ser, h, GEC.meta);
  const alcalan = seri(60, (k) => 6378.135 + 550 - 60 * k * k), delik = alcalan.map((v, i) => (i > 20 && i < 45 ? null : v));

  return [
    ['görev irtifası', 170, { 'sıradan': cizgi(seri(500, (k) => 100 * k), seri(500, (k) => 10 ** (5.6 * k)), true), 'yüzeyde': cizgi(seri(50, (k) => k), seri(50, () => 0.001), true), 'tek nokta': cizgi([0], [5], true), 'boş': cizgi([], [], true), 'eksik örnek': cizgi(seri(50, (k) => k), seri(50, (k) => (k > 0.4 && k < 0.5 ? NaN : 300 * k + 1)), true), 'uzun görev': cizgi(seri(50, (k) => 2400 * k), seri(50, (k) => 10 ** (6 * k)), true) }],
    ['görev hızı', 170, { 'sıradan': cizgi(seri(500, (k) => 100 * k), seri(500, (k) => 11 * (1 - k) + 0.3), false), 'çok yavaş': cizgi(seri(50, (k) => 0.01 * k), seri(50, (k) => 0.002 * k), false), 'sıfır': cizgi(seri(50, (k) => k), seri(50, () => 0), false) }],
    ['dağılım denemesi', 170, { 'sıradan': mc(kosu(50, 1), { landings: ['opt'] }), 'karşılaştırma': mc(kosu(90, 1.2), { cmp: true, landings: ['opt', 'free', 'zem'] }), 'çarpma': mc([...kosu(20, 1), { ok: false, pos: [40, 900], vh: 1.2, vz: -1650 }], { landings: ['opt'] }), 'tek uçuş': mc(kosu(1, 1), { landings: ['opt'] }), 'uçuş yok': mc([], {}) }],
    ['kontrol yörüngesi', 200, { 'dairesel': kp('drawOrbit', 'orbitCv', tel({})), 'aktarma': kp('drawOrbit', 'orbitCv', tel({ e: 0.967, p: 13000, rp: 6563, ra: 392000, altPeri: 185, altApo: 385600, nu: 2.9 }, { r: 150000 })), 'hiperbol': kp('drawOrbit', 'orbitCv', tel({ e: 1.4, p: 4400, rp: 1840, ra: Infinity, altPeri: 103, altApo: null, nu: -1.8 }, { isMoon: true, R: 1737, r: 9000 })), 'yörünge altı': kp('drawOrbit', 'orbitCv', tel({ e: 0.95, p: 200, rp: 100, ra: 1790, altPeri: -1637, altApo: 53, nu: 3 }, { isMoon: true, R: 1737, r: 1760 })) }],
    ['iniş faz düzlemi', 200, { 'yaklaşma': kp('drawPhase', 'phaseCv', inis(0.8, -0.03), seri(80, (k) => ({ t: k, v: -60 + 40 * k, h: 2800 - 2000 * k }))), 'sınır dışı hız': kp('drawPhase', 'phaseCv', inis(2.5, -0.4), seri(80, (k) => ({ t: k, v: -600 + 200 * k, h: 2900 - 400 * k }))), 'yukarıda': kp('drawPhase', 'phaseCv', inis(20, -0.1)) }],
    ['B-düzlemi', 0, { 'sıradan': bd({}, {}, mcS), 'küçük kayma': bd({ dXi: 0.4, dZeta: 3 }, {}, mcS), 'varsayım': bd({}, { hypo: true }, { kQ: [0.5, 1, 1.6], SB: null }), 'sağa kayma': bd({ dXi: 90000, dZeta: 10 }, {}, null), 'kaymasız': bd({ dXi: 0, dZeta: 0 }, {}, null) }],
    ['saptırma süresi', 170, { 'sıradan': sw({}), 'küçük': sw({ dvMps: 1e-7, sweep: seri(60, (k) => ({ lead: 10 ** (0.3 + 3.2 * k), shift: 10 ** (-6 + 4 * k) })) }), 'büyük': sw({ sweep: seri(60, (k) => ({ lead: 10 ** (0.3 + 3.6 * k), shift: 10 ** (2 + 5 * k) })) }), 'kısa süre': sw({ leadDays: 2, sweep: seri(9, (k) => ({ lead: 1 + 3 * k, shift: 1 + 9 * k })) }) }],
    ['fırlatma penceresi', 170, { 'sıradan': sap('drawPork', '#dfPork', { pc: ork(60, 30, 5000) }), 'dar pencere': sap('drawPork', '#dfPork', { pc: ork(4, 5, 10) }), 'çözümsüz': sap('drawPork', '#dfPork', { pc: { ...ork(30, 20, 10), shift: new Float64Array(600).fill(NaN), best: null } }) }],
    ['yeniden giriş eğrisi', 150, { 'aylar': (cv) => oyna(ImpactUI, {}).drawCurve(cv, egri(60, 200, 340, 360)), 'yıllar': (cv) => oyna(ImpactUI, {}).drawCurve(cv, egri(60, 9000, 700, 720)), 'eksantrik': (cv) => oyna(ImpactUI, {}).drawCurve(cv, egri(60, 3000, 250, 35800)), 'saatler': (cv) => oyna(ImpactUI, {}).drawCurve(cv, egri(8, 0.6, 130, 140)) }],
    ['geçmiş yörünge', 120, { 'sıradan': gecmis(alcalan, { slopeKmDay: -0.28, segDays: 420 }), 'boşluklu': gecmis(delik, { slopeKmDay: -0.28, segDays: 100 }), 'dik son eğim': gecmis(alcalan, { slopeKmDay: -1.5, segDays: 30 }), 'sabit': gecmis(alcalan.map(() => 6928.1), null) }],
    ['Lagrange haritası', 260, { 'Dünya–Ay': harita({}), 'Güneş–Dünya': harita({ sys: 'se' }), 'enerji': harita({ step: 2 }), 'deney': harita({ step: 3, point: 'L4' }, { run: { pts: seri(80, (k) => [0.4879 + 0.1 * Math.cos(9 * k), 0.866 + 0.1 * Math.sin(9 * k), 0]) } }), 'halo': harita({ step: 4, proj: 'yz' }, { halo: { pts: seri(80, (k) => [1.1 + 0.05 * Math.cos(6.28 * k), 0.1 * Math.sin(6.28 * k), 0.05 * Math.cos(6.28 * k)]) } }) }],
    ['Lagrange uzaklığı', 170, { 'sıradan': uzak(60, 10, 4e5, 0.35), 'kararlı': uzak(365, 1000, 9000, 0), 'küçük hata': uzak(20, 0.01, 3, 0.4), 'uzun': uzak(3650, 1, 2e8, 0.03) }],
    ['geçişin gökyüzü yolu', 0, { 'yüksek': gecis(210, 40, 74, 10), 'alçak': gecis(300, 340, 11, 5), 'başucu': gecis(180, 0, 89, 11), 'doğu': gecis(60, 120, 30, 7) }],
  ];
}
