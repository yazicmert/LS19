// Saptırma iş parçacığı: DeflectEngine'i (deflect.js) arayüzden bağımsız koşturur. Burada efemeris yüklenir ve istekler dağıtılır; hesaplar kendi modüllerinde:
//   target   (deflecttarget.js)  : asteroidin öğeleri -> başlangıç durumu, yakın geçiş taraması (Dünya'ya < 0,05 AB)
//                                  (yanıttaki "iz", bu durumun kopyasıdır: iş parçacığı kapatılıp yeniden kurulursa istekle geri verilir; dfisci.js)
//   path     (deflecttarget.js)  : seçilen yakın geçişin çevresinde nominal yol
//   porkchop (deflectwindow.js)  : önleme görevinin fırlatma penceresi
//   deflect  (deflectrun.js)     : seçilen yakın geçiş için itki senaryosu -> doğrusal (STM) + doğrusal olmayan sonuç, önceden uyarı süresi eğrisi, 3B yollar
import { EphStore } from './ephstore.js';
import { hedefDurumu } from './deflectstate.js';
import { hedefTara, nominalYol } from './deflecttarget.js';
import { firlatmaPenceresi } from './deflectwindow.js';
import { saptir } from './deflectrun.js';

// JPL çekirdeği parçalı depodan (ephstore.js): yalnız tarama aralığının yılları iner (60 yıllık tarama ≈ 7 MB; eskiden her zaman 32,7 MB'lık dosyanın tamamı).
// Katsayılar tam dosyayla bit düzeyinde aynıdır (test/test_ephstore.js); aralık dışı bir kayda erişim sessizce yanlış değil, hata verir.
// İnmezse hata arayüze gider ve sonraki istekte yeniden denenir (reddedilen söz saklanmaz).
let readyP = null;
const ready = () => (readyP ||= EphStore.open(new URL('../data/eph/v1/', import.meta.url).href).then(hedefDurumu).catch((e) => {
  readyP = null;
  const m = String(e.message || e);
  throw new Error(/^Efemeris/.test(m) ? m : 'Efemeris parçası indirilemedi: ' + m);
}));
ready().catch(() => {});                              // önceden insin

// Çalışan son isteğin sırası: yeni istek başlayınca eskisi durur
let busy = 0;

// Bir isteğin yanıt kanalı. stopped: daha yeni bir istek başladı mı
function istek(id) {
  let my = 0;
  const yolla = (type, alanlar) => postMessage({ type, id, ...alanlar });
  return { yolla, ilerle: (msg, f) => yolla('progress', { msg, f }), basla: () => { my = ++busy; }, stopped: () => my !== busy };
}

globalThis.onmessage = async (ev) => {
  const d = ev.data, is = istek(d.id);
  try {
    const H = await ready();
    is.basla();                                       // sıra efemeris inince alınır: yükleme sırasında gelen istekler de sırayla yanıtlanır
    if (d.iz) {                                       // yeniden kurulan iş parçacığı: taranmış hedefin durumu
      await H.need(...d.iz.aralik);
      if (is.stopped()) return;
      H.T = d.iz.T; H.eng.ng = d.iz.ng;
    }
    if (d.cmd === 'target') await hedefTara(H, is, d);
    else if (d.cmd === 'path') nominalYol(H, is, d.p);
    else if (d.cmd === 'porkchop') firlatmaPenceresi(H, is, d.p);
    else if (d.cmd === 'deflect') await saptir(H, is, d.p);
  } catch (err) {
    is.yolla('error', { msg: String(err.message || err) });
  }
};
