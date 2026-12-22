// Sahte dış kaynak sunucusu (yalnız yerel testler): CelesTrak, özel LS19-data kopyası, "cf-veri" Release'i, JPL (SBDB, Sentry, Horizons),
// Launch Library 2 ve RocketLaunch.Live. İşlevler LS19_TEST_UPSTREAM ile buraya yönlenir: <kök>/<host>/<yol>?<sorgu>.
// Yanıtlar web/test/fixtures içindeki GERÇEK kaynak yanıtlarından; CelesTrak etkin listesi gerçek boyuta (~16.900 uydu, ~7 MB) çoğaltılır.
// Her istek kaydedilir (host, yol, Authorization var mı, eşzamanlılık): sır yalıtımı, istek birleştirme ve JPL sırası denetlenir.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const FX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'web', 'test', 'fixtures');
const fx = (f) => fs.readFileSync(path.join(FX, f));
const bekle = (ms) => new Promise((z) => setTimeout(z, ms));

// etkin liste: gerçek kayıtlar çoğaltılır, NORAD numaraları tekilleştirilir
export function etkinListe(hedef = 16900) {
  const tohum = JSON.parse(fx('gp_active.json'));
  const out = [];
  for (let i = 0; out.length < hedef; i++) { const o = { ...tohum[i % tohum.length] }; o.NORAD_CAT_ID = 90000 + out.length; out.push(o); }
  return Buffer.from(JSON.stringify(out));
}

function horizonsMetni(cmd, start) {
  const t0 = Date.parse(start.replace(' ', 'T') + (start.length > 10 ? ':00Z' : 'T00:00:00Z'));
  const rows = [];
  for (let i = 0; i < 6; i++) { const jd = 2440587.5 + (t0 + i * 600e3) / 86400e3; rows.push(`${jd.toFixed(9)}, A.D. x, ${(1838 + i).toFixed(6)}, 12.5, -3.25, 0.1, 1.6, 0.02,`); }
  return `Target body name: Deneme Aracı (${cmd})     {source: test}\n$$SOE\n${rows.join('\n')}\n$$EOE\n`;
}

export async function sahteKaynak({ token, cfVeriKlasor }) {
  const kayit = [], durum = { celestrak: 'ok', kopya: 'ok', cfveri: 'ok', jpl: 'ok', horizons: 'ok', ll2: 'ok', rll: 'ok', gecikme: 0 };
  let jplAcik = 0, jplEnCok = 0;
  const gp = etkinListe(), gpGz = gzipSync(gp);
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), parca = u.pathname.split('/').filter(Boolean), host = parca.shift() || '', yol = '/' + parca.join('/');
    if (host === '__kontrol') {                                                       // test denetimi: durum değiştir / kayıtları oku
      for (const [k, v] of u.searchParams) durum[k] = k === 'gecikme' ? Number(v) : v;
      if (u.searchParams.has('sifirla')) { kayit.length = 0; jplEnCok = 0; }
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ durum, kayit, jplEnCok }));
    }
    const k = { host, yol, q: u.search, auth: req.headers.authorization || null, ua: req.headers['user-agent'] || '', t: Date.now() };
    kayit.push(k);
    const gpGonder = (ct) => {                                                        // gerçek kaynaklar gibi: istenirse gzip'li (Content-Encoding)
      const z = /gzip/.test(req.headers['accept-encoding'] || ''), b = z ? gpGz : gp;
      res.writeHead(200, { 'content-type': ct, 'content-length': b.length, ...(z ? { 'content-encoding': 'gzip' } : {}) }); res.end(b);
    };
    const gonder = (status, body, ct = 'application/json') => { res.writeHead(status, { 'content-type': ct, 'content-length': Buffer.byteLength(body) }); res.end(body); };
    const jpl = /\.jpl\.nasa\.gov$/.test(host);
    if (jpl) { jplAcik++; jplEnCok = Math.max(jplEnCok, jplAcik); }
    try {
      if (durum.gecikme) await bekle(durum.gecikme);
      if (jpl) await bekle(40);                                                       // eşzamanlılık görünür olsun
      if (host === 'celestrak.org') {
        if (durum.celestrak !== 'ok') return gonder(403, 'Forbidden', 'text/plain');
        if (u.searchParams.get('CATNR')) {
          const n = Number(u.searchParams.get('CATNR')), iss = JSON.parse(fx('iss_omm.json')), arr = Array.isArray(iss) ? iss : [iss];
          if (n === 25544) return gonder(200, JSON.stringify(arr));
          if (n === 77) return gonder(200, 'GP data has not updated since your last successful download of CATNR=77', 'text/plain');
          if (n === 78) return gonder(200, '', 'text/plain');
          return gonder(200, 'No GP data found', 'text/plain');
        }
        if (yol.includes('supplemental')) return gonder(200, fx('sup_iss.json'));
        return gpGonder('application/json');
      }
      if (host === 'raw.githubusercontent.com') {                                    // özel depo: jetonsuz 404 (GitHub özel depoyu gizler)
        if (k.auth !== 'token ' + token) return gonder(404, '404: Not Found', 'text/plain');
        if (durum.kopya !== 'ok') return gonder(500, 'err', 'text/plain');
        if (yol.endsWith('/meta.json')) return gonder(200, JSON.stringify({ t: Date.now() - 3600e3 }));
        if (yol.endsWith('/gp_active.json')) return gpGonder('text/plain; charset=utf-8');
        if (/\/sup_[a-z]+\.json$/.test(yol)) return gonder(200, fx('sup_iss.json'));
        return gonder(404, '404: Not Found', 'text/plain');
      }
      if (host === 'github.com' && yol.startsWith('/yazicmert/LS19/releases/download/cf-veri/')) {
        if (durum.cfveri !== 'ok') return gonder(429, 'Too Many Requests', 'text/plain');
        const f = path.join(cfVeriKlasor, path.basename(yol));
        if (!fs.existsSync(f)) return gonder(404, 'Not Found', 'text/plain');
        const b = fs.readFileSync(f);
        res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': b.length }); return res.end(b);
      }
      if (jpl) {
        if (durum.jpl !== 'ok') return gonder(503, '{"message":"busy"}');
        if (yol === '/sbdb_query.api') return gonder(200, fx(u.searchParams.get('sb-group') === 'neo' ? 'sb_neo.json' : 'sb_mb.json'));
        if (yol === '/sentry.api') return gonder(200, fx('sentry.json'));
        if (yol === '/sbdb.api') return durum.sbdb === 'html' ? gonder(200, '<html>maintenance</html>', 'text/html') : gonder(200, fx('sbdb_99942.json'));
        if (yol === '/api/horizons.api') {
          const st = (u.searchParams.get('START_TIME') || '').replace(/'/g, '');
          if (durum.horizons !== 'ok') return gonder(200, '{"error":"temporarily unavailable"}');       // JPL geçici arızayı 200 ile de bildirir
          return gonder(200, JSON.stringify({ result: horizonsMetni((u.searchParams.get('COMMAND') || '').replace(/'/g, ''), st) }));
        }
      }
      if (host === 'll.thespacedevs.com') {
        if (durum.ll2 !== 'ok') return gonder(429, '{"detail":"Request was throttled."}');
        return gonder(200, fx(yol.includes('/upcoming/') ? 'll2_upcoming.json' : 'll2_previous.json'));
      }
      if (host === 'fdo.rocketlaunch.live') return durum.rll === 'ok' ? gonder(200, fx('rll_next.json')) : gonder(500, 'x', 'text/plain');
      return gonder(404, 'sahte kaynakta yok: ' + host + yol, 'text/plain');
    } finally { if (jpl) jplAcik--; }
  });
  await new Promise((z) => srv.listen(0, '127.0.0.1', z));
  return { url: `http://127.0.0.1:${srv.address().port}/`, kayit, durum, jplEnCok: () => jplEnCok, sifirla: () => { kayit.length = 0; jplEnCok = 0; }, kapat: () => new Promise((z) => srv.close(z)), gpBayt: gp.length };
}
