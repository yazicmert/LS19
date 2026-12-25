// lookstar19 Türkçe çeviriler: Launch Library 2'den gelen İngilizce metinlerin (astronot özgeçmişleri, insanlı görev açıklamaları) NVIDIA API
// modelleriyle makine çevirisi. Her metin özgün metnin özetiyle (sha1) saklanır; özgün metin değişirse yeniden çevrilir, değişmeyenlere dokunulmaz.
// Denetim (her çeviri): boş değil, İngilizce ay adı kalmamış, özgün metindeki yıllar korunmuş, uzunluk özgünün 0,55–1,9 katı. Geçmeyen tek
// başına bir kez daha çevrilir; yine geçmezse sayfada İngilizce kalır. İlerleme her paketten sonra yazılır: yarıda kalırsa kaldığı yerden sürer.
// Çıktı: site/data/ceviri-tr.json. Sayfalar Türkçe metni "makine çevirisi" notuyla gösterir.
// Kullanım (depo kökünden): NODE_USE_ENV_PROXY=1 node site/scripts/ceviri.mjs [--model kimlik] [--es 6] [--sinir N] [--rapor rapor.md]
//   Düşünme (akıl yürütme) varsayılan kapalı: çeviri için gerekmiyor ve paketleri dakikalarca uzatıyor; --dusunme-ac ile açılır.
//   Anahtar: NVIDIA_API_KEY (bulut oturumunda ağ vekili ekler; değişken yoksa yer tutucu gönderilir)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const arg = (k, d = null) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
// --cikti: uzun çalıştırmada ara kayıtlar depo dışına yazılabilir (bitince data/ceviri-tr.json'a kopyalanır)
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), SITE = path.join(ROOT, 'site'), OUT = path.resolve(arg('--cikti', path.join(SITE, 'data/ceviri-tr.json')));
const MODEL = arg('--model', 'moonshotai/kimi-k3.1-pro'), ES = +arg('--es', 6), DUSUN = process.argv.includes('--dusunme-ac'), SINIR = +arg('--sinir', 0) || Infinity, RAPOR = arg('--rapor');
const API = (process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1').replace(/\/$/, ''), KEY = process.env.NVIDIA_API_KEY || 'proxy-injected';
const read = (f) => JSON.parse(fs.readFileSync(path.join(SITE, 'data', f), 'utf8'));
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);

const SYSTEM = `Sen uzay tarihi metinlerini İngilizceden Türkçeye çeviren deneyimli bir editörsün. Kurallar:
- Akıcı, doğal, yazım hatasız Türkçe yaz; cümleleri Türkçe söz dizimine göre kur.
- Bilgi ekleme, çıkarma, yorum katma. Sayıları, adları ve tarihleri aynen koru.
- Tarihleri Türkçe biçimde yaz: "6 March 1937" → "6 Mart 1937", "April 11th, 1970" → "11 Nisan 1970". İngilizce ay adı bırakma.
- Kişi, araç ve görev adlarını çevirme (Vostok 6, Apollo 13, Soyuz TMA-14). Kurum adlarının Türkçesi yerleşikse onu kullan (Soviet Air Force → Sovyet Hava Kuvvetleri, United States Navy → ABD Donanması), değilse özgün adı bırak.
- Terimler: cosmonaut → kozmonot, astronaut → astronot, spacewalk / EVA → uzay yürüyüşü, capsule → kapsül, splashdown → suya iniş, Command Module → Komuta Modülü, Lunar Module → Ay Modülü, space station → uzay istasyonu, crew → mürettebat, crew mate → ekip arkadaşı, launch → fırlatma, orbit → yörünge, mission specialist → görev uzmanı, flight engineer → uçuş mühendisi, payload specialist → yük uzmanı, Cosmonaut Corps → Kozmonot Birliği, Astronaut Corps → Astronot Birliği, flight surgeon → uçuş hekimi (cerrah değil), aquanaut → akuanot, veteran of N spaceflights → N uzay uçuşu yapmış deneyimli astronot (gazi değil; yalnız savaş ya da ordu için gazi), International Space Station (ISS) → Uluslararası Uzay İstasyonu (ISS; ISS'ye, ISS'de, ISS'nin), Star City → Yıldız Şehri, Project Mercury → Mercury Projesi, Intercosmos → Intercosmos, Congressional Space Medal of Honor → Kongre Uzay Onur Madalyası, Chinese Communist Party (CCP) → Çin Komünist Partisi (ÇKP), Hall of Fame → Onur Listesi, U.S. Naval Test Pilot School → ABD Deniz Test Pilotu Okulu, California → Kaliforniya. Üniversite adlarını Türkçe düzende yaz (Stanford University → Stanford Üniversitesi, University of Michigan → Michigan Üniversitesi).
- Ek terimler: Expedition 39 → 39. Sefer (keşif görevi değil), rendezvous → buluşma (kenetlenme değil; docking → kenetlenme), launch pad → fırlatma rampası (pist değil), Orbiter (Uzay Mekiği) → yörünge aracı, feathering (SpaceShipTwo) → kuyruğun "tüy" (feather) konumu, Payload Commander → Faydalı Yük Komutanı, Regular Navy → muvazzaf Donanma, Navy Reserve → Donanma Yedek Kuvvetleri, National Merit Scholar ve benzeri ödül adlarını Türkçe açıkla.
- Askerî rütbeler: donanmada captain → albay (deniz albayı), commander → deniz yarbayı ("komutan" değil; komutan yalnız göreve denir), lieutenant commander → binbaşı, lieutenant → deniz yüzbaşısı, warrant officer → özgün rütbe adı ve parantezde "uzman subay" (astsubay değil); kara/hava kuvvetlerinde captain → yüzbaşı, colonel → albay, lieutenant colonel → yarbay, major → binbaşı. Bağlama göre doğru kuvveti seç.
- Doğum tarihini "(d. 6 Mart 1937)" diye kısaltma; "(6 Mart 1937 doğumlu)" ya da "(doğum: 6 Mart 1937)" yaz. Saatleri "19:45 UTC" biçiminde yaz. Metne karışmış ara başlıkları ("Early life", "Career") cümleye katma. Aynı adı metin boyunca aynı yaz: Kiril adlarda İngilizce yazımı koru (Sharipov, Şaripov değil).
- Özel adlara ekleri doğru getir (Hindistanı'nda, Lovell'ın). Kesme işareti olarak düz ' kullan.
- Paragraf yapısını koru: özgün metin kaç paragrafsa çeviri de o kadar paragraf olsun (boş satırla ayır).
- Vikipedi dipnot işaretlerini ([1], [2]) atla.
- Ondalıklarda virgül kullan (3.5 → 3,5).
- Metinler [[1]], [[2]]… işaretleriyle numaralı gelir. Her çeviriyi aynı işaretle başlat ve hepsini aynı sırayla döndür; işaretler dışında başlık, açıklama ya da not ekleme. Metin içindeki IPA, Kiril ya da başka yazı biçimlerini olduğu gibi bırak.`;

// çevrilecekler: astronot özgeçmişleri (as:<adres>) ve insanlı görev açıklamaları (ms:<görev kimliği>)
const INS = read('insanli.json'), GV = read('gorevler.json');
const items = [
  ...INS.astronauts.filter((a) => a.bio).map((a) => ({ k: `as:${a.slug}`, src: a.bio })),
  ...GV.missions.filter((m) => m.desc).map((m) => ({ k: `ms:${m.id}`, src: m.desc })),
];
const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { items: {} };
const done = prev.items || {};
// --yeniden a,b,c ya da --yeniden-dosya liste.txt: bu kayıtlar özgün metin değişmese de yeniden çevrilir (kalite incelemesinde işaretlenenler)
const YENIDEN = new Set([...(arg('--yeniden') || '').split(','), ...(arg('--yeniden-dosya') ? fs.readFileSync(arg('--yeniden-dosya'), 'utf8').split(/\s+/) : [])].map((x) => x.trim()).filter(Boolean));
const todo = items.filter((x) => YENIDEN.has(x.k) || !done[x.k] || done[x.k].h !== sha(x.src)).slice(0, SINIR);
// var olan çevirilere de kurallı son düzeltme
for (const v of Object.values(done)) v.tr = duzelt(v.tr);
// artık kaynağı olmayan çeviriler atılır
const keys = new Set(items.map((x) => x.k)); for (const k of Object.keys(done)) if (!keys.has(k)) delete done[k];

const MONTHS = /\b(January|February|March|April|June|July|August|September|October|November|December)\b/;
const SEFER_EK = { i: "'in", ı: "'in", u: "'in", ü: "'in", d: "'de", t: "'de", e: "'e", y: "'e", a: "'e", n: "'in" }; // sayının eki Sefer'e uymaz: "74'ün" → "74. Sefer'in"
// kurallı son düzeltme (her çeviriye): kalmış "Expedition N", "d. …" kısaltması, noktalı saat, ISS kısaltması ve eki, tipografik kesme işareti, dipnot işaretleri, fazla boşluk; Çince özel adlar pinyin (Şıncou → Shenzhou)
function duzelt(tr) {
  return String(tr)
    .replace(/\bExpedition (\d+)('[a-zçğıöşü]+)?/g, (_, n, ek) => `${n}. Sefer${ek ? SEFER_EK[ek[1]] || '' : ''}`).replace(/Şıncou/g, 'Shenzhou')
    .replace(/([(;,] ?)(?:d\.|doğ\.) ?(\d{1,2} \S+ \d{4})((?:, [^()–;]+)?)\)/g, '$1$2$3 doğumlu)')
    .replace(/\b(\d{1,2})\.(\d\d)(?:\.(\d\d))? (?=UTC|EST|EDT|GMT)/g, (_, a, b, c) => `${a}:${b}${c ? `:${c}` : ''} `)
    .replace(/\bUUİ\b|\bUUİ(?=\W|$)/g, 'ISS').replace(/\bISS'te/g, "ISS'de").replace(/\bISS'([ei])(?![a-zçğıöşü])/g, "ISS'y$1")
    .replace(/[’‘]/g, "'").replace(/\[(?:\d+|[a-z])\]/g, '').replace(/[ \t]+\n/g, '\n').replace(/ {2,}/g, ' ').trim();
}
const paras = (s) => String(s).split(/\r?\n\s*\r?\n|(?<=[.!?:"”)])[ \t]*\r?\n/).filter((x) => x.trim()).length;
function check(src, tr) {
  if (!tr || tr.length < 20) return 'boş';
  if (/\[\[\d+\]\]/.test(tr)) return 'işaret sızmış';
  if (paras(src) > 1 && paras(tr) < paras(src)) return `paragraf ${paras(tr)}/${paras(src)}`;
  if (MONTHS.test(tr.replace(/Long March/g, ''))) return 'İngilizce ay adı';
  const years = [...new Set(src.match(/\b(1[89]\d\d|20\d\d)\b/g) || [])].filter((y) => !tr.includes(y));
  if (years.length) return `eksik yıl ${years.join(',')}`;
  const r = tr.length / src.length; if (r < 0.55 || r > 1.9) return `uzunluk oranı ${r.toFixed(2)}`;
  return null;
}
async function nvidia(prompt, tries = 3) {
  for (let k = 1; ; k++) {
    try {
      const r = await fetch(`${API}/chat/completions`, {
        method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(900_000),
        body: JSON.stringify({ model: MODEL, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }], max_tokens: 16000, ...(DUSUN ? {} : { chat_template_kwargs: { thinking: false } }) }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
      const d = await r.json(), c = d.choices && d.choices[0];
      if (!c || !c.message || !c.message.content) throw new Error(`yanıt yok (${c && c.finish_reason})`);
      return c.message.content;
    } catch (e) { if (k >= tries) throw e; await new Promise((res) => setTimeout(res, 20_000 * k)); }
  }
}
// paket: ~3 500 karakter; yanıt [[n]] işaretlerinden ayrılır
async function translate(batch) {
  const out = await nvidia(batch.map((x, i) => `[[${i + 1}]]\n${x.src}`).join('\n\n'));
  const parts = out.split(/\[\[(\d+)\]\]/), got = {};
  for (let i = 1; i < parts.length; i += 2) got[+parts[i]] = parts[i + 1].trim();
  // tek metinde model işaret koymazsa yanıtın tamamı o metindir
  if (batch.length === 1 && !got[1] && out.trim()) got[1] = out.trim();
  return batch.map((x, i) => ({ ...x, tr: got[i + 1] || '' }));
}
const batches = []; let cur = [], size = 0;
for (const x of todo) { if (cur.length && size + x.src.length > 3500) { batches.push(cur); cur = []; size = 0; } cur.push(x); size += x.src.length; }
if (cur.length) batches.push(cur);
const save = () => fs.writeFileSync(OUT, `${JSON.stringify({ _not: 'Launch Library 2 metinlerinin Türkçe makine çevirisi (NVIDIA API; scripts/ceviri.mjs). h: özgün İngilizce metnin sha1 özeti (ilk 12); özgün değişince yeniden çevrilir.', model: MODEL, updated: new Date().toISOString().slice(0, 10), items: Object.fromEntries(Object.entries(done).sort()) }, null, 0)}\n`);
let ok = 0, bad = 0, i = 0, t0 = Date.now();
console.log(`${items.length} metin; ${todo.length} çevrilecek, ${batches.length} paket, ${ES} eşzamanlı, model ${MODEL}`);
async function worker() {
  while (i < batches.length) {
    const b = batches[i++];
    let res; try { res = await translate(b); } catch (e) { console.warn(`paket hatası: ${e.message}`); res = b.map((x) => ({ ...x, tr: '' })); }
    for (const x of res) {
      let why = check(x.src, x.tr);
      if (why) { try { const [y] = await translate([x]); if (!check(x.src, y.tr)) { x.tr = y.tr; why = null; } } catch { /* yeniden deneme başarısız */ } }
      if (why) { bad++; console.warn(`geçmedi ${x.k}: ${why}`); continue; }
      done[x.k] = { h: sha(x.src), tr: duzelt(x.tr) }; ok++;
    }
    save();
    console.log(`${ok + bad}/${todo.length} (${bad} geçmedi) · ${((Date.now() - t0) / 60000).toFixed(1)} dk`);
  }
}
await Promise.all(Array.from({ length: Math.min(ES, batches.length) }, worker));
save();
const summary = `${Object.keys(done).length}/${items.length} metin Türkçe (${MODEL}); bu çalıştırmada ${ok} çevrildi, ${bad} denetimden geçmedi.`;
console.log(summary);
if (RAPOR) fs.writeFileSync(RAPOR, `### Türkçe çeviriler\n\n${summary}\n`);
