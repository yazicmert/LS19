// Fırlatma veritabanının (firlatma_db.mjs) fırlatma listesi: GCAT launch.tsv → sütunlu kayıt (web/data/launchdb.json) ve ad dizinleri.
// Süzgeç: LaunchCode ilk harfi O (yörünge) ya da D (derin uzay), ikinci harfi S (başarılı) ya da F (başarısız).
import { dash, deg, dizin, gcatTime, num, ondaBir, zamanKesinligi } from './firlatma_gcat.mjs';

const SUTUN = ['tag', 't', 'tk', 'lv', 'v', 'mis', 'pl', 'flt', 'site', 'pad', 'ag', 'r', 'fr', 'orb', 'kg', 'pe', 'ap', 'inc'];

// tekrar eden adlar dizin tablosunda: id(anahtar, kur) → sıra
function table() {
  const list = [], at = new Map();
  const id = (key, make) => {
    if (!at.has(key)) { at.set(key, list.length); list.push(make()); }
    return at.get(key);
  };
  return { list, id };
}

// görünen ad: uçuş adı (Apollo 11, JWST, NVS-03); Starlink'te iç sıra adı yerine kamuya açık grup adı. Öteki ad yük/görev olarak saklanır.
function adlar(mission, flight) {
  const mis = /Group/.test(mission) && /^Starlink-\d+$/.test(flight) ? mission : (flight || mission || '?');
  return { mis, pl: [mission, flight].find((x) => x && x !== mis) || '' };
}
// LaunchCode'daki başarı oranı: OS75 -> 75, OF40 -> 40
function basariOrani(code) {
  const frac = /^[OD][SF](\d{2,3})$/.exec(code);
  return frac ? Math.min(100, +frac[1].padEnd(3, '0').slice(0, 3) / 10) : null;
}
function egim(s) {
  const inc = Number(s);
  return Number.isFinite(inc) && s !== '-' ? ondaBir(inc) : null;
}

// Dönüş: { cols (zaman sırasında), lv, site, ag (ad dizinleri), atlanan (tarihi okunamayan) }
export function firlatmaListesi(launch, orgs, sites) {
  const orgBy = dizin(orgs, 'Code'), siteBy = dizin(sites, 'Site'), LV = table(), SITE = table(), AG = table(), satirlar = [];
  const yerKaydi = (sc) => {
    const s = siteBy.get(sc);
    return s ? [sites.get(s, 'ShortName') || sc, sites.get(s, 'StateCode'), deg(sites.get(s, 'Latitude')), deg(sites.get(s, 'Longitude'))] : [sc, '', null, null];
  };
  const kurulusKaydi = (ac) => {
    const a = orgBy.get(ac);
    return a ? [orgs.get(a, 'ShortName') || ac, orgs.get(a, 'StateCode')] : [ac.replace(/\?$/, ''), ''];
  };
  const kayit = (g, code, t) => {
    const sc = g('Launch_Site'), ac = g('Agency').split('/')[0], yorunge = g('Category').split(/\s+/)[1];
    return {
      tag: g('Launch_Tag'), t, tk: zamanKesinligi(g('Launch_Date')), lv: LV.id(g('LV_Type'), () => g('LV_Type')), v: dash(g('Variant')),
      ...adlar(dash(g('Mission')), dash(g('Flight'))), flt: dash(g('Flight_ID')).replace(/^(x+|\d+)\//, '').replace(/\s+/g, ' '),
      site: SITE.id(sc, () => yerKaydi(sc)), pad: dash(g('Launch_Pad')), ag: AG.id(ac, () => kurulusKaydi(ac)),
      r: code[1], fr: basariOrani(code), orb: code[0] === 'D' ? 'DSO' : (yorunge || ''), kg: num(g('OrbPay'), 1000),
      // GCAT Launch List: ilk yörüngeye giriş (park) yörüngesi; yörünge altı uçuşta balistik yolun negatif perijesi. Arayüz yalnız kapalı ve atmosferin
      // üstündeki değerleri gösterir (js/launchdb.js ilkYorunge)
      pe: num(g('Perigee')), ap: num(g('Apogee')), inc: egim(g('Inc')),
    };
  };
  let atlanan = 0;
  for (const row of launch.rows) {
    const g = (k) => launch.get(row, k), code = g('LaunchCode');
    if (!/^[OD][SF]/.test(code)) continue;
    const t = gcatTime(g('Launch_Date'));
    if (t === null) atlanan++;
    else satirlar.push(kayit(g, code, t));
  }
  satirlar.sort((a, b) => a.t - b.t || (a.tag < b.tag ? -1 : 1));           // zaman sırası (aynı anda olanlar etikete göre)
  return { cols: Object.fromEntries(SUTUN.map((k) => [k, satirlar.map((s) => s[k])])), lv: LV.list, site: SITE.list, ag: AG.list, atlanan };
}
