// Uydu yörünge verisinin (GP) tarayıcıdan alınması (satlayer.js'ten ayrıldı): bütün etkin liste ve tek uydu, doğrudan CelesTrak'tan.
// CelesTrak kuralı: aynı veri ziyaretçi başına 2 saatten sık indirilmez → yanıt tarayıcının Cache Storage'ında saklanır, ağ hatasında eski kopya kullanılır;
// hata (ör. 403) alınırsa 2 saat hiç denenmez (çok hata IP engeline yol açar).
import { gpKayit } from './gpdata.js';
import { sureli } from './veriindir.js';

const SAAT = 3600e3, TAZE_MS = 2 * SAAT;
const DEPO = 'ls19-celestrak', AN = 'X-LS19-T';                                 // Cache Storage adı; saklanan yanıtın indirme anı (ms)
const GP_URL = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=json';
const gpCatUrl = (n) => `https://celestrak.org/NORAD/elements/gp.php?CATNR=${n}&FORMAT=json`;
// bulut vekilinin kaynak etiketi (X-LS19-Kaynak; api/_lib.js celestrakOrMirror): panelde gösterilir, çeviri sözlüğü de bilsin
export const PROXY_LABELS = ['CelesTrak kopyası'];
// en çok bu kadar beklenir: CelesTrak bağlantıyı açık bırakıp yanıt vermezse yükleme asılı kalmasın (~7 MB yavaş bağlantıda da sığar)
const LISTE_TIMEOUT_MS = 90e3, TEK_TIMEOUT_MS = 30e3;
const KAYIT_YOK = 'güncel yörünge verisi yok', NO_GP = /No GP data/i, BEKLE = 'son denemede hata; 2 saat beklenir';

// ---------------------------------------------------------------- hatadan sonra bekleme
const HATA_ANI = 'ls19.celestrak.hata';
const directBlocked = () => { try { return Date.now() - +(localStorage.getItem(HATA_ANI) || 0) < TAZE_MS; } catch (e) { return false; } };
// ağ hatası ve zaman aşımı da beklemeyi başlatır (CelesTrak'ı yoran tam da budur); yalnız tarayıcı çevrimdışıysa istek hiç gitmemiştir
function directFailed() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try { localStorage.setItem(HATA_ANI, String(Date.now())); } catch (e) { /* depolama kapalı */ }
}
// CelesTrak'ın yanıt metni. "No GP data" bir sunucu hatası değildir (kayıt yok), beklemeyi başlatmaz
async function agdan(url, ms) {
  let r, txt;
  try { r = await fetch(url, sureli(ms)); txt = await r.text(); } catch (e) { directFailed(); throw new Error('uydu verisi hizmetine ulaşılamıyor'); }
  if (!r.ok && !NO_GP.test(txt)) { directFailed(); throw new Error('HTTP ' + r.status); }
  return txt;
}

// ---------------------------------------------------------------- tarayıcı önbelleği (isteğe bağlı: açılamazsa yalnız ağ)
// { cache, hit: saklanan yanıt ya da undefined, an: indirildiği an }
async function depodan(url) {
  try {
    const cache = await caches.open(DEPO), hit = await cache.match(url);
    return { cache, hit, an: hit ? +hit.headers.get(AN) : 0 };
  } catch (e) { return { cache: null, hit: null, an: 0 }; }
}
async function depoya(cache, url, txt) {
  if (!cache) return;
  try { await cache.put(url, new Response(txt, { headers: { 'Content-Type': 'application/json', [AN]: String(Date.now()) } })); } catch (e) { /* önbellek isteğe bağlı */ }
}
const taze = ({ hit, an }) => hit && Date.now() - an < TAZE_MS;

// url'in metni: 2 saatten yeni kopya varsa ondan, yoksa CelesTrak'tan; istek başarısızsa eski kopya. oku(metin, yaş s) çözer ve doğrular: bozuk yanıt hata
// verir ve önbelleğe girmez → [oku'nun sonucu, kaynak metni]
async function celestrak(url, ms, oku) {
  const D = await depodan(url), eski = async (kaynak) => [await oku(await D.hit.text(), (Date.now() - D.an) / 1000), kaynak];
  if (taze(D)) return eski('CelesTrak (tarayıcı önbelleği)');
  try {
    if (directBlocked()) throw new Error(BEKLE);
    const txt = await agdan(url, ms), d = await oku(txt, 0);
    await depoya(D.cache, url, txt);
    return [d, 'CelesTrak (doğrudan)'];
  } catch (e) {
    if (D.hit && !e.final) return eski('CelesTrak (eski tarayıcı önbelleği)');
    throw e;
  }
}
// etkin uyduların tamamı. oku(metin, yaş): metni iş parçacığında çözer (SatLayer.oku)
export async function celestrakDirect(oku) {
  const [d, kaynak] = await celestrak(GP_URL, LISTE_TIMEOUT_MS, oku);
  return { ...d, kaynak };
}

// ---------------------------------------------------------------- tek uydu
const kayitYok = () => Object.assign(new Error(KAYIT_YOK), { final: true });                      // kesin yanıt: başka yerden sorulmaz
function oneRecord(arr, n) {
  const o = gpKayit(Array.isArray(arr) ? arr.find((x) => x && +x.NORAD_CAT_ID === n) : null);
  if (!o) throw kayitYok();
  return o;
}
// vekilden; hizmet yoksa null (doğrudan denenir). Kaydın olmadığını yalnız vekilin JSON yanıtı söyler; JSON olmayan 404 (günlük kota dolunca gelen
// sayfa, API'siz sunucu) hizmetin yokluğudur
async function vekilden(n) {
  try {
    const r = await fetch(`api/gp?catnr=${n}`, sureli());
    if (r.status === 404 && ((await r.json().catch(() => null)) || {}).hata === KAYIT_YOK) throw kayitYok();
    return r.ok ? oneRecord(await r.json(), n) : null;
  } catch (e) {
    if (e.final) throw e;
    return null;
  }
}
// CelesTrak'ın yanıtındaki kayıt. Atmosfere girmiş ya da izlenmeyen nesnede "No GP data found" der
function kaydiOku(txt, n) {
  let arr;
  try { arr = JSON.parse(txt); } catch (e) { throw NO_GP.test(txt) ? kayitYok() : new Error('beklenmeyen yanıt'); }
  return oneRecord(arr, n);
}
// tek uydu (NORAD) — etkin listede olmayan, görevi bitmiş ama hâlâ yörüngedeki yükler için: vekil (api/gp?catnr=) ya da tarayıcıdan CelesTrak
export async function fetchGpCatnr(n) {
  n = +n;
  if (!(n > 0 && n < 1e6)) throw new Error('geçersiz NORAD numarası');
  const vekil = await vekilden(n);
  if (vekil) return vekil;
  return (await celestrak(gpCatUrl(n), TEK_TIMEOUT_MS, (txt) => kaydiOku(txt, n)))[0];
}
