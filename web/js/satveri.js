// Uydu listesinin iş parçacığı tarafı (sats.js kullanır; saf, Node'da sınanır: test/test_satveri.js): indir, çöz, doğrula, operatör verisiyle birleştir.
// Etkin liste ~7 MB JSON (17 bin kayıt), Starlink SupGP'si ~5 MB: ana iş parçacığında çözülüp buraya kopyalanınca telefonda her biri yüzlerce ms
// takılma yaratıyordu. Ana iş parçacığı yalnız sütunlu tabloyu alır (gpdata.js tabloYaz / OmmTablo): sayılar kopyalanmadan aktarılır.
// Liste inerken satır satır çözülür: uydular bütün dosya beklenmeden, geldikçe görünür. Son liste saklanır: sonraki ziyarette ağ beklenmeden gösterilir.
import { indir } from './veriindir.js';
import { dataAgeS, GP_KUTU, GP_URL, gpKayit, gpListe, mergeSupGP } from './gpdata.js';

// X-LS19-T: verinin alındığı an. Sunucu yaş yazsaydı tarayıcının önbellekten yeniden kullandığı yanıt eski yaşı söylemeyi sürdürürdü
const bildirilenYas = (h) => (+h.get('X-LS19-T') > 0 ? (Date.now() - h.get('X-LS19-T')) / 1000 : 0);
const SAKLI_EN_COK_S = 3 * 86400;                    // bundan eski saklı liste gösterilmez (vekilin kendi sınırı da 3 gündür: uclar.js celestrakListesi)

// OMM dizisinin ([{…},{…}]) gövdesi geldikçe çözülen kayıtlar, parça parça. Kayıtlar iç içe değildir: son '}' bir kaydın sonudur
// (adın içinde '}' varsa o parça çözülmez, sonrakiyle birlikte çözülür). Dizi kapanmadan biten gövde hatadır
export async function* satirlar(govde) {
  const g = govde.pipeThrough(new TextDecoderStream()).getReader(); let ek = '';
  for (let p = await g.read(); !p.done; p = await g.read()) {
    ek += p.value; const k = ek.lastIndexOf('}') + 1; let L = null;
    if (k) try { L = JSON.parse('[' + ek.slice(0, k).replace(/^\s*[[,]/, '') + ']'); } catch (e) { /* kayıt ortası */ }
    if (L) { ek = ek.slice(k); yield L; }
  }
  if (ek.trim() !== ']') throw new Error('beklenmeyen biçim');
}
// Ara liste yeniden kurulsun mu. Süre bu cihazda ölçülür (sureMs: önceki ara kurulumun süresi, gecenMs: o bittiğinden beri geçen): her kurulum kendi süresinin
// 4 katı kadar beklenir, işin en çok ~beşte biri ara listelere gider. Hızlı bilgisayarda birkaç yüz ms'de bir, yavaş telefonda seyrek; sonuç hepsinde aynı tam liste
export const araVakti = (gecenMs, sureMs) => gecenMs >= Math.max(150, 4 * sureMs);
const akit = async (r, ara) => {
  const omm = []; for await (const p of satirlar(r.body)) { for (const o of p) { const k = gpKayit(o); if (k) omm.push(k); } if (ara) ara(omm); }
  if (!omm.length) throw new Error('boş yanıt');
  return { omm, kaynak: decodeURIComponent(r.headers.get('X-LS19-Kaynak') || 'CelesTrak'), yas: dataAgeS(bildirilenYas(r.headers), omm) };
};
// önceki ziyaretin listesi (yaşıyla) ya da null
async function sakliListe(ara) {
  try {
    const r = await (await caches.open(GP_KUTU)).match(GP_URL); if (!r || !(bildirilenYas(r.headers) < SAKLI_EN_COK_S)) return null;
    return { ...await akit(r, ara), kaynak: 'CelesTrak (tarayıcı önbelleği)', sakli: true };
  } catch (e) { return null; }                       // önbellek kapalı ya da kopya bozuk
}
// Liste sonraki ziyaret için saklanır; CelesTrak'tan doğrudan inen kopyayla aynı kayıttır (satlayer.js celestrak)
async function sakla(r) {
  try { await (await caches.open(GP_KUTU)).put(GP_URL, new Response(r.body, { headers: { 'Content-Type': 'application/json', 'X-LS19-T': r.headers.get('X-LS19-T') || String(Date.now()) } })); } catch (e) { /* önbellek isteğe bağlı */ }
}

export class SatVeri {
  constructor() { this.no = 0; this.L = new Map(); this.S = new Map(); this.giden = 0; }
  // listeyi oku: url (vekil) ya da txt (ana iş parçacığının CelesTrak'tan indirdiği metin; yas: bildirilen yaş, s) → { no, n, kaynak, yas, sakli }
  // ilk: sayfanın ilk listesi; liste büyüdükçe ara(omm) çağrılır. url yoksa yalnız önceki ziyarette saklanan okunur (saklı yoksa no: 0)
  async oku({ url, txt, yas = 0, ilk = false }, ara = null) {
    let d;
    if (txt != null) { const omm = gpListe(JSON.parse(txt)); d = { omm, kaynak: null, yas: dataAgeS(yas, omm) }; } else if (!url) { d = await sakliListe(ara); if (!d) return { no: 0 }; } else { const r = await indir(url, undefined, ilk ? { cache: 'no-cache' } : {}), kopya = r.clone(); d = await akit(r, ilk && ara); sakla(kopya); }
    const no = ++this.no; this.L.set(no, d.omm);
    return { no, n: d.omm.length, kaynak: d.kaynak, yas: d.yas, sakli: !!d.sakli };
  }
  // operatör dosyaları ({ iss: adres, … }): inmeyen dosya null → { no (hiçbiri inmediyse 0), files: { dosya: kayıt sayısı ya da null } }
  async sup({ urls }) {
    const got = {}, files = {};
    await Promise.all(Object.entries(urls).map(async ([f, u]) => { try { got[f] = (await akit(await indir(u))).omm; files[f] = got[f].length; } catch (e) { files[f] = null; } }));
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
    let omm = S ? mergeSupGP(L, S).merged : L;
    if (ek.length) { const have = new Set(omm.map((o) => +o.NORAD_CAT_ID)); const yeni = ek.filter((o) => !have.has(+o.NORAD_CAT_ID)); if (yeni.length) omm = omm.concat(yeni); }
    const ayni = omm === L, ham = !ayni && this.giden !== gp ? L : null; this.giden = gp;
    return { omm, ayni, ham };
  }
}
