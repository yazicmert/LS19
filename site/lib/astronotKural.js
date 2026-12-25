// astronot kayıtlarının kuralları (saf; lib/insanli.js ve scripts/gorevler.mjs kullanır, test/test_astronot.mjs dener). data/insanli.json
// Launch Library 2'nin (LL2) ham hâlidir ve her hafta yenilenir; sayım kuralı, uçuşlardan hesaplanan süreler ve bilinen yanlışların
// düzeltmeleri bu yüzden okurken uygulanır. Uzaya çıkıp çıkmama ve uçuş süresi tek yerden gelir: lib/gorevKural.js.
import { reachedSpace, flightTime, fixFlight } from './gorevKural.js';

// Düzeltmeler: [adres, alan, LL2'deki değer, doğrusu]. LL2'deki değer değişince satır kendiliğinden devre dışı kalır. Kaynak, ayrıca
// yazılmadıkça J. McDowell'ın insanlı uzay uçuşu veritabanı (planet4589.org/space/astro, CC BY 4.0, 8 Aralık 2026 sürümü)
const FIX = [
  ['aleksandr-panayotov-aleksandrov', 'died', null, '2026-07-10'], ['muhammed-faris', 'died', null, '2024-04-19'], ['frederick-rick-hauck', 'died', null, '2025-11-06'],
  ['talgat-musabayev', 'died', null, '2025-08-04'], ['aleksandr-samokutyayev', 'died', null, '2026-06-17'], ['vyacheslav-zudov', 'died', null, '2024-06-12'],
  ['michael-r-clifford', 'died', null, '2021-12-28'], ['kevin-r-kregel', 'died', null, '2026-12-06'], ['toyohiro-akiyama', 'died', null, '2026-08-26'],
  ['william-brian-binnie', 'died', null, '2022-09-15'],
  // LL2 kurumu Türkmenistan'ınkiyle karıştırıyor (kısaltmalar yakın); kişinin özgeçmişi de "Turkish Space Agency" diyor
  ['tuva-atasever', 'ag', 'TNSA', 'TUA'], ['tuva-atasever', 'agName', 'Turkmenistan National Space Agency', 'Turkish Space Agency'],
  ['pete-conrad', 'died', '1999-06-08', '1999-07-08'],                       // 8 Temmuz yalnız arama özetinden (yerel tarih); McDowell 9 Temmuz (UTC)
  ['henry-hank-hartsfield', 'died', '2014-07-14', '2014-07-17'], ['william-e-thornton', 'died', '2020-01-14', '2021-01-11'],
  ['millie-hughes-fulford', 'died', '2021-02-04', '2021-02-02'], ['valeri-polyakov', 'died', '2022-09-19', '2022-09-07'],
  ['nikolai-budarin', 'born', '1963-04-29', '1953-04-29'], ['klaus-dietrich-flade', 'born', '1952-08-21', '1952-08-23'], ['vladimir-kovalyonok', 'born', '1943-03-03', '1942-03-03'],
  ['jose-hernandez', 'born', '1962-09-07', '1962-08-07'], ['robert-l-stewart', 'born', '1942-05-10', '1942-08-13'], ['jerry-m-linenger', 'born', '1955-01-09', '1955-01-16'],
  ['michael-p-anderson', 'born', '1959-12-28', '1959-12-25'], ['francisco-rubio', 'born', '1976-12-11', '1975-12-11'], ['oleg-vladimirovich-platonov', 'born', '1996-06-27', '1986-06-27'],
  ['dorothy-metcalf-lindenburger', 'born', '1975-05-15', '1975-05-02'], ['wally-funk', 'born', '1938-02-01', '1939-02-01'],
  ['laura-shepard-churchley', 'born', '1947-07-01', '1947-07-02'], ['lauren-sanchez', 'born', '1969-09-19', '1969-12-19'],
  ['beth-moses', 'born', '1980-05-30', null],                                // McDowell "1971?": tarih doğrulanamadı, gösterilmez
  ['mark-pathy', 'born', '1970-01-01', null], ['lane-bess', 'born', '1960-01-01', null], ['sarah-gillis', 'born', '1990-01-01', null], // yılı da kaynaklarda farklı
  // LL2'nin 1 Ocak yazdığı, günü bilinen doğum tarihleri
  ['mary-ellen-weber', 'born', '1962-01-01', '1962-08-24'], ['yozo-hirano', 'born', '1985-01-01', '1985-10-12'], ['william-brian-binnie', 'born', '1953-01-01', '1953-04-26'],
  ['nichole-ayers', 'born', '1989-01-01', '1988-12-13'], ['luke-delaney', 'born', '1979-01-01', '1979-08-25'], ['jack-hathaway', 'born', '1982-01-01', '1982-10-05'],
  ['anil-menon', 'born', '1976-01-01', '1976-10-15'], ['christopher-williams', 'born', '1983-01-01', '1983-10-23'], ['scott-poteet', 'born', '1970-01-01', '1973-12-07'],
  // çoktan ayrılmış olanlar LL2'de hâlâ "Active"
  ...['aleksandr-kaleri', 'pavel-vinogradov', 'fyodor-yurchikhin', 'alexander-misurkin', 'anton-shkaplerov', 'christopher-ferguson', 'satoshi-furukawa', 'marcos-pontes', 'sheikh-muszaphar-shukor']
    .map((s) => [s, 'status', 'Active', 'Retired']),
  // uyruk: yalnız Sovyetler Birliği adına uçanlar (ya da uçmadan ölenler) sonradan kurulan ülkenin; vatandaşı oldukları ülke adına uçanlar yalnız doğdukları ülkenin görünüyordu
  ['pyotr-klimuk', 'cc', 'BY', ['SU']], ['leonid-popov', 'cc', 'UA', ['SU']], ['pavel-popovich', 'cc', 'UA', ['SU']], ['georgy-shonin', 'cc', 'UA', ['SU']],
  ['toktar-aubakirov', 'cc', 'KZ', ['SU', 'KZ']], ['valentin-bondarenko', 'cc', 'RU', ['SU']], ['grigori-nelyubov', 'cc', 'RU', ['SU']], ['pyotr-kolodin', 'cc', 'UA', ['SU']],
  ['salizhan-sharipov', 'cc', 'KG', ['RU', 'KG']], ['anousheh-ansari', 'cc', 'IR', ['US', 'IR']], ['charles-simonyi', 'cc', 'HU', ['US', 'HU']], ['richard-garriott', 'cc', 'GB', ['US', 'GB']],
  ['colin-bennett', 'cc', 'US', ['GB']], ['tushar-shah', 'cc', '', ['US']], ['amy-medina-jorge', 'cc', 'PR', ['US', 'PR']], ['deborah-martorell', 'cc', 'PR', ['US', 'PR']],
];
// uzay yürüyüşü toplamları: [LL2'deki sayı, dakika, doğru sayı, dakika]. McDowell'ın başlangıç ve bitiş aralıklarıyla denetlendi; kesin süreler
// kurum haberlerinden (yalnız arama özetinden okundu), Eylül 2025 yürüyüşünün süresi McDowell'dan
const EVA = {
  'andy-thomas': [1, 536, 1, 381], 'paul-w-richards': [1, 536, 1, 381],      // STS-102'nin ilk değil ikinci yürüyüşü (6 sa 21 dk)
  'valeri-tokarev': [2, 774, 2, 665], 'william-s-mcarthur': [4, 1570, 4, 1461], 'philippe-perrin': [3, 1305, 3, 1171], 'franklin-chang-diaz': [3, 1305, 3, 1171],
  'pierre-j-thuot': [3, 955, 3, 1062], 'richard-hieb': [3, 955, 3, 1062], 'mark-c-lee': [4, 1440, 4, 1561],
  'aleksey-ovchinin': [1, 361, 2, 798], 'ivan-vagner': [0, 0, 1, 437],       // 19 Aralık 2024, 7 sa 17 dk
  'chen-zhongrui': [2, 869, 3, 1218], 'wang-jie': [1, 390, 2, 739],          // 25 Eylül 2025, 5 sa 49 dk
  'jessica-meir': [6, 2549, 7, 2971], 'christopher-williams': [1, 440, 2, 862], // 18 Mart 2026, 7 sa 2 dk
};
// aynı kişinin ikinci kaydı → asıl kaydı (eski adres yönlendirilir)
export const ALIAS = { 'kathryn-kay-hire': 'kathryn-p-hire' };
// Yer tutucu gün: LL2 yalnız yılı bilinen doğum tarihini 1 Ocak, yalnız ayı bilineni ayın 1'i yazar (Çin yalnız ay ve yıl açıklar; bazı
// özgeçmişler "Birth day unknown" diye bitiyor). Bunlar "1985" ve "1986-09" olarak tutulur. JAN1: gerçekten 1 Ocak'ta doğanlar
const NOTE = /\s*[^.\n]*(?:birth ?da(?:te|y)|date of birth|DoB)[^.\n]*\bun?k(?:n)?own\.?\s*$/i, NOTE_TR = /\s*\n+[^.\n]*doğum (?:tarihi|günü)[^.\n]*bilinm(?:iyor|emektedir)\.?\s*$/i;
export const bioText = (s) => String(s || '').replace(NOTE, '').replace(NOTE_TR, '');
const MONTH_ONLY = new Set(['muhammad-zeeshan-ali']);
const born = (a) => (/-01-01$/.test(a.born) && !JAN1.has(a.slug) ? a.born.slice(0, 4) : /-01$/.test(a.born) && (a.cc.includes('CN') || MONTH_ONLY.has(a.slug) || NOTE.test(a.bio || '')) ? a.born.slice(0, 7) : a.born);
const JAN1 = new Set(['sergei-avdeyev', 'abdul-ahad-mohmand', 'gennadi-sarafanov', 'vladimir-georgiyevich-titov']);

// LL2'de olmayan uçuşlar: SpaceShipOne'ın 2004'teki üç uzay uçuşu (saatler ve yükseklikler: McDowell). Alanlar insanli.json'dakiler gibi
const SS1 = { tag: null, sub: 1, lv: 'SpaceShipOne', lsp: 'Scaled Composites', pad: 'Mojave Air and Space Port', loc: 'Air launch to Suborbital flight', ok: 'success', sc: 'SpaceShipOne', scType: 'SpaceShipOne', dest: 'Suborbital', orbit: 'Suborbital', type: 'Test Flight' };
const ss1 = (no, d, t, dur, who, desc) => ({ ll: `ss1-${no.toLowerCase()}`, name: `SpaceShipOne ${no}`, d, t: t.slice(0, 5), ...SS1, end: new Date(Date.parse(`${d}T${t}Z`) + dur * 1000).toISOString().replace('.000', ''), dur, desc, crew: [[who, 'Pilot']], land: [who] });
export const EXTRA_FLIGHTS = [
  ss1('15P', '2004-06-21', '14:50:00', 1440, 'mike-melvill', 'Mike Melvill flew SpaceShipOne to 100.1 km, the first privately funded crewed flight to space. The craft was released from its White Knight carrier aircraft over Mojave, California, and glided back to the runway.'),
  ss1('16P', '2004-09-29', '15:09:53', 1451, 'mike-melvill', 'The first of the two flights that won the Ansari X Prize: Mike Melvill flew SpaceShipOne to 102.9 km.'),
  ss1('17P', '2004-10-04', '14:49:11', 1436, 'william-brian-binnie', 'Brian Binnie flew SpaceShipOne to 112 km, its highest flight. As the second flight above 100 km within two weeks, it won the Ansari X Prize.'),
];
const EXTRA_PEOPLE = [{ slug: 'mike-melvill', name: 'Mike Melvill', cc: ['US'], ag: null, agName: null, status: 'Deceased', type: 'Commercial', born: '1940-11-30', died: '2026-03-19', tis: null, eva: 0, nEva: 0, flights: [], bio: null, wiki: null }];

// boş gönderilen araçla dönenler: dönüş aracının LL2 kaydında bu kişiler yok. Uçuşun etiketi → { dönüş anı (UTC), kişiler }
const RETURN = {
  '1979-018': ['1979-08-19T12:29:26Z', ['vladimir-lyakhov', 'valery-ryumin']],                         // Soyuz 34 ile
  '2022-116': ['2023-09-27T11:17:00Z', ['sergey-prokopyev', 'dmitriy-petelin', 'francisco-rubio']],    // Soyuz MS-23 ile
  '2025-246': ['2026-05-29T12:11:00Z', ['zhang-lu', 'wu-fei', 'zhang-hongzhang']],                     // Shenzhou 22 ile
};
const UP_MAX = 450 * 86400e3;                                                // bundan uzun süren uçuş yok (en uzunu 438 gün)
const at = (f) => Date.parse(`${f.d}T${f.t || '00:00'}Z`);
const same = (a, b) => (a == null || a === '' ? b == null || b === '' : a === b);

// ham LL2 verisi → { flights, astronauts, rides }. Astronotta nf/first/last yalnız uzaya çıkan uçuşlardan, tis uçuşların toplamından gelir;
// flights bütün kayıtlı uçuşları tutar (uzaya çıkmayanlar etiketli gösterilir), now: veri alındığında uzaydaydı.
// rides: "adres|uçuş" → { space, dur, now }: kişinin o uçuşta geçirdiği süre (başka araçla döndüyse görevin süresinden farklıdır)
export function buildCrew(data) {
  const flights = [...data.flights, ...EXTRA_FLIGHTS].map(fixFlight).sort((a, b) => (`${a.d}T${a.t || ''}` < `${b.d}T${b.t || ''}` ? -1 : 1));
  const asked = Date.parse(`${data.retrieved}T23:59:59Z`), rides = new Map(), by = new Map(), ends = new Map(flights.map((f) => [f.ll, flightTime(f)]));
  for (const f of flights) for (const [s] of f.crew) { if (!by.has(s)) by.set(s, []); by.get(s).push(f); }
  const returned = (s, f) => {                                               // saniye; null: bilinmiyor, 'up': henüz dönmedi
    const own = ends.get(f.ll), alt = RETURN[f.tag];
    if (f.land.includes(s) && own.end) return own.dur ?? null;
    if (alt && alt[1].includes(s)) return (Date.parse(alt[0]) - at(f)) / 1000;
    // başka araçla dönüş: kalkışında olmadığı bir aracın, bu uçuşun kalkışından sonraki ilk inişi (araç daha önce fırlatılmış olabilir)
    const g = flights.filter((x) => x.land.includes(s) && !x.crew.some((c) => c[0] === s)).map((x) => Date.parse(ends.get(x.ll).end)).filter((v) => v > at(f)).sort((x, y) => x - y)[0];
    if (g) return (g - at(f)) / 1000;
    return !f.sub && asked - at(f) < UP_MAX ? 'up' : null;
  };
  const astronauts = [...data.astronauts, ...EXTRA_PEOPLE].filter((a) => !ALIAS[a.slug]).map((a0) => {
    const a = { ...a0 };
    for (const [s, k, was, now] of FIX) if (s === a.slug && same(Array.isArray(a[k]) ? a[k].join() : a[k], was)) a[k] = now;
    if (a.died && !/^(Lost|Deceased)/.test(a.status || '')) a.status = 'Deceased';
    if (a.born) a.born = born(a);
    const e = EVA[a.slug]; if (e && a.nEva === e[0] && Math.round((a.eva || 0) / 60) === e[1]) { a.nEva = e[2]; a.eva = e[3] * 60; }
    const all = by.get(a.slug) || [], sp = all.filter(reachedSpace);
    let tis = 0, lost = false;
    for (const f of all) {
      const space = reachedSpace(f), r = returned(a.slug, f), now = r === 'up', dur = now ? null : r;
      rides.set(`${a.slug}|${f.ll}`, { space, dur, now });
      if (space && now) a.now = true; else if (space && dur == null && !f.sub) lost = true; else if (space) tis += dur || 0;
    }
    // hâlâ uzaydaysa ya da bir dönüşü bilinmiyorsa toplam LL2'ninki (veri alındığı andaki değer)
    if (!a.now && !lost) a.tis = Math.round(tis) || null;
    a.flights = all.map((f) => f.ll); a.nf = sp.length;
    a.first = sp.length ? sp[0].d : null; a.last = sp.length ? sp.at(-1).d : null;
    return a;
  });
  return { flights, astronauts, rides };
}

// durum grubu (süzgeç ve etiket). LL2'nin "Died While In Active Service"i görev başında değil, görevdeyken (hastalık, kaza) ölenler
export const STATUS_GROUP = (s) => (s === 'Lost In Flight' ? 'lost' : s === 'Lost In Training' ? 'lostT' : /^(Deceased|Died)/.test(s || '') ? 'deceased'
  : s === 'Active' ? 'active' : s === 'In-Training' ? 'training' : s === 'Occasional Spaceflight' ? 'occasional' : 'retired');
