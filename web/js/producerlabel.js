// Yapımcı masasının (producerui.js) sözlüğü: seçeneklerin adları, ipuçları ve gösterim sırası; monitördeki konumların ekrandaki noktaları; sayı ve süre yazımı.
import { RANGE } from './producer.js';
import { LOC } from './i18n.js';

export const CAM_LABEL = {
  auto: 'Yönetmenin seçimi',
  close: 'Yakın plan',
  orbit: 'Dönen kamera',
  ots: 'Omuz üstü',
  engine: 'Motor yakın planı',
  wide: 'Geniş: Dünya ya da Ay',
  top: 'Tepeden',
  custom: 'Özel kamera…',
};
export const CAM_TIP = {
  auto: 'Bu bölüm için hazırlanmış çekimler (motor yakın planı, geniş açı, yer kamerası…)',
  close: 'Araç çevresinde yakın, ağır dönüş',
  orbit: 'Araç çevresinde yarım turdan fazla dönen kamera',
  ots: 'Dünya ya da Ay arkada: araç ön planda, cisim fonda',
  engine: 'Gövdeye bağlı, motor çıkışına bakan kamera',
  wide: "Dünya ya da Ay bütünüyle, Güneş'in aydınlattığı yüz; araç ışıltıyla işaretli",
  top: 'Aracın tam üstünden, yerel dikeyden',
  custom: 'Açıyı, uzaklığı, görüş açısını ve hareketi sen ayarla',
};
export const LEN_LABEL = { short: 'Kısa', normal: 'Normal', long: 'Uzun' };
export const TRANS_LABEL = { auto: 'Yönetmen', fade: 'Kararma', cut: 'Kesme', flash: 'Parlama' };
export const POS_LABEL = { auto: 'Genel ayar', bl: 'Sol alt', tl: 'Sol üst', tr: 'Sağ üst', br: 'Sağ alt', bc: 'Alt orta', c: 'Orta', none: 'Kart yok' };
export const AR_LABEL = { 239: '2,39:1 sinemaskop', 185: '1,85:1 geniş', full: 'Tam ekran' };
export const FILM_LABEL = { off: 'Yok', light: 'Hafif', normal: 'Normal', strong: 'Yoğun' };
export const GRADE_LABEL = { natural: 'Doğal', warm: 'Sıcak', cool: 'Soğuk', teal: 'Mavi-turuncu', bw: 'Siyah-beyaz', sepia: 'Sepya' };
export const ACC_LABEL = { amber: 'Kehribar', ice: 'Buz mavisi', mint: 'Nane', rose: 'Gül', white: 'Beyaz' };
export const INK_LABEL = { cream: 'Krem', white: 'Beyaz', gold: 'Altın', ice: 'Buz' };
export const MOOD_LABEL = { gizem: 'Gizemli', umut: 'Umutlu', gerilim: 'Gerilim', off: 'Müzik yok' };
export const FONT_LABEL = {
  exo: 'Exo (bilim kurgu)',
  mono: 'Roboto Mono (veri)',
  cinzel: 'Cinzel (destansı)',
  bebas: 'Bebas Neue (afiş)',
  playfair: 'Playfair (zarif)',
  grotesk: 'Space Grotesk (çağdaş)',
  rajdhani: 'Rajdhani (teknik)',
  serif: 'Georgia (klasik)',
  typewriter: 'Daktilo',
};
export const WEIGHT_LABEL = { light: 'İnce', normal: 'Normal', bold: 'Kalın' };
export const TRACK_LABEL = { tight: 'Sıkı', normal: 'Normal', wide: 'Geniş' };
export const SHADE_LABEL = { off: 'Yok', light: 'Hafif', normal: 'Normal', strong: 'Güçlü' };
export const TITLEPOS_LABEL = { top: 'Üst', c: 'Orta', bottom: 'Alt' };
export const CLOSEPOS_LABEL = { l: 'Sol', c: 'Orta', r: 'Sağ' };
export const CUEPOS_LABEL = { br: 'Sağ alt', bl: 'Sol alt', bc: 'Alt orta', tc: 'Üst orta' };
export const BUGPOS_LABEL = { tl: 'Sol üst', tr: 'Sağ üst', off: 'Gizli' };
export const MOVE_LABEL = { none: 'Sabit', left: 'Sola dön', right: 'Sağa dön', in: 'Yaklaş', out: 'Uzaklaş', rise: 'Yüksel', orbit: 'Tam tur' };
export const ORDER = {
  aspect: ['239', '185', 'full'],
  film: ['off', 'light', 'normal', 'strong'],
  len: ['short', 'normal', 'long'],
  mood: ['gizem', 'umut', 'gerilim', 'off'],
  grade: ['natural', 'warm', 'cool', 'teal', 'bw', 'sepia'],
  hWeight: ['light', 'normal', 'bold'],
  track: ['tight', 'normal', 'wide'],
  shade: ['off', 'light', 'normal', 'strong'],
  titlePos: ['top', 'c', 'bottom'],
  closePos: ['l', 'c', 'r'],
  cuePos: ['bl', 'bc', 'br', 'tc'],
  bugPos: ['tl', 'tr', 'off'],
};
export const PRESET_TIP = {
  director: 'Hazırlanmış kurgu: bütün bölümler, yönetmenin kameraları',
  short: 'Yaklaşık bir buçuk dakika: yalnız ana anlar, gerilimli müzik',
  doc: 'Ağır ve açıklayıcı: uzun bölümler, sade yazılar, umutlu müzik',
  epic: 'Sinema fragmanı: Cinzel başlıklar ortada, mavi-turuncu renk, motor ve geniş çekimler',
  silent: 'Siyah-beyaz, yazısız ve sessiz: yalnız görüntü ve müzik',
};
export const TRANS_TIP = { auto: 'Yönetmenin geçişi', fade: 'Siyaha kararıp açılır', cut: 'Doğrudan kesme', flash: 'Beyaz parlamayla açılır' };
// konumların ekrandaki noktaları (yüzde: sol, üst): bölüm kartı, köşe logosu, alt yazı
export const SPOT = { tl: [14, 26], tr: [86, 26], c: [50, 50], bl: [14, 74], bc: [50, 74], br: [86, 74] };
export const BUG_SPOT = { tl: [12, 16], tr: [88, 16] };
export const CUE_SPOT = { bl: [20, 76], bc: [50, 80], br: [80, 76], tc: [50, 20] };

export const nf = (v, d = 0) => v.toLocaleString(LOC, { minimumFractionDigits: d, maximumFractionDigits: d });
export const mmss = (s) => { const r = Math.round(s); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };
// özel kameranın uzaklığı logaritmik: 12…3000 m → 0…1; sürgüde 0…1000
const DL = [Math.log(RANGE.cDist[0]), Math.log(RANGE.cDist[1])];
export const distOran = (d) => (Math.log(d) - DL[0]) / (DL[1] - DL[0]);
export const distToS = (d) => Math.round(distOran(d) * 1000);
export const sToDist = (v) => Math.round(Math.exp(DL[0] + (v / 1000) * (DL[1] - DL[0])));
// yatay açının sözle karşılığı (0°: önden)
const YON = [[25, 'önden'], [65, 'önden çapraz'], [115, 'yandan'], [155, 'arkadan çapraz'], [Infinity, 'arkadan']];
export const azWord = (a) => YON.find(([enCok]) => Math.abs(a) <= enCok)[1];
