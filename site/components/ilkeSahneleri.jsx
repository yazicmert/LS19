// ölçme yöntemlerinin küçük şemaları (300 × 170 birim). Durağan hâli tamamlanmış şemadır; .ilk[data-oynar] altında globals.css'teki hareketler adım adım kurar.
// Renkler ve boylar temsilidir. --i: sıra (gecikme bundan hesaplanır). s: i18n alt.how.on (şemadaki yazılar)
const TAYF = ['mor', 'mavi', 'camgobegi', 'yesil', 'sari', 'turuncu', 'kirmizi'];
const renk = (ad) => `var(--${ad})`;
const sira = (i) => ({ '--i': i });

const Yazi = ({ x, y, uc = 'middle', className, children }) => <text x={x} y={y} textAnchor={uc} className={className}>{children}</text>;
const Yildiz = ({ x, y, r = 4 }) => <circle cx={x} cy={y} r={r} fill={renk('isik')} />;
const Seritler = ({ x, y, w, h }) => TAYF.map((ad, i) => <rect key={ad} x={x + i * w} y={y} width={w + 0.4} height={h} fill={renk(ad)} />);

// iki kollu sarmal gökada, 14 × 14 göz: 0 boş, 1 kol, 2 iç, 3 çekirdek
const GOKADA = ['00000011000000', '00011111000000', '00111100000000', '01111000000000', '01110001110000', '01110222211000', '01112333321100', '00112333321110', '00011222201110', '00001110001110', '00000000011110', '00000000111100', '00000011111000', '00000011000000'].map((s) => [...s].map(Number));
const IC = [null, 'kol', 'sari', 'isik'];
function Gokada({ x, y, boy = 6, boya, className }) {
  const gozler = GOKADA.flatMap((satir, r) => satir.map((v, c) => (v ? { r, c, v } : null)).filter(Boolean));
  return (
    <g className={className}>
      {gozler.map(({ r, c, v }) => <rect key={`${r}-${c}`} x={x + c * boy} y={y + r * boy} width={boy} height={boy} fill={renk(boya || IC[v])} opacity={boya ? (v + 1) / 4 : 1} />)}
    </g>
  );
}
const Kare = ({ x, y, boy }) => <rect x={x} y={y} width={boy} height={boy} className="ilk__cizgi" />;

// kamera: süzgeçler kayarak sırayla ışığın önüne gelir, her birinde ayrı kare; sonunda kareler birleşir
function Kamera({ s }) {
  return (
    <>
      <ellipse cx="30" cy="80" rx="20" ry="9" fill={renk('kol')} opacity="0.7" /><Yildiz x={30} y={80} r={5} />
      <path d="M56 80H188" className="ilk__isin" />
      <g className="ilk__suzgec">{['mavi', 'yesil', 'kirmizi'].map((ad, i) => <circle key={ad} cx="116" cy={52 + i * 28} r="12" fill={renk(ad)} />)}</g>
      <Yazi x={116} y={160}>{s.filter}</Yazi>
      <Kare x={192} y={38} boy={84} />
      {['mavi', 'yesil', 'kirmizi'].map((ad, i) => <g key={ad} style={sira(i)}><Gokada x={192} y={38} boya={ad} className="ilk__poz" /></g>)}
      <Gokada x={192} y={38} className="ilk__son" />
      <Yazi x={234} y={160}>{s.detector}</Yazi>
    </>
  );
}

// tayf: ince yarıktan geçen ışık ağda renklerine ayrılır; koyu çizgiler eğride çukur olur
const EGRI = 'M130 134 L160 131 L168 158 L176 130 L215 128 L223 154 L231 129 L284 136';
function Tayf({ s }) {
  return (
    <>
      <Yildiz x={18} y={44} r={7} />
      <path d="M30 44H146" pathLength="1" className="ilk__ciz" style={sira(0)} />
      <path d="M76 22V39M76 49V66" className="ilk__kalin" /><Yazi x={76} y={82}>{s.slit}</Yazi>
      <path d="M138 58L158 30" className="ilk__kalin" /><Yazi x={166} y={24} uc="start">{s.grating}</Yazi>
      {TAYF.map((ad, i) => <path key={ad} d={`M148 44L${141 + i * 22} 96`} pathLength="1" className="ilk__ciz" style={{ ...sira(1 + i * 0.25), stroke: renk(ad) }} />)}
      <g className="ilk__belir" style={sira(3)}><Seritler x={130} y={98} w={22} h={18} /><path d="M168 98V116M223 98V116" className="ilk__sogur" /></g>
      <path d={EGRI} pathLength="1" className="ilk__ciz ilk__egri" style={sira(4)} />
      <Yazi x={120} y={111} uc="end">{s.colours}</Yazi><Yazi x={120} y={146} uc="end">{s.brightness}</Yazi>
    </>
  );
}

// kapaklar: yalnız seçilen cisimlerin kapağı açılır; her birinin tayfı ayrı satıra düşer
const ACIK = [[1, 0], [4, 2], [2, 4], [5, 5]];
function Kapak({ s }) {
  const acik = (c, r) => ACIK.some(([a, b]) => a === c && b === r);
  return (
    <>
      {Array.from({ length: 42 }, (_, n) => [n % 7, Math.floor(n / 7)]).map(([c, r]) => <rect key={`${c}-${r}`} x={14 + c * 17} y={24 + r * 19} width="14" height="16" className={acik(c, r) ? 'ilk__goz' : 'ilk__kapali'} />)}
      {ACIK.map(([c, r], i) => (
        <g key={c} style={sira(i)}>
          <Yildiz x={21 + c * 17} y={32 + r * 19} />
          <rect x={14 + c * 17} y={24 + r * 19} width="14" height="16" className="ilk__kapak" />
          <g className="ilk__uza" style={{ transformOrigin: '160px 0' }}><path d={`M${30 + c * 17} ${32 + r * 19}H172`} className="ilk__isin" /><Seritler x={176} y={26 + r * 19} w={16} h={12} /></g>
        </g>
      ))}
      <Yazi x={72} y={160}>{s.shutters}</Yazi><Yazi x={232} y={160}>{s.spectra}</Yazi>
    </>
  );
}

// yarıksız: aynı gök, önce noktalar; ağ araya girince her yıldız kendi tayfına uzar
const GOK = [[22, 24], [70, 44], [34, 70], [84, 92]];
function Yariksiz({ s }) {
  return (
    <>
      <Kare x={14} y={24} boy={116} />{GOK.map(([x, y]) => <Yildiz key={x} x={14 + x} y={24 + y} />)}
      <path d="M136 82H162M156 77L162 82L156 87" className="ilk__ok" />
      <Kare x={170} y={24} boy={116} />
      {GOK.map(([x, y], i) => <g key={x} className="ilk__uza" style={{ ...sira(i * 0.6), transformOrigin: `${168 + x}px 0` }}><Seritler x={168 + x - 14} y={21 + y} w={6} h={7} /></g>)}
      <Yazi x={72} y={160}>{s.plain}</Yazi><Yazi x={228} y={160}>{s.spread}</Yazi>
    </>
  );
}

// soğuk: ılık aletin kendi ısısı sönük cismi örter; soğudukça parıltı çekilir
function Soguk({ s }) {
  return (
    <>
      <rect x="40" y="22" width="16" height="92" rx="8" className="ilk__cizgi" /><circle cx="48" cy="122" r="13" className="ilk__termo" />
      <rect x="44" y="28" width="8" height="90" className="ilk__termo ilk__in" />
      <Yazi x={48} y={160} className="ilk__soguk">−266 °C</Yazi><Yazi x={48} y={160} className="ilk__ilik">{s.warm}</Yazi>
      <Kare x={150} y={24} boy={112} /><Gokada x={150} y={24} boy={8} />
      <g className="ilk__isi">{Array.from({ length: 49 }, (_, n) => <rect key={n} x={150 + (n % 7) * 16} y={24 + Math.floor(n / 7) * 16} width="16" height="16" fill={renk(n % 3 ? 'turuncu' : 'kirmizi')} opacity={0.72 + ((n * 5) % 7) * 0.04} />)}</g>
      <Yazi x={206} y={160}>{s.detector}</Yazi>
    </>
  );
}

// kılavuz: teleskop azıcık kayınca kılavuz yıldız ortadan kaçar; alet bunu ölçer, teleskop düzelir
function Kilavuz({ s }) {
  return (
    <>
      <g className="ilk__egil"><rect x="38" y="66" width="60" height="32" className="ilk__cizgi" /><path d="M58 66V52M58 98V112" className="ilk__cizgi" /><path d="M98 66L110 54" className="ilk__kalin" />
        <rect x="42" y="28" width="32" height="24" fill={renk('mavi')} /><rect x="42" y="112" width="32" height="24" fill={renk('mavi')} /></g>
      <Yazi x={64} y={160}>{s.telescope}</Yazi>
      <circle cx="220" cy="82" r="56" className="ilk__cizgi" /><path d="M220 26V72M220 92V138M164 82H210M230 82H276" className="ilk__ince" />
      <g className="ilk__kay"><Yildiz x={220} y={82} r={6} /></g>
      <Yazi x={220} y={160}>{s.guide}</Yazi>
    </>
  );
}

export const SAHNE = { kamera: Kamera, tayf: Tayf, kapak: Kapak, yariksiz: Yariksiz, soguk: Soguk, kilavuz: Kilavuz };
