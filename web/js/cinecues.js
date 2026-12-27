// Sinematik gösterimin olay alt yazıları (cinema.js'ten ayrıldı): görev olayları (mission.js log) ve gösterim olayları (groundnet.js) → kısa metin,
// gösterim sırası, görev kontrol anonsları ve yapımcının anlatıcı notları. CineCues, Cinema sınıfına karıştırılır.
import { fmtOku } from './format.js';
import { translateText } from './i18n.js';
import { clamp, fmt } from './cinemath.js';

// ---------------------------------------------------------------- olay → alt yazı
// pri: 3 yakış, ayrılma, Ay'ın arkası, ağ devri; 1 gölge, pasifleştirme. irtifa: yazı irtifa söyler; hemen: sıra beklemez; yarim: yakış yarım kaldı
const yazi = (text, pri = 3, ek = null) => ({ text, pri, ...ek });
const IRTIFA = { irtifa: true }, HEMEN = { hemen: true };
const num = (m, re) => { const r = re.exec(m); return r ? r.slice(1).map(fmtOku) : null; };
// iletide sayı varsa sayılı, yoksa sayısız metin
const sayili = (m, re, var_, yok, pri, ek) => { const d = num(m, re); return yazi(d ? var_(d) : yok, pri, ek); };
const NET_TXT = { NSN: 'Yakın Uzay Ağı', DSN: 'Derin Uzay Ağı', TDRS: 'TDRS' };
const YORUNGE = /periselen ([\d.,]+) km, aposelen ([\d.,]+) km/;
const yarimMi = (m) => /yarım kaldı/.test(m);
const YARIM = { yarim: true };
const rotaDuzeltme = (e) => yazi(`${e.key} · rota düzeltmesi Δv ${fmt(e.dvm ?? 0, 2)} m/s`);

const SABIT = {
  'SEP-TURN': yazi('Kademe CCAM yönelimine dönüyor'),
  'SEP-CCAM': yazi('CCAM · kademe hidrazin iticileriyle uzaklaşıyor'),
  'SEP-BD': yazi('Kademe kalan yakıtını boşaltıyor'),
  'SEP-EOM': yazi('TLI kademesi pasifleştirildi', 1),
  DOI: yazi('DOI · alçalma yörüngesine geçiş'),
  LOW_FUEL: yazi('Düşük yakıt · %5'),
  CONTACT: yazi('Temas ışığı · sonda yüzeye değdi', 3, HEMEN),
  ENGINE_STOP: yazi('Motor durduruldu · araç ayaklarına oturuyor', 3, HEMEN),
  // yüzey evresi (touchdown.js POST_LANDING; Apollo 11 zamanları)
  ENGINE_SAFE: yazi('Motor emniyete alındı'),
  DPS_VENT: yazi('İniş kademesi tankları tahliye ediliyor'),
  STAY_T1: yazi('Yüzeyde kalış kararı (T1): KAL'),
};
// (e: olay, m: iletisi) → alt yazı ya da null
const OLAY = {
  'SEP-SPRING': (e, m) => sayili(m, /yaylar ([\d.,]+) m\/s/, (d) => `Kelepçe bandı açıldı · yaylar ${fmt(d[0], 1)} m/s`, 'Kelepçe bandı açıldı'),
  'SEP-CCAM_END': (e, m) => sayili(m, /uzaklık ([\d.,]+) m/, (d) => `CCAM tamam · iniş aracına ${fmt(d[0], 0)} m`, 'CCAM tamam'),
  'LOI-1_END': (e, m) => (yarimMi(m) ? yazi('LOI-1 yarım kaldı', 3, YARIM) : sayili(m, YORUNGE, (p) => `LOI-1 tamam · ${fmt(p[0], 1)} × ${fmt(p[1], 1)} km`, 'LOI-1 tamam')),
  'LOI-2': (e) => yazi(`LOI-2 · daireselleştirme Δv ${fmt(e.dvm ?? 0, 2)} m/s`),
  LOI_END: (e, m) => (yarimMi(m) ? yazi('LOI yarım kaldı', 3, YARIM) : sayili(m, YORUNGE, (p) => `Ay yörüngesi · ${fmt(p[0], 1)} × ${fmt(p[1], 1)} km`, 'Ay yörüngesinde')),
  DOI_END: (e, m) => (yarimMi(m) ? yazi('DOI yarım kaldı', 3, YARIM) : sayili(m, /periselen ([\d.,]+) km/, (p) => `DOI tamam · periselen ${fmt(p[0], 1)} km`, 'DOI tamam')),
  // LOS/AOS: yalnız Ay'ın arkası; ikisi de aynı ölçütle (halo yörüngesinde istasyon boşluklarının AOS'u, kaybı hiç söylenmeden art arda yazılıyordu).
  // İstasyon devri ve kısa LOS/AOS gösterilmez (sık ve önemsiz)
  LOS: (e) => (e.cause === 'moon' ? yazi("LOS · Ay'ın arkasında, Dünya ile bağlantı yok") : null),
  AOS: (e) => (e.cause === 'moon' && e.dur >= 300 ? yazi(`AOS · bağlantı yeniden kuruldu (${fmt(e.dur / 60, 0)} dk sessizlik)`) : null),
  NET: (e) => yazi(`Ağ devri · ${NET_TXT.NSN} → ${NET_TXT[e.net] || e.net}`),
  // motorlu iniş ve son metreler (Apollo 11 çağrıları gibi)
  CALL: (e, m) => { const c = num(m, /^([\d.,]+) m: alçalış ([\d.,]+) m\/s/); return c && yazi(`${fmt(c[0], 0)} m · alçalış ${fmt(c[1], 1)} m/s`, 2, IRTIFA); },
  GATE: (e, m) => sayili(m, /irtifa ([\d.,]+) m/, (c) => `Son iniş kapısı · ${fmt(c[0], 0)} m`, 'Son iniş kapısı', 2, IRTIFA),
  FUEL: (e, m) => { const c = num(m, /([\d.,]+) s/); return c && yazi(`Yakıt · askıda kalmaya ${fmt(c[0], 0)} s`); },
  DUST: (e, m) => sayili(m, /yüzeyden ([\d.,]+) m/, (c) => `Toz kalkıyor · motor çıkışı ${fmt(c[0], 0)} m yukarıda`, 'Toz kalkıyor', 2, IRTIFA),
  TOUCH_ENV: (e, m) => sayili(m, /eğim ([\d.,]+)°/, (c) => `Temas zarfı içinde · eğim ${fmt(c[0], 1)}°`, 'Temas zarfı', 1),
  TILT: (e, m) => sayili(m, /dikeyden ([\d.,]+)°/, (c) => `Yüzeyde duruş · dikeyden ${fmt(c[0], 1)}° eğik`, 'Yüzeyde duruş raporu'),
  ECL_IN: (e) => yazi(e.by === 'Ay' ? "Ay'ın gölgesine giriş" : "Dünya'nın gölgesine giriş", 1),
  ECL_OUT: (e) => yazi(e.by === 'Ay' ? "Ay'ın gölgesinden çıkış" : "Dünya'nın gölgesinden çıkış", 1),
};
// olay ({ key, msg, … }) → { text, pri, … } | null (gösterilmez)
export function cueOf(e) {
  const k = e.key || '';
  if (/^(MCC|TCM)-\d$/.test(k)) return rotaDuzeltme(e);
  if (Object.hasOwn(SABIT, k)) return SABIT[k];
  return Object.hasOwn(OLAY, k) ? OLAY[k](e, e.msg || '') : null;
}

// görev kontrol anonsları (konuşma sentezi): olay anahtarı → kısa söz (alt yazı gösterilirken söylenir)
export const SAY = { CONTACT: 'Temas ışığı', ENGINE_STOP: 'Motor durduruldu', LOS: "Ay'ın arkasındayız, sinyal kaybı", AOS: 'Sinyal alındı', LOI_END: 'Ay yörüngesindeyiz', STAY_T1: 'Yüzeyde kalış kararı: kal' };

// ---------------------------------------------------------------- gösterim sırası: 2,4 s arayla; sıra dolunca düşük öncelikliler, eşitlerde eskiler düşer (8 s'den eskiler de).
// İrtifa söyleyen yazı (irtifa) hemen altındaki şeritle çelişmesin: yenisi bekleyeni siler, birbirini 1,2 s'de izler, 0,6 s'den eskiyen gösterilmez.
// Temas ve motor durdurma (hemen) sıra beklemez; yalnız birbirini 1,2 s bekler
const EN_COK = 3, ARALIK = 2.4, YAKIN_ARALIK = 1.2;
const eskidi = (c, wall) => wall - c.at > (c.irtifa ? 0.6 : 8);
function ayikla(q, sil) { for (let i = q.length - 1; i >= 0; i--) if (sil(q[i])) q.splice(i, 1); }

export class CineCues {
  onEvents(evs, disp) {
    const oynuyor = this.state === 'run' || this.state === 'ended';                 // bitişten sonra da (yüzey olayları sürer)
    if (!this.on || !oynuyor || this.pending || !this.cut.cues) return;            // yapımcı alt yazıları kapattıysa yok
    this.cues ||= [];
    const q = this.cues;
    for (const e of [...evs, ...disp]) this.siraya(q, e);
    if (q.length > EN_COK) {
      q.sort((a, b) => b.pri - a.pri || b.at - a.at);
      q.length = EN_COK;
      q.sort((a, b) => a.at - b.at);
    }
  }
  siraya(q, e) {
    if (this.evFloor != null && e.t != null && e.t < this.evFloor) return;          // atlanan sürenin olayı
    const c = cueOf(e);
    if (!c) return;
    if (c.irtifa || c.hemen) ayikla(q, (b) => b.irtifa);
    q.push({ ...c, key: e.key, at: this.wall });
  }
  tickCues() {
    const q = this.cues;
    if (!q || !q.length) return;
    ayikla(q, (b) => eskidi(b, this.wall));
    const n = Math.max(0, q.findIndex((b) => b.hemen)), c = q[n];
    if (!c || this.wall < this.enErken(c)) return;
    q.splice(n, 1);
    this.cueSon = { at: this.wall, irtifa: c.irtifa, hemen: c.hemen };
    this.ui.cue(c.text, 2600);
    this.cueNext = this.wall + ARALIK;
    if (this.audio) this.seslendir(c);
  }
  // yazının çıkabileceği en erken an
  enErken(c) {
    const o = this.cueSon;
    if (o && c.hemen && !o.hemen) return 0;
    if (o && ((c.hemen && o.hemen) || (c.irtifa && o.irtifa))) return o.at + YAKIN_ARALIK;
    return this.cueNext ?? 0;
  }
  seslendir(c) {
    if (c.key === 'CONTACT') this.audio.beep();
    if (!SAY[c.key] || c.yarim || !this.cut.voice) return;
    const yinelenir = c.key === 'LOS' || c.key === 'AOS';                          // her turda yeniden söylenir
    this.audio.say(c.key + (yinelenir ? Math.floor(this.wall) : ''), translateText(SAY[c.key]));
  }
  // anlatıcı notu (yapımcının yazdığı): olay alt yazısı yerinde okunacak kadar kalır; isteğe bağlı konuşma sentezi (görev kontrol hattı tonları olmadan)
  narrate(text, key) {
    if (!text || !this.on) return;
    const ms = clamp(text.length * 75, 3600, 9500);
    this.ui.cue(text, ms, true);
    this.cueNext = this.wall + ms / 1000 + 0.4;
    if (this.audio && this.cut.narrate) this.audio.say('narr-' + key, text, { quindar: false });
  }
}
