// Roket bilgi kartının iki dildeki metni (Node; tarayıcı gerekmez): cd web && node test/test_rocketsheet.js
// Kart sahte öğelerle kurulur, her metin düğümü sayfadaki çevirmenden geçirilir: İngilizcede Türkçe sözcük ve Türkçe sayı ayracı kalmaz, başlıklar doğru anlamda.
globalThis.self = { name: 'ls19:en' };                                              // i18n.js dili worker adından alır (pencere yok)
class El {
  constructor(tag) { this.tag = tag; this.kids = []; this.classList = { add() {}, remove() {} }; }
  set textContent(s) { this.kids = [new Txt(s)]; }
  append(...a) { for (const x of a) this.kids.push(typeof x === 'string' ? new Txt(x) : x); }
  replaceChildren(...a) { this.kids = []; this.append(...a); }
  addEventListener() {}
}
class Txt { constructor(s) { this.v = String(s); } }
globalThis.document = { createElement: (t) => new El(t), createTextNode: (s) => new Txt(s) };
const I = await import('../js/i18n.js'), { default: EN } = await import('../js/i18n/en.js');
const { RocketSheet } = await import('../js/rocketsheet.js'), { ROCKET_INFO } = await import('../js/rocketinfo.js'), { ROCKETS } = await import('../js/rockets.js');

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };
const texts = (n) => (n instanceof Txt ? [n.v] : n.kids.flatMap(texts));
const sheet = (id) => { const box = new El('div'); RocketSheet.prototype.render.call({ info: box, cite: () => new El('sup') }, id, ROCKETS[id], ROCKET_INFO[id]); return box; };
const TRSAYI = /\d\.\d{3}(?!\d)|\d,\d{1,2}(?!\d)/;                                      // "2.610", "110,6"
check('dil İngilizce', I.isEn);
I.useDictionary(EN);
for (const id of Object.keys(ROCKET_INFO)) {
  const box = sheet(id), en = texts(box).map((x) => I.translateText(x)), I0 = ROCKET_INFO[id];
  const tr = en.filter((x) => I.isTurkish(x)), num = en.filter((x) => TRSAYI.test(x));
  check(`${id}: İngilizce kartta Türkçe metin yok (${en.length} metin düğümü)`, !tr.length, tr.slice(0, 4).join(' | '));
  check(`${id}: İngilizce kartta Türkçe sayı ayracı yok`, !num.length, num.slice(0, 4).join(' | '));
  const h3 = box.kids.map((s) => I.translateText(texts(s)[0]));
  check(`${id}: ilk başlık "Overview", kademe satırları eksiksiz`, h3[0] === 'Overview' && I0.stages.every((s) => en.includes(I.translateText(s.engines)) && en.includes(I.translateText(s.prop))), h3.join(', '));
  for (const x of [I0.maker, I0.country, I0.status, I0.model.credit]) if (I.isTurkish(I.translateText(x))) check(`${id}: çevrilmemiş alan`, false, x);
}
I.useDictionary(null);
// kartın "varsayılan rampa"sı, rampa seçilmemiş tasarımın gerçekten kullandığı rampadır (pads.js homeSite)
const { homeSite } = await import('../js/pads.js'), { padKey } = await import('../js/kalkis3b/rampa.js');
const rampa = Object.keys(ROCKET_INFO).filter((id) => { const x = /Varsayılan rampa \(simülasyonda\): (.+)\.$/.exec(texts(sheet(id)).find((s) => /^Üretici/.test(s))); return !x || padKey(x[1]) !== (homeSite(id) ? padKey(homeSite(id).name) : 'LC-39B'); });
check('kartın varsayılan rampası benzetimin rampasıyla aynı (Saturn V: LC-39B)', !rampa.length, rampa.join());
console.log(fail ? `\n${fail} HATA` : '\nTüm denetimler geçti'); process.exit(fail ? 1 : 0);
