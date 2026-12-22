// glTF'in bağlı dosyası (buffers/images uri) için önbellekteki yol. Bağlı dosya yalnız modelin kendi klasöründe ya da altında olabilir:
// şemalı, mutlak ya da ".." ile dışarı çıkan yol (düz ya da %2e%2e biçiminde) hata verir; indirilen bir model klasörün dışına yazamaz.
import path from 'path';
export function bagliYol(dir, uri) {
  let ad; try { ad = decodeURIComponent(uri); } catch (e) { throw new Error(`glTF: bozuk uri ${uri}`); }
  const kok = path.resolve(dir), hedef = path.resolve(kok, ad);
  if (/^[a-z][a-z0-9+.-]*:|^[/\\]|\\|\0/i.test(ad) || !hedef.startsWith(kok + path.sep)) throw new Error(`glTF: model klasörü dışındaki bağlı dosya reddedildi (${uri})`);
  return hedef;
}
