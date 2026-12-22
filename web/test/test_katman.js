// Geçmiş katmanları (js/katman.js) — Node 20+: cd web && node test/test_katman.js
//  Sahte bir tarayıcı geçmişiyle (back() gecikmeli popstate üretir): fragman yeniden başlatılınca gecikmiş geri alma yeni gösterimi kapatmaz.
import { Katmanlar } from '../js/katman.js';

let fail = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'TAMAM' : 'HATA '} ${name}${detail ? ' — ' + detail : ''}`); if (!ok) fail++; };

// back(): gerçek tarayıcı gibi eşzamansız (durum da popstate ile değişir)
function tarayici() {
  const T = { yigin: [{}], i: 0, geri: 0, kuyruk: [], acik: null, kapanan: 0 };
  T.gecmis = { get state() { return T.yigin[T.i]; }, pushState(s) { T.yigin.length = T.i + 1; T.yigin.push(s); T.i++; }, replaceState(s) { T.yigin[T.i] = s; },
    back() { T.geri++; T.kuyruk.push(() => { if (T.i > 0) { T.i--; T.popstate(); } }); } };
  T.K = new Katmanlar(T.gecmis, { adres: () => '', sonra: (f) => T.kuyruk.push(f) });
  T.popstate = () => { const k = T.K.geriGeldi(); if (T.acik && k !== T.acik) { T.acik = null; T.kapanan++; } };     // app.js popstate: katman yoksa gösterim kapanır
  T.ac = (k) => { T.K.ac(k); T.acik = k; }; T.kapa = () => { const k = T.acik; T.acik = null; T.K.kapat(k); };
  T.bosalt = () => { while (T.kuyruk.length) T.kuyruk.shift()(); };
  return T;
}
{
  const T = tarayici(); T.ac('cine'); T.kapa(); T.ac('cine'); T.bosalt();
  check('oynarken "Baştan oynat" (kapat + hemen aç): yeni gösterim açık kalır, tek katman kaydı var, geri alma yapılmaz', T.acik === 'cine' && T.geri === 0 && T.yigin.length === 2 && T.K.ust === 'cine', JSON.stringify(T.yigin));
  T.gecmis.back(); T.bosalt();
  check('geri tuşu önce katmanı kapatır, alttaki kayda dönülür', T.acik === null && T.i === 0);
}
{
  const T = tarayici(); T.ac('cine'); T.kapa(); T.kuyruk.shift()(); T.ac('cine'); T.bosalt();      // geri alma başladı, popstate gelmeden yeniden açıldı
  check('geri alma sürerken yeniden açılan katman kapanmaz, kaydı yeniden eklenir', T.acik === 'cine' && T.K.ust === 'cine' && T.i === 1);
  T.kapa(); T.bosalt();
  check('sonra kendiliğinden bitince kaydı geri alınır', T.i === 0 && T.K.ust === null);
}
{
  const T = tarayici(); T.ac('cine'); T.kapa(); T.kuyruk.shift()(); T.ac('cine'); T.kapa(); T.bosalt();
  check('geri alma sürerken açılıp kapanan katman kayıt bırakmaz', T.acik === null && T.i === 0 && T.K.ust === null);
}
{
  const T = tarayici(); T.ac('asc'); T.kapa(); T.ac('cine'); T.bosalt();
  check('kapanan katmanın kaydı hemen açılan başka katmana geçer (fazladan geri adımı kalmaz)', T.acik === 'cine' && T.i === 1 && T.K.ust === 'cine');
  T.gecmis.pushState({ mode: 'sky' }); T.kapa(); T.bosalt();
  check('alan geçişi üstte yeni kayıt açtıysa geri alma yapılmaz', T.i === 2 && T.geri === 0);
}
console.log(fail ? `\n${fail} HATA` : '\nTAMAM');
process.exit(fail ? 1 : 0);
