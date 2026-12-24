// Derleme sırasında hazır veri kümelerinin (cf-veri Release'i) bir kopyasını dist/hazir/ altına koyar. İşlev bu kopyayı yalnız YEDEK olarak
// kullanır: GitHub, Cloudflare'in paylaşımlı çıkış IP'lerine zaman zaman HTTP 429 verir ve önbelleği soğuk veri merkezinde veri alınamaz.
// Yalnız herkese açık kümeler (JPL, Launch Library 2); özel LS19-data kopyası buraya HİÇ girmez. Release yoksa ya da indirilemezse uyarır, derlemeyi durdurmaz.
//   node veri/kopyala.mjs <hedef klasör>
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { CF_VERI_DEFAULT } from '../src/ortam.js';

const DOSYA_OK = /^[a-z0-9_]+-[0-9a-f]{12}\.json\.gz$/;
async function indir(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (r.status !== 200) throw new Error('HTTP ' + r.status);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { if (i >= 3) throw e; await new Promise((z) => setTimeout(z, 3000 * (i + 1))); }
  }
}
const hedef = process.argv[2], kok = process.env.LS19_CF_VERI || CF_VERI_DEFAULT;
if (!hedef) { console.error('kullanım: node veri/kopyala.mjs <hedef klasör>'); process.exit(2); }
try {
  const m = JSON.parse((await indir(kok + 'manifest.json')).toString('utf8'));
  if (m.surum !== 1 || !m.dosyalar) throw new Error('manifest biçimi');
  for (const ad of Object.keys(m.dosyalar)) if (ad.startsWith('hz_')) delete m.dosyalar[ad];             // günlük Horizons kümeleri ertesi gün geçersizdir: yedeğe girmez
  const al = await Promise.all(Object.entries(m.dosyalar).map(async ([ad, d]) => {
    if (!DOSYA_OK.test(d.dosya || '')) throw new Error(ad + ': dosya adı');
    const b = await indir(kok + d.dosya);
    if (b.length !== d.bayt || createHash('sha256').update(b).digest('hex') !== d.sha256) throw new Error(ad + ': SHA-256 ya da boyut tutmuyor');
    return [d.dosya, b];
  }));
  fs.mkdirSync(hedef, { recursive: true });
  for (const [f, b] of al) fs.writeFileSync(path.join(hedef, f), b);
  fs.writeFileSync(path.join(hedef, 'manifest.json'), JSON.stringify(m));
  console.log(`   hazır veri yedeği: ${al.length} küme, ${(al.reduce((a, [, b]) => a + b.length, 0) / 1048576).toFixed(1)} MiB`);
} catch (e) { console.warn('   UYARI: hazır veri yedeği alınamadı (işlev yalnız Release\'i kullanır): ' + (e.message || e)); }
