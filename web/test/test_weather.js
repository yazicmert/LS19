// Fırlatma hava durumu (Node): cd web && node test/test_weather.js
// Kurallar (NASA Artemis I hava kriterleri, 45. Hava Filosu) örnek Open-Meteo yanıtlarıyla; kapsam (16 gün ileri, 92 gün geri); istek adresi; önbellek ve hata.
import { evaluate, hourAt, coverage, weatherUrl, launchWeather, canliHava, HOURLY, WX_SOURCES, pickLaunch } from '../js/weather.js';
import { dailyIncls } from '../js/pads.js';
import { cloudState, hazeLength, sunDim, wxSummary, LAYERS } from '../js/kalkis3b/bulut.js';

let ok = true;
const check = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); ok = ok && !!c; };
const base = { temperature_2m: 22, precipitation: 0, precipitation_probability: 10, weather_code: 1, cloud_cover: 30, wind_speed_10m: 10, wind_gusts_10m: 15, wind_speed_120m: 14, cape: 200, wind_speed_250hPa: 50, storm: false };
const st = (h) => evaluate({ ...base, ...h });
const ck = (r, k) => r.checks.find((c) => c.k === k).st;

{
  // İngilizce hava kutusu: her değer metni sözlükten çevrilir (Türkçe sözcük kalmaz); Türkçede ondalık virgül
  const { useDictionary, translateText } = await import('../js/i18n.js'), EN = (await import('../js/i18n/en.js')).default, v = (h) => evaluate({ ...base, ...h }).checks.map((c) => c.v);
  const hepsi = [...v({}), ...v({ precipitation_probability: null, wind_speed_120m: null }), ...v({ wind_gusts_10m: null, storm: true })]; useDictionary(EN);
  const en = hepsi.map((x) => translateText(x)); useDictionary(null);
  check(!en.some((x) => /mm\/sa|olasılık|esinti|fırtına|kapalı/.test(x)) && en.includes('14 kt (120 m), gusts 15 kt') && en.includes('gusts 15 kt') && hepsi.includes('0,0 mm/sa, olasılık %10') && hepsi.includes('22,0 °C'), 'hava değerleri İngilizcede tam çevrilir, Türkçede ondalık virgül');
}
check(st({}).status === 'go' && st({}).checks.length === 6, 'sakin hava: uygun (6 ölçüt)');
check(ck(st({ precipitation: 0.5 }), 'Yağış') === 'nogo' && ck(st({ precipitation_probability: 60 }), 'Yağış') === 'risk', 'yağmur altında fırlatılmaz (≥ 0,2 mm/sa); olasılık ≥ %40 riskli');
check(st({ storm: true }).status === 'nogo' && ck(st({ cape: 1500 }), 'Yıldırım') === 'risk', 'gök gürültülü fırtına (WMO 95–99, ±1 sa): uygun değil; CAPE ≥ 1000: riskli');
check(ck(st({ wind_gusts_10m: 36 }), 'Kalkış rüzgârı') === 'nogo' && ck(st({ wind_speed_120m: 27 }), 'Kalkış rüzgârı') === 'risk' && ck(st({ wind_speed_120m: 20, wind_gusts_10m: 22 }), 'Kalkış rüzgârı') === 'go', 'kalkış rüzgârı: ≥ 34 kt uygun değil, ≥ 25 kt riskli (Artemis I: 29–39 kt)');
check(ck(st({ cloud_cover: 95 }), 'Kalın bulut') === 'risk' && ck(st({ wind_speed_250hPa: 110 }), 'Üst seviye rüzgâr') === 'risk' && ck(st({ temperature_2m: 3 }), 'Sıcaklık') === 'risk', 'kalın bulut ≥ %90, 250 hPa ≥ 100 kt, sıcaklık < 5,2°C (41,4°F): riskli');
check(st({ cloud_cover: 95, precipitation: 1 }).status === 'nogo' && st({ cloud_cover: 95 }).status === 'risk', 'genel durum en kötü ölçüt');
check(evaluate({ storm: false }).status === 'na' && evaluate({ storm: false }).checks.every((c) => c.st === 'na') && st({ cape: null }).status === 'go', 'veri yoksa ölçüt ve genel durum "veri yok" (yanıltıcı "uygun" ya da "uygun değil" yok)');

const now = Date.UTC(2026, 10, 3, 12);
check(coverage(now + 10 * 86400e3, now).kind === 'forecast' && coverage(now - 20 * 86400e3, now).kind === 'past' && coverage(now + 20 * 86400e3, now).kind === 'none' && coverage(now - 100 * 86400e3, now).kind === 'none', 'kapsam: 16 gün ileri tahmin, 92 gün geri gerçekleşen, ötesi yok');
const u = new URL(weatherUrl(45.92, 63.342, now - 21 * 86400e3, now));
check(u.host === 'api.open-meteo.com' && u.searchParams.get('hourly') === HOURLY.join(',') && u.searchParams.get('wind_speed_unit') === 'kn' && u.searchParams.get('timezone') === 'UTC' && +u.searchParams.get('past_days') === 22, 'istek: saatlik değişkenler, düğüm (kt), UTC, geçmiş için past_days');

const H = { time: [], weather_code: [] }; for (const k of HOURLY) H[k] = H[k] || [];
for (let i = 0; i < 48; i++) { H.time.push(new Date(now + i * 3600e3).toISOString().slice(0, 16)); for (const k of HOURLY) H[k].push(k === 'weather_code' ? (i === 11 ? 95 : 1) : base[k]); }
const h10 = hourAt({ hourly: H }, now + 10 * 3600e3 + 600e3), h30 = hourAt({ hourly: H }, now + 30 * 3600e3);
check(h10 && h10.time === H.time[10] && h10.storm === true && h30.storm === false && hourAt({ hourly: H }, now + 60 * 3600e3) === null, 'en yakın saat; yıldırım ±1 saat penceresinde; kapsam dışı saat: veri yok');
let calls = 0;
const fake = async () => { calls++; return { ok: true, json: async () => ({ hourly: H }) }; };
const r1 = await launchWeather(45.9, 63.3, now + 30 * 3600e3, { nowMs: now, fetchFn: fake }), r2 = await launchWeather(45.9, 63.3, now + 31 * 3600e3, { nowMs: now, fetchFn: fake });
check(r1.status === 'go' && r1.kind === 'forecast' && r2.status === 'go' && calls === 1, 'aynı rampa/saat diliminde tek istek (bellek önbelleği)');
// farklı geçmiş uzunlukları ayrı istektir: 5 günlük yanıt 40 gün öncesini içermez (eskiden aynı anahtarla saklanıp "bu saat için veri yok" deniyordu)
{
  const get = async (u) => { const g = +new URL(u).searchParams.get('past_days') || 0, d0 = Math.floor(now / 86400e3) * 86400e3 - g * 86400e3, D = { time: [] }; for (const k of HOURLY) D[k] = [];
    for (let i = 0; i < (g + 16) * 24; i++) { D.time.push(new Date(d0 + i * 3600e3).toISOString().slice(0, 16)); for (const k of HOURLY) D[k].push(base[k]); }
    return { ok: true, status: 200, json: async () => ({ hourly: D }) }; };
  const p = []; for (const g of [5, 40, 91.9, -15.4]) p.push((await launchWeather(20, 20, now - g * 86400e3, { nowMs: now, fetchFn: get })).status);
  check(p.every((s) => s === 'go'), `aynı rampada 5, 40, 92 gün geri ve 15 gün ileri: hepsinin verisi var (${p.join(', ')})`);
  const son = (Math.floor(now / 86400e3) + 16) * 86400e3;
  const l = await launchWeather(20, 20, son - 60e3, { nowMs: now, fetchFn: get });
  check(l.status === 'go' && coverage(son, now).kind === 'none', 'tahminin son dakikası içeride; 16. günün bitişinde istek atılmaz (API bugünün 00:00 UTC\'sinden 16 gün verir)');
}
// yağış ve esinti önceki saati anlatır: 10:10 kalkışın yağmuru 11:00 etiketinde; anlık değişkenler en yakın saatten
{
  const D = JSON.parse(JSON.stringify(H)); D.precipitation[11] = 3; D.wind_gusts_10m[10] = 40; D.temperature_2m[10] = 7;
  const a = hourAt({ hourly: D }, now + 10 * 3600e3 + 600e3), b = hourAt({ hourly: D }, now + 10 * 3600e3), c = hourAt({ hourly: D }, now + 9 * 3600e3 + 1800e3);
  check(a.precipitation === 3 && a.wind_gusts_10m === 15 && a.temperature_2m === 7 && b.precipitation === 0 && b.wind_gusts_10m === 40 && c.wind_gusts_10m === 40, 'yağış ve esinti kalkışı içeren saatten, sıcaklık en yakın saatten');
}
check(ck(st({ wind_gusts_10m: 30 }), 'Kalkış rüzgârı') === 'nogo' && ck(st({ wind_speed_120m: 30 }), 'Kalkış rüzgârı') === 'risk', '10 m esintisi 30 kt: uygun değil (Artemis I tepe sınırı 40 m\'de 29 kt, 139 m\'de 39 kt)');
// kota: 429'dan sonra hiçbir rampa için istek yok; günlük kota UTC gece yarısı açılır
let k429 = 0; const dolu = async () => { k429++; return { ok: false, status: 429, json: async () => ({ error: true, reason: 'Daily API request limit exceeded. Please try again tomorrow.' }) }; };
const kq = []; for (let i = 0; i < 7; i++) kq.push(await launchWeather(10 + i, 10, now + 3600e3, { nowMs: now, fetchFn: dolu }));
check(kq.every((r) => r.status === 'na' && /istek sınırı/.test(r.why)) && k429 === 1, `kota dolunca 7 fırsat için tek istek (${k429}), neden Türkçe`);
const yarin = (Math.floor(now / 86400e3) + 1) * 86400e3;
await launchWeather(10, 10, yarin + 3600e3, { nowMs: yarin, fetchFn: dolu }); check(k429 === 2, 'günlük kota ertesi UTC gününde yeniden denenir');
// yerin şu anki havası (gözlemci): konum ~1 km'ye yuvarlanır, 15 dakikalık yağış saatliğe çevrilir, saat dilimi gelir; 10 dakika içinde yeniden sorulmaz
{ let n = 0, adr = ''; const ok = async (u) => { n++; adr = u; return { ok: true, status: 200, json: async () => ({ timezone: 'Asia/Tokyo', current: { interval: 900, cloud_cover_low: 40, precipitation: 0.1, visibility: 9000 } }) }; }, t0 = yarin + 2 * 864e5;
  const a = await canliHava(35.67891, 139.76543, { nowMs: t0, fetchFn: ok }), q = new URL(adr).searchParams; await canliHava(35.6794, 139.7698, { nowMs: t0 + 9 * 60e3, fetchFn: ok }); const once = n; await canliHava(35.68, 139.77, { nowMs: t0 + 11 * 60e3, fetchFn: ok });
  check(q.get('latitude') === '35.68' && q.get('longitude') === '139.77' && q.get('timezone') === 'auto' && a.tz === 'Asia/Tokyo' && Math.abs(a.h.precipitation - 0.4) < 1e-12 && cloudState(a.h).rain && cloudState(a.h).low === 0.4 && once === 1 && n === 2, 'yerin şu anki havası');
  const b = await canliHava(1, 1, { nowMs: t0, fetchFn: async () => ({ ok: false, status: 500, json: async () => ({}) }) }); check(!b.h && /HTTP 500/.test(b.why), 'hava alınamazsa neden döner'); }
const far = await launchWeather(10, 10, now + 40 * 86400e3, { nowMs: now, fetchFn: fake });
check(far.status === 'na' && /16 gün/.test(far.why), 'tahmin aralığı dışında: istek atılmaz, neden söylenir');
// günlük fırlatma penceresi: önerilen fırsat
const R = (t, cost, status) => ({ t, cost, wx: { status } });
check(pickLaunch([R(1, 100, 'nogo'), R(2, 120, 'go'), R(3, 110, 'go')]).index === 2 && pickLaunch([R(1, 100, 'nogo'), R(2, 120, 'risk')]).index === 1, 'önerilen: hava uygun olanlar arasında en az yakıt; yoksa riskli olanlar');
check(pickLaunch([R(1, 100, 'nogo'), R(2, 90, 'nogo')]).index === -1 && /sonraki pencere/.test(pickLaunch([R(1, 100, 'nogo')]).why), 'hepsi uygun değilse öneri yok: sonraki pencere');
check(pickLaunch([R(5, 100, 'na'), R(2, 100, 'na')]).index === 1 && /verisi yok/.test(pickLaunch([R(5, 100, 'na')]).why) && pickLaunch([null, R(1, 50, 'go')]).index === 1, 'hava verisi yoksa en az yakıt (eşitse en erken); boş satırlar atlanır');
const di = dailyIncls(28.7, 59.7), dv = dailyIncls(58.1, 90);
check(di[0] === 28.7 && di.includes(32.5) && di.every((i) => i <= 59.7) && di.length === 7 && dv[0] === 58.1 && dv.every((i) => i <= 90), `günlük pencerenin aday eğimleri (Florida: ${di.join(', ')})`);
check(WX_SOURCES.length >= 3 && WX_SOURCES.every((s) => /^https:\/\//.test(s.u)), 'kural kaynakları (NASA, 45. Hava Filosu, Open-Meteo)');
// kalkış canlandırmasının gerçek havası (kalkis3b/bulut.js)
{
  const c = cloudState({ cloud_cover: 60, cloud_cover_low: 40, cloud_cover_mid: 10, cloud_cover_high: 80, visibility: 16000, precipitation: 0 });
  check(c.known && c.low === 0.4 && c.mid === 0.1 && c.high === 0.8 && c.visKm === 16 && !c.rain, `bulut katmanları ve görüş Open-Meteo saatinden (${JSON.stringify(c)})`);
  const n = cloudState(null), t = cloudState({ cloud_cover: 70 });
  check(!n.known && n.low === 0 && n.visKm === 40 && t.low === 0.7 && t.mid === 0, 'veri yoksa açık hava; yalnız toplam örtü varsa alçak katman sayılır');
  check(HOURLY.includes('cloud_cover_low') && HOURLY.includes('cloud_cover_high') && HOURLY.includes('visibility') && weatherUrl(28.6, -80.6, Date.UTC(2026, 9, 13), Date.UTC(2026, 9, 10)).includes('visibility'), 'istekte bulut katmanları ve görüş var');
  check(hazeLength(80) === 30 && hazeLength(0.2) === 1.5 && Math.abs(hazeLength(16) - 16 / 3.9 * 1.5) < 1e-9, `pus sönüm uzunluğu görüşten (16 km → ${hazeLength(16).toFixed(1)} km), 1,5–30 km`);
  check(sunDim({ low: 0, mid: 0, high: 0 }) === 1 && sunDim({ low: 1, mid: 0, high: 0 }) < 0.31 && sunDim({ low: 0, mid: 0, high: 1 }) > 0.8, 'bulut altında Güneş: alçak katman en çok karartır');
  check(wxSummary(c) === 'Hava · alçak bulut %40 · orta bulut %10 · yüksek bulut %80 · görüş 16 km' && wxSummary({ ...c, rain: true }).endsWith(' · yağış'), `alt yazı: ${wxSummary(c)}`);
  const eksik = [[{ visibility: 16000 }, 'Hava · bulut bilgisi eksik · görüş 16 km'], [{ cloud_cover: 65 }, 'Hava · bulut %65'], [{ cloud_cover: 0, visibility: 9000 }, 'Hava · açık · görüş 9 km'],
    [{ cloud_cover_low: 0, visibility: 9000 }, 'Hava · bulut bilgisi eksik · görüş 9 km'], [{ cloud_cover_low: 0, cloud_cover_mid: 0, cloud_cover_high: 0 }, 'Hava · açık'], [{}, 'Hava · bulut bilgisi eksik']];
  check(eksik.every(([h, s]) => wxSummary(cloudState(h)) === s) && cloudState({}).visKm === 40, 'alt yazı: verilmeyen görüş ve bulut katmanı uydurulmaz (40 km yalnız çizimde)');
  check(LAYERS.every((L, i) => i === 0 || L.h > LAYERS[i - 1].h) && LAYERS[0].h >= 1000 && LAYERS[2].h <= 12000, 'katman yükseklikleri: alçak < orta < yüksek, 1–12 km');
}
console.log(ok ? 'TAMAM' : 'HATA'); process.exit(ok ? 0 : 1);
