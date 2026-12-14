// yaklaşan fırlatmalar: The Space Devs, Launch Library 2 (LS19 web/js/launchdata.js ile aynı uç). Ücretsiz katman IP başına saatte 15 istek:
// sayfalar 30 dakikada bir yenilenir (ISR). Yayınlar yalnız bağlantı: resmî (tür 1) önce, sonra önceliğe göre.
export const LL2_UPCOMING = 'https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=25&mode=detailed&hide_recent_previous=true';
export const REVALIDATE = 1800;
export const str = (x) => (typeof x === 'string' && x.trim() ? x.trim() : null);
export const nf = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && x.trim() && Number.isFinite(+x) ? +x : null);
export const arr = (x) => (Array.isArray(x) ? x : []);
// kaynak bilinmeyeni yazıyla verir ("Unknown", "TBD", "N/A", görev açıklamasında "Details TBD."): gösterilmez
const PLACEHOLDER = /^(unknown|tbd|tba|tbc|n\/a|none|details tbd\.?|unknown payload)$/i;
export const known = (x) => { const v = str(x); return v && !PLACEHOLDER.test(v) ? v : null; };
// bağlantı süzgeci (ayrıntı sayfası): yalnız http(s) ve geçerli bir ana makine; javascript:, data:, göreli, "//" ile başlayan ya da
// kullanıcı adı/parola taşıyan adresler atılır
export function safeUrl(u) {
  const v = str(u);
  if (!v || !/^https?:\/\//i.test(v)) return null;
  try { const x = new URL(v); return (x.protocol === 'https:' || x.protocol === 'http:') && x.hostname && !x.username && !x.password ? x.href : null; } catch { return null; }
}
// faydalı yük durumu: LL2 yük açıklanmadığında görev adını "Unknown Payload" (ya da TBD) yazar → 'unknown' (ad gösterilmez, açıkça
// "açıklanmadı" yazılır). "SatNet LEO Group TBD?" gibi adın bir kısmı belirsizse 'partial': ad gösterilir, belirsiz olduğu yazılır.
export function payloadState(name) {
  const v = str(name);
  if (!v || PLACEHOLDER.test(v) || /^(unknown|tbd|tba)\b.*payload/i.test(v)) return 'unknown';
  if (/\b(tbd|tba|tbc)\b|\?/i.test(v)) return 'partial';
  return 'known';
}
// LL2 fırlatma kimliği (UUID): ayrıntı sayfası adresi; başka biçimdeki adres kaynağa hiç sorulmaz
export const isLaunchId = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(String(s || ''));
export const LL2_LAUNCH = (id) => `https://ll.thespacedevs.com/2.3.0/launches/${id}/?mode=detailed`;
// LL2'nin tarih kesinliği (net_precision.name): saniye/dakika → kesin; saat; gün (sabah/öğleden sonra dahil); hafta; ay; çeyrek; yarıyıl; yıl.
// Kesin olmayan tarihte NET (en erken) tarihi aralığın sonuna yakın verilir (ay kesinliğinde ayın son günü): saniyeli geri sayım yanıltır.
export function precisionOf(name) {
  const n = String(name || '').trim();
  if (!n || /^(second|minute)$/i.test(n)) return { kind: 'exact' };          // kesinlik yazılmamışsa kaynak saati kesin verir
  if (/^hour$/i.test(n)) return { kind: 'hour' };
  if (/^(day|morning|afternoon|morning\/afternoon|am|pm)/i.test(n)) return { kind: 'day' };
  if (/^week$/i.test(n)) return { kind: 'week' };
  if (/^month$/i.test(n)) return { kind: 'month' };
  let m = /^quarter\s*(\d)$/i.exec(n); if (m) return { kind: 'quarter', part: +m[1] };
  m = /^half\s*(\d)$/i.exec(n); if (m) return { kind: 'half', part: +m[1] };
  if (/year/i.test(n)) return { kind: 'year' };
  return { kind: 'day' };                                                    // tanınmayan: güne yuvarla (saat gösterme)
}
export const countable = (p) => !p || p.kind === 'exact' || p.kind === 'hour';            // kesinliği bilinmeyen kayıt kesin sayılır
// LL2 aynı bağlantıyı hem görevde hem fırlatmada verebilir. Eş adreslerde
// önce resmî kaydı, sonra önceliği yüksek olanı tut.
export function launchLinks(r, key) {
  const entries = [...arr(r[key]), ...arr(r.mission?.[key])].filter((v) => v?.url);
  entries.sort((a, b) => (b.type?.id === 1) - (a.type?.id === 1) || (nf(b.priority) ?? 0) - (nf(a.priority) ?? 0));
  const links = new Map();
  for (const v of entries) {
    const url = safeUrl(v.url);
    if (!url || links.has(url)) continue;
    links.set(url, {
      url, title: str(v.title), source: str(v.publisher || v.source), type: str(v.type?.name),
      official: v.type?.id === 1, lang: str(v.language?.code), start: key === 'vid_urls' ? str(v.start_time) : null,
    });
  }
  return [...links.values()];
}

export function serialOf(launcher) {
  const serial = known(launcher?.serial_number);
  return launcher?.is_placeholder || /^unknown\b/i.test(serial) ? null : serial;
}

function coordinate(value, limit) {
  const n = nf(value);
  return n != null && Math.abs(n) <= limit ? n : null;
}

// LL2 saat dilimini atladıysa değer UTC'dir. Date.parse tek başına
// 30 Şubat gibi bir tarihi bir sonraki aya taşır.
export function launchTime(value) {
  const s = str(value);
  if (!s || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)?$/.test(s)) return null;
  const day = s.slice(0, 10), date = new Date(day);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day || +s.slice(11, 13) > 23) return null;
  const time = /Z|[+-]/.test(s.slice(11)) ? s : s + 'Z';
  return Number.isFinite(Date.parse(time)) ? time : null;
}

// Her iki görünüm de aynı tarih, görev durumu ve rampa konumunu kullanır.
export function launchBase(r) {
  const pad = r.pad || {};
  return {
    id: str(r.id), name: str(r.name), net: launchTime(r.net), precision: precisionOf(r.net_precision?.name),
    updated: launchTime(r.last_updated), live: r.webcast_live === true, payload: payloadState(r.mission?.name),
    status: { abbrev: str(r.status?.abbrev), name: str(r.status?.name) },
    pad: {
      name: str(pad.name), location: str(pad.location?.name),
      lat: coordinate(pad.latitude, 90), lon: coordinate(pad.longitude, 180),
    },
  };
}

function boosterOf(rocket) {
  const core = arr(rocket?.launcher_stage).find((stage) => stage?.launcher);
  if (!core) return null;
  const land = core.landing, loc = land?.landing_location;
  return {
    serial: serialOf(core.launcher), flight: nf(core.launcher_flight_number),
    landing: land?.attempt === true ? known(land.type?.abbrev) || 'yes' : land?.attempt === false ? 'none' : null,
    landingAt: known(loc?.abbrev) || known(loc?.name),
  };
}

const agencyName = (a) => str(a && (a.abbrev && a.name && a.name.length > 28 ? a.abbrev : a.name));
export function mapLaunch(r) {
  const base = launchBase(r), mi = r.mission || {}, orbit = mi.orbit || {}, cfg = r.rocket?.configuration;
  const lsp = r.launch_service_provider, country = Array.isArray(lsp?.country) ? lsp.country[0] : lsp?.country;
  const sc = r.rocket?.spacecraft_stage?.[0];
  return {
    ...base,
    vehicle: str(cfg?.full_name) || str(cfg?.name), provider: str(lsp?.name), providerCountry: str(country?.alpha_2_code),
    mission: {
      name: base.payload === 'unknown' ? null : str(mi.name), type: known(mi.type), orbit: known(orbit.name), orbitAbbrev: known(orbit.abbrev), description: known(mi.description),
      customers: arr(mi.agencies).map(agencyName).filter(Boolean),
    },
    programs: arr(r.program).map((p) => str(p?.name)).filter(Boolean),
    booster: boosterOf(r.rocket),
    spacecraft: str(sc?.spacecraft?.name), crew: arr(sc?.launch_crew).length,
    streams: launchLinks(r, 'vid_urls').filter((v) => v.url.startsWith('https://')).slice(0, 3)
      .map(({ url, title, official }) => ({ url, title, official })),
  };
}
// liste satırı (istemciye giden ince kayıt): açıklama ve akış başlıkları gitmez
export const listRow = (l, rocket = null) => {
  const { description, ...mission } = l.mission;
  return { ...l, rocket, mission, streams: l.streams.map(({ url, official }) => ({ url, official })) };
};
// { ok, launches, fetched }. Derlemede kaynak yanıt vermezse ok: false (sayfa veri uydurmaz, kaynağın sınırını söyler; derleme sürer).
// Yayındayken (ISR yenilemesi) hata fırlatılır: Next yeni sayfayı kaydetmez, son başarılı sayfa sunulmaya devam eder; böylece geçici bir
// 429 ya da zaman aşımı, 30 dakika boyunca "veri alınamıyor" yazan bir sayfa bırakmaz.
export const TIMEOUT_MS = 10_000;
// geliştirme sunucusunda da (next dev) hata sayfası yerine not gösterilir
const graceful = () => process.env.NEXT_PHASE === 'phase-production-build' || process.env.NODE_ENV !== 'production';
const UA = { 'User-Agent': 'lookstar19/0.1 (non-commercial space library)', Accept: 'application/json' };
// liste uç noktası mode=detailed ile her fırlatmanın ayrıntısını (görev, kurumlar, kademeler, iniş, mürettebat, güncellemeler, çizelge,
// bağlantılar) zaten verir: ayrıntı sayfaları aynı isteği (aynı adres ve seçenekler → Next veri önbelleği) kullanır, fırlatma başına istek yok.
// raw: kaynağın kayıtları (yalnız sunucuda; ayrıntı sayfası lib/launch-detail.js ile eşler)
export async function getUpcoming({ fetchImpl = fetch, atBuild = graceful() } = {}) {
  let fail;
  try {
    const r = await fetchImpl(LL2_UPCOMING, { headers: UA, next: { revalidate: REVALIDATE }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (r.ok) {
      const j = await r.json();
      if (j && Array.isArray(j.results)) {
        const raw = [], launches = [];
        for (const x of j.results) { const l = x && mapLaunch(x); if (l?.id && l.net && l.name) { raw.push(x); launches.push(l); } }
        return { ok: true, launches, raw, fetched: new Date().toISOString() };
      }
      fail = 'unexpected response shape';
    } else fail = `HTTP ${r.status}`;
  } catch (e) { fail = String((e && e.message) || e).slice(0, 80); }
  if (!atBuild) throw new Error(`Launch Library 2: ${fail}`);
  console.warn(`lookstar19: Launch Library 2 alınamadı (${fail}); sayfa "veri yok" notuyla derleniyor`);
  return { ok: false, launches: [], raw: [], status: fail };
}
// tek fırlatma (ayrıntı sayfası): önce yaklaşan listesinde (ek istek yok); listede değilse (fırlatıldı ya da listeden düştü) ve kimlik
// UUID biçimindeyse kaynağın tek kayıt ucu, 30 dakikalık önbellekle. { raw } | { notFound: true } | { error }. Hata yayında fırlatılmaz:
// sayfa karar verir (yenilemede hata fırlatıp eski sayfayı tutar).
export async function getLaunch(id, { fetchImpl = fetch, atBuild = graceful() } = {}) {
  if (!isLaunchId(id)) return { notFound: true };
  let up;
  try { up = await getUpcoming({ fetchImpl, atBuild }); } catch (e) { return { error: String(e.message || e) }; }
  const hit = up.raw.find((x) => x.id === id);
  if (hit) return { raw: hit, from: 'list' };
  try {
    const r = await fetchImpl(LL2_LAUNCH(id), { headers: UA, next: { revalidate: REVALIDATE }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (r.status === 404) return { notFound: true };
    if (!r.ok) return { error: `Launch Library 2: HTTP ${r.status}` };
    const j = await r.json();
    return j && j.id === id && launchTime(j.net) ? { raw: j, from: 'single' } : { notFound: true };
  } catch (e) { return { error: `Launch Library 2: ${String((e && e.message) || e).slice(0, 80)}` }; }
}
// NET tahminidir. Beklemedeki veya uçuşu başlamış bir kayda geri sayım bağlanmaz.
const NO_COUNTDOWN = new Set(['Hold', 'In Flight', 'Success', 'Failure', 'Partial Failure']);
export function canCountDown(launch, now = Date.now()) {
  return !NO_COUNTDOWN.has(launch.status?.abbrev) && countable(launch.precision) && Date.parse(launch.net) > now;
}

export function nextLaunch(list, now = Date.now()) {
  let next = null;
  for (const l of list) {
    if (canCountDown(l, now) && (!next || Date.parse(l.net) < Date.parse(next.net))) next = l;
  }
  return next;
}
