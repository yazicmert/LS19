// roket kabuğunun boyası: kaynaklardan okunan düzen (lib/roketCizim/) tuvale katman katman boyanır; hazır resim ya da fotoğraf kullanılmaz.
// Yatay eksen açıdır (derece; 0 = +Z, dışarıdan bakınca sağa artar), düşey eksen parçanın tabanından yükseklik (metre).
// Katman: { t: tür, y: [alt, üst], a: [sol, sağ], c: renk, yz: [pürüz, metallik] }. yz verilen katman yüzey haritasına da boyanır.

const TAU = 360, BOY = { en: 1024, boy: 2048 };                            // dokunun en büyük kenarları (piksel)
// yinelenebilir rastgelelik: köpük ve kir lekeleri her açılışta aynı yerde
const rasgele = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

const YILDIZ = (c, x, y, r) => { c.beginPath(); for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2, q = k % 2 ? r * 0.4 : r; c.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); } c.fill(); };
const yatay = (...renkler) => (c, w, h) => renkler.forEach((r, k) => { c.fillStyle = r; c.fillRect(0, (k * h) / renkler.length, w, h / renkler.length + 0.5); });
const dikey = (...renkler) => (c, w, h) => renkler.forEach((r, k) => { c.fillStyle = r; c.fillRect((k * w) / renkler.length, 0, w / renkler.length + 0.5, h); });
// bayraklar: [en / boy, çizim]. Küçük göründükleri için yıldız ve armalar sadeleştirilir
export const BAYRAK = {
  US: [1.9, (c, w, h) => { yatay(...Array.from({ length: 13 }, (_, k) => (k % 2 ? '#fff' : '#b22234')))(c, w, h); c.fillStyle = '#3c3b6e'; c.fillRect(0, 0, w * 0.4, (h * 7) / 13); c.fillStyle = '#fff'; for (let k = 0; k < 20; k++) YILDIZ(c, w * (0.045 + 0.077 * (k % 5)), h * (0.07 + 0.135 * Math.floor(k / 5)), h * 0.035); }],
  CN: [1.5, (c, w, h) => { c.fillStyle = '#de2910'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffde00'; YILDIZ(c, w / 6, h / 4, h * 0.15); [[1 / 3, 0.1], [0.4, 0.2], [0.4, 0.35], [1 / 3, 0.45]].forEach(([x, y]) => YILDIZ(c, w * x, h * y, h * 0.05)); }],
  RU: [1.5, yatay('#fff', '#0039a6', '#d52b1e')], JP: [1.5, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#bc002d'; c.beginPath(); c.arc(w / 2, h / 2, h * 0.3, 0, 7); c.fill(); }],
  IN: [1.5, (c, w, h) => { yatay('#ff9933', '#fff', '#138808')(c, w, h); c.strokeStyle = '#000080'; c.lineWidth = h * 0.02; c.beginPath(); c.arc(w / 2, h / 2, h * 0.13, 0, 7); c.stroke(); }],
  FR: [1.5, dikey('#0055a4', '#fff', '#ef4135')], IT: [1.5, dikey('#009246', '#fff', '#ce2b37')], UA: [1.5, yatay('#0057b7', '#ffd700')],
  NZ: [2, (c, w, h) => { c.fillStyle = '#00247d'; c.fillRect(0, 0, w, h); c.fillStyle = '#cc142b'; [[0.75, 0.2], [0.65, 0.45], [0.85, 0.4], [0.75, 0.8]].forEach(([x, y]) => YILDIZ(c, w * x, h * y, h * 0.09)); }],
  EU: [1.5, (c, w, h) => { c.fillStyle = '#003399'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffcc00'; for (let k = 0; k < 12; k++) YILDIZ(c, w / 2 + (h / 3) * Math.sin((k * Math.PI) / 6), h / 2 - (h / 3) * Math.cos((k * Math.PI) / 6), h * 0.055); }],
};

// tür → boyama. K: { c bağlam, X(derece), Y(metre), mx, my (piksel / metre), W, H }; k: katman
const TUR = {
  bant({ c, X, Y }, { y, a = [0, TAU] }) { c.fillRect(X(a[0]), Y(y[1]), X(a[1]) - X(a[0]), Y(y[0]) - Y(y[1])); },
  // satranç: n sütun, sira satır; ilk kare k (0 ya da 1) ile kayar
  dama(K, { y, n, sira = 1, k = 0, a: [a0, a1] = [0, TAU] }) {
    const g = (a1 - a0) / n, h = (y[1] - y[0]) / sira;
    for (let s = 0; s < sira; s++) for (let i = (s + k) % 2; i < n; i += 2) TUR.bant(K, { y: [y[0] + s * h, y[0] + (s + 1) * h], a: [a0 + i * g, a0 + (i + 1) * g] });
  },
  // çepeçevre n dikey şerit: g genişlik (derece), k ilk şeridin ortası
  serit(K, { y, n, g, k = 0 }) { for (let i = 0; i < n; i++) { const m = k + (i * TAU) / n; TUR.bant(K, { y, a: [m - g / 2, m + g / 2] }); } },
  // yatay ince halkalar (kaynak dikişi, birleşim): y yükseklikleri, w kalınlık (m)
  halka({ c, Y, W, my }, { y, w = 0.03 }) { for (const h of y) c.fillRect(0, Y(h) - Math.max(1, w * my) / 2, W, Math.max(1, w * my)); },
  // boydan boya ince kirişler (stringer): n tane
  kiris({ c, X, Y, W }, { y, n, w = 0.35 }) { for (let i = 0; i < n; i++) c.fillRect(X((i * TAU) / n), Y(y[1]), (W / n) * w, Y(y[0]) - Y(y[1])); },
  // çapraz çubuklu açık kafes (ara kademe): koyu boşluk üstünde n çapraz çift, w çubuk kalınlığı (m)
  kafes({ c, W, X, Y, my }, { y, n, w = 0.12, cubuk = '#d9dbdc' }) {
    c.fillRect(X(0), Y(y[1]), W, Y(y[0]) - Y(y[1])); c.strokeStyle = cubuk; c.lineWidth = Math.max(1.5, w * my);
    for (let i = 0; i < n; i++) for (const yon of [-1, 1]) { const g = TAU / n, a = (i + 0.5) * g; c.beginPath(); c.moveTo(X(a - (yon * g) / 2), Y(y[0])); c.lineTo(X(a + (yon * g) / 2), Y(y[1])); c.stroke(); }
  },
  // [açı, yükseklik] çokgeni; kavis: köşeler yuvarlanır (iki kez yazılan köşe sivri kalır)
  cokgen({ c, X, Y }, { p, kavis }) {
    const P = p.map(([a, h]) => [X(a), Y(h)]), orta = (i) => { const [q, r] = [P[i % P.length], P[(i + 1) % P.length]]; return [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2]; };
    c.beginPath();
    if (kavis) { c.moveTo(...orta(P.length - 1)); P.forEach((q, i) => c.quadraticCurveTo(...q, ...orta(i))); } else P.forEach((q) => c.lineTo(...q));
    c.fill();
  },
  // yazı: y ortası, h harf boyu (m), a ortasının açısı; dik: harfler üst üste, yan: yukarı doğru okunur (-1: aşağı)
  yazi({ c, X, Y, mx, my }, { s, y, a, h, dik, yan, kalin = 700, sik = 1, aralik = 1.25 }) {
    c.save(); c.translate(X(a), Y(y)); c.scale(mx / my, 1); if (yan) c.rotate((-yan * Math.PI) / 2); c.scale(sik, 1);
    c.font = `${kalin} ${h * my * 1.38}px "Helvetica Neue", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const harf = dik ? [...s] : [s];
    harf.forEach((x, k) => c.fillText(x, 0, (k - (harf.length - 1) / 2) * h * my * aralik)); c.restore();
  },
  bayrak({ c, X, Y, mx, my }, { u, y, a, w }) { const [oran, ciz] = BAYRAK[u]; c.save(); c.translate(X(a) - (w * mx) / 2, Y(y) - ((w / oran) * my) / 2); ciz(c, w * mx, (w / oran) * my); c.restore(); },
  // düzensiz lekeler (püskürtme köpük, is): n tane, r en büyük yarıçap (m), o saydamlık
  benek({ c, W, Y, mx, my }, { y, n, r, o = 0.12, tohum = 7 }) {
    const R = rasgele(tohum); c.globalAlpha = o;
    for (let i = 0; i < n; i++) { const q = r * (0.3 + 0.7 * R()); c.beginPath(); c.ellipse(R() * W, Y(y[0] + (y[1] - y[0]) * R()), q * mx, q * my * (0.6 + R()), 0, 0, 7); c.fill(); }
    c.globalAlpha = 1;
  },
  gecis({ c, X, Y }, { y, a = [0, TAU], c: [alt, ust] }) { const g = c.createLinearGradient(0, Y(y[0]), 0, Y(y[1])); g.addColorStop(0, alt); g.addColorStop(1, ust); c.fillStyle = g; c.fillRect(X(a[0]), Y(y[1]), X(a[1]) - X(a[0]), Y(y[0]) - Y(y[1])); },
};
const BUTUN = new Set(['halka', 'kiris', 'dama', 'benek']);                    // çepeçevre türler dikişte yinelenmez
export const BOYA_TURLERI = Object.keys(TUR);

// parçanın doku boyu: metre başına piksel iki yönde yakın; telefonda yarım (olcek)
export function dokuBoyu({ l, d }, olcek = 1) {
  const kat = (x, ust) => Math.min(ust, 2 ** Math.ceil(Math.log2(Math.max(x, 64))));
  const px = 64 * olcek;                                                    // istenen piksel / metre
  return [kat(Math.PI * d * px, BOY.en * olcek), kat(l * px, BOY.boy * olcek)];
}
const tek = (ks) => (Array.isArray(ks) ? ks : [ks]);
// bir katmanı her tekrar açısında ve 0/360 dikişinin iki yanında boyar
function katman(K, k, renk) {
  for (const kay of tek(k.tekrar ?? 0)) {
    for (const tur of BUTUN.has(k.t) && !k.a ? [0] : [-TAU, 0, TAU]) {
      const c = K.c; c.fillStyle = renk;
      TUR[k.t]({ ...K, X: (a) => ((a + kay + tur) / TAU) * K.W }, k);
    }
  }
}
// tuvali boyar. yuzey: renk yerine pürüz/metallik haritası (yeşil kanal pürüz, mavi metallik)
export function boya(c, W, H, { l, d }, gorunum, yuzey = false) {
  const K = { c, W, H, Y: (y) => H * (1 - y / l), mx: W / (Math.PI * d), my: H / l }, yz = ([p, m]) => `rgb(0,${Math.round(p * 255)},${Math.round(m * 255)})`;
  c.fillStyle = yuzey ? yz(gorunum.yz || [0.55, 0.05]) : gorunum.zemin; c.fillRect(0, 0, W, H);
  for (const k of gorunum.boya || []) {
    if (!yuzey) katman(K, k, typeof k.c === 'string' ? k.c : '#000');
    else if (k.yz) katman(K, k.t === 'gecis' ? { ...k, t: 'bant' } : k, yz(k.yz));
  }
}

const tuval = (W, H) => Object.assign(document.createElement('canvas'), { width: W, height: H });
function doku(THREE, W, H, ciz, renk) {
  const el = tuval(W, H); ciz(el.getContext('2d'));
  const t = new THREE.CanvasTexture(el); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; if (renk) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const HAZIR = new WeakMap();                                                // parça → dokuları (kesit ve eş yan iticiler aynı dokuyu kullanır)
// parçanın malzemesi: boyalı doku; farklı yüzeyleri (çıplak metal, karo) varsa pürüz/metallik haritası da
export function boyaMalzemesi(THREE, parca) {
  const G = parca.gorunum;
  if (!HAZIR.has(parca)) {
    const [W, H] = dokuBoyu(parca, window.innerWidth < 700 ? 0.5 : 1), ciz = (yuzey) => (c) => boya(c, W, H, parca, G, yuzey);
    HAZIR.set(parca, { map: doku(THREE, W, H, ciz(false), true), yuzey: (G.boya || []).some((k) => k.yz) ? doku(THREE, W, H, ciz(true), false) : null });
  }
  const { map, yuzey } = HAZIR.get(parca), [p, m] = yuzey ? [1, 1] : G.yz || [0.55, 0.05];
  return new THREE.MeshStandardMaterial({ map, roughness: p, metalness: m, roughnessMap: yuzey, metalnessMap: yuzey });
}
