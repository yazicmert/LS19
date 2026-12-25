// Uydu listesinin iş parçacığı tarafı (sats.js kullanır; saf, Node'da sınanır: test/test_satveri.js): indir, çöz, doğrula, operatör verisiyle birleştir.
// Etkin liste ~7 MB JSON (17 bin kayıt), Starlink SupGP'si ~5 MB: ana iş parçacığında çözülüp buraya kopyalanınca telefonda her biri yüzlerce ms
// takılma yaratıyordu. Ana iş parçacığı yalnız sütunlu tabloyu alır (gpdata.js tabloYaz / OmmTablo): sayılar kopyalanmadan aktarılır.
import { dataAgeS, gpListe, mergeSupGP, ommFromColumns } from './gpdata.js';

// X-LS19-T: verinin alındığı an. Sunucu yaş yazsaydı tarayıcının önbellekten yeniden kullandığı yanıt eski yaşı söylemeyi sürdürürdü
const bildirilenYas = (h) => (+h.get('X-LS19-T') > 0 ? (Date.now() - h.get('X-LS19-T')) / 1000 : 0);
const getir = async (url) => {
  const r = await fetch(url);
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error([j.hata, j.ayrinti].filter(Boolean).join(': ') || 'HTTP ' + r.status); }
  const omm = gpListe(ommFromColumns(await r.json()));                // vekil sütunlu verebilir (&fmt=col); kopya ve SupGP dizi
  return { omm, kaynak: decodeURIComponent(r.headers.get('X-LS19-Kaynak') || 'CelesTrak'), yas: dataAgeS(bildirilenYas(r.headers), omm) };
};

export class SatVeri {
  constructor() { this.no = 0; this.L = new Map(); this.S = new Map(); this.giden = 0; }
  // listeyi oku: url (vekil) ya da txt (ana iş parçacığının CelesTrak'tan indirdiği metin; yas: bildirilen yaş, s) → { no, n, kaynak, yas }
  async oku({ url, txt, yas = 0 }) {
    let d;
    if (txt != null) { const omm = gpListe(JSON.parse(txt)); d = { omm, kaynak: null, yas: dataAgeS(yas, omm) }; } else d = await getir(url);
    const no = ++this.no; this.L.set(no, d.omm);
    return { no, n: d.omm.length, kaynak: d.kaynak, yas: d.yas };
  }
  // operatör dosyaları ({ iss: adres, … }): inmeyen dosya null → { no (hiçbiri inmediyse 0), files: { dosya: kayıt sayısı ya da null } }
  async sup({ urls }) {
    const got = {}, files = {};
    await Promise.all(Object.entries(urls).map(async ([f, u]) => { try { got[f] = (await getir(u)).omm; files[f] = got[f].length; } catch (e) { files[f] = null; } }));
    if (!Object.keys(got).length) return { no: 0, files };
    const no = ++this.no; this.S.set(no, got); return { no, files };
  }
  birak(no) { this.L.delete(no); this.S.delete(no); }
  // seçilen listeyi kur: operatör verisiyle birleştir, listede olmayan ek uyduları (ek) sona koy. Kullanılmayan eski listeler bırakılır.
  // gp: ham liste, yalnız ana iş parçacığı onu henüz almadıysa ve sonuçtan farklıysa · ayni: sonuç ham listenin kendisi
  kur({ gp, sup = 0, ek = [] }) {
    const L = this.L.get(gp), S = this.S.get(sup); if (!L) return null;
    for (const k of this.L.keys()) if (k < gp) this.L.delete(k);
    for (const k of this.S.keys()) if (k < sup) this.S.delete(k);                    // sup'tan büyük: yeni okundu, ana iş parçacığı henüz seçmedi
    let omm = L, bilgi = null;
    if (S) { const m = mergeSupGP(L, S); omm = m.merged; bilgi = { n: m.n, older: m.older }; }
    if (ek.length) { const have = new Set(omm.map((o) => +o.NORAD_CAT_ID)); const yeni = ek.filter((o) => !have.has(+o.NORAD_CAT_ID)); if (yeni.length) omm = omm.concat(yeni); }
    const ayni = omm === L, ham = !ayni && this.giden !== gp ? L : null; this.giden = gp;
    return { omm, ayni, ham, sup: bilgi };
  }
}
