// JPL'den canlı veri (sunucuda): 1,59 milyonluk katalog için tek cisim kaydı ve liste sorguları. Doğrulanmış yanıtlar Next veri önbelleğinde bir
// gün tutulur (aynı cisim ve aynı sorgu günde bir kez JPL'e gider). Eşleme ve doğrulama statik veriyle aynı işlevlerle (lib/jpl.js).
import { mapSbdb, mapCad, cadOk, mapSentry, CAD_MAX_AU, CAD_RANGE } from './jpl.js';
import { serialQueue } from './serial.js';

const API = 'https://ssd-api.jpl.nasa.gov', DAY = 86400;
// JPL istek yapanın kimliğini ve iletişim adresini ister, eşzamanlı istekleri reddedebilir: kimlikli başlık, bu süreçte aynı anda tek istek
// (sınırlı kuyruk, aynı adres için tek uçuş; lib/serial.js). Bütün JPL çağrıları buradan geçer. Next bu dosyayı sayfa ve rota paketlerine ayrı ayrı
// kopyalar: kuyruk süreç genelinde tek olsun diye globalThis'te durur.
const UA = { 'User-Agent': 'lookstar19/0.2 (non-commercial space library; https://lookstar19.org; Muzaffer Mert <info@lookstar19.org>)' };
const KUYRUK = Symbol.for('ls19.jpl');
const jplSerial = (globalThis[KUYRUK] ||= serialQueue({ max: 20, waitMs: 20_000 }));
// JPL yanıtı veri mi? 200 her zaman; SBDB "birden çok eşleşme"yi 300 + liste ile, "bulunamadı"yı (kimi uçlarda 400/404 ile) açık iletiyle bildirir.
// Bunların dışındaki her durum (429, 403, 5xx, JSON olmayan bakım sayfası) hatadır: "bulunamadı" sayılsaydı gerçek bir cismin sayfası 404 olur, arama boş kalırdı
export const isAnswer = (status, body) => {
  if (!body || typeof body !== 'object') return false;
  if (status === 200) return true;
  if (status === 300) return Array.isArray(body.list);
  return (status === 400 || status === 404) && /not found|no matching|no data/i.test(String(body.message || body.error || ''));
};
const ask = (url, timeout) => jplSerial(url, async () => {
  const r = await fetch(url, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(timeout) });
  const body = await r.json().catch(() => null);
  if (!isAnswer(r.status, body)) throw new Error(`JPL ${r.status}${body ? '' : ' (JSON değil)'}`);
  return body;
});
// Ham yanıt değil, doğrulanmış JSON saklanır: hata atan istek önbelleğe girmez (fetch'in kendi önbelleği 200 ile gelen bakım sayfasını bir gün tutardı).
// Next dışında (Node sınaması) saklama yoktur
async function getJson(url, { revalidate = DAY, timeout = 15_000 } = {}) {
  if (!process.env.NEXT_RUNTIME) return ask(url, timeout);
  const { unstable_cache: sakla } = await import('next/cache');
  return sakla(() => ask(url, timeout), ['jpl', url], { revalidate })();
}
// adres: birincil gösterim, boşluk yerine alt çizgi ("2004_MN4", "99942", "3524_P-L")
export const desToSlug = (des) => String(des).trim().replace(/ /g, '_');
export const slugToDes = (slug) => decodeURIComponent(String(slug)).replace(/_/g, ' ').trim();
export const validDes = (des) => /^[0-9A-Za-z][0-9A-Za-z /-]{0,30}$/.test(des);

// tek cisim: SBDB (yörünge, belirsizlik, fiziksel, keşif), CAD (yakın geçişler), Sentry (NEO ise). Bulunamazsa ya da asteroit değilse null.
// Biri bile alınamazsa hata: eksik veriyle üretilen sayfa "yakın geçiş yok" ya da "riski yok" izlenimi verir ve bir gün saklanırdı; hatada son iyi sayfa kalır
export async function liveAsteroid(des) {
  if (!validDes(des)) return null;
  const d = await getJson(`${API}/sbdb.api?sstr=${encodeURIComponent(des)}&phys-par=1&full-prec=1&discovery=1&alt-des=1`);
  if (!d || !d.object || !d.orbit || !/^a/.test(d.object.kind || '')) return null;
  const s = mapSbdb(d);
  const cad = await getJson(`${API}/cad.api?des=${encodeURIComponent(s.des)}&date-min=${CAD_RANGE[0]}&date-max=${CAD_RANGE[1]}&dist-max=${CAD_MAX_AU}&body=Earth`);
  if (!cadOk(cad)) throw new Error('JPL yakın geçiş yanıtı beklenmeyen biçimde ya da eksik');
  const sentry = s.neo ? mapSentry(await getJson(`${API}/sentry.api?des=${encodeURIComponent(s.des)}`)) : null;
  if (s.neo && !sentry) throw new Error('JPL Sentry yanıtı beklenmeyen biçimde');
  return { id: desToSlug(s.des), sstr: s.des, ...s, approaches: mapCad(cad), sentry, model: null, spkid: d.object.spkid || null };
}

// katalog sorgusu: yalnız izin verilen süzgeçler ve sıralamalar (sorguya kullanıcı metni girmez)
export const CLASSES = ['MBA', 'IMB', 'OMB', 'APO', 'ATE', 'AMO', 'IEO', 'MCA', 'TJN', 'CEN', 'TNO', 'PAA', 'HYA', 'AST'];
export const SORTS = { H: 'H', D: 'diameter', a: 'a', e: 'e', i: 'i', moid: 'moid', first: 'first_obs', num: 'spkid' };
export const PAGE = 50;
const FIELDS = 'spkid,full_name,pdes,name,prefix,neo,pha,class,H,diameter,a,e,i,moid,first_obs';
const num = (v) => (v == null || v === '' ? null : Number.isFinite(+v) ? +v : null);
// JPL ilk gözlemi bazen kısmen bilinir: "2019-??-??" → "2019", "2019-05-??" → "2019-05" (bilinmeyen kısım gösterilmez)
export const partialDate = (s) => { const m = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?/.exec(String(s || '').trim()); return m ? [m[1], m[2] && m[2].padStart(2, '0'), m[2] && m[3] && m[3].padStart(2, '0')].filter(Boolean).join('-') : null; };
export function listQuery({ group = '', cls = '', h = '', d = false, sort = 'num', dir = 'asc', page = 0 }) {
  const p = new URLSearchParams({ fields: FIELDS, 'sb-kind': 'a', limit: String(PAGE), 'limit-from': String(Math.max(0, Math.min(+page || 0, 40000)) * PAGE) });
  if (group === 'neo' || group === 'pha') p.set('sb-group', group);
  if (CLASSES.includes(cls)) p.set('sb-class', cls);
  const cd = [];
  if (h !== '' && Number.isFinite(+h) && +h > 0 && +h < 40) cd.push(`H|LE|${+h}`);
  if (d) cd.push('diameter|DF');
  const field = SORTS[sort] || 'spkid';
  if (field !== 'spkid') cd.push(`${field}|DF`);                         // sıralanan alanı boş olanlar listenin başına düşmesin
  if (cd.length) p.set('sb-cdata', JSON.stringify({ AND: cd }));
  p.set('sort', `${dir === 'desc' ? '-' : ''}${field}`);
  return `${API}/sbdb_query.api?${p}`;
}
export async function liveList(opts) {
  const j = await getJson(listQuery(opts), { timeout: 25_000 });
  if (!j || !Array.isArray(j.fields)) throw new Error((j && j.message) || 'JPL yanıtı beklenmeyen biçimde');
  const ix = Object.fromEntries(j.fields.map((k, i) => [k, i]));
  const rows = (j.data || []).map((r) => ({
    spk: r[ix.spkid], des: String(r[ix.pdes]).trim(), name: r[ix.name] || null, full: String(r[ix.full_name]).trim(), number: r[ix.prefix] ? null : (/^\d+$/.test(String(r[ix.pdes]).trim()) ? +r[ix.pdes] : null),
    neo: r[ix.neo] === 'Y', pha: r[ix.pha] === 'Y', cls: r[ix.class], H: num(r[ix.H]), D: num(r[ix.diameter]), a: num(r[ix.a]), e: num(r[ix.e]), i: num(r[ix.i]), moid: num(r[ix.moid]), first: partialDate(r[ix.first_obs]),
  }));
  if (!rows.length && +j.count > +(opts.page || 0) * PAGE) throw new Error('JPL listesi eksik');   // sayı var, satır yok: "kayıt yok" değil
  return { count: Number.isFinite(+j.count) ? +j.count : rows.length, rows };
}
// ön ekle arama: "apo" → apo* (ad, numara ya da gösterim); tek eşleşmede nesne, çoğunda liste. { rows, partial }:
// sorguların hepsi başarısızsa hata atar (uç 502 verir, yanıt saklanmaz); biri başarısızsa partial = true (eksik sonuç bir gün saklanmaz)
const findRows = (j) => {
  if (j.object) return /^a/.test(j.object.kind || 'a') ? [{ des: j.object.des, full: String(j.object.fullname).trim(), kind: j.object.kind }] : [];
  return Array.isArray(j.list) ? j.list.slice(0, 30).map((x) => ({ des: String(x.pdes).trim(), full: String(x.name).trim() })) : [];
};
export async function liveFind(q) {
  // Türkçe klavye ve aksanlar JPL'in Latin yazımına: "İda" → "Ida", "Šteins" → "Steins"
  let s = String(q || '').trim().replace(/İ/g, 'I').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // geçici gösterim ("2024 yr4") JPL'de büyük harfle: yıl + harfler; adlar büyük/küçük harf duyarsız
  if (/^\d{4}\s*[a-z]{1,2}\d*$/i.test(s)) s = s.toUpperCase().replace(/^(\d{4})\s*/, '$1 ');
  if (!s || s.length > 30 || !/^[0-9A-Za-z][0-9A-Za-z '()-]*$/.test(s)) return { rows: [], partial: false };
  // yalnız sayı yazıldıysa önce o numaralı cisim (433 → Eros), sonra bununla başlayanlar
  const terms = [...(/^\d+$/.test(s) ? [s] : []), `${s}*`];
  const res = await Promise.allSettled(terms.map((x) => getJson(`${API}/sbdb.api?sstr=${encodeURIComponent(x)}`, { timeout: 10_000 })));
  const ok = res.filter((r) => r.status === 'fulfilled');
  if (!ok.length) throw res[0].reason;
  const seen = new Set(), rows = ok.flatMap((r) => findRows(r.value)).filter((r) => !seen.has(r.des) && seen.add(r.des)).slice(0, 30);
  return { rows, partial: ok.length < res.length };
}
// katalogdaki asteroit sayısı (derlemede ve günde bir); JPL yanıt vermezse son bilinen değer
export const KNOWN_COUNT = 1589842;
export async function catalogCount() {
  try { const j = await getJson(`${API}/sbdb_query.api?fields=spkid&sb-kind=a&limit=1`, { timeout: 12_000 }); return Number.isFinite(+j.count) ? +j.count : KNOWN_COUNT; } catch { return KNOWN_COUNT; }
}

// katalog sayfasındaki "Asteroitler hakkında" sayıları: sınıf başına, gruplar, numaralı/adlı/çapı ölçülen ve büyüklüğe göre NEO'lar.
// Her biri tek satırlık sayım sorgusu (limit=1, yalnız count); günde bir. JPL yanıt vermezse son bilinen değer ve ok=false: sayfa bir gün değil
// bir saat saklanır (alınmış sayımlar önbellektedir, yalnız eksikler yeniden sorulur).
export const STAT_CLASSES = ['IEO', 'ATE', 'APO', 'AMO', 'MCA', 'IMB', 'MBA', 'OMB', 'TJN', 'CEN', 'TNO', 'HYA', 'AST'];
export const KNOWN_STATS = {                                                      // 2026-11-27'de JPL'den
  retrieved: '2026-11-27', total: 1589921, numbered: 895910, named: 26637, neo: 43188, pha: 2554, withD: 139583, neo1km: 875, neo140m: 11798,
  cls: { IEO: 39, ATE: 3517, APO: 24582, AMO: 15050, MCA: 30679, IMB: 33365, MBA: 1404800, OMB: 51479, TJN: 16692, CEN: 1114, TNO: 8429, HYA: 6, AST: 169 },
};
export function statQueries() {
  const q = (extra) => `${API}/sbdb_query.api?${new URLSearchParams({ fields: 'spkid', 'sb-kind': 'a', limit: '1', ...extra })}`, cd = (...c) => ({ 'sb-cdata': JSON.stringify({ AND: c }) });
  return {
    total: q({}), numbered: q({ 'sb-ns': 'n' }), named: q(cd('name|DF')), neo: q({ 'sb-group': 'neo' }), pha: q({ 'sb-group': 'pha' }), withD: q(cd('diameter|DF')),
    neo1km: q({ 'sb-group': 'neo', ...cd('H|LE|17.75') }), neo140m: q({ 'sb-group': 'neo', ...cd('H|LE|22') }),
    ...Object.fromEntries(STAT_CLASSES.map((c) => [`cls.${c}`, q({ 'sb-class': c })])),
  };
}
// sayımlar sırayla sorulur (kuyrukta tek yer tutar); biri bile alınamazsa kalanlar sorulmaz: karışık veri göstermeyelim
const SON = Symbol.for('ls19.jpl.sayim');                                         // bu süreçte alınan son tam sayım
async function sonBilinen(saniye) {
  if (process.env.NEXT_RUNTIME) { const { unstable_cache: sakla } = await import('next/cache'); await sakla(async () => 1, ['jpl-sayim-yeniden', String(saniye)], { revalidate: saniye })(); }   // sayfanın yenilenme süresini kısaltır
  return { ...(globalThis[SON] || KNOWN_STATS), ok: false };
}
export async function catalogStats() {
  // derlemede sorulmaz: Next iki dilin sayfasını ayrı süreçlerde üretir, istek kuyruğu süreç başınadır (JPL aynı anda tek istek ister). İlk ziyaretler yeniler
  if (process.env.NEXT_PHASE === 'phase-production-build') return sonBilinen(60);
  const Q = Object.entries(statQueries()), res = [];
  for (const [, u] of Q) {
    const n = await getJson(u, { timeout: 15_000 }).then((j) => (Number.isFinite(+j.count) ? +j.count : null), () => null);
    if (n == null) return sonBilinen(3600);
    res.push(n);
  }
  const out = { retrieved: new Date().toISOString().slice(0, 10), cls: {}, ok: true };
  Q.forEach(([k], i) => { if (k.startsWith('cls.')) out.cls[k.slice(4)] = res[i]; else out[k] = res[i]; });
  globalThis[SON] = out;
  return out;
}
